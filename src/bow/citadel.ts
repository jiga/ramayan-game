import * as T from 'three'
import { yieldToBrowser } from '../scheduling'
import { fortress } from './lanka/fort'
import { random, tau, vec } from './art'
import { Batch, jewel, patch, rod, turn } from './shape'
import { palaceSurfaces, type PalaceSurfaces, type FortSurfaces } from './surfaces'

type CitySurfaces = PalaceSurfaces & Pick<FortSurfaces, 'thread'>
const ochre = 0xc59870,
  shadow = 0x655145,
  basalt = 0x493d36
const gold = 0xf6c17c,
  copper = 0xad6439

// Stone cornices use an octagonal plan. Project each course beyond the one below.
function ring(y: number, h: number, r: number, top = r, sides = 8) {
  const scale = 1 / Math.cos(Math.PI / sides)
  return new T.CylinderGeometry(top * scale, r * scale, h, sides, 1, false, Math.PI / sides).translate(0, y + h / 2, 0)
}

function dome(work: Batch, s: PalaceSurfaces, x: number, y: number, z: number, r: number, fine: boolean) {
  const profile = [
    [0, 1],
    [0.08, 1.09],
    [0.15, 1.09],
    [0.22, 0.96],
    [0.45, 0.925],
    [0.62, 0.81],
    [0.8, 0.62],
    [0.92, 0.4],
    [1.01, 0.19],
    [1.06, 0.28],
    [1.13, 0.26],
    [1.18, 0.13],
    [1.3, 0.09],
    [1.45, 0],
  ]
  const roof = turn(profile, fine ? 36 : 12)
    .scale(r, r, r)
    .translate(x, y, z)
  work.add(s.gold, roof, fine ? gold : copper, 4, 1)
  if (!fine) return
  for (let i = 0; i < 16; i++) {
    const a = (i * tau) / 16
    const ribs = profile.slice(3, 9).map(([h, k]) => vec(x + Math.cos(a) * k * r, y + h * r, z + Math.sin(a) * k * r))
    work.wire(s.gold, 0xffe2ae, ribs, 0.022 * r, 10, 5)
  }
}

type TowerKind = 'great' | 'hall' | 'tower' | 'dome'
function lamps() {
  return new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color(5.6, 3.6, 1.7) })
}

export async function towerKit(surfaces?: PalaceSurfaces) {
  const materials = surfaces ?? (await palaceSurfaces()),
    light = lamps()
  return (kind: TowerKind) => pavilion(materials, light, kind)
}

function pavilion(s: PalaceSurfaces, fire: T.Material, kind: TowerKind) {
  const rnd = random(412)
  const w = new Batch()
  const great = kind === 'great'
  const sides = kind === 'dome' ? 12 : 8
  const add = (mat: T.Material, tint: number, y: number, h: number, r: number, top = r, repeat = 6) => {
    w.add(mat, ring(y, h, r, top, sides), tint, repeat, 1)
  }
  // Stone platform, carved parapet and a colonnade around the inner chamber.
  add(s.stone, shadow, 0, 0.18, 1.24, 1.19)
  add(s.frieze, ochre, 0.18, 0.53, 1.12, 1.12, 5)
  add(s.stone, shadow, 0.7, 0.1, 1.22, 1.25)
  add(s.gold, copper, 0.8, 0.037, 1.26)
  add(s.stone, basalt, 0.83, 0.83, 0.8)
  if (great) add(s.frieze, 0xb98045, 0.86, 0.79, 0.89, 0.89, 6)
  for (let i = 0; i < sides * 2; i++) {
    const a = (i * tau) / (2 * sides),
      x = Math.sin(a),
      z = Math.cos(a)
    const p = vec(x * 0.998, 0.8, z * 0.998)
    const pillar = turn(
      [
        [0, 0.096],
        [0.11, 0.096],
        [0.17, 0.068],
        [0.6, 0.058],
        [0.67, 0.083],
        [0.7, 0.088],
        [0.75, 0.12],
        [0.79, 0.13],
      ],
      great ? 8 : 5,
    )
    w.add(s.stone, pillar.translate(p.x, p.y, p.z), ochre)
    const window = ring(0.93, 0.45, 0.085, 0.082, 5).translate(x * 0.852, 0, z * 0.852)
    w.add(fire, window, rnd() > 0.38 ? 0xff972a : 0x482212)
  }
  add(s.stone, shadow, 1.55, 0.12, 1.04, 1.25)
  add(s.frieze, ochre, 1.67, 0.27, 1.14, 1.14, 9)
  add(s.gold, copper, 1.94, 0.048, 1.22, 1.2)
  if (kind === 'dome') {
    dome(w, s, 0, 1.98, 0, 1.03, true)
    return w.build(kind)
  }
  const levels = great ? 10 : kind === 'hall' ? 4 : 6
  const dh = great ? 0.296 : 0.314
  for (let j = 0; j < levels; j++) {
    const f = j / levels,
      y = 1.98 + j * dh,
      radius = 1.035 - 0.67 * f
    add(s.frieze, j % 2 === 0 ? 0xb88e62 : ochre, y, dh * 0.68, radius, radius - 0.028, 8)
    add(s.stone, shadow, y + dh * 0.66, dh * 0.09, radius, radius + 0.086)
    add(s.gold, j % 3 === 0 ? gold : copper, y + dh * 0.75, dh * 0.085, radius + 0.092, radius + 0.1)
    add(s.stone, ochre, y + dh * 0.83, dh * 0.18, radius + 0.105, radius - 0.064)
    const n = great ? 24 : 8
    for (let k = 0; k < n; k++) {
      const a = (k * tau) / n,
        x = Math.sin(a),
        z = Math.cos(a)
      const size = 0.041 + 0.043 * (1 - f)
      const offset = radius + (k % 3 === 0 ? 0.06 : 0.025)
      w.add(s.stone, ring(y, 0.18, size, size * 0.84, 5).translate(x * offset, 0, z * offset), ochre)
      if (great && k % 3 === 0) {
        const protrusion = offset + 0.06
        w.add(
          s.frieze,
          ring(y, 0.235, size * 1.27, size * 0.86, 6).translate(x * protrusion, 0, z * protrusion),
          0xf4cf98,
        )
        w.add(s.gold, ring(y + 0.22, 0.094, size * 1.28, 0.017, 8).translate(x * protrusion, 0, z * protrusion), gold)
      }
      if (great || j < 2)
        w.add(s.gold, jewel(vec(x * offset, y + 0.193, z * offset), size, size * 0.78, size, 6), copper)
    }
  }
  const top = 1.98 + levels * dh
  add(s.gold, copper, top, 0.11, 0.47, 0.49)
  dome(w, s, 0, top + 0.1, 0, 0.44, true)
  w.add(
    s.gold,
    turn(
      [
        [0, 0.12],
        [0.16, 0.078],
        [0.19, 0.105],
        [0.29, 0.068],
        [0.42, 0.01],
      ],
      12,
    ).translate(0, top + 0.67, 0),
    gold,
  )
  for (let i = 0; i < 8; i++) {
    const a = (tau * (i + 0.5)) / 8
    const x = 1.1 * Math.sin(a),
      z = 1.1 * Math.cos(a)
    dome(w, s, x, 1.98, z, 0.137, false)
  }
  return w.build(kind)
}

// The citadel uses a small set of high relief modules. Repeated roofs share both geometry and materials.
type Place = [number, number, number, number, number, number]
function copies(scene: T.Scene, module: T.Group, places: Place[]) {
  const anchor = new T.Object3D()
  for (const part of module.children) {
    if (!(part instanceof T.Mesh)) continue
    const group = new T.InstancedMesh(part.geometry, part.material, places.length)
    for (const [i, [x, y, z, sx, sy, rz]] of places.entries()) {
      anchor.position.set(x, y, z)
      anchor.rotation.y = rz
      anchor.scale.set(sx, sy, sx)
      anchor.updateMatrix()
      group.setMatrixAt(i, anchor.matrix)
    }
    group.castShadow = group.receiveShadow = true
    scene.add(group)
  }
}

function embankment(s: CitySurfaces, fire: T.Material) {
  const work = new Batch()
  const section = (
    mat: T.Material,
    tint: number,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    u = 1,
  ) => {
    work.add(mat, new T.BoxGeometry(sx, sy, sz).translate(x, y, z), tint, u, 1)
  }
  section(s.stone, shadow, 0, 0.24, 0, 6, 0.48, 2.42, 2)
  section(s.stone, ochre, 0, 1.42, 0, 6, 2.06, 1.89, 1.5)
  section(s.frieze, ochre, 0, 2.667, 0, 6, 0.54, 2.03, 3)
  section(s.stone, shadow, 0, 3.04, 0, 6, 0.27, 2.22, 2)
  section(s.gold, copper, 0, 3.21, 0, 6, 0.063, 2.31, 3)
  for (let j = 0; j < 6; j++) {
    const x = -2.5 + j
    section(s.stone, ochre, x, 3.46, 0.61, 0.61, 0.46, 0.94)
    section(s.stone, shadow, x, 3.67, 0.61, 0.67, 0.144, 1.11)
    section(s.stone, basalt, x, 1.77, 0.946, 0.205, 1.064, 0.055)
    section(fire, j % 3 === 0 ? 0x391c10 : 0xff8e32, x, 1.69, 0.99, 0.095, 0.81, 0.052)
  }
  for (const x of [-2.72, 2.72]) {
    section(s.frieze, 0xb28d68, x, 1.56, 1, 0.525, 2.78, 0.518)
    section(s.stone, ochre, x, 2.83, 1, 0.709, 0.31, 0.725)
  }
  return work.build('Rampart')
}

function gateway(scene: T.Scene, s: CitySurfaces, fire: T.Material) {
  const work = new Batch()
  const block = (
    mat: T.Material,
    tint: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    u = 1,
  ) => {
    work.add(mat, new T.BoxGeometry(w, h, d).translate(x, y, z), tint, u)
  }
  for (let i = 0; i < 14; i++) {
    const k = i / 13
    block(s.stone, 0x94826e, 0, -5 + i * 0.19, -80 - i * 0.42, 9 - k * 3, 0.28, 0.59, 3)
  }
  block(s.stone, shadow, 0, -3.97, -86.07, 10.62, 3.32, 2.94, 2)
  block(s.stone, basalt, 0, 0.05, -86.99, 10.04, 5.38, 1.74)
  block(s.frieze, ochre, 0, 2.86, -86.4, 10.37, 1.29, 2.52, 2)
  block(s.gold, copper, 0, 3.49, -86.38, 10.72, 0.14, 2.89)
  for (const side of [-1, 1]) {
    for (const j of [2.33, 4.22]) {
      const x = side * j
      const col = turn(
        [
          [-2.5, 0.69],
          [-2.13, 0.73],
          [-2, 0.6],
          [-1.74, 0.65],
          [-1.51, 0.48],
          [1.3, 0.43],
          [1.49, 0.65],
          [1.65, 0.51],
          [1.95, 0.77],
          [2.34, 0.81],
        ],
        12,
      )
      work.add(s.frieze, col.translate(x, 0, -85.14), ochre, 2, 1)
      for (const y of [-2, 1.32, 1.75]) work.add(s.gold, ring(y, 0.13, 0.63, 0.67, 12).translate(x, 0, -85.14), gold)
    }
    block(s.stone, 0x211711, side * 0.86, -0.04, -85.79, 1.69, 4.89, 0.63)
    for (let j = 0; j < 5; j++) {
      block(s.gold, 0x7a4d34, side * 0.865, -2 + j * 0.98, -85.45, 1.68, 0.081, 0.08)
      for (let i = 0; i < 4; i++)
        work.add(s.gold, jewel(vec(side * (i * 0.39 + 0.19), j * 0.91 - 1.78, -85.31), 0.088), gold)
    }
    for (const x of [0.065, 1.56]) block(s.gold, 0x9a7148, x * side, 0, -85.39, 0.102, 4.81, 0.096)
    work.add(
      s.gold,
      turn(
        [
          [-2.55, 0.43],
          [-2.28, 0.36],
          [-1.15, 0.18],
          [-0.83, 0.63],
          [-0.61, 0.73],
        ],
        16,
      ).translate(3.19 * side, 0, -83.96),
      copper,
    )
    work.add(fire, jewel(vec(3.19 * side, -0.61, -83.96), 0.6, 0.16, 0.6), 0xff7611)
    const finial = ring(3.49, 0.57, 0.68, 0.51, 8).translate(side * 4.23, 0, -85.86)
    work.add(s.stone, finial, ochre)
    dome(work, s, side * 4.23, 4.06, -85.86, 0.58, false)
  }
  for (let i = 0; i < 32; i++) {
    const a = ((i + 0.5) * tau) / 32
    work.add(s.gold, jewel(vec(Math.cos(a) * 0.8, Math.sin(a) * 0.8 - 0.41, -85.32), 0.093), 0xffdc8b)
  }
  const central = ring(0, 0.09, 0.55, 0.52, 16)
    .rotateX(Math.PI / 2)
    .translate(0, -0.41, -85.34)
  work.add(s.gold, central, copper)
  scene.add(work.build('Lanka sea gate'))
}

function standards(scene: T.Scene, sites: number[][], s: CitySurfaces) {
  const brass = new Batch()
  const flags = new Batch()
  const segments = 18,
    rows = 5
  for (const [x, y, z, r] of sites) {
    brass.add(s.gold, rod(vec(x, y, z), vec(x, y + 2.65 * r, z), 0.026 * r, 0.015 * r, 7), copper)
    brass.add(s.gold, jewel(vec(x, y + 2.65 * r, z), 0.044 * r, 0.12 * r, 0.044 * r), gold)
    flags.add(
      s.thread,
      patch(segments, rows, (u, v) => vec(x - u * 1.75 * r, y + (2.6 - v * 0.61 * (1 - u * 0.72)) * r, z)),
      0xd53815,
    )
  }
  const cloth = flags.build('Saffron banners', false).children[0] as T.Mesh
  const positions = cloth.geometry.getAttribute('position')
  const rest = positions.array.slice()
  cloth.frustumCulled = false
  scene.add(brass.build('Flagstaffs'), cloth)
  return (time: number) => {
    let i = 0
    for (const [x, , z, r] of sites) {
      for (let j = 0; j <= rows; j++)
        for (let k = 0; k <= segments; k++, i++) {
          const u = k / segments
          const wave = Math.sin(u * 9 - time * 4 + x)
          positions.setXYZ(
            i,
            rest[3 * i] + 0.055 * r * wave * u,
            rest[3 * i + 1] + r * u * (0.142 * wave + 0.033 * Math.sin(u * 16 + time * 7) - 0.09),
            z + r * u * 0.37 * Math.cos(u * 7.6 - time * 5 + x),
          )
        }
    }
    positions.needsUpdate = true
    cloth.geometry.computeVertexNormals()
  }
}

export function citadel(scene: T.Scene, s: CitySurfaces) {
  const fire = lamps(),
    rnd = random(803)
  const terraces = new Batch()
  const halls: Place[] = [],
    towers: Place[] = [],
    domes: Place[] = [],
    walls: Place[] = []
  const flags = [
    [0, 38.47, -115, 1.94],
    [-4.23, 4.66, -85.86, 1.26],
    [4.23, 4.66, -85.86, 1.26],
  ]
  // Successive terraces rise towards the central vimana.
  for (let i = 0; i < 4; i++) {
    const r = 25 - i * 4.7,
      y = 1.12 + i * 2.3
    terraces.add(s.stone, ring(y, 2.38, r, r - 0.43, 12).translate(0, 0, -115), 0xaa7956, 19, 1)
    terraces.add(s.frieze, ring(y + 1.71, 0.86, r + 0.15, r + 0.17, 12).translate(0, 0, -115), ochre, 31, 1)
    terraces.add(s.gold, ring(y + 2.5, 0.21, r + 0.31, r + 0.29, 12).translate(0, 0, -115), copper, 23, 1)
  }
  scene.add(terraces.build('Mount Trikuta'))
  gateway(scene, s, fire)
  copies(scene, pavilion(s, fire, 'great'), [[0, 10, -115, 5.84, 4.78, 0.18]])
  for (const side of [-1, 1]) {
    towers.push([side * 11, 7.1, -110, 2.8, 3.74, -side * 0.14], [side * 26, 3.35, -110, 3.26, 3.03, side * 0.32])
    domes.push([side * 5.75, 8.75, -107, 1.44, 1.95, side * 0.12], [side * 16.86, 5.46, -101, 2.35, 2.45, side * 0.06])
    flags.push([side * 11, 24.8, -110, 1.4], [side * 26, 17.54, -110, 1.74])
    for (let i = 0; i < 12; i++) {
      const x = side * (6 + i * 4.19)
      const r = 1.28 + rnd() * 1.16
      const z = -101 - i * 1.15 - rnd() * 5
      const y = i < 3 ? 4.15 : 1.3
      const h = r * (0.93 + 0.55 * rnd())
      halls.push([x, y, z, r, h, 0.45 * rnd()])
      if (i > 4 && i % 3 === 1) flags.push([x, y + 4.25 * h - 0.28, z, 1.38])
    }
    for (let i = 0; i < 7; i++) {
      const x = side * (7.5 + i * 6)
      const z = -88 - i * 1.55
      walls.push([x, -5.45, z, 1.035, 1.87, side * 0.25])
      if (i % 3 === 0) {
        domes.push([x, 1.12, z, 1.45, 1.68, side * 0.29])
        flags.push([x, 6.74, z, 1.42])
      }
    }
    for (let i = 0; i < 5; i++) {
      const x = side * (60 + i * 7.9)
      const z = -147 - i * 5.5
      if (side === 1 && i < 4) continue
      towers.push([x, 2.53, z, 2.19 + rnd(), 1.8 + rnd() * 2.29, rnd() * 0.61])
    }
  }
  towers.push([0, 1.47, -91, 3.45, 2.14, 0.018])
  halls.push([0, 4.86, -98, 3.72, 2.96, 0.042])
  copies(scene, pavilion(s, fire, 'hall'), halls)
  copies(scene, pavilion(s, fire, 'tower'), towers)
  copies(scene, pavilion(s, fire, 'dome'), domes)
  copies(scene, embankment(s, fire), walls)
  return standards(scene, flags, s)
}

// The archery camera can approach the sea gate. Give it working quays and a lower terrace.
function finishFort(scene: T.Scene, { roofs, fire, palette, update }: ReturnType<typeof fortress>) {
  for (const kind of ['great', 'hall', 'tower', 'dome'] as const) {
    copies(scene, pavilion(palette, fire, kind), roofs[kind])
  }
  return update
}

export function seaFort(scene: T.Scene, s: FortSurfaces) {
  return finishFort(scene, fortress(scene, s))
}

export async function loadFort(scene: T.Scene, s: FortSurfaces) {
  const fort = fortress(scene, s)
  await yieldToBrowser()
  return finishFort(scene, fort)
}
