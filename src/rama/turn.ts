import { MathUtils, Vector3 } from 'three'
import { pitchOf, yawOf } from './stance'

// The eyes can follow a target before the shoulders finish turning. Each
// axis accelerates, coasts and brakes within its remaining angle.
function axis(maxSpeed: number, acceleration: number) {
  let value = 0,
    velocity = 0
  return (dt: number, target: number, start: boolean) => {
    if (start) {
      value = target
      velocity = 0
    }
    const error = target - value
    const speed = Math.min(maxSpeed, Math.sqrt(1.6 * acceleration * Math.abs(error)), Math.abs(error) * 30)
    const next = Math.sign(error) * speed
    velocity += MathUtils.clamp(next - velocity, -acceleration * dt, acceleration * dt)
    const step = velocity * dt
    if (step * error >= 0 && Math.abs(step) >= Math.abs(error)) {
      value = target
      velocity = 0
    } else value += step
    return value
  }
}

export function createTurn() {
  const turn = axis(5.8, 104)
  const raise = axis(4.9, 83)
  const forward = new Vector3()
  let initial = true
  return (dt: number, target: Vector3) => {
    const yaw = turn(dt, yawOf(target), initial)
    const pitch = raise(dt, pitchOf(target), initial)
    initial = false
    return forward.set(-Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), -Math.cos(pitch) * Math.cos(yaw))
  }
}
