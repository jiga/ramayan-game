import * as T from 'three'
import { Batch, jewel, patch, rod, turn } from '../../bow/shape'
import { tau, vec as v } from '../../bow/art'
import type { Fighter } from '../contract'

export type Forge = {
  bronze: T.MeshStandardMaterial
  plate: T.MeshStandardMaterial
  leather: T.MeshStandardMaterial
  rock: T.MeshStandardMaterial
  steel: T.MeshStandardMaterial
}
export const armLength: Record<Fighter, number> = {
  guard: 0.97,
  archer: 0.682,
  brute: 1.118,
  tataka: 1.036,
  sentinel: 1.197,
  khara: 1.187,
  vali: 1.074,
  tide: 1.259,
  indrajit: 0.926,
  ravana: 1.148,
}
const bronze = 0xffce7d,
  pale = 0xffe2ad,
  ruby = 0xc62618

function hilt(b: Batch, f: Forge, gold: number, radius: number) {
  // The palm and the thumb close over the leather. The brass wrap stops before the fingers.
  b.add(f.leather, rod(v(0, -0.224, 0), v(0, 0.132, 0), radius, radius, 24), 0x613019)
  for (const height of [-0.174, -0.149, -0.086, -0.064, -0.054, 0.054, 0.066, 0.083])
    b.add(f.bronze, new T.TorusGeometry(0.021, 0.002, 5, 19).rotateX(Math.PI * 0.5).translate(0, height, 0), gold)
  b.add(
    f.bronze,
    turn(
      [
        [-0.265, 0.001],
        [-0.24, 0.032],
        [-0.215, 0.041],
        [-0.195, 0.028],
        [-0.139, 0.022],
        [-0.133, 0.031],
        [-0.111, 0.03],
        [-0.1, 0.021],
      ],
      18,
    ),
    gold,
  )
  b.add(
    f.plate,
    turn(
      [
        [0.081, 0.025],
        [0.11, 0.032],
        [0.127, 0.053],
        [0.139, 0.064],
        [0.153, 0.039],
        [0.181, 0.035],
      ],
      24,
    ),
    gold,
  )
}

function talwar(b: Batch, f: Forge, length: number, gold: number, wide: boolean) {
  const wideFactor = wide ? 1.73 : 1
  const at = (u: number, t: number) => {
    const lip = t > 0.846 ? (1 - t) / 0.154 : 1
    const w = (0.036 - 0.007 * Math.sin(Math.PI * t) + 0.014 * Math.sin(Math.PI * t * 0.5) ** 6) * wideFactor * lip
    const y = 0.169 + t * (length - 0.169)
    const z = -0.084 * Math.sin(Math.PI * t) * t + w * u
    return v(0.013 * (1 - Math.abs(u)) ** 0.61 * lip, y, z)
  }
  for (const s of [-1, 1]) {
    const point = (u: number, t: number) => at(u, t).multiply(v(s, 1, 1))
    b.add(
      f.steel,
      patch(8, 33, (u, t) => point(2 * u - 1, t)),
      wide ? 0x9ca9af : 0xd9e4e5,
      1,
      5,
    )
    for (const line of [-0.57, 0.64]) {
      const list = Array.from({ length: 14 }, (_, i) => point(line, 0.01 + i / 15))
      b.wire(f.bronze, wide ? gold : 0x415061, list, 0.00196, 25, 4)
    }
    b.wire(
      f.bronze,
      gold,
      [v(0, 0.113, 0), v(0, 0.124, s * 0.051), v(0, 0.159, s * 0.112), v(0, 0.181, s * 0.135), v(0, 0.207, s * 0.128)],
      0.012,
      16,
      8,
    )
    b.add(f.bronze, jewel(v(0, 0.206, s * 0.124), 0.018, 0.022, 0.019, 8), pale)
    b.add(f.bronze, jewel(v(0.044 * s, 0.118, 0), 0.011, 0.022, 0.017, 9), ruby)
  }
  b.wire(
    f.bronze,
    bronze,
    [v(0, 0.12, -0.078), v(0.017, 0.034, -0.097), v(0.017, -0.078, -0.068), v(0, -0.148, 0)],
    0.0072,
    19,
    6,
  )
}
function roots(b: Batch, f: Forge, len: number) {
  const wood = [v(0, 0.139, 0), v(-0.012, 0.32, 0.003), v(0.008, 0.552, 0.02), v(0, 0.78, 0)]
  b.wire(f.leather, 0x74381f, wood, 0.051, 21, 11)
  const lump = new T.DodecahedronGeometry(1, 2)
  const p = lump.getAttribute('position')
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k),
      y = p.getY(k),
      z = p.getZ(k)
    const n = 1 + 0.053 * Math.sin(x * 15 + z * 12 + y * 7) + 0.048 * Math.cos(y * 16 + z * 5)
    p.setXYZ(k, 0.183 * x * n, len - 0.253 + 0.231 * y * n, 0.182 * z * n)
  }
  lump.computeVertexNormals()
  b.add(f.rock, lump, 0x8a725b, 1.41, 1.41)
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8
    const path = [
      v(0, 0.126, 0.022),
      v(0, 0.329, 0.037),
      v(0.027, 0.53, 0.069),
      v(0, 0.724, 0.178),
      v(0.041, 0.861, 0.173),
      v(0.028, 0.947, 0.08),
      v(0, len, 0.033),
    ]
    for (let j = 0; j < path.length; j++) path[j].applyAxisAngle(v(0, 1, 0), a + j * 0.129)
    b.wire(f.leather, 0x663b20, path, i % 2 ? 0.014 : 0.026, 26, 6)
    b.wire(f.bronze, bronze, path.slice(3, 6), 0.003, 16, 4)
    const tip = path[4].clone().add(v(Math.sin(a + 0.51) * 0.077, 0.071, Math.cos(a + 0.51) * 0.077))
    b.add(f.rock, rod(path[4], tip, 0.033, 0.001), 0xd5c8af)
  }
  for (let i = 0; i < 5; i++)
    b.add(
      f.bronze,
      new T.TorusGeometry(0.053, 0.008, 5, 16).rotateX(Math.PI * 0.5).translate(0, 0.31 + 0.015 * i, 0.009),
      bronze,
    )
}
// Khara's iron mace has golden bands. The socket and tip stay on the combat axis.
function bandedMace(b: Batch, f: Forge, len: number) {
  const head = len - 0.237
  b.add(f.steel, rod(v(0, 0.137, 0), v(0, head, 0), 0.03, 0.046, 18), 0x766869)
  b.add(
    f.plate,
    turn(
      [
        [-0.323, 0.041],
        [-0.278, 0.064],
        [-0.212, 0.084],
        [-0.14, 0.157],
        [-0.132, 0.179],
        [0.103, 0.183],
        [0.152, 0.149],
        [0.178, 0.08],
        [0.208, 0.037],
        [0.237, 0.001],
      ],
      32,
    ).translate(0, head, 0),
    0x524956,
    5,
    2,
  )
  for (const [offset, r, w] of [
    [-0.294, 0.065, 0.008],
    [-0.154, 0.157, 0.013],
    [-0.096, 0.177, 0.016],
    [0.018, 0.18, 0.01],
    [0.099, 0.181, 0.016],
    [0.166, 0.112, 0.011],
  ]) {
    b.add(f.bronze, new T.TorusGeometry(r, w, 7, 33).rotateX(Math.PI * 0.5).translate(0, head + offset, 0), bronze)
  }
  for (let i = 0; i < 14; i++) {
    const a = (tau * i) / 14
    const rail = [
      v(0, head - 0.144, 0.161),
      v(0, head - 0.045, 0.187),
      v(0, head + 0.123, 0.177),
      v(0, head + 0.164, 0.124),
    ]
    b.wire(
      f.bronze,
      0xbc7634,
      rail.map((p) => p.applyAxisAngle(v(0, 1, 0), a)),
      0.006,
      14,
      5,
    )
    for (const rise of [-0.041, 0.055]) {
      const boss = jewel(v(0, head + rise, 0.18), 0.027, 0.027, 0.041, 9)
      b.add(f.steel, boss.rotateY(a), 0xb49b85)
    }
  }
}
function mace(b: Batch, f: Forge, len: number, gold: number) {
  const y = len - 0.292
  b.add(
    f.bronze,
    turn(
      [
        [0.128, 0.031],
        [0.25, 0.039],
        [y - 0.262, 0.028],
        [y - 0.24, 0.056],
        [y - 0.19, 0.052],
        [y - 0.157, 0.128],
        [y - 0.087, 0.181],
        [y + 0.003, 0.219],
        [y + 0.125, 0.169],
        [y + 0.178, 0.117],
        [y + 0.21, 0.029],
        [len, 0.003],
      ],
      32,
    ),
    gold,
    3,
    4,
  )
  for (let i = 0; i < 20; i++) {
    const a = (i * tau) / 20
    const path = [
      v(0, y - 0.165, 0.116),
      v(0, y - 0.071, 0.196),
      v(0, y, 0.218),
      v(0, y + 0.119, 0.18),
      v(0, y + 0.18, 0.116),
    ]
    for (const point of path) point.applyAxisAngle(v(0, 1, 0), a)
    b.wire(f.bronze, i % 2 ? pale : gold, path, 0.021, 14, 7)
  }
  b.add(f.plate, new T.TorusGeometry(0.227, 0.024, 7, 40).rotateX(Math.PI * 0.5).translate(0, y, 0), bronze)
  for (let i = 0; i < 14; i++)
    b.add(f.bronze, jewel(v(0, y, 0.245), 0.012, 0.017, 0.011, 7).rotateY((i * tau) / 14), ruby)
}
function axe(b: Batch, f: Forge, len: number, gold: number) {
  b.add(
    f.leather,
    turn(
      [
        [0.132, 0.026],
        [0.304, 0.0202],
        [0.518, 0.0202],
        [len - 0.074, 0.037],
      ],
      24,
    ),
    0x9b4f32,
  )
  const at = (u: number, q: number, s: number, dir: number) => {
    const h = len - 0.282 + 0.49 * q + 0.078 * Math.sin(q * Math.PI) - 0.114
    return v(
      s * (0.036 - 0.036 * u),
      h + 0.212 * (2 * q - 1) * u * u,
      dir * (0.03 + u * (0.302 - 0.046 * Math.cos(q * tau))),
    )
  }
  for (const s of [-1, 1])
    for (const dir of [-1, 1]) {
      b.add(
        f.steel,
        patch(11, 19, (u, q) => at(u, 0.137 + q * 0.716, s, dir)),
        0x61767d,
      )
      b.add(
        f.plate,
        patch(11, 19, (u, q) => at(0.84 * u, 0.183 + q * 0.63, s, dir).add(v(0.001 * s, 0, 0))),
        gold,
        3,
        2,
      )
      b.wire(
        f.bronze,
        gold,
        Array.from({ length: 19 }, (_, j) => at(0.84, 0.183 + j * 0.035, s, dir)),
        0.0057,
        19,
        5,
      )
    }
  b.add(
    f.bronze,
    turn(
      [
        [len - 0.55, 0.044],
        [len - 0.501, 0.062],
        [len - 0.126, 0.064],
        [len - 0.107, 0.074],
        [len, 0.002],
      ],
      18,
    ),
    gold,
  )
}
function trident(b: Batch, f: Forge, len: number, gold: number) {
  b.add(f.plate, rod(v(0, 0.132, 0), v(0, len - 0.235, 0), 0.025, 0.031), 0x83d0bc)
  b.add(
    f.bronze,
    turn(
      [
        [len - 0.43, 0.054],
        [len - 0.327, 0.055],
        [len - 0.233, 0.073],
        [len - 0.183, 0.058],
        [len, 0.001],
      ],
      12,
    ),
    gold,
  )
  for (const sign of [-1, 1]) {
    b.wire(
      f.bronze,
      gold,
      [
        v(0, len - 0.442, 0),
        v(0, len - 0.314, sign * 0.146),
        v(0, len - 0.276, sign * 0.181),
        v(0, len - 0.194, sign * 0.181),
      ],
      0.029,
      24,
      9,
    )
    b.add(
      f.bronze,
      turn(
        [
          [len - 0.241, 0.012],
          [len - 0.171, 0.042],
          [len - 0.127, 0.039],
          [len - 0.016, 0.001],
        ],
        13,
      ).translate(0, 0, sign * 0.178),
      gold,
    )
  }
}

export function weapon(f: Forge, id: Fighter) {
  const b = new Batch(),
    length = armLength[id]
  const gold = id === 'tide' ? 0x98ebd8 : bronze
  const gloved = id === 'archer' || id === 'guard' || id === 'brute'
  hilt(b, f, gold, gloved ? 0.0202 : 0.021)
  if (id === 'tataka') roots(b, f, length)
  else if (id === 'brute') axe(b, f, length, gold)
  else if (id === 'tide') trident(b, f, length, gold)
  else if (id === 'khara') bandedMace(b, f, length)
  else if (id === 'vali') mace(b, f, length, gold)
  else talwar(b, f, length, gold, id === 'ravana' || id === 'sentinel')
  return b.build(id + ' · weapon')
}

export function buckler(f: Forge) {
  const b = new Batch()
  // The back of the shield sits 139 mm ahead of the palm socket.
  b.add(f.leather, rod(v(0, -0.071, 0.139), v(0, 0.071, 0.139), 0.0202, 0.0202, 20), 0x623319)
  for (const side of [-1, 1]) {
    b.wire(
      f.bronze,
      bronze,
      [v(0, side * 0.067, 0.139), v(0, side * 0.087, 0.131), v(0, side * 0.117, 0.068), v(0, side * 0.118, 0.025)],
      0.014,
      13,
      7,
    )
  }
  b.add(
    f.plate,
    turn(
      [
        [0, 0.002],
        [0.019, 0.126],
        [0.054, 0.219],
        [0.069, 0.273],
        [0.088, 0.285],
        [0.093, 0.285],
        [0.075, 0.254],
        [0.04, 0.169],
        [0.012, 0.068],
        [0.012, 0.002],
      ],
      48,
    ).rotateX(Math.PI * 0.5),
    0x9a6936,
    5,
    1,
  )
  for (const [r, z] of [
    [0.057, 0.002],
    [0.156, 0.021],
    [0.263, 0.056],
    [0.282, 0.07],
  ])
    b.add(f.bronze, new T.TorusGeometry(r, 0.008, 7, 44).translate(0, 0, z), bronze)
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8
    b.add(f.bronze, jewel(v(0, 0.105, 0.007), 0.023, 0.032, 0.031, 10).rotateZ(a), pale)
    for (let j = 0; j < 4; j++)
      b.add(f.bronze, jewel(v(0, 0.256, 0.048), 0.006, 0.007, 0.009, 6).rotateZ(a + (j * tau) / 32), bronze)
  }
  b.add(f.bronze, jewel(v(0, 0, -0.006), 0.06, 0.06, 0.039, 16), ruby)
  return b.build('Dhal')
}
