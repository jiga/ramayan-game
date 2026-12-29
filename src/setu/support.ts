import * as T from 'three'
import { v } from './materials'

// A compact spatial index for the triangles below a planted foot.
const cache = new WeakMap<T.BufferGeometry, number[][]>()
const bins = 30
function bin(x: number) {
  return Math.max(0, Math.min(bins - 1, Math.floor(((x + 0.75) * bins) / 1.5)))
}

export function surfaceAt(g: T.BufferGeometry, x: number, z: number) {
  // Slabs store packed XYZ triples. Read one vertex offset for all three components.
  const pos = g.getAttribute('position').array,
    idx = g.getIndex()!.array
  let buckets = cache.get(g)
  if (!buckets) {
    buckets = Array.from({ length: bins * bins }, () => [])
    for (let i = 0; i < idx.length; i += 3) {
      const a = 3 * idx[i],
        b = 3 * idx[i + 1],
        c = 3 * idx[i + 2]
      const ax = pos[a],
        az = pos[a + 2],
        bx = pos[b],
        bz = pos[b + 2],
        cx = pos[c],
        cz = pos[c + 2]
      if ((bx - ax) * (cz - az) - (bz - az) * (cx - ax) > -1e-8) continue
      const x0 = bin(Math.min(ax, bx, cx)),
        x1 = bin(Math.max(ax, bx, cx))
      const z0 = bin(Math.min(az, bz, cz)),
        z1 = bin(Math.max(az, bz, cz))
      for (let u = x0; u <= x1; u++) for (let w = z0; w <= z1; w++) buckets[u + bins * w].push(i)
    }
    cache.set(g, buckets)
  }
  let y = -Infinity
  for (const i of buckets[bin(x) + bins * bin(z)]) {
    const a = 3 * idx[i],
      b = 3 * idx[i + 1],
      c = 3 * idx[i + 2]
    const ax = pos[a],
      az = pos[a + 2],
      bx = pos[b] - ax,
      bz = pos[b + 2] - az,
      cx = pos[c] - ax,
      cz = pos[c + 2] - az
    const inv = 1 / (bx * cz - bz * cx),
      dx = x - ax,
      dz = z - az
    const u = (dx * cz - dz * cx) * inv,
      w = (dz * bx - dx * bz) * inv
    if (u < -0.00003 || w < -0.00003 || u + w > 1.00003) continue
    y = Math.max(y, pos[a + 1] * (1 - u - w) + pos[b + 1] * u + pos[c + 1] * w)
  }
  return y
}

// Retain the bottom of each part of the actual sole, including heel and toes.
export function soleOf(actor: T.Object3D, foot: T.Bone, center: T.Vector3, scale: number) {
  const points: T.Vector3[] = []
  actor.updateMatrixWorld(true)
  actor.traverse((mesh) => {
    if (!(mesh instanceof T.SkinnedMesh) || mesh.material.name !== 'fur') return
    const joint = mesh.skeleton.bones.indexOf(foot)
    const ids = mesh.geometry.getAttribute('skinIndex'),
      weights = mesh.geometry.getAttribute('skinWeight')
    const inverse = foot.matrixWorld.clone().invert().multiply(mesh.matrixWorld)
    mesh.skeleton.update()
    for (let i = 0; i < ids.count; i++) {
      if (ids.getX(i) !== joint || weights.getX(i) < 0.999) continue
      const p = mesh
        .getVertexPosition(i, v(0, 0, 0))
        .applyMatrix4(inverse)
        .sub(center)
        .multiplyScalar(scale)
      if (p.y > 0.014 || Math.abs(p.x) > 0.06 || Math.abs(p.z) > 0.08) continue
      points.push(p)
    }
  })
  return points
}
