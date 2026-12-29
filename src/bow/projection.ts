import type { BufferGeometry } from 'three'

// The packed triangles must use the same vertex order as the surface they represent.
export function surfaceKey(g: BufferGeometry) {
  const index = g.index!
  const point = g.getAttribute('position')
  let id = 0
  for (let k = 0; k < 16; k++) {
    const p = Math.floor(((point.count - 1) * k) / 15)
    id = Math.imul(31, id) + Math.round(point.getX(p) * 10000)
    id = Math.imul(31, id) + index.getX(Math.floor(((index.count - 1) * k) / 15))
  }
  return [point.count, index.count, id].join('/')
}
