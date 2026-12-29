import * as T from 'three'
import { yieldToBrowser } from '../scheduling'

// Project each solid triangle onto a 25 cm grid. The flight corridor is narrow,
// so this keeps a precise ground probe without raycasting across the whole coast.
const samples = 4
const width = 40 * samples
const length = 1200 * samples
const first = -20

export function relief() {
  const peaks = new Float32Array(width * length).fill(-100)
  const point = new T.Vector3()
  const matrix = new T.Matrix4()
  const limits = new T.Box3()
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3()

  function rasterize() {
    const x0 = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x)))
    const x1 = Math.min(width - 1, Math.floor(Math.max(a.x, b.x, c.x)))
    if (x1 < x0) return
    const z0 = Math.max(0, Math.ceil(Math.min(a.z, b.z, c.z)))
    const z1 = Math.min(length - 1, Math.floor(Math.max(a.z, b.z, c.z)))
    if (z1 < z0) return
    const bx = b.x - a.x,
      bz = b.z - a.z,
      cx = c.x - a.x,
      cz = c.z - a.z
    const det = bx * cz - cx * bz
    if (Math.abs(det) < 1e-8) return
    for (let z = z0; z <= z1; z++)
      for (let x = x0; x <= x1; x++) {
        const u = ((x - a.x) * cz - (z - a.z) * cx) / det
        const v = ((z - a.z) * bx - (x - a.x) * bz) / det
        if (u >= 0 && v >= 0 && u + v <= 1) {
          const i = z * width + x
          peaks[i] = Math.max(peaks[i], a.y + u * (b.y - a.y) + v * (c.y - a.y))
        }
      }
  }

  function record(geometry: T.BufferGeometry, world: T.Matrix4) {
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    limits.copy(geometry.boundingBox!).applyMatrix4(world)
    if (limits.min.x > 20 || limits.max.x < -20 || limits.max.z < -1176 || limits.min.z > 16) return
    const verts = geometry.getAttribute('position'),
      index = geometry.index
    const positions = new Float32Array(3 * verts.count)
    for (let i = 0; i < verts.count; i++) {
      point.fromBufferAttribute(verts, i).applyMatrix4(world)
      positions[i * 3] = (point.x + 20) * samples
      positions[i * 3 + 1] = point.y
      positions[i * 3 + 2] = (-point.z - first) * samples
    }
    const indices = index?.array
    const end = indices?.length ?? verts.count
    for (let k = 0; k < end; k += 3) {
      a.fromArray(positions, 3 * (indices?.[k] ?? k))
      b.fromArray(positions, 3 * (indices?.[k + 1] ?? k + 1))
      c.fromArray(positions, 3 * (indices?.[k + 2] ?? k + 2))
      rasterize()
    }
  }

  async function bake(group: T.Object3D) {
    group.updateMatrixWorld(true)
    const rocks: T.Mesh[] = []
    group.traverse((node) => {
      if (node instanceof T.Mesh && node.layers.isEnabled(3)) rocks.push(node)
    })
    let deadline = performance.now() + 8
    for (const node of rocks) {
      const count = node instanceof T.InstancedMesh ? node.count : 1
      for (let k = 0; k < count; k++) {
        if (performance.now() >= deadline) {
          await yieldToBrowser()
          deadline = performance.now() + 8
        }
        if (node instanceof T.InstancedMesh) {
          node.getMatrixAt(k, matrix)
          record(node.geometry, matrix.premultiply(node.matrixWorld))
        } else record(node.geometry, node.matrixWorld)
      }
    }
  }

  function sample(x: number, d: number) {
    const u = Math.round((x + 20) * samples)
    const v = Math.round((d - first) * samples)
    if (u < 1 || u >= width - 1 || v < 1 || v >= length - 1) return -100
    const i = v * width + u
    return Math.max(peaks[i], peaks[i - 1], peaks[i + 1], peaks[i + width], peaks[i - width])
  }
  return { bake, sample }
}
