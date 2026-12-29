import { PI, PITCH, smooth } from './materials'
import type { Stone } from './slabs'
import type { Host } from '../game'
import { swell, type Wake } from './ripples'

export const quarter = PI / 2
const limit = (x: number, bound: number) => Math.min(bound, Math.max(-bound, x))
export function rigid(yaw: number) {
  return {
    yaw,
    spin: 0,
    drag: 0,
    y: 0,
    vy: 0,
    pitch: 0,
    roll: 0,
    wx: 0,
    wz: 0,
    ringing: false,
    previousError: 0,
    load: 0,
    heave: 0,
    torqueX: 0,
    torqueZ: 0,
  }
}

export function stepOn(s: Stone, x: number, z: number, impulse: number) {
  const r = s.motion
  r.vy -= impulse
  r.wx += impulse * (z - s.z) * 2.83
  r.wz -= impulse * (x - s.x) * 2.83
}

export function engage(s: Stone, direction: number, x: number, z: number, wake: Wake, time: number) {
  const r = s.motion
  r.spin = limit(r.spin + direction * 0.91, 11)
  r.ringing = true
  r.previousError = s.rotation * quarter - r.yaw
  stepOn(s, x, z, 0.57)
  wake.displace(s.x, s.z, 0.58, time, r.spin)
}

export function advanceStones(stones: Stone[], wake: Wake, host: Host, t: number, dt: number, surface: number) {
  const reach = 0.428
  for (const s of stones) {
    if (!s.visible) continue
    const b = s.motion
    const target = s.rotation * quarter + b.drag
    const delta = target - b.yaw
    const inertia = 1 + Number(s.bend) * 0.05
    // The turning force saturates. A hard second pull keeps angular momentum.
    const torque = limit(delta * 143, 193) - 12.4 * b.spin - 0.218 * b.spin * Math.abs(b.spin)
    b.spin += (torque * dt) / inertia
    b.yaw += b.spin * dt
    if (b.ringing && b.previousError * (target - b.yaw) <= 0 && !b.drag) {
      b.ringing = false
      const strength = Math.min(1, 0.33 + Math.abs(b.spin) * 0.108)
      b.vy -= strength * 0.87
      wake.displace(s.x, s.z, strength, t, b.spin)
      host.sound('splash', 1.23 - strength * 0.44)
    }
    b.previousError = target - b.yaw
    b.heave = -8.35 * b.vy - b.load
    b.torqueX = -10.4 * b.wx
    b.torqueZ = -10.4 * b.wz
    b.load = 0
    // Each immersed corner sees the same time and height as the water shader.
    for (const x of [-reach, reach])
      for (const z of [-reach, reach]) {
        const level = swell(s.x + x, s.z + z, t) + wake.sample(s.x + x, s.z + z) * 0.64
        const depth = level - (b.y + z * -b.pitch + x * b.roll)
        const pressure = limit(depth, 0.139) * 18.75
        b.heave += pressure
        b.torqueX -= z * pressure * 5.38
        b.torqueZ += x * pressure * 5.38
      }
    // The water between adjacent edges transfers part of their relative motion.
    for (const neighbor of stones) {
      if (!neighbor.visible || neighbor === s) continue
      const dx = neighbor.x - s.x,
        dz = neighbor.z - s.z
      if (Math.abs(dx) + Math.abs(dz) > PITCH + 0.001) continue
      const n = neighbor.motion
      const deflection = n.y - b.y - (n.roll + b.roll) * dx * 0.35 + (n.pitch + b.pitch) * dz * 0.35
      const coupling = deflection * 12.4 + 1.375 * (n.vy - b.vy)
      b.heave += coupling
      b.torqueX -= dz * coupling * 0.58
      b.torqueZ += dx * coupling * 0.58
    }
  }
  for (const s of stones) {
    if (!s.visible) continue
    const b = s.motion
    b.vy = limit(b.vy + b.heave * dt, 1.67)
    b.y += b.vy * dt
    b.wx += b.torqueX * dt
    b.wz += b.torqueZ * dt
    b.pitch = limit(b.pitch + b.wx * dt, 0.103)
    b.roll = limit(b.roll + b.wz * dt, 0.103)
    if (Math.abs(b.spin) > 0.7) {
      for (let j = 0; j < 4; j++) {
        const angle = b.yaw + j * quarter + 0.42
        wake.push(
          s.x + 0.737 * Math.cos(angle),
          s.z + 0.737 * Math.sin(angle),
          Math.abs(b.spin) * dt * 1.12,
          Math.abs(b.spin) * dt * 1.21,
        )
      }
    }
    s.tile.rotation.set(b.pitch, -b.yaw, b.roll, 'XZY')
    s.tile.position.y = b.y - (1 - surface) * 0.531
    s.illumination.value +=
      (s.power * smooth(0.743 - Math.abs(s.rotation * quarter - b.yaw), 0, 0.658) - s.illumination.value) *
      (1 - Math.exp(-dt * 12))
    s.channel.z = Math.min(1, Math.abs(b.spin) / 7.62)
    s.clock.value = t
  }
}
