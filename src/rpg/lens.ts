import { PerspectiveCamera, Vector3 } from 'three'
import { clamp, damp, delta, dist, lerp, smoothstep, turnTo, v, type Body, type Space } from './physics'

const radians = 180 / Math.PI
export class Lens {
  camera = new PerspectiveCamera(52, 1, 0.055, 650)
  yaw = 0
  pitch = -0.154
  zoom = 4.04
  private yawGoal = 0
  private pitchGoal = this.pitch
  private recoil = 0
  private impact = 0
  private clock = 0
  private shoulder = 1
  private duel = 0
  private length = 0
  private focus = v()
  private initialized = false
  readonly pivot = v()
  readonly aim = v()
  readonly forward = v(0, 0, -1)
  readonly space: Space
  readonly still: boolean
  constructor(space: Space, still: boolean) {
    this.space = space
    this.still = still
  }
  resize(w: number, h: number) {
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }
  face(yaw: number, pitch = -0.154) {
    this.yawGoal = this.yaw = yaw
    this.pitchGoal = this.pitch = pitch
    this.initialized = false
  }
  look(dx: number, dy: number) {
    this.yawGoal -= dx
    this.pitchGoal = clamp(this.pitchGoal - dy, -0.895, 0.72)
  }
  shake(amount: number) {
    if (!this.still) this.impact = Math.max(this.impact, amount)
  }
  kick() {
    if (!this.still) this.recoil = 0.038
  }
  follow(dt: number, actor: Body, lock: Body | undefined, aim: number, speed: number, run: boolean, down: number) {
    const p = actor.p
    const camera = this.camera,
      aspect = camera.aspect
    const narrow = 1 - smoothstep(aspect, 0.55, 1.25)
    this.clock += dt
    const gap = lock ? dist(p, lock.p) : 0
    const raised = lock ? clamp((lock.height - 2.0) * 0.16, 0, 0.47) : 0
    if (lock) {
      this.yawGoal = turnTo(p, lock.p)
      const rise = lock.p.y + lock.height * (0.55 + aim * 0.068) - p.y - 1.26
      this.pitchGoal = clamp(Math.atan2(rise, Math.max(2.1, gap)) - (1 - aim) * 0.119, -0.47, 0.39)
    }
    const snap = !this.initialized
    const gain = snap ? 1 : 1 - Math.exp(-(lock ? 13.4 : 32) * dt)
    this.yaw += delta(this.yaw, this.yawGoal) * gain
    this.pitch = lerp(this.pitch, this.pitchGoal, gain)
    this.duel = damp(this.duel, lock ? (1 - smoothstep(gap, 2.52, 7.63)) * (1 - aim) : 0, 7.2, dt)
    this.shoulder = damp(this.shoulder, lock ? 1.036 : 1, 6, dt)
    const orbitDistance = lock ? Math.max(this.zoom, 4.3 + raised * 2.92) : this.zoom
    const desired = lerp(orbitDistance + narrow * 0.81 + Number(run) * 0.46, 1.79 + narrow * 0.63, aim) + down
    const center = p.y + 1.222 + raised + 0.212 * aim - down * 0.37
    if (snap) this.pivot.copy(p).setY(center)
    this.pivot.x = damp(this.pivot.x, p.x, 36, dt)
    this.pivot.z = damp(this.pivot.z, p.z, 36, dt)
    this.pivot.y = damp(this.pivot.y, center, actor.grounded ? 17 : 9.8, dt)
    // See both weapons at close range. Movement stays relative to the locked enemy.
    const pitch = this.pitch + this.recoil - 0.237 * this.duel
    const yaw = this.yaw + 0.708 * this.duel
    const cos = Math.cos(yaw),
      sin = Math.sin(yaw)
    const offset = lerp(0.56 * this.shoulder + 0.087 * this.duel, 0.59, aim) * (1 - 0.29 * narrow)
    this.forward.set(-sin * Math.cos(pitch), Math.sin(pitch), -cos * Math.cos(pitch))
    this.focus.copy(this.pivot)
    this.focus.x += cos * offset
    this.focus.z -= sin * offset
    // Protect the shoulder as well as the centre of the lens when the player hugs a wall.
    const side = this.space.ray(this.pivot, this.focus, 0.173, false, true)
    if (side < 1) this.focus.lerpVectors(this.pivot, this.focus, Math.max(0, side - 0.08))
    const eye = camera.position.copy(this.focus).addScaledVector(this.forward, -desired)
    const fraction = this.space.ray(this.pivot, eye, 0.213, false, true)
    const ceiling = Math.max(0.024, desired * fraction - (fraction < 1 ? 0.052 : 0))
    this.length = snap || ceiling < this.length ? ceiling : damp(this.length, ceiling, 6.42, dt)
    eye.lerpVectors(this.pivot, eye, this.length / desired)
    // A shortened arm must clear the character's upper body as well as the obstruction.
    const squeeze = 1 - smoothstep(this.length, 0.33, 1.69)
    eye.y = Math.max(eye.y + squeeze * 1.59, this.space.floor(eye.x, eye.z) + 0.22, this.space.water + 0.23)
    const clearance = dist(eye, p)
    if (clearance < 1.01) eye.y = Math.max(eye.y, p.y + 1.984 + Math.sqrt(1.021 - clearance * clearance) * 0.585)
    this.aim.copy(this.focus).addScaledVector(this.forward, Math.max(4, gap))
    if (lock && aim > 0.001) this.aim.lerp(lock.p.clone().add(v(0, lock.height * 0.61, 0)), aim)
    if (squeeze > 0) this.aim.lerp(this.pivot, squeeze)
    const j = this.impact,
      clock = this.clock
    const walk = this.still ? 0 : clamp(speed / 6.7, 0, 1) * (1 - aim) * Number(actor.grounded)
    eye.y += 0.019 * walk * Math.sin(clock * 16) + j * 0.046 * Math.cos(clock * 57)
    eye.x += 0.013 * walk * Math.cos(clock * 8) + j * 0.035 * Math.sin(clock * 46)
    camera.lookAt(this.aim)
    camera.rotateZ(j * 0.014 * Math.sin(clock * 51))
    this.recoil = damp(this.recoil, 0, 13.5, dt)
    this.impact = damp(this.impact, 0, 12.1, dt)
    const fov = lerp(50 + 7 * narrow + (lock ? 3 : 0) + (run ? 7.5 : 0), 36.5 + 10 * narrow, aim)
    camera.fov = snap ? fov : damp(camera.fov, fov, 10.6, dt)
    camera.updateMatrixWorld()
    camera.updateProjectionMatrix()
    this.initialized = true
  }
  compose(eye: Vector3, target: Vector3, span: number, width: number) {
    const c = this.camera
    c.position.copy(eye)
    c.lookAt(target)
    c.fov = 2 * radians * Math.atan((Math.max(span, width / c.aspect) * 0.5) / eye.distanceTo(target))
    c.updateMatrixWorld()
    c.updateProjectionMatrix()
  }
  project(p: Vector3) {
    const screen = p.clone().project(this.camera)
    return {
      x: (screen.x + 1) * 0.5,
      y: (1 - screen.y) * 0.5,
      visible: screen.z > 0 && screen.z < 1 && Math.abs(screen.x) < 1.1 && Math.abs(screen.y) < 1.1,
    }
  }
}
