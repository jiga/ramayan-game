import * as T from 'three'
import type { WaterField } from './hydro'
import type { Trace } from './physics'

export function surfaces(scene: T.Scene, water: WaterField, time: () => number): Trace {
  const solid: { mesh: T.Mesh; bounds: T.Box3 }[] = []
  scene.updateMatrixWorld(true)
  scene.traverse((node) => {
    if (node instanceof T.Mesh && node.castShadow) {
      solid.push({ mesh: node, bounds: new T.Box3().setFromObject(node) })
    }
  })
  const ray = new T.Raycaster()
  const segment = new T.Box3()
  return (from, to, dt) => {
    let fraction = Infinity
    let type: 'water' | 'stone' = 'water'
    if (Math.min(from.y, to.y) < -4.35) {
      const distance = (f: number) => {
        const p = from.clone().lerp(to, f)
        return p.y - water.height(p.x, p.z, time() + f * dt)
      }
      if (distance(1) <= 0) {
        let lo = 0,
          hi = 1
        for (let i = 0; i < 12; i++) {
          const mid = (lo + hi) * 0.5
          if (distance(mid) > 0) lo = mid
          else hi = mid
        }
        fraction = hi
      }
    }
    segment.makeEmpty().expandByPoint(from).expandByPoint(to)
    const delta = to.clone().sub(from)
    const length = delta.length()
    if (length > 0) {
      ray.set(from, delta.normalize())
      ray.far = length * Math.min(1, fraction)
      for (const { mesh, bounds } of solid) {
        if (!bounds.intersectsBox(segment)) continue
        const hit = ray.intersectObject(mesh, false)[0]
        if (hit && hit.distance < ray.far) {
          ray.far = hit.distance
          fraction = hit.distance / length
          type = 'stone'
        }
      }
    }
    if (Number.isFinite(fraction)) return { surface: type, fraction }
  }
}
