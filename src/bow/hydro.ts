import { Vector4 } from 'three'
import { seaLevel } from './physics'

// The surface shader and projectile sweeps use the same gravity waves.
export const waves = [
  [-0.91, 0.41, 0.51, 0.119],
  [0.32, 0.947, 0.85, 0.107],
  [0.08, 0.997, 1.53, 0.052],
  [-0.42, 0.907, 2.15, 0.014],
  [0.61, 0.79, 3.44, 0.008],
]
export const surges = waves.map(([x, z, k, h]) => 'surge(vec2(' + x + ',' + z + '),' + k + ',' + h + ');').join('\n')

export function waterField() {
  const rings = Array.from({ length: 8 }, () => new Vector4(0, 0, -100, 0))
  let next = 0
  return {
    rings,
    splash(x: number, z: number, t: number, scale: number) {
      rings[next++ % rings.length].set(x, z, t, scale)
    },
    height(x: number, z: number, t: number) {
      let y = seaLevel
      for (const [dx, dz, k, h] of waves) y += h * Math.sin(k * (x * dx + z * dz) - Math.sqrt(9.81 * k) * t)
      for (const r of rings) {
        const age = t - r.z
        if (age < 0 || age > 3) continue
        const front = Math.hypot(x - r.x, z - r.y) - 6.5 * age
        y += r.w * 0.22 * Math.cos(3.85 * front) * Math.exp(-0.86 * front * front - 1.18 * age)
      }
      return y
    },
  }
}
export type WaterField = ReturnType<typeof waterField>
