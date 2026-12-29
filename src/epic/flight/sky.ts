import * as T from 'three'
import type { Game, Host } from '../../game'
import { glow, haloMap, random, tau, vec } from '../../bow/art'

export const { clamp, damp, smoothstep } = T.MathUtils
export const n = (x: number) => +x.toFixed(4)
const point = (x: number, y: number) => ({ x: n(x), y: n(y) })
export const held = (k: string) => k === 'Space' || k === 'Enter'
type Phase = Parameters<Game['pointer']>[0]
export interface Level {
  update: (dt: number) => void
  state: () => object
  pointer?: Game['pointer']
  key?: Game['key']
  dispose?: () => void
}

const direction = new Map([
  ['ArrowLeft', -1],
  ['KeyA', -1],
  ['ArrowRight', 1],
  ['KeyD', 1],
  ['ArrowUp', -1],
  ['KeyW', -1],
  ['ArrowDown', 1],
  ['KeyS', 1],
])
const speed = (k: Set<string>, a: string, b: string) => Number(k.has(a) || k.has(b))

export class Sky {
  readonly scene = new T.Scene()
  readonly camera = new T.PerspectiveCamera(46, 1, 0.065, 730)
  readonly halo = haloMap()
  readonly keys = new Set<string>()
  readonly reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  readonly wind = { speed: 0, bank: 0, wet: 0 }
  readonly host: Host
  restoreGraphics?: Game['restoreGraphics']
  width = 1
  height = 1
  time = 0
  elapsed = 0
  active = false
  private pressing = false
  private result?: { won: boolean; title: string; text: string; at: number }
  private flashes: { at: number; origin: T.Vector3; color: T.Color; power: number }[] = []

  constructor(host: Host) {
    this.host = host
    this.scene.userData.breeze = this.wind
  }

  get aspect() {
    return this.camera.aspect
  }
  get narrow() {
    return 1 - smoothstep(this.aspect, 0.56, 1.62)
  }
  get dx() {
    return speed(this.keys, 'ArrowRight', 'KeyD') - speed(this.keys, 'ArrowLeft', 'KeyA')
  }
  get dy() {
    return speed(this.keys, 'ArrowDown', 'KeyS') - speed(this.keys, 'ArrowUp', 'KeyW')
  }
  get holding() {
    return (
      this.pressing ||
      this.keys.has('Space') ||
      this.keys.has('Enter') ||
      this.keys.has('ArrowUp') ||
      this.keys.has('KeyW')
    )
  }
  get ending() {
    return !!this.result
  }
  get after() {
    return this.result ? this.time - this.result.at : 0
  }

  // Time at rest animates wind, cloth, water and wings without starting the challenge.
  start() {
    if (this.active || this.result) return
    this.host.sound('whoosh', 0.92)
    this.active = true
  }
  end(won: boolean, title: string, text: string, duration = 1.05) {
    if (this.result) return
    this.result = { won, title, text, at: this.time + duration }
    this.active = false
    this.pressing = false
    this.keys.clear()
  }

  look(eye: T.Vector3, focus: T.Vector3, fov: number, roll = 0) {
    const cam = this.camera
    cam.position.copy(eye)
    cam.lookAt(focus)
    if (!this.reduced) cam.rotateZ(roll)
    cam.fov = fov
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    this.scene.userData.focalDistance = eye.distanceTo(focus)
  }

  frame(eye: T.Vector3, focus: T.Vector3, span: number) {
    this.look(eye, focus, (2 * Math.atan((0.5 * span) / eye.distanceTo(focus)) * 180) / Math.PI)
  }

  project(p: T.Vector3) {
    const q = p.clone().project(this.camera)
    return point(0.5 + 0.5 * q.x, 0.5 - 0.5 * q.y)
  }

  plane(u: number, v: number, normal: T.Vector3, distance: number) {
    const ray = new T.Raycaster()
    ray.setFromCamera(new T.Vector2(2 * u - 1, 1 - 2 * v), this.camera)
    return ray.ray.intersectPlane(new T.Plane(normal, -distance), vec())
  }

  nearest(u: number, v: number, targets: T.Vector3[], tolerance: number) {
    let best = -1
    let radius = Math.max(25, Math.min(this.width, this.height) * tolerance)
    targets.forEach((p, i) => {
      const xy = this.project(p)
      const pixels = Math.hypot((xy.x - u) * this.width, (xy.y - v) * this.height)
      if (pixels < radius) {
        best = i
        radius = pixels
      }
    })
    return best
  }

  light(at: T.Vector3, hue: number, size: number, parent: T.Object3D = this.scene) {
    const hit = glow(this.halo, hue, size)
    hit.position.copy(at)
    parent.add(hit)
    return hit
  }

  burst(at: T.Vector3, hue: number = 0xffb33b, power = 1) {
    this.flashes.push({ at: this.time, origin: at.clone(), color: new T.Color(hue), power })
  }

  play(id: string, controls: string, level: Level): Game {
    const sky = this
    const sparkle = spray(this.scene, this.halo)
    let reported = false
    const draw = (dt: number) => {
      sky.time += dt
      if (sky.active) sky.elapsed += dt
      level.update(dt)
      if (sky.flashes.length) {
        sparkle(sky.time, sky.flashes)
        if (sky.time - sky.flashes[0].at > 1) sky.flashes.shift()
      }
      if (sky.result && sky.after >= 0 && !reported) {
        reported = true
        sky.host.finish(sky.result.won, sky.result.title, sky.result.text)
      }
    }
    return {
      scene: sky.scene,
      playing: () => sky.active,
      camera: sky.camera,
      restoreGraphics: sky.restoreGraphics,
      update: draw,
      resize(w, h) {
        sky.width = w
        sky.height = h
        sky.camera.aspect = w / h
        draw(0)
      },
      pointer(phase, u, v) {
        if (sky.result) return
        if (phase === 'down') sky.start()
        if (phase !== 'move') sky.pressing = phase === 'down'
        level.pointer?.(phase, u, v)
      },
      key(code, down) {
        if (sky.result || (!direction.has(code) && !held(code))) return
        if (down) {
          sky.start()
          sky.keys.add(code)
        } else sky.keys.delete(code)
        level.key?.(code, down)
      },
      state() {
        return {
          encounter: id,
          controls,
          mode: sky.result ? (sky.result.won ? 'victory' : 'lost') : sky.active ? 'flight' : 'ready',
          elapsed: n(sky.elapsed),
          started: sky.active || !!sky.result,
          coordinates: 'Screen targets use x right and y down, normalized from the top left.',
          ...level.state(),
        }
      },
      dispose() {
        level.dispose?.()
        sky.halo.dispose()
      },
    }
  }
}

function spray(scene: T.Scene, halo: T.Texture) {
  const rng = random(404)
  const dirs = Array.from({ length: 70 }, () => {
    const a = rng() * tau
    return vec(Math.cos(a), 1.5 * rng() - 0.46, Math.sin(a)).multiplyScalar(1 + rng() * 5.9)
  })
  const geometry = new T.BufferGeometry()
  const p = new T.BufferAttribute(new Float32Array(3 * dirs.length * 6), 3)
  const c = new T.BufferAttribute(new Float32Array(3 * dirs.length * 6), 3)
  geometry.setAttribute('position', p)
  geometry.setAttribute('color', c)
  const material = new T.PointsMaterial({
    map: halo,
    size: 0.47,
    blending: T.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    vertexColors: true,
  })
  const sparks = new T.Points(geometry, material)
  sparks.frustumCulled = false
  sparks.visible = false
  scene.add(sparks)
  return (t: number, bursts: { at: number; origin: T.Vector3; color: T.Color; power: number }[]) => {
    let count = 0
    for (const { at, origin, color, power } of bursts.slice(-6)) {
      const u = t - at
      if (u >= 1) continue
      for (const d of dirs) {
        const a = (power * u) / (1 + 0.89 * u)
        const b = 3.2 * (1 - u) ** 2
        p.setXYZ(count, origin.x + d.x * a, origin.y + d.y * a - 2.5 * u * u, origin.z + d.z * a)
        c.setXYZ(count++, b * color.r, b * color.g, b * color.b)
      }
    }
    geometry.setDrawRange(0, count)
    sparks.visible = count > 0
    p.needsUpdate = c.needsUpdate = true
  }
}

export function cursor(code: string, selected: number, count: number, valid: (index: number) => boolean) {
  const step = direction.get(code) ?? 1
  for (let i = 0; i < count; i++) {
    selected = (selected + count + step) % count
    if (valid(selected)) break
  }
  return selected
}

// Keep the focus rings attached to actual objects in the world.
export function marker(sky: Sky, radius: number, color = 0xffbe35) {
  const root = new T.Group()
  const rim = new T.MeshBasicMaterial({ color, depthWrite: false })
  rim.color.multiplyScalar(3)
  const ring = new T.Mesh(new T.TorusGeometry(radius, radius * 0.057, 6, 44), rim)
  root.add(ring)
  const accent = new T.Group()
  const dot = new T.OctahedronGeometry(radius * 0.16)
  for (let i = 0; i < 4; i++) {
    const gem = new T.Mesh(dot, rim)
    gem.position.set(Math.cos((i * tau) / 4) * radius * 1.3, Math.sin((i * tau) / 4) * radius * 1.3, 0)
    accent.add(gem)
  }
  root.add(accent)
  const halo = sky.light(vec(), color, radius * 6, root)
  sky.scene.add(root)
  return {
    root,
    update(at: T.Vector3, selected = true, size = 1) {
      root.position.copy(at)
      root.quaternion.copy(sky.camera.quaternion)
      root.scale.setScalar(size)
      accent.visible = selected
      accent.rotation.z = sky.time * 0.81
      halo.material.opacity = (selected ? 0.92 : 0.41) + 0.075 * Math.sin(sky.time * 4.8)
      ring.scale.setScalar(1 + 0.049 * Math.sin(sky.time * 4.8))
    },
  }
}

// The cursor, touch drag and keys set a destination. The pilot accelerates and brakes to reach it.
export function pilot(sky: Sky, origin: T.Vector3, width: number, depth: number, speed: number) {
  let drag = false
  const position = origin.clone(),
    target = origin.clone(),
    velocity = vec()
  const up = vec(0, 1, 0)
  let yaw = 0
  return {
    position,
    velocity,
    target,
    pointer(phase: Phase, u: number, v: number) {
      if (phase === 'down') drag = true
      if (phase === 'cancel' || phase === 'up') drag = false
      if (!drag) return
      const destination = sky.plane(u, v, up, origin.y)
      if (destination) target.copy(destination)
    },
    update(dt: number, pull?: T.Vector3) {
      if (!sky.active) return
      target.x = clamp(target.x + sky.dx * speed * dt, -width, width)
      target.z = clamp(target.z + sky.dy * speed * dt, -depth, depth)
      const desired = target.clone().sub(position).multiplyScalar(5.24).clampLength(0, speed)
      if (pull) desired.add(pull)
      const acc = desired
        .sub(velocity)
        .multiplyScalar(10)
        .clampLength(0, 6.35 * speed)
      velocity.addScaledVector(acc, dt)
      position.addScaledVector(velocity, dt)
      if (velocity.lengthSq() > 0.18) {
        const turn = Math.atan2(-velocity.x, -velocity.z) - yaw
        yaw += clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -dt * 6.8, dt * 6.8)
      }
    },
    face(body: T.Group) {
      body.position.copy(position)
      body.rotation.y = yaw
    },
    state() {
      return {
        x: n(position.x),
        z: n(position.z),
        vx: n(velocity.x),
        vz: n(velocity.z),
        aimX: n(target.x),
        aimZ: n(target.z),
        screen: sky.project(position),
        target: sky.project(target),
      }
    },
  }
}

// One horizontal control leaves the chase camera free to show the whole route.
export function steer(sky: Sky, extent: number, speed: number) {
  let dragging = false
  const motion = {
    x: 0,
    vx: 0,
    aim: 0,
    bank: 0,
    pointer(phase: Phase, u: number) {
      if (phase === 'down') dragging = true
      if (phase === 'up' || phase === 'cancel') dragging = false
      if (dragging) motion.aim = clamp((u - 0.5) * extent * 2.57, -extent, extent)
    },
    update(dt: number, wind: number) {
      if (!sky.active) return
      motion.aim = clamp(motion.aim + sky.dx * speed * dt, -extent, extent)
      const intended = clamp((motion.aim - motion.x) * 4.68, -speed, speed)
      const turn = clamp((intended - motion.vx) * 7.25, -speed * 4.26, speed * 4.26)
      motion.vx += (turn + wind) * dt
      motion.x = clamp(motion.x + motion.vx * dt, -extent, extent)
      if (Math.abs(motion.x) === extent && motion.x * motion.vx > 0) motion.vx = 0
      motion.bank = damp(motion.bank, clamp((motion.vx * 0.66 + turn * 0.083) / speed, -1, 1), 8.42, dt)
    },
    state() {
      return { x: n(motion.x), vx: n(motion.vx), aimX: n(motion.aim), bank: n(motion.bank), range: extent }
    },
  }
  return motion
}
