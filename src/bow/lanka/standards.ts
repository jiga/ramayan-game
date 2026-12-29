import * as T from 'three'
import { vec } from '../art'
import { Batch, patch, rod, vertexNormals } from '../shape'
import type { FortSurfaces } from '../surfaces'

export type Standard = [x: number, foot: number, z: number, scale: number]

// Integrate one column at a time. The edge stays the same length as the cloth turns in the wind.
export function pennants(scene: T.Scene, s: FortSurfaces, sites: Standard[]) {
  const poles = new Batch(),
    flags = new Batch()
  const segments = 22,
    rows = 8
  for (const [i, [x, y, z, size]] of sites.entries()) {
    const tip = y + 2.88 * size
    poles.add(s.gold, rod(vec(x, y, z), vec(x, tip, z), 0.037 * size, 0.017 * size, 7), 0x96522b)
    poles.add(s.gold, rod(vec(x, tip, z), vec(x, tip + 0.237 * size, z), 0.074 * size, 0.001, 8), 0xf9c778)
    const cloth = flags.add(
      s.thread,
      patch(segments, rows, (u, v) => vec(x - 2.31 * u * size, tip - (0.112 + v * 0.83) * size, z)),
      i % 3 === 1 ? 0xaf2312 : 0xe14310,
    )
    const color = cloth.getAttribute('color')
    for (let j = 0; j < color.count; j++) {
      const k = j % (segments + 1)
      if (j <= segments || j >= (segments + 1) * rows || k === 0) color.setXYZ(j, 0.96, 0.37, 0.045)
      if (k === 3 || k === segments - 3) color.setXYZ(j, 0.435, 0.052, 0.017)
    }
  }
  const cloth = flags.build('Lanka silks', false).children[0] as T.Mesh
  cloth.name = 'Lanka silks'
  cloth.frustumCulled = false
  const p = cloth.geometry.getAttribute('position')
  const faces = cloth.geometry.index!.array
  scene.add(poles.build('Lanka standards'), cloth)
  return (t: number) => {
    let base = 0
    for (const [x, y, z, r] of sites) {
      let a = x,
        b = y + 2.77 * r,
        c = z
      const step = (2.31 * r) / segments
      const phase = 3.76 * t + 0.42 * x - 0.186 * z
      for (let k = 0; k <= segments; k++) {
        const u = k / segments
        const wave = phase - 8.34 * u
        const dy = 0.205 * Math.cos(wave) + 0.118 * Math.cos(phase * 1.43 - 15 * u) - 0.075
        const dz = 0.09 + 0.41 * Math.sin(wave) + 0.109 * Math.sin(1.57 * wave + 0.28 * x)
        if (k) {
          a -= Math.sqrt(1 - dy * dy - dz * dz) * step
          b += step * dy
          c += step * dz
        }
        for (let j = 0; j <= rows; j++) {
          const v = j / rows
          const width = 0.83 * r * (1 - 0.41 * u)
          const tail = r * Math.max(0, u - 0.72) * (1 - Math.abs(2 * v - 1))
          p.setXYZ(
            base + j * (segments + 1) + k,
            a + tail,
            b - width * v,
            c + 0.17 * r * u * v * Math.sin(wave + 1.67 * v),
          )
        }
      }
      base += (rows + 1) * (segments + 1)
    }
    p.needsUpdate = true
    vertexNormals(cloth.geometry, faces)
  }
}

// A copper sun on wine-red cloth. The narrow fork is cut into the trailing edge.
export function hangings(scene: T.Scene, s: FortSurfaces) {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 384
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#801416'
  ctx.fillRect(0, 0, 128, 384)
  ctx.strokeStyle = '#e8b652'
  ctx.lineWidth = 4
  ctx.strokeRect(7, 3, 114, 377)
  ctx.lineWidth = 1.8
  ctx.strokeRect(13, 11, 102, 360)
  ctx.translate(64, 127)
  for (let i = 0; i < 14; i++) {
    ctx.beginPath()
    ctx.moveTo(-3, 25)
    ctx.lineTo(0, 43)
    ctx.lineTo(3, 25)
    ctx.stroke()
    ctx.rotate(Math.PI / 7)
  }
  ctx.beginPath()
  ctx.arc(0, 0, 19, 0, Math.PI * 2)
  ctx.lineWidth = 5
  ctx.stroke()
  ctx.fillStyle = '#da8a30'
  ctx.beginPath()
  ctx.arc(0, 0, 10, 0, Math.PI * 2)
  ctx.fill()
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const silk = s.thread.clone()
  silk.map = map
  silk.roughness = 0.76
  const rails = new Batch(),
    fabric = new Batch()
  const sites = [
    [5.43, 5.22, -90.67, 1.17, 3.84],
    [17.09, 4.59, -93.29, 0.87, 3.08],
    [33.52, 3.59, -89.74, 0.98, 3.52],
  ]
  for (const side of [-1, 1])
    for (const [x, y, z, w, h] of sites) {
      rails.add(s.gold, rod(vec(side * x - w * 0.64, y, z), vec(side * x + w * 0.64, y, z), 0.055, 0.055, 7), 0xc99047)
      for (const edge of [-1, 1]) {
        const end = side * x + edge * w * 0.58
        rails.add(s.gold, rod(vec(end, y, z - 2.73), vec(end, y, z), 0.059, 0.059, 6), 0x915627)
      }
      fabric.add(
        silk,
        patch(10, 16, (u, v) => vec(side * x + (u - 0.5) * w, y - v * (h - 0.36 * Math.abs(u - 0.5) * 2), z + 0.016)),
      )
    }
  const cloth = fabric.build('Court hangings', false).children[0] as T.Mesh
  cloth.name = 'Court hangings'
  const pos = cloth.geometry.getAttribute('position')
  const faces = cloth.geometry.index!.array
  const origin = pos.array.slice(),
    uv = cloth.geometry.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i))
  scene.add(rails.build('Court brackets'), cloth)
  return (t: number) => {
    for (let i = 0; i < pos.count; i++) {
      const u = uv.getX(i),
        v = 1 - uv.getY(i),
        x = origin[i * 3]
      const phase = 3.4 * t + 0.092 * x - 4 * v
      const wave = Math.cos(phase + 0.83 * u)
      pos.setXYZ(
        i,
        x - v * v * (0.32 + 0.17 * wave),
        origin[3 * i + 1] + v * v * (0.032 + 0.041 * wave),
        origin[3 * i + 2] + v * (0.14 + 0.109 * Math.sin(phase) + 0.059 * Math.sin(11.1 * u + phase)),
      )
    }
    pos.needsUpdate = true
    vertexNormals(cloth.geometry, faces)
  }
}
