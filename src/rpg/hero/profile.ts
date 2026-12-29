import * as T from 'three'
import { vec as v, random } from '../../bow/art'
import type { Person } from '../foes/likeness'

const { lerp } = T.MathUtils

// Sample the actual forehead and jaw at millimetre intervals. Place each hair on the sculpt.
export function skinDepth(g: T.BufferGeometry) {
  const p = g.attributes.position
  const f = g.index!
  const cols = 161
  const depth = new Float32Array(cols * 183).fill(0.11)
  const read = (i: number, out: T.Vector3) => out.fromBufferAttribute(p, f.getX(i)).multiplyScalar(1000)
  const a = v(),
    b = v(),
    c = v()
  for (let i = 0; i < f.count; i += 3) {
    read(i, a)
    read(i + 1, b)
    read(i + 2, c)
    if (Math.min(a.y, b.y, c.y) > 70 || Math.min(a.z, b.z, c.z) > 74) continue
    const x0 = Math.max(-80, Math.ceil(Math.min(a.x, b.x, c.x)))
    const x1 = Math.min(80, Math.floor(Math.max(a.x, b.x, c.x)))
    const y0 = Math.max(-112, Math.ceil(Math.min(a.y, b.y, c.y)))
    const y1 = Math.min(70, Math.floor(Math.max(a.y, b.y, c.y)))
    b.sub(a)
    c.sub(a)
    const area = b.x * c.y - b.y * c.x
    if (Math.abs(area) < 1e-6) continue
    for (let j = y0; j <= y1; j++)
      for (let k = x0; k <= x1; k++) {
        const u = ((k - a.x) * c.y - (j - a.y) * c.x) / area
        const w = (b.x * (j - a.y) - b.y * (k - a.x)) / area
        if (u < 0 || w < 0 || u + w > 1) continue
        const id = 80 + k + (70 - j) * cols
        depth[id] = Math.min(depth[id], 0.001 * (a.z + u * b.z + w * c.z))
      }
  }
  return (x: number, y: number) => {
    const col = x * 1000 + 80,
      row = Math.min(181, Math.max(0, 70 - y * 1000))
    const i = Math.floor(col),
      j = Math.floor(row),
      at = i + j * cols
    return lerp(lerp(depth[at], depth[at + 1], col - i), lerp(depth[at + cols], depth[at + cols + 1], col - i), row - j)
  }
}

// Rise at the nose, arch above the iris and end outside the eye socket.
const contours: Record<Person | 'rama', readonly [number, number, number, number]> = {
  rama: [8.5, 17.8, 10.3, 0.62],
  hermitage: [10.7, 17.4, 10.5, 0.51],
  ayodhya: [11.6, 16.2, 11.7, 0.62],
  dandaka: [10.8, 16.4, 11.8, 0.68],
  lanka: [9.7, 16.8, 10.6, 0.55],
}

export function fitBrows(face: T.Mesh, brows: T.Mesh<T.BufferGeometry, T.MeshLambertMaterial>, role: Person | 'rama') {
  const skinAt = skinDepth(face.geometry)
  const g = brows.geometry
  const hair = g.attributes.position
  const colour = new T.BufferAttribute(new Float32Array(hair.count * 3), 3)
  const [inner, crest, end, peak] = contours[role]
  const rng = random(611)
  const tint = new T.Color()
  const grey = role === 'hermitage'
  const brow = new T.Color(grey ? 0xa39989 : 0x271b16)
  const lashes = new T.Color(0x281b17)
  const focus = g.morphAttributes.position![1].clone()
  g.morphAttributes.position![1] = focus
  const blink = g.morphAttributes.position![0]
  const n = hair.count
  for (let i = 0; i < n; i += 3) {
    let x = 0,
      y = 0
    for (let j = i; j < i + 3; j++) {
      x += hair.getX(j) / 3
      y += hair.getY(j) / 3
    }
    const u = (Math.abs(x) - 0.0112) / 0.046
    const lash = Math.abs(blink.getY(i)) > 0.0003 || y < 0.0026
    const span = T.MathUtils.clamp(u, 0, 1)
    const height =
      lerp(inner, end, span) +
      (crest - lerp(inner, end, peak)) * (1 - ((span - peak) / (span < peak ? peak : 1 - peak)) ** 2)
    const old = 0.0057 + 0.0045 * u + 0.0091 * Math.exp(-(((u - 0.692) / 0.251) ** 2)) - 0.0013 * (u - 0.5) ** 2
    const center = height * 0.001 + (y - old) * (grey ? 1.14 : 0.86) + 0.00037 * Math.sign(x) * (1 - span)
    const z = skinAt(x, center)
    const exposed = !lash && z < 0.044
    const radius = grey ? 0.63 : 0.61
    const tip = (i % 18) / 15
    tint.copy(exposed ? brow : lashes)
    if (exposed) {
      const variation = rng()
      tint.multiplyScalar((grey ? 0.46 : 0.61) + 0.96 * variation)
      if (!grey && role === 'lanka' && variation > 0.968) tint.setHex(0x605047)
    }
    const origZ = (hair.getZ(i) + hair.getZ(i + 1) + hair.getZ(i + 2)) / 3
    const base = exposed ? z - 0.00026 - 0.0007 * Math.sin(tip * Math.PI) : 0
    for (let j = i; j < i + 3; j++) {
      colour.setXYZ(j, tint.r, tint.g, tint.b)
      if (!exposed) continue
      const newY = center + radius * (hair.getY(j) - y)
      if (role === 'rama') focus.setY(j, focus.getY(j) + 0.65 * (hair.getY(j) - newY))
      hair.setXYZ(j, hair.getX(j), newY, base + (hair.getZ(j) - origZ) * radius)
    }
  }
  brows.material.color.setHex(0xffffff)
  brows.material.vertexColors = true
  g.setAttribute('color', colour)
  g.computeVertexNormals()
  return skinAt
}
