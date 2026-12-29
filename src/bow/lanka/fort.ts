import * as T from 'three'
import { random, tau, vec } from '../art'
import { seaLevel } from '../physics'
import { Batch, patch, rod, turn } from '../shape'
import type { FortSurfaces } from '../surfaces'
import { hangings, pennants, type Standard } from './standards'
import { masonry } from './stone'

type Seat = [x: number, base: number, z: number, width: number, height: number, yaw: number]
type Roof = 'great' | 'hall' | 'tower' | 'dome'
const umber = 0x866044,
  shade = 0x362626,
  sand = 0xc39b72,
  copper = 0xaa6534,
  gilded = 0xedbc79,
  ochre = 0xb08357

// The harbour wall steps back at the lower launch bays. Every roof rests on a terrace.
export function fortress(scene: T.Scene, s: FortSurfaces) {
  const rnd = random(9342),
    work = new Batch()
  const roofs: Record<Roof, Seat[]> = { great: [], hall: [], tower: [], dome: [] }
  const flags: Standard[] = []
  const fire = new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color(2.16, 1.48, 0.87) })
  const { gold, basalt, wood } = s
  const stone = masonry(s.stone, s),
    frieze = masonry(s.frieze, s)
  const palette = { stone, frieze, gold }

  // Dimensions use the foot of each course and the centre of its plan.
  function block(material: T.Material, tone: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    const scale = material === frieze ? 2.78 : material === basalt ? 3.6 : 5.2
    work.add(
      material,
      new T.BoxGeometry(w, h, d).translate(x, y + h * 0.5, z),
      tone,
      Math.max(0.72, w / scale),
      Math.max(0.64, h / scale),
    )
  }
  function lathe(
    material: T.Material,
    tone: number,
    x: number,
    y: number,
    z: number,
    profile: number[][],
    segments = 12,
  ) {
    work.add(material, turn(profile, segments).translate(x, y, z), tone, 3)
  }

  // The rim projects over the stone arch. A second recessed ring carries the carved leaf tips.
  function arch(x: number, y: number, z: number, r: number, rise: number, band: number) {
    const arc = (a: number, radius: number) => new T.Vector2(x + Math.cos(a) * radius, y + Math.sin(a) * radius * rise)
    for (const [inner, outer, depth, pieces] of [
      [r, r + band, 0.44, 13],
      [r - 0.052, r + 0.027, 0.47, 1],
    ]) {
      for (let j = 0; j < pieces; j++) {
        const shape = new T.Shape()
        const point = (u: number, rad: number) => arc(((j + u) * Math.PI) / pieces, rad)
        const m = pieces === 1 ? 24 : 2
        shape.moveTo(...point(0.002, inner).toArray())
        for (let k = 0; k <= m; k++) shape.lineTo(...point(0.002 + (0.996 * k) / m, outer).toArray())
        for (let k = m; k >= 0; k--) shape.lineTo(...point(0.002 + (0.996 * k) / m, inner).toArray())
        const face = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false })
        work.add(
          pieces === 1 ? gold : stone,
          face.translate(0, 0, z),
          pieces === 1 ? gilded : j % 3 ? 0xbb936a : 0x907258,
          0.21,
          0.21,
        )
      }
    }
    for (let i = 0; i < 13; i++) {
      const angle = ((i + 0.5) * Math.PI) / 13
      const radial = arc(angle, r + band * 0.63)
      work.add(
        gold,
        new T.ConeGeometry(0.087, 0.29, 6).rotateZ(angle - Math.PI * 0.5).translate(radial.x, radial.y, z + 0.474),
        gilded,
      )
    }
    block(gold, copper, x, y + (r + band) * rise - 0.42, z + 0.394, 0.381, 0.54, 0.26)
  }

  function column(x: number, y: number, z: number, height: number, r: number) {
    const surface = turn(
      [
        [0, 1.34],
        [0.098, 1.25],
        [0.14, 0.83],
        [0.78, 0.67],
        [0.82, 0.85],
        [0.88, 0.91],
        [0.935, 1.3],
        [1, 1.4],
      ],
      8,
    )
    work.add(stone, surface.scale(r, height, r).translate(x, y, z), sand, 1, 1)
    lathe(
      gold,
      copper,
      x,
      y + 0.795 * height,
      z,
      [
        [0, r],
        [0.067, r],
        [0.079, r * 0.8],
      ],
      8,
    )
    lathe(
      frieze,
      ochre,
      x,
      y + 0.19 * height,
      z,
      [
        [0, r * 0.87],
        [0.28, r * 0.87],
      ],
      8,
    )
  }

  function eaves(x: number, y: number, z: number, width: number) {
    const bays = Math.round(width / 0.66)
    for (let i = 0; i < bays; i++) {
      const u = x + ((i + 0.5) / bays - 0.5) * width
      block(stone, i % 3 ? umber : sand, u, y - 0.23, z - 0.084, 0.23, 0.32, 0.53)
      block(frieze, sand, u, y - 0.055, z + 0.13, 0.327, 0.182, 0.298)
    }
    block(stone, shade, x, y + 0.106, z - 0.22, width + 0.34, 0.164, 1.1)
    block(gold, copper, x, y + 0.27, z - 0.226, width + 0.48, 0.087, 1.23)
    work.add(
      stone,
      new T.BoxGeometry(width + 0.19, 0.16, 0.85).rotateX(0.324).translate(x, y + 0.478, z - 0.084),
      ochre,
      width / 5,
    )
  }

  function breastwork(x: number, y: number, z: number, w: number) {
    const spans = Math.round(w / 0.48)
    block(stone, umber, x, y, z, w, 0.23, 0.34)
    block(gold, copper, x, y + 0.66, z, w + 0.13, 0.07, 0.29)
    for (let j = 0; j <= spans; j++) {
      const c = x - w * 0.5 + (j * w) / spans
      lathe(
        stone,
        ochre,
        c,
        y,
        z,
        [
          [0.21, 0.102],
          [0.282, 0.135],
          [0.544, 0.074],
          [0.681, 0.134],
        ],
        6,
      )
    }
  }

  function stair(x: number, start: number, end: number, y: number, top: number, width: number, n: number) {
    const step = (start - end) / n
    for (let i = 0; i < n; i++) {
      const level = y + ((top - y) * (i + 1)) / n
      block(
        stone,
        i % 4 === 1 ? 0x84695c : 0x9c7b62,
        x,
        seaLevel - 0.93,
        start - (i + 0.5) * step,
        width,
        level - seaLevel + 0.93,
        step + 0.009,
      )
      if (i % 3 === 1)
        for (const side of [-1, 1]) {
          block(
            frieze,
            umber,
            x + side * (width * 0.5 - 0.18),
            level - 0.91,
            start - (i + 0.5) * step,
            0.54,
            1.07,
            step * 3,
          )
        }
    }
  }

  // Iron-bound timber doors below the upper gatehouse. The paired fire bowls stand on the outer landing.
  function gate() {
    stair(0, -79.7, -83.4, -5.17, -2.35, 6.18, 16)
    block(basalt, 0xaaa597, 0, -6.2, -88.76, 9.45, 3.43, 11.2)
    block(stone, 0x91725c, 0, -2.8, -88.76, 9.65, 0.45, 11.2)
    block(wood, 0x24100b, 0, -2.35, -92.16, 5.6, 7.48, 0.42)
    for (const side of [-1, 1]) {
      const x = 3.19 * side
      lathe(
        gold,
        0x8e492b,
        x,
        -2.37,
        -83.96,
        [
          [0, 0.6],
          [0.18, 0.51],
          [0.31, 0.31],
          [1.14, 0.18],
          [1.3, 0.34],
          [1.6, 0.73],
          [1.78, 0.78],
        ],
        16,
      )
      lathe(
        fire,
        0xfd7218,
        x,
        -0.61,
        -83.96,
        [
          [0, 0.67],
          [0.061, 0.64],
          [0.09, 0.01],
        ],
        16,
      )
      block(stone, umber, side * 4.96, -2.4, -94.1, 5.28, 9.85, 5.2)
      for (const offset of [2.78, 4.15, 6.64]) column(side * offset, -2.36, -91.24, 7.63, 0.45)
      block(frieze, sand, side * 2.32, -2.31, -91.59, 0.37, 4.78, 0.46)
      for (let i = 0; i < 8; i++) block(wood, 0x462c21, side * (0.14 + i * 0.267), -2.33, -91.91, 0.246, 4.9, 0.2)
      for (const j of [0, 1, 2, 3, 4, 5]) {
        block(gold, 0x825132, side * 1.08, j * 0.86 - 2.08, -91.73, 2.08, 0.136, 0.13)
        for (let i = 0; i < 5; i++) {
          work.add(
            gold,
            new T.CylinderGeometry(0.051, 0.062, 0.083, 7)
              .rotateX(Math.PI / 2)
              .translate(side * (0.19 + i * 0.43), j * 0.86 - 2.01, -91.627),
            gilded,
          )
        }
      }
      block(gold, copper, side * 0.075, -2.3, -91.61, 0.106, 4.95, 0.15)
      block(gold, copper, side * 2.047, -2.3, -91.61, 0.12, 4.95, 0.15)
    }
    arch(0, 2.38, -91.85, 2.136, 1.017, 0.44)
    work.add(fire, new T.CircleGeometry(1.94, 22, 0, Math.PI).translate(0, 2.43, -91.824), 0x653714)
    for (let i = 0; i <= 12; i++) {
      const a = (i * Math.PI) / 12
      work.add(
        gold,
        rod(vec(0, 2.43, -91.71), vec(2.06 * Math.cos(a), 2.43 + 2.06 * Math.sin(a), -91.71), 0.043, 0.058, 6),
        copper,
      )
    }
    for (const [r, t] of [
      [0.68, 0.092],
      [0.96, 0.043],
      [1.11, 0.032],
    ]) {
      work.add(gold, new T.TorusGeometry(r, t, 6, 38).translate(0, -0.02, -91.48), gilded)
    }
    for (let i = 0; i < 12; i++) {
      const a = (i * tau) / 12
      work.add(
        gold,
        new T.ConeGeometry(0.159, 0.55, 6).translate(0, 0.39, 0).rotateZ(a).translate(0, 0, -91.45),
        0xe19e51,
      )
    }
    block(frieze, ochre, 0, 5.05, -94.06, 15.47, 1.04, 6.7)
    block(stone, shade, 0, 6.09, -94.06, 15.75, 0.29, 7.4)
    block(gold, copper, 0, 6.38, -94.06, 15.86, 0.093, 7.58)
    block(stone, sand, 0, 6.47, -94.06, 14.9, 0.36, 7.17)
    eaves(0, 5.62, -90.26, 15.29)
    for (const side of [-1, 1]) {
      flags.push([side * 6.71, 6.76, -91.22, 1.06])
      breastwork(side * 4.94, 6.78, -90.73, 4.25)
    }
  }

  // Dark splash zone, battered pilasters and a projecting cap above the tidal masonry.
  function rampart(x: number, front: number, w: number, top: number, back = -106) {
    const floor = -5.98,
      depth = front - back,
      z = front - depth * 0.5
    block(basalt, 0xa3998a, x, floor, z, w, 2.24, depth)
    block(stone, 0x756052, x, -3.86, z - 0.12, w, top + 3.58, depth)
    block(basalt, 0xaeb5be, x, -3.98, z + 0.012, w + 0.035, 0.49, depth + 0.184)
    block(frieze, ochre, x, top - 0.65, front - 0.19, w, 0.48, 0.87)
    block(stone, sand, x, top - 0.19, z, w + 0.1, 0.19, depth + 0.47)
    block(gold, copper, x, top - 0.27, front + 0.229, w, 0.074, 0.09)
    const bays = Math.max(2, Math.round(w / 2.66))
    for (let i = 0; i <= bays; i++) {
      const c = x + w * (i / bays - 0.5)
      const depth = 0.76 + 0.26 * rnd()
      const pier = new T.BoxGeometry(0.715, top + 4, depth)
      const p = pier.getAttribute('position')
      for (let k = 0; k < p.count; k++)
        if (p.getY(k) < 0) {
          p.setX(k, p.getX(k) * 1.41)
          p.setZ(k, p.getZ(k) + 0.416)
        }
      pier.computeVertexNormals()
      work.add(stone, pier.translate(c, top * 0.5 - 2.17, front), i % 2 ? umber : 0x9f7253, 0.56, 1.23)
      block(frieze, sand, c, top - 0.46, front, 0.81, 0.29, depth + 0.15)
      block(gold, copper, c, top - 0.641, front + 0.18, 0.76, 0.09, depth)
      block(basalt, 0x836957, c, -5.39, front, 0.91, 1.73, depth + 0.38)
      if (i === bays || top < 0) continue
      const u = c + (0.5 * w) / bays
      block(wood, 0x382422, u, -2.54, front - 0.08, 0.52, 1.59, 0.16)
      block(fire, rnd() < 0.58 ? 0xdc892e : 0x382012, u, -2.32, front + 0.012, 0.176, 1.13, 0.062)
      for (const h of [-2.63, -1.04]) block(stone, 0xad8966, u, h, front + 0.124, 0.76, 0.17, 0.33)
      if (top > 1.6) {
        const plate = turn(
          [
            [0, 0.455],
            [0.08, 0.422],
            [0.162, 0.16],
            [0.22, 0.01],
          ],
          14,
        )
        work.add(gold, plate.rotateX(Math.PI / 2).translate(u, 0.415, front + 0.05), copper)
        work.add(gold, new T.TorusGeometry(0.401, 0.046, 5, 14).translate(u, 0.415, front + 0.137), gilded)
      }
    }
  }

  function landing(side: number) {
    // The two low first salvos leave the lower galleries. Keep both throats and the sky ahead clear.
    const x = 13 * side
    rampart(side * 6.52, -85.64, 6.39, 1.014)
    rampart(x, -86.61, 6.6, -2.08)
    stair(x, -83.48, -86.51, -5.19, -2.08, 4.78, 17)
    lathe(
      gold,
      copper,
      x,
      -2.09,
      -89.078,
      [
        [0, 1.34],
        [0.12, 1.34],
        [0.21, 1.22],
        [0.27, 1.12],
        [0.27, 1.02],
        [0.192, 0.81],
      ],
      24,
    )
    lathe(
      fire,
      0x9f3e0b,
      x,
      -1.88,
      -89.078,
      [
        [0, 1.11],
        [0.055, 1.03],
        [0.055, 0],
      ],
      24,
    )
    block(wood, 0x24140d, x, -2.07, -93.93, 6.82, 7.18, 0.47)
    const firebox = patch(21, 16, (u, v) =>
      vec(x + 4.74 * (u - 0.5), -1.99 + 4.11 * v, -93.58 - 0.105 * Math.sin(Math.PI * u)),
    )
    const intensity = work.add(fire, firebox).getAttribute('color'),
      uv = firebox.getAttribute('uv')
    for (let j = 0; j < uv.count; j++) {
      const u = uv.getX(j) - 0.5,
        v = uv.getY(j),
        k = Math.exp(-12 * u * u - 4 * v) * (0.59 + 0.65 * rnd())
      intensity.setXYZ(j, 0.012 + 0.764 * k, 0.004 + 0.185 * k, 0.002 + 0.027 * k)
    }
    arch(x, 1.8, -92.38, 2.39, 0.975, 0.55)
    for (const sign of [-1, 1]) {
      column(x + sign * 2.68, -2.08, -92.23, 4.02, 0.46)
      block(stone, umber, x + sign * 3.14, -2.11, -94.71, 1.16, 7.63, 4.84)
    }
    for (let k = -5; k <= 5; k++) {
      const h = 3.68 + 2.46 * Math.sqrt(1 - (k / 5.5) ** 2)
      block(gold, 0x573b29, x + k * 0.421, -2.06, -92.64, 0.108, h, 0.157)
    }
    for (const y of [-1.14, 0.96, 2.24]) block(gold, copper, x, y, -92.47, 4.65, 0.095, 0.11)
    block(frieze, sand, x, 4.86, -95.04, 7.23, 0.67, 6.48)
    block(gold, copper, x, 5.53, -95.04, 7.61, 0.12, 6.78)
    eaves(x, 4.81, -91.62, 7.18)
    block(stone, 0x8f6950, x, -2.15, -98.86, 7.46, 7.79, 9.54)
    rampart(side * 20.24, -88.64, 7.97, 1.01)
    for (const offset of [17.36, 21.03]) {
      lathe(
        gold,
        copper,
        side * offset,
        1.004,
        -90.26,
        [
          [0, 1.11],
          [0.16, 1.14],
          [0.2, 0.87],
          [0.2, 0.1],
        ],
        12,
      )
    }
    for (const [offset, z, width, top] of [
      [29, -90.25, 9.74, 2.67],
      [38, -93.71, 8.96, 1.86],
      [46, -97.86, 7.25, 0.53],
    ]) {
      rampart(side * offset, z, width, top, -114)
      for (let i = 0; i < Math.floor(width / 1.38); i++) {
        const px = side * (offset - width * 0.5 + 0.76 + 1.38 * i)
        block(stone, sand, px, top, z - 0.46, 0.82, 0.83, 0.94)
        block(stone, shade, px, top + 0.83, z - 0.46, 0.94, 0.135, 1.13)
      }
    }
    for (const offset of [26.74, 34.39]) {
      const front = offset < 30 ? -89.59 : -92.51
      const top = offset < 30 ? 2.94 : 4.15
      lathe(
        stone,
        umber,
        side * offset,
        0,
        front,
        [
          [-5.82, 2.47],
          [-3.54, 2.07],
          [top - 0.68, 1.98],
          [top - 0.56, 2.31],
          [top, 2.31],
          [top, 0.08],
        ],
        12,
      )
      lathe(
        frieze,
        sand,
        side * offset,
        0,
        front,
        [
          [top - 0.51, 2.34],
          [top - 0.098, 2.34],
        ],
        12,
      )
      for (let j = 0; j < 12; j++) {
        const a = (j * tau) / 12
        const merlon = new T.BoxGeometry(0.75, 0.8, 0.64)
          .rotateY(a)
          .translate(side * offset + 1.91 * Math.sin(a), top + 0.4, front + 1.91 * Math.cos(a))
        work.add(stone, merlon, ochre)
      }
      flags.push([side * offset, top - 0.1, front, 1.17])
    }
  }

  // An open pillared gallery casts an actual shadow on the recessed openings.
  function gallery(x: number, front: number, w: number, y: number, h: number, back: number) {
    const bays = Math.max(3, Math.round(w / 2.01))
    const z = (front + back) * 0.5
    block(stone, 0x423231, x, y - 0.06, z - 0.83, w, h + 0.23, front - back - 1.21)
    for (let i = 0; i <= bays; i++) {
      const u = x + w * (i / bays - 0.5)
      column(u, y, front, h - 0.34, 0.184 + 0.036 * rnd())
      if (i === bays) continue
      const at = u + (0.5 * w) / bays
      const lit = rnd()
      block(wood, 0x2d1710, at, y + 0.11, front - 1.39, 1.37, h * 0.78, 0.27)
      if (lit > 0.25) {
        block(fire, lit > 0.67 ? 0xe99442 : 0x80451b, at, y + 0.32, front - 1.21, 1.04, h * 0.42, 0.11)
        block(wood, 0x37201b, at, y + 0.28, front - 1.12, 0.103, h * 0.55, 0.07)
        block(wood, 0x37201b, at, y + 0.79, front - 1.12, 1.06, 0.094, 0.098)
      }
      block(stone, umber, u, y + h - 0.73, front + 0.13, 0.38, 0.48, 0.48)
    }
    block(stone, shade, x, y + h - 0.43, z, w + 0.91, 0.166, front - back + 1.06)
    block(frieze, sand, x, y + h - 0.286, z, w + 0.61, 0.33, front - back + 0.77)
    block(gold, copper, x, y + h + 0.053, front + 0.43, w + 0.72, 0.086, 0.21)
    block(stone, ochre, x, y + h + 0.121, z, w + 0.99, 0.13, front - back + 1.02)
    eaves(x, y + h - 0.52, front + 0.49, w + 0.62)
    breastwork(x, y, front + 0.19, w)
  }

  function upperCity() {
    block(stone, shade, 0, -5.71, -118, 106, 7.29, 35.7)
    block(stone, umber, 0, -2.68, -111, 49, 8.46, 23.4)
    block(stone, ochre, 0, 5.62, -113, 34, 2.58, 18.3)
    block(stone, shade, 0, 8.17, -115, 21, 2.37, 15.35)
    block(frieze, sand, 0, 9.61, -107.19, 21.38, 0.71, 0.47)
    gallery(0, -98.38, 14.13, 6.69, 3.61, -110.58)
    roofs.great.push([0, 10.4, -115, 5.84, 4.78, 0.18])
    flags.push([0, 38.61, -115, 1.82])
    roofs.hall.push([0, 6.81, -94.86, 2.21, 2.19, 0.04])
    for (const side of [-1, 1]) {
      const left = side < 0
      const y = left ? 7.5 : 7.1
      roofs.tower.push([side * 11.43, y, -111, 3.11, left ? 3.68 : 3.34, 0.194 * side])
      flags.push([side * 11.43, y + (left ? 3.68 : 3.34) * 4.93, -111, 1.37])
      roofs.dome.push([side * 13, 5.58, -95.44, 1.88, left ? 1.21 : 1.51, 0.074 * side])
      gallery(side * 8.85, -94.56, 3.18, 0.85, 4.46, -100.45)
      gallery(side * 20.17, -94.42, 7.21, 1.01, left ? 4.67 : 3.71, -104.65)
      const z = left ? -103.2 : -105.3
      block(stone, ochre, side * 27.5, 1.38, z, 10, 2.15, 11.45)
      gallery(side * 28, -95.91, 8.45, 2.54, 3.17, -100.1)
      roofs.tower.push([side * 26.87, 3.45, z, 2.69, left ? 2.99 : 2.32, 0.09])
      flags.push([side * 26.87, 3.45 + 4.94 * (left ? 2.99 : 2.32), z, 1.28])
      roofs.dome.push([side * 19.64, left ? 5.91 : 4.93, -98.52, 2.27, left ? 2.04 : 2.38, 0.18])
      for (const [x, depth, sx, sy] of left
        ? [
            [34, -107, 2.02, 2.22],
            [40.78, -117.6, 1.84, 3.22],
            [47, -111, 2.17, 1.69],
          ]
        : [
            [35.12, -110, 2.4, 2.71],
            [47, -114, 2.05, 1.78],
          ]) {
        roofs.hall.push([x * side, 1.56, depth, sx, sy, rnd() * 0.48])
      }
      roofs.hall.push([side * 7.87, 5.39, -106.83, 1.85, left ? 2.38 : 2.1, 0.19])
      roofs.dome.push([side * 38.4, 1.86, -98.78, 2.31, left ? 1.44 : 1.07, 0.18])
      const row = left ? 4 : 2
      block(stone, 0x645049, side * 56, -5.78, -135, 39, 7.36, 24)
      for (let j = 0; j < row; j++) {
        const x = side * (50 + j * 6.37)
        roofs.tower.push([x, 1.57, -127 - j * 3.68, 1.86 + rnd() * 0.43, 1.64 + rnd() * 1.74, 0.35 * rnd()])
      }
    }
  }

  // These four roof vents meet the bases of the moving smoke columns.
  function roofFires() {
    for (const [x, y, z, floor] of [
      [-37, 7.5, -111, 1.56],
      [-19, 6.6, -102, 5.75],
      [22, 8.83, -116, 5.75],
      [43, 7.5, -118, 1.56],
    ]) {
      block(stone, umber, x, floor, z, 3.43, y - floor - 0.58, 3.18)
      block(frieze, sand, x, y - 0.79, z, 3.58, 0.25, 3.39)
      lathe(
        basalt,
        0x8e6757,
        x,
        y,
        z,
        [
          [-0.56, 1.02],
          [-0.39, 0.83],
          [-0.15, 1.23],
          [0, 1.24],
          [0, 1.12],
          [-0.17, 1.01],
        ],
        16,
      )
      lathe(
        fire,
        0xdb5314,
        x,
        y,
        z,
        [
          [-0.18, 1.03],
          [-0.069, 1.11],
          [-0.069, 0],
        ],
        16,
      )
    }
  }
  gate()
  landing(-1)
  landing(1)
  upperCity()
  roofFires()
  const shore = work.build('Lanka · sea fort')
  for (const node of shore.children) node.layers.enable(4)
  scene.add(shore)
  quayStone(scene, s)
  const fly = pennants(scene, s, flags),
    billow = hangings(scene, s)
  return {
    roofs,
    fire,
    palette,
    update(time: number) {
      fly(time)
      billow(time)
    },
  }
}

function quayStone(scene: T.Scene, s: FortSurfaces) {
  const models: T.Mesh[] = []
  s.boulders.traverse((node) => {
    if (node instanceof T.Mesh) models.push(node)
  })
  const rng = random(5524)
  const point = new T.Object3D()
  const sites = [
    [5.13, -83.54],
    [8.78, -85.23],
    [16.84, -87.87],
    [20.28, -87.98],
    [24.26, -87.24],
    [29.18, -89.78],
    [33.02, -90.65],
    [39.43, -93.16],
  ]
  for (const [i, model] of [models[1], models[2]].entries()) {
    const rocks = new T.InstancedMesh(model.geometry, model.material, sites.length)
    rocks.name = 'Wave break'
    for (let k = 0; k < sites.length; k++) {
      const [x, z] = sites[k]
      const sign = (i + k) % 2 ? 1 : -1
      point.position.set(sign * (x + 0.76 * rng() - 0.4), seaLevel - 0.405 - 0.39 * rng(), z - 0.19 + rng())
      point.scale.set(1.76 + rng() * 1.36, 1.13 + rng() * 1.54, 1.62 + rng())
      point.rotation.set(0.13 * rng(), tau * rng(), 0.41 * (rng() - 0.5))
      point.updateMatrix()
      rocks.setMatrixAt(k, point.matrix)
    }
    rocks.castShadow = rocks.receiveShadow = true
    rocks.layers.enable(4)
    scene.add(rocks)
  }
}
