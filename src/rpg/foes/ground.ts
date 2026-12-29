import * as T from 'three'
import { vec } from '../../bow/art'
import type { Floor } from '../contract'

const up = vec(0, 1, 0)

// Sample the outer edge of each axial section, including the far corners of the two axe faces.
export function bladeFloor(root: T.Group, blade: T.Group, size: number, length: number, floor: Floor) {
  const points = new Map<number, T.Vector3>()
  for (const part of blade.children) {
    if (!(part instanceof T.Mesh)) continue
    const pos = part.geometry.getAttribute('position')
    for (let j = 0; j < pos.count; j++) {
      const x = pos.getX(j),
        y = pos.getY(j),
        z = pos.getZ(j)
      const sector = Math.round((Math.atan2(x, z) * 8) / Math.PI)
      const key = 32 * Math.round(y * 33) + sector
      const prev = points.get(key)
      if (!prev || x * x + z * z + 0.012 * y > prev.x ** 2 + prev.z ** 2 + 0.012 * prev.y) points.set(key, vec(x, y, z))
    }
  }
  const out = Array.from(points.values())
  const inverse = new T.Quaternion(),
    rotation = new T.Quaternion(),
    lowest = vec(),
    dir = vec()
  return (center: T.Vector3, axis: T.Vector3) => {
    inverse.setFromUnitVectors(up, axis).multiply(blade.quaternion)
    dir.copy(up).applyQuaternion(rotation.copy(inverse).invert())
    let low = Infinity
    for (const point of out) {
      const projection = dir.dot(point)
      if (projection < low) {
        low = projection
        lowest.copy(point)
      }
    }
    lowest.applyQuaternion(inverse).add(center).multiplyScalar(size).applyQuaternion(root.quaternion).add(root.position)
    const below = (floor(lowest.x, lowest.z) + 0.005 * size - lowest.y) / size
    if (below <= 0.00005 || axis.y > 0.982) return false
    const y = Math.min(0.993, axis.y + below / length)
    axis
      .setY(0)
      .setLength(Math.sqrt(1 - y * y))
      .setY(y)
    return true
  }
}
