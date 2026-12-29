import * as T from 'three'
import { Batch, turn, rod, jewel, patch } from '../../bow/shape'
import { vec as v, tau } from '../../bow/art'
import type { WeaponSurfaces } from '../../bow/surfaces'
import { locate, type Body } from './body'

const { smoothstep: smooth, lerp } = T.MathUtils

export function blade(a: WeaponSurfaces) {
  const b = new Batch()
  const steel = new T.MeshPhysicalMaterial({
    vertexColors: true,
    color: 0xf1f7ff,
    metalness: 0.818,
    roughness: 0.269,
    clearcoat: 0.34,
    side: T.DoubleSide,
  })
  const gilt = 0xffc764,
    highlight = 0xffdf95
  const ruby = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.14, clearcoat: 1, metalness: 0.273 })
  b.add(
    a.leather,
    turn(
      [
        [-0.159, 0.017],
        [-0.139, 0.021],
        [-0.058, 0.019],
        [0.057, 0.019],
        [0.075, 0.02],
        [0.091, 0.017],
      ],
      32,
    ),
    0x6c1e10,
    2,
    1,
  )
  for (let i = -14; i <= 7; i++) {
    const line = Array.from({ length: 22 }, (_, j) => {
      const angle = (tau * j) / 21
      return v(0.0196 * Math.cos(angle), 0.0091 * (i + j / 21), 0.0196 * Math.sin(angle))
    })
    b.wire(i % 4 === 0 ? a.gold : a.leather, i % 4 === 0 ? gilt : 0x982c12, line, 0.00125, 22, 5)
  }
  for (const sign of [-1, 1]) {
    b.add(
      a.gold,
      turn(
        [
          [-0.022, 0.019],
          [-0.018, 0.028],
          [-0.008, 0.023],
          [0.012, 0.032],
          [0.016, 0.034],
          [0.023, 0.022],
        ],
        28,
      ).translate(0, sign > 0 ? 0.083 : -0.157, 0),
      gilt,
    )
  }
  b.add(a.relief, jewel(v(0, -0.194, 0), 0.039, 0.043, 0.039), gilt, 4, 2)
  b.add(
    a.gold,
    turn(
      [
        [-0.256, 0.002],
        [-0.235, 0.019],
        [-0.227, 0.014],
        [-0.216, 0.036],
      ],
      20,
    ),
    highlight,
  )
  for (const sign of [-1, 1]) {
    b.add(ruby, jewel(v(sign * 0.034, -0.197, 0), 0.014, 0.019, 0.019), 0x990810)
    const side = Array.from({ length: 15 }, (_, i) => {
      const u = i / 14
      return v(0, 0.102 + 0.076 * u * u - 0.036 * Math.sin(Math.PI * u), 0.14 * u * sign)
    })
    b.wire(a.gold, gilt, side, 0.012)
    b.add(a.relief, jewel(side[14], 0.023, 0.039, 0.02), gilt)
    const boss = v(sign * 0.029, 0.119, 0)
    b.add(a.relief, jewel(boss, 0.025, 0.048, 0.048), gilt)
    b.add(ruby, jewel(v(sign * 0.051, 0.119, 0), 0.01, 0.019, 0.019), 0xb90614)
    for (let k = 0; k < 12; k++) {
      const t = (k * tau) / 12
      b.add(
        a.gold,
        jewel(v(sign * 0.049, 0.119 + 0.036 * Math.cos(t), 0.036 * Math.sin(t)), 0.0058, 0.006, 0.006, 6),
        highlight,
      )
    }
  }
  const section = (u: number, t: number, side: number) => {
    const width = 0.033 + 0.031 * smooth(t, 0.26, 0.887) - 0.016 * Math.sin(t * Math.PI)
    const cap = Math.pow(1 - smooth(t, 0.841, 1), 0.587)
    const ridge = 1 - 0.56 * Math.abs(u) - 0.45 * smooth(Math.abs(u), 0.78, 1)
    return v(side * (0.011 - 0.003 * t) * ridge * cap, 0.114 + 0.939 * t, 0.033 * t * t * t + u * width * cap)
  }
  for (const sign of [-1, 1]) {
    for (const [lo, hi, color] of [
      [-1, -0.746, 0xfbffff],
      [-0.746, -0.117, 0x9fb8d1],
      [-0.117, 0.117, 0xd5ecfe],
      [0.117, 0.746, 0x9fb8d1],
      [0.746, 1, 0xfbffff],
    ]) {
      b.add(
        steel,
        patch(4, 48, (u, t) => section(lerp(lo, hi, sign < 0 ? u : 1 - u), t, sign)),
        color,
      )
    }
    for (const edge of [-1, 1]) {
      const path = Array.from({ length: 26 }, (_, i) =>
        section(edge * (0.328 + 0.111 * Math.sin(1.4 * i)), 0.044 + i * 0.032, sign),
      )
      b.wire(a.gold, gilt, path, 0.0012, 42, 5)
    }
  }
  b.add(a.gold, rod(v(0, 0.126, 0), v(0, 0.176, 0), 0.033, 0.027), highlight)
  const root = b.build('The gold-hilted khanda')
  const base = new T.Object3D(),
    tip = new T.Object3D()
  base.position.set(0, 0.149, 0)
  tip.position.copy(section(0, 1, 1))
  root.add(base, tip)
  return { root, base, tip }
}

export function scabbard(s: WeaponSurfaces) {
  const b = new Batch()
  const shape = (u: number, t: number, h = 1) => {
    const r = Math.pow(1 - smooth(t, 0.813, 1.024), 0.449) * h
    return v(0.021 * r * Math.sin(u * tau), 0.164 + 0.925 * t, 0.073 * r * Math.cos(u * tau) + 0.032 * t ** 3)
  }
  b.add(
    s.leather,
    patch(24, 29, (u, t) => shape(u, t)),
    0x4c2418,
    1.6,
    5.8,
  )
  for (const band of [0, 0.12, 0.842, 0.935]) {
    const span = band < 0.84 ? 0.052 : 0.061
    b.add(
      s.relief,
      patch(26, 6, (u, t) => shape(u, band + t * span, 1.084)),
      0xffb15a,
      4,
      1,
    )
    for (const y of [band, band + span])
      b.add(
        s.gold,
        patch(28, 3, (u, t) => shape(u, y + t * 0.006 - 0.003, 1.124)),
        0xffd596,
      )
  }
  for (const sign of [-1, 1]) {
    b.wire(
      s.gold,
      0xc9893b,
      Array.from({ length: 30 }, (_, k) => shape(sign === 1 ? 0.047 : 0.452, k / 30, 1.046)),
      0.00148,
      36,
      4,
    )
  }
  b.add(s.gold, jewel(shape(0.47, 1), 0.019, 0.024, 0.022), 0xfed47e)
  b.add(s.leather, rod(v(0.016, 0.188, 0), v(0.139, 0.215, -0.083), 0.023, 0.016, 10), 0x572613)
  return b.build('Sheathed blade and waist tab')
}

export function keeper(a: WeaponSurfaces) {
  const b = new Batch()
  // A saddle on the lower sleeve supports the bow handle across the barrel.
  b.add(a.leather, rod(v(0.047, -0.107, 0.26), v(0.046, -0.107, 0.312), 0.051, 0.033, 14), 0x6d341d)
  for (const sign of [-1, 1]) {
    b.wire(
      a.gold,
      0xe6aa51,
      Array.from({ length: 16 }, (_, j) => {
        const angle = (Math.PI * j) / 15
        return v(
          0.046 + 0.029 * Math.cos(angle) - 0.018 * sign,
          -0.107 + 0.021 * sign + 0.015 * Math.cos(angle),
          0.302 + 0.028 * Math.sin(angle),
        )
      }),
      0.0031,
      22,
      5,
    )
  }
  return b.build('Bow saddle')
}

// The narrow neck matches the bow hand's grip. A foot and rolled lip finish the brass vessel.
export function flask(a: WeaponSurfaces) {
  const b = new Batch(),
    gold = 0xffc769
  b.add(
    a.relief,
    turn(
      [
        [-0.173, 0.001],
        [-0.17, 0.045],
        [-0.155, 0.042],
        [-0.132, 0.062],
        [-0.105, 0.075],
        [-0.078, 0.069],
        [-0.058, 0.048],
        [-0.05, 0.027],
        [-0.04, 0.018],
        [0.05, 0.018],
        [0.079, 0.011],
        [0.093, 0.018],
        [0.102, 0.018],
        [0.103, 0.012],
        [0.072, 0.008],
      ],
      36,
    ),
    gold,
    4,
    1,
  )
  for (const [h, r] of [
    [-0.161, 0.044],
    [-0.117, 0.073],
    [-0.087, 0.072],
    [-0.041, 0.018],
    [0.046, 0.018],
    [0.096, 0.019],
  ])
    b.add(a.gold, new T.TorusGeometry(r, 0.003, 5, 32).rotateX(Math.PI / 2).translate(0, h, 0), 0xffdc91)
  const stone = new T.MeshPhysicalMaterial({
    color: 0x12cef1,
    emissive: 0x0089b2,
    emissiveIntensity: 0.15,
    metalness: 0.331,
    roughness: 0.138,
    clearcoat: 1,
  })
  for (let i = 0; i < 14; i++) {
    const angle = (tau * i) / 14
    b.add(a.gold, jewel(v(0, -0.102, 0.074), 0.012, 0.014, 0.004, 8).rotateY(angle), gold)
    b.add(stone, jewel(v(0, -0.102, 0.077), 0.007, 0.01, 0.004, 8).rotateY(angle))
  }
  const bottle = b.build('Water from the sacred spring')
  const mouth = v()
  const tilt = new T.Quaternion(),
    sip = new T.Quaternion().setFromEuler(new T.Euler(1.64, 0, -0.23)),
    offset = v()
  return {
    bottle,
    pose(b: Body, phase: number) {
      const raise = smooth(phase, 0.127, 0.452) * (1 - smooth(phase, 0.591, 0.831))
      const turn = smooth(phase, 0.268, 0.452) * (1 - smooth(phase, 0.591, 0.759))
      locate(b.pelvis, b.model, bottle.position.set(-0.228, 0.094, 0.005), bottle.quaternion)
      // Seat the 18 mm rim against the upper lip. Follow the head as it tips back.
      const lip = locate(b.head.skull, b.model, mouth.set(-0.005, -0.076, -0.02425), tilt)
      bottle.quaternion.slerp(tilt.multiply(sip), turn)
      lip.sub(offset.set(0, 0.103, 0).applyQuaternion(bottle.quaternion))
      bottle.position.lerp(lip, raise)
      const arc = Math.sin(raise * Math.PI)
      bottle.position.z -= 0.293 * arc
      bottle.position.x -= 0.177 * arc
      stone.emissiveIntensity = 0.15 + 1.118 * turn
      const grab = smooth(phase, 0.011, 0.112) * (1 - smooth(phase, 0.864, 0.993))
      return grab
    },
  }
}
