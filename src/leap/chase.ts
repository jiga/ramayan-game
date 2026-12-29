import * as T from 'three'
import { finishLine, type Flight } from './flight'

const ease = T.MathUtils.smoothstep
const damp = T.MathUtils.damp
const clamp = T.MathUtils.clamp

/** A suspended chase camera follows the pilot's momentum, not the pointer. */
export function chase(camera: T.PerspectiveCamera, pilot: Flight) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const eye = new T.Vector3()
  const focus = new T.Vector3()
  const direction = new T.Vector3()
  const ray = new T.Vector3()
  let cx = 0,
    cy = pilot.y,
    roll = 0,
    speed = 0,
    shake = 0,
    lens = 0
  function update(dt: number) {
    const { x, y, vx, vy, distance: d, clock: t, elapsed, boost, impact, bank } = pilot
    const narrow = clamp(1 - camera.aspect, 0, 0.7)
    const takeoff = ease(elapsed, 0, 1.43)
    const angle = reduced ? 0 : (1 - takeoff) * (1 - narrow * 1.44)
    const finish = ease(d, finishLine - 122, finishLine)
    const drift = reduced ? 0 : 1
    // Lag varies with the frame time, and remains bounded during sudden course changes.
    cx = damp(cx, x, 9.2, dt)
    cy = damp(cy, y, 8.35, dt)
    speed = damp(speed, pilot.speed, 4.6, dt)
    lens = damp(lens, boost, 6, dt)
    roll = damp(roll, bank, 5.8, dt)
    shake = damp(shake, impact, 21, dt)
    const lagX = clamp(cx - x, -1.38, 1.38) * (1 - 0.86 * narrow)
    const lagY = clamp(cy - y, -0.96, 1.29)
    const bob = 0.038 * Math.sin(1.7 * t) + 0.02 * Math.cos(t * 2.2)
    const arm = 6.55 + narrow * 6.1 + 0.025 * speed - angle * 1.49 + finish * 0.54
    const strafing = lagX * 0.82 + Math.sin(t * 0.53) * angle * 0.21
    eye.set(
      x + strafing - 2.95 * angle,
      y + 2.16 + lagY * 0.64 + bob + narrow * 1.98 - angle * 0.58 - 0.68 * finish,
      -d + arm,
    )
    // Raise the boom over a crest before it can obscure the player.
    const ridge = Math.max(
      pilot.ground(eye.x, d - arm, pilot.rise),
      pilot.ground((eye.x + x) * 0.5, d - arm * 0.5, pilot.rise),
    )
    eye.y = Math.max(eye.y, Math.min(y + 4.9, ridge + 0.95))
    if (ridge > eye.y - 1) eye.z -= Math.min(arm - 3, ridge - eye.y + 1.5)
    const shock = (0.07 * shake + 0.012 * boost) * drift
    eye.x += shock * Math.sin(73 * t)
    eye.y += shock * Math.sin(61 * t)
    const lookahead = 12 - 8.4 * angle
    focus.set(x + vx * 0.081 + 0.25 * angle, y - 0.38 + vy * 0.102 - 0.24 * angle + 1.42 * finish, -d - lookahead)
    camera.position.copy(eye)
    camera.lookAt(focus)
    camera.rotateZ((-roll * 0.097 + shock * 0.13 * Math.cos(41 * t)) * drift)
    camera.fov = 53.5 + narrow * 25 + takeoff * 4 + drift * (4.1 * lens + Math.min(5.7, speed * 0.12)) - finish * 3.2
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }

  // Use the actual perspective ray, including the camera tilt and roll. A tap
  // chooses a point in space and never assigns a gate centre or pilot position.
  function aim(u: number, v: number) {
    const forward = pilot.gate?.d ?? pilot.distance + 44
    ray.set(2 * u - 1, 1 - 2 * v, 0.5).unproject(camera)
    direction.subVectors(ray, camera.position).normalize()
    const depth = Math.max(4, camera.position.z + forward)
    if (direction.z >= -0.02) return
    ray.copy(camera.position).addScaledVector(direction, depth / -direction.z)
    pilot.setTarget(ray.x, ray.y)
  }
  return { update, aim }
}
