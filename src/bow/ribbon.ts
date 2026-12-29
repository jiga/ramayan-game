import * as T from 'three'
import { patch } from './shape'
import { vec } from './art'

// A pair of silk ties reacts to movement at the grip and to the wind from the right.
export function silk(scene: T.Scene, length: number, index: number) {
  const rows = 15,
    cols = 6
  const gap = length / rows
  const cloth = patch(cols, rows, () => vec())
  const position = cloth.getAttribute('position')
  const rgb = new Float32Array(position.count * 3)
  const material = new T.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.72,
    metalness: 0.12,
  })
  const mesh = new T.Mesh(cloth, material)
  mesh.frustumCulled = false
  mesh.castShadow = mesh.receiveShadow = true
  scene.add(mesh)
  const now = Array.from({ length: rows + 1 }, () => vec()),
    last = now.map((p) => p.clone())
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const gold = i === 1 || i === cols - 1 || j === rows - 1
      new T.Color(gold ? 0xf0ae52 : index ? 0xc3370b : 0xac1507).toArray(rgb, (j * (cols + 1) + i) * 3)
    }
  cloth.setAttribute('color', new T.BufferAttribute(rgb, 3))
  const v = vec(),
    cross = vec()
  let lastScale = 0
  return (anchor: T.Vector3, dt: number, t: number, scale: number) => {
    if (lastScale !== scale || now[0].distanceTo(anchor) > length * 0.8) {
      lastScale = scale
      for (let j = 0; j <= rows; j++) {
        now[j].copy(anchor).addScaledVector(vec(-0.49, -0.83, 0.09), j * gap * scale)
        last[j].copy(now[j])
      }
    }
    now[0].copy(anchor)
    if (dt > 0) {
      const wind = -2.3 - index * 1.36 - 1.36 * Math.sin(t * 3.1)
      for (let j = 1; j <= rows; j++) {
        const wave = Math.sin(t * 8 - j * 0.23 + index)
        v.subVectors(now[j], last[j]).multiplyScalar(Math.exp(-4 * dt))
        last[j].copy(now[j])
        now[j].add(v)
        now[j].addScaledVector(v.set(wind + 1.3 * wave, -5.5, 1.9 * wave), dt * dt * scale)
      }
      for (let k = 0; k < 6; k++)
        for (let i = 1; i <= rows; i++) {
          const d = v.subVectors(now[i], now[i - 1]).length()
          v.multiplyScalar((d - gap * scale) / Math.max(0.0001, d))
          now[i].addScaledVector(v, i === 1 ? -1 : -0.5)
          if (i > 1) now[i - 1].addScaledVector(v, 0.5)
        }
    }
    for (let j = 0; j <= rows; j++) {
      const f = j / rows,
        twist = 0.9 * Math.sin(f * 5 - t * 3 + index)
      v.subVectors(now[Math.min(rows, j + 1)], now[Math.max(0, j - 1)]).normalize()
      cross.set(-v.y, v.x, twist).normalize()
      const w = scale * (index ? 0.006 : 0.009) * (0.71 + 0.35 * Math.sin(f * 2.7))
      for (let i = 0; i <= cols; i++) {
        const u = (i / cols) * 2 - 1,
          p = now[j]
        const end = j === rows ? w * 0.55 * Math.abs(u) : 0
        position.setXYZ(
          j * (cols + 1) + i,
          p.x + w * u * cross.x,
          p.y + w * u * cross.y + end,
          p.z + w * (u * cross.z + 0.19 * u * u),
        )
      }
    }
    position.needsUpdate = true
    cloth.computeVertexNormals()
  }
}
