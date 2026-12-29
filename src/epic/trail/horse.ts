import * as T from 'three'
import { paint, random, tau, vec } from '../../bow/art'
import { Batch, jewel, patch, turn } from '../../bow/shape'
import { clamp, ease, mix } from './route'
import { form, type Pasture } from './stag'
import { Strands, legSkin, shortCoat, sideEye } from '../creature'
import type { Land } from './land'

const gold = 0xe8b359,
  leather = 0x401917,
  scarlet = 0x9f2216,
  coal = 0x241a1d
type Tack = Pick<Land, 'silk' | 'gold'>
type Coat = 'dapple' | 'chestnut' | 'cream'
const color = { dapple: 0xb3aaa1, chestnut: 0x904b31, cream: 0xd0b58e }

function hairMap(coat: Coat) {
  const rng = random(49)
  const map = paint(768, 512, (c) => {
    c.fillStyle = new T.Color(color[coat]).getStyle()
    c.fillRect(0, 0, 768, 512)
    const light = c.createLinearGradient(0, 0, 0, 512)
    light.addColorStop(0, '#eac197b5')
    light.addColorStop(0.19, '#deb47c12')
    light.addColorStop(0.5, '#73533944')
    light.addColorStop(0.81, '#deb47c12')
    light.addColorStop(1, '#eac197b5')
    c.fillStyle = light
    c.fillRect(0, 0, 768, 512)
    if (coat === 'dapple')
      for (let j = 0; j < 141; j++) {
        const x = 41 + rng() * 677,
          y = 91 + rng() * 340,
          r = 2 + 11 * rng() ** 1.9
        c.beginPath()
        for (let i = 0; i < 14; i++) {
          const a = (i * tau) / 14,
            d = r * (0.87 + 0.26 * rng())
          c.lineTo(x + 1.24 * Math.cos(a) * d, y + Math.sin(a) * d)
        }
        c.fillStyle = rng() > 0.39 ? '#211b22d3' : '#43333382'
        c.fill()
      }
    for (let i = 0; i < 44440; i++) {
      const x = rng() * 768,
        y = rng() * 512
      c.strokeStyle = rng() < 0.52 ? '#fff6c511' : '#5024211d'
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + rng() * 9, y + 1.45 - rng() * 3.4)
      c.stroke()
    }
  })
  map.anisotropy = 4
  return new T.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.002, roughness: 0.51 })
}

function head(art: Tack, coat: Coat, fur: T.Material) {
  const b = new Batch(),
    { silk } = art
  const c = color[coat]
  const skull = b.add(
    fur,
    form(
      [
        [-0.194, -0.061, 0.009, 0.007],
        [-0.162, -0.033, 0.118, 0.098],
        [-0.124, -0.018, 0.172, 0.126],
        [-0.027, -0.025, 0.17, 0.142],
        [0.063, -0.017, 0.149, 0.129],
        [0.143, -0.018, 0.124, 0.105],
        [0.232, -0.038, 0.091, 0.083],
        [0.31, -0.057, 0.089, 0.083],
        [0.356, -0.061, 0.088, 0.097],
        [0.399, -0.066, 0.087, 0.076],
        [0.427, -0.071, 0.066, 0.041],
        [0.436, -0.072, 0.006, 0.009],
      ],
      69,
      44,
    ),
    c,
  )
  const forehead = new T.Color(),
    velvet = new T.Color(0x5b4039),
    pearl = new T.Color(0xffefdf)
  const { position, color: tones } = skull.attributes
  function tuft(distance: number, width: number) {
    return Math.exp(-((distance / width) ** 2))
  }
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = Math.abs(position.getZ(i))
    const orbit = tuft(x - 0.062, 0.054) * tuft(y - 0.044, 0.043)
    const cheek = tuft(x + 0.022, 0.072) * tuft(y + 0.069, 0.079)
    const nostril = tuft(x - 0.367, 0.035) * tuft(y + 0.023, 0.027)
    const cheekbone = tuft(x - 0.114, 0.14) * tuft(y + 0.004 + 0.29 * (x - 0.114), 0.022)
    const blaze = tuft(z, 0.024 + 0.014 * tuft(x, 0.13)) * T.MathUtils.smoothstep(y + 0.397 * x, 0.047, 0.119)
    const mask = T.MathUtils.smoothstep(x + 0.11 * z, 0.223, 0.39)
    const relief = 0.021 * cheek - 0.012 * orbit + 0.009 * cheekbone + 0.009 * nostril
    position.setZ(i, position.getZ(i) * (1 + 9 * relief))
    forehead
      .setHex(c)
      .lerp(pearl, blaze)
      .lerp(velvet, 0.91 * mask + 0.25 * orbit)
    forehead.multiplyScalar(
      0.839 -
        0.46 * orbit +
        0.08 * cheek -
        0.141 * cheekbone -
        0.24 * tuft(y + 0.134, 0.041) +
        0.061 * Math.cos(53 * x - 31 * y),
    )
    tones.setXYZ(i, forehead.r, forehead.g, forehead.b)
  }
  skull.computeVertexNormals()
  const strands = new Strands()
  const rng = random(29)
  for (const side of [-1, 1]) {
    const p = (x: number, y: number, z: number) => vec(x, y, z * side)
    sideEye(b, silk, p(0.058, 0.044, 0.122), 0.036, side)
    const nostril = patch(24, 8, (u, v) => {
      const a = tau * u
      const x = 0.373 + 0.034 * Math.cos(a) * v,
        y = -0.035 + 0.019 * Math.sin(a) * v - 0.009 * Math.cos(a)
      return p(x, y, 0.094 + 0.016 * Math.sin(2.78 * v) - 0.014 * Math.cos(a) * v)
    })
    b.add(silk, nostril)
    for (let i = 0; i < nostril.attributes.uv.count; i++) {
      forehead.setHex(0x120d10).lerp(velvet, T.MathUtils.smoothstep(nostril.attributes.uv.getY(i), 0.63, 0.91))
      nostril.attributes.color.setXYZ(i, forehead.r, forehead.g, forehead.b)
    }
    b.wire(
      silk,
      coal,
      [
        p(0.246, -0.096, 0.067),
        p(0.333, -0.102, 0.084),
        p(0.389, -0.107, 0.077),
        p(0.423, -0.109, 0.038),
        p(0.434, -0.102, 0),
      ],
      0.0034,
      16,
      5,
    )
    for (let i = 0; i < 21; i++) {
      const x = 0.282 + 0.114 * rng(),
        y = -0.113 + 0.048 * rng()
      strands.add(
        p(x, y, 0.067),
        p(x + 0.016, y - 0.012, 0.094),
        p(x + 0.06 * rng(), y - 0.016 - 0.027 * rng(), 0.129),
        vec(0.00074, 0.00062, 0),
        0xab8872,
        3,
      )
    }
    const earBase = p(-0.097, 0.121, 0.069)
    const ear = patch(32, 25, (u, v) => {
      const d = Math.sin(Math.PI * v) ** 0.707
      const a = tau * u,
        w = Math.sin(a)
      const cup = (0.019 * Math.cos(a) - 0.027 * (1 - w * w)) * d
      return p(-0.079 * v + 0.049 * d * w + cup, 0.139 * v + 0.023 * d * w + cup, 0.062 * v + 0.029 * Math.cos(a) * d)
    })
    b.add(silk, ear.translate(earBase.x, earBase.y, earBase.z))
    for (let i = 0; i < ear.attributes.uv.count; i++) {
      const t = ear.attributes.uv.getY(i),
        u = ear.attributes.uv.getX(i)
      const inside = T.MathUtils.smoothstep(Math.cos(tau * u), 0.12, 0.831) * Math.sin(t * Math.PI) ** 0.44
      forehead
        .setHex(c)
        .lerp(velvet, 0.911 * inside)
        .multiplyScalar(0.893 - 0.41 * t ** 5)
      ear.attributes.color.setXYZ(i, forehead.r, forehead.g, forehead.b)
    }
    for (let i = 0; i < 93; i++) {
      const v = rng()
      const d = Math.sin(Math.PI * v) ** 0.707
      const x = earBase.x - 0.079 * v + 0.024 * (rng() - 0.53)
      const y = earBase.y + 0.139 * v
      const z = 0.069 + 0.062 * v + 0.021 * d
      strands.add(
        p(x, y, z),
        p(x + 0.006, y + 0.008, z + 0.011),
        p(x - 0.004 * rng(), y + 0.019 * rng(), z + 0.023 * d),
        vec(0.001, 0.001, 0),
        c,
        3,
      )
    }
    const strap = [p(-0.106, 0.138, 0.091), p(-0.021, 0.008, 0.154), p(0.103, -0.051, 0.125), p(0.257, -0.073, 0.087)]
    b.wire(silk, leather, strap, 0.02, 12, 8)
    b.wire(
      art.gold,
      gold,
      strap.map((q) => q.clone().add(p(0, 0, 0.013))),
      0.009,
      12,
      6,
    )
    b.add(art.gold, new T.TorusGeometry(0.043, 0.009, 9, 21).translate(0.267, -0.097, 0.106 * side), gold)
    b.add(art.gold, jewel(p(-0.017, 0.009, 0.147), 0.037, 0.032, 0.018), gold)
    b.add(silk, jewel(p(-0.017, 0.009, 0.164), 0.017, 0.02, 0.009), scarlet)
    for (const [x, y, r] of [
      [-0.056, -0.023, 0.172],
      [0.26, -0.054, 0.103],
    ]) {
      const path = Array.from({ length: 16 }, (_, i) => {
        const a = (Math.PI * i) / 15
        return p(x, y + r * Math.cos(a), r * 0.938 * Math.sin(a))
      })
      b.wire(silk, leather, path, 0.016, 17, 7)
      b.wire(
        art.gold,
        gold,
        path.map((q) => q.clone().add(vec(0.015, 0, 0))),
        0.006,
        18,
        6,
      )
    }
  }
  strands.build(b, silk)
  return b.build('Head and bridle')
}

function mane(art: Tack, coat: Coat) {
  const rng = random(47),
    b = new Batch()
  const mane = new Strands(),
    brush = new Strands()
  const palette = coat === 'cream' ? [0x50342c, 0x7c5641, 0x9b745a, 0xb88759] : [0x120f14, 0x251b1e, 0x402826, 0x553b29]
  function shade() {
    return palette[Math.floor(rng() ** 1.37 * palette.length)]
  }
  for (let i = 0; i < 896; i++) {
    const f = rng(),
      x = -0.129 + 1.039 * f
    const y = 0.261 + 0.138 * Math.sin(f * 3.11) - 0.017 * f
    const side = i % 7 ? 1 : -1
    const z = (0.021 + rng() * 0.04) * side
    const length = 0.11 + rng() * 0.246
    const start = vec(x, y - 0.081, z)
    const bend = vec(x - 0.102, y + 0.18 + 0.107 * rng(), side * 0.107)
    const end = vec(x - length, y - 0.045 - 0.151 * rng(), side * (0.164 + 0.096 * rng() - 0.056 * f))
    mane.add(start, bend, end, vec(0.002 + 0.006 * rng(), 0.003 + 0.005 * rng(), 0.0009), shade(), 6)
  }
  mane.build(b, art.silk)
  const crest = b.build('Mane')
  for (let i = 0; i < 562; i++) {
    const a = tau * rng(),
      radius = 0.139 * Math.sqrt(rng())
    const x = Math.cos(a) * radius,
      z = Math.sin(a) * radius
    const length = 0.901 + 0.383 * rng()
    const start = vec(x * 0.159, 0.045, 0.4 * z)
    const bend = vec(-0.315 + x, -0.247, z * 1.286)
    const end = vec(-0.224 + 1.394 * x, -length, z * 1.161)
    brush.add(start, bend, end, vec(0.002 + 0.004 * rng(), 0.0008, 0.006 * Math.sin(i + 0.8)), shade(), 8)
  }
  brush.build(b, art.silk)
  return { crest, tail: b.build('Tail') }
}

function regalia(art: Tack, royal: boolean) {
  const b = new Batch()
  const path = (u: number, v: number) => {
    const f = (u - 0.5) * 2
    const a = clamp(f / 0.682, -1, 1) * Math.PI * 0.5
    const h = Math.max(0, (Math.abs(f) - 0.682) / 0.318)
    const x = v * (royal ? 0.808 : 0.273) + (royal ? -0.458 : 0.126)
    const r = 0.371 + 0.021 * Math.cos((x + 0.05) * 4.71)
    const y =
      1.255 + (royal ? 0.011 : 0) + r * Math.cos(a) - h * (royal ? 0.324 + 0.127 * Math.sin(v * Math.PI) : 0.182)
    const crease = Math.sin(v * 32 + 2.1 * h) + 0.32 * Math.cos(v * 64 - h * 3.1)
    return vec(x, y + 0.004 * h * crease, (0.371 + 0.009 * Math.sin(v * 21) + 0.014 * h + 0.008 * crease) * Math.sin(a))
  }
  const cloth = b.add(art.silk, patch(96, 82, path), royal ? scarlet : 0x481b14)
  if (royal) {
    const thread = new T.Color(0xc18a42),
      shade = new T.Color()
    const { uv, color } = cloth.attributes
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i),
        v = uv.getY(i)
      const margin = Math.min(u, 1 - u, v, 1 - v)
      const woven = Math.pow(Math.cos(51 * u + 36 * v) * Math.cos(51 * u - 36 * v), 4)
      const band = Math.exp(-(((margin - 0.073) / 0.007) ** 2))
      shade.setHex(0x711415).lerp(thread, band * 0.53 + 0.134 * woven)
      shade.multiplyScalar(0.883 + 0.12 * Math.cos(29 * v + 45 * u))
      color.setXYZ(i, shade.r, shade.g, shade.b)
    }
  }
  for (const side of [0, 1]) {
    const rim = Array.from({ length: 43 }, (_, i) => path(i / 42, side))
    b.wire(art.gold, gold, rim, 0.017, 47, 7)
    for (let i = 0; i < 19; i++) {
      const p = path(i / 18, side)
      b.add(art.gold, jewel(p, 0.021), gold)
    }
    for (const band of [0.006, 0.044]) {
      const edge = Array.from({ length: 23 }, (_, i) => path(Math.abs(side - band), i / 22))
      b.wire(art.gold, gold, edge, 0.012, 28, 7)
    }
    for (let i = 0; i < 14; i++) {
      const p = path(Math.abs(side - 0.027), i / 13)
      b.add(art.gold, jewel(p, 0.012, 0.017, 0.018, 8), gold)
    }
  }
  for (const sign of [-1, 1]) {
    const strap = [
      vec(0.724, 1.094, 0),
      vec(0.588, 1.172, 0.258 * sign),
      vec(0.481, 1.49, 0.224 * sign),
      vec(0.33, 1.62, 0.019 * sign),
    ]
    b.wire(art.silk, leather, strap, 0.047, 21, 9)
    b.wire(
      art.gold,
      gold,
      strap.map((p) => p.clone().add(vec(0.046, 0, 0))),
      0.016,
      21,
      6,
    )
    if (!royal) continue
    const x = -0.051,
      z = sign * 0.347
    b.add(art.gold, new T.TorusGeometry(0.112, 0.017, 7, 21).translate(x, 1.061, z * 1.14), gold)
    for (let i = 0; i < 12; i++) {
      const a = (i * tau) / 12
      const ray = jewel(vec(), 0.014, 0.063, 0.011)
        .rotateZ(-a)
        .translate(x + 0.072 * Math.sin(a), 1.062 + 0.072 * Math.cos(a), z * 1.14)
      b.add(art.gold, ray, gold)
    }
  }
  return b.build('Harness')
}

// Smooth rings join the hip, knee, hock and pastern. The hoof is a rigid part.
function leg(art: Tack, coat: Coat, front: boolean, sign: number) {
  const group = new T.Group()
  const widths = front
    ? [
        0.086, 0.13, 0.132, 0.118, 0.097, 0.08, 0.074, 0.067, 0.059, 0.055, 0.047, 0.039, 0.046, 0.043, 0.032, 0.031,
        0.029, 0.031, 0.043, 0.041, 0.033, 0.047, 0.047,
      ]
    : [
        0.093, 0.163, 0.184, 0.172, 0.137, 0.109, 0.099, 0.094, 0.077, 0.064, 0.054, 0.049, 0.056, 0.043, 0.037, 0.034,
        0.031, 0.034, 0.048, 0.043, 0.037, 0.046, 0.05,
      ]
  const phases = [
    0, 0.052, 0.097, 0.153, 0.206, 0.25, 0.291, 0.336, 0.388, 0.425, 0.461, 0.485, 0.5, 0.529, 0.581, 0.624, 0.669,
    0.711, 0.75, 0.803, 0.865, 0.947, 1,
  ]
  const skin = legSkin(widths, phases, (j, a) => {
    const coatTint = new T.Color(color[coat])
    const inner = 0.5 - 0.5 * sign * Math.sin(a)
    const value = 0.94 - 0.37 * inner - 0.09 * Math.cos(a * 4 + j * 0.23)
    const legShadow = ease((j - 5) / 10) * (1 - ease((j - 17) / 3))
    return coatTint.multiplyScalar(value).lerp(new T.Color(0x473430), legShadow * 0.788)
  })
  const mesh = new T.Mesh(skin.geometry, art.silk)
  mesh.frustumCulled = false
  mesh.castShadow = mesh.receiveShadow = true
  group.add(mesh)
  const hoof = new Batch()
  const shoe = turn(
    [
      [0, 0.066],
      [0.011, 0.069],
      [0.022, 0.068],
      [0.07, 0.06],
      [0.082, 0.057],
      [0.091, 0.059],
      [0.108, 0.041],
    ],
    13,
  ).scale(1.22, 1, 0.96)
  const wall = shoe.attributes.position
  for (let i = 0; i < wall.count; i++) wall.setX(i, wall.getX(i) + 0.26 * (0.055 - wall.getY(i)))
  shoe.computeVertexNormals()
  hoof.add(art.silk, shoe, 0x332726)
  hoof.add(
    art.silk,
    new T.TorusGeometry(0.067, 0.008, 5, 17)
      .rotateX(Math.PI / 2)
      .scale(1.18, 1, 1)
      .translate(0, 0.009, 0),
    coal,
  )
  const foot = hoof.build('Hoof')
  group.add(foot)
  const axis = front ? 0.472 : -0.559,
    z = sign * (front ? 0.156 : 0.179)
  const top = vec(axis, 1.314, z),
    knee = vec(),
    bend = vec(),
    ankle = vec(),
    end = vec()
  const planted = vec(),
    toe = vec(),
    sole = vec()
  const up = vec(0, 1),
    groundAngle = new T.Quaternion(),
    facing = new T.Quaternion(),
    flat = new T.Quaternion()
  const outline = shoe.getAttribute('position')
  const contactPatch = Array.from({ length: 13 }, (_, i) => vec().fromBufferAttribute(outline, i * 4))
  skin.curve.points.push(top, knee, bend, ankle, end)
  let locked = false
  function update(route: Pasture, root: T.Group, cycle: number, run: number, rise: number, jump: number, tilt: number) {
    // Each stride starts at the near hind hoof. The other three land across the body in turn.
    const k = (cycle + 1 - (front ? 0.38 : 0) - (sign === 1 ? 0 : 0.162)) % 1
    const stance = 0.224
    const f = clamp((k - stance) / (1 - stance), 0, 1)
    const lift = Math.sin(f * Math.PI)
    const reach = k < stance ? 0.48 - k * 4.285 : -0.48 * Math.cos(Math.PI * f) - 0.274 * Math.sin(tau * f)
    const dx = (front ? 0.061 : -0.063) + run * reach + sign * (front ? 0.069 : -0.086) * (1 - run)
    const fold = ease(jump / 0.69)
    toe.set(axis + dx * (1 - 0.56 * fold) + (front ? -0.174 : 0.107) * fold, 0, z)
    root.localToWorld(toe)
    const contact = k < stance && run > 0.96 && jump === 0
    if (contact && locked) toe.copy(planted)
    const air = jump + run * lift * (0.28 + 0.071 * Math.sin(tau * f)) + 0.309 * fold
    const terrain = route.surface
    foot.rotation.set(0, 0, -lift * run * (front ? 0.922 : 0.71) - 0.41 * fold)
    toe.y = terrain(toe.x, toe.z) + air
    if (air < 0.093) {
      // Match the local slope, then seat the lowest vertex of the hoof on the trail.
      if (!locked || !contact) {
        const { x, z } = toe
        const normal = vec(
          terrain(x - 0.076, z) - terrain(x + 0.076, z),
          0.152,
          terrain(x, z - 0.076) - terrain(x, z + 0.076),
        )
        groundAngle.setFromUnitVectors(up, normal.normalize()).multiply(root.quaternion)
      }
      facing.copy(root.quaternion).invert().multiply(groundAngle)
      facing.slerp(flat, ease(air / 0.093))
      foot.quaternion.premultiply(facing)
      facing.multiplyQuaternions(root.quaternion, foot.quaternion)
      let base = -Infinity
      for (const p of contactPatch) {
        sole.copy(p).applyQuaternion(facing)
        base = Math.max(base, terrain(toe.x + sole.x, toe.z + sole.z) - sole.y)
      }
      toe.y = mix(base + air, toe.y, ease(air / 0.093))
    }
    if (contact) planted.copy(toe)
    locked = contact
    foot.position.copy(toe)
    root.worldToLocal(foot.position)
    end.set(-0.023, 0.083, 0).applyQuaternion(foot.quaternion).add(foot.position)
    top.y = 1.31 + rise + axis * tilt
    top.x = axis + 0.039 * run * Math.sin(k * tau)
    ankle.copy(end).add(vec(-0.051, 0.103, 0))
    knee.copy(top).lerp(ankle, 0.344)
    knee.x += (front ? -0.107 : 0.176) + dx * 0.197
    knee.y -= 0.025
    // Solve the remaining two bones in their common plane. Front and rear joints fold in opposite directions.
    const delta = ankle.clone().sub(knee)
    const d = delta.length()
    const a = front ? 0.39 : 0.424,
      b = front ? 0.338 : 0.346
    const along = (d * d + a * a - b * b) / (2 * d)
    const normal = (front ? 1 : -1) * Math.sqrt(Math.max(0, a * a - along * along))
    bend.copy(knee).addScaledVector(delta, along / d)
    bend.x -= (normal * delta.y) / d
    bend.y += (normal * delta.x) / d
    skin.update()
  }
  return { group, update, toe }
}

export function horse(route: Pasture, art: Tack, coat: Coat) {
  const royal = coat === 'dapple'
  const root = new T.Group(),
    body = new T.Group()
  root.name = royal ? 'The king’s horse' : 'Chariot horse'
  root.add(body)
  route.scene.add(root)
  const barrel = new T.Mesh(
    form(
      [
        [-0.912, 1.205, 0.001, 0.001],
        [-0.873, 1.227, 0.211, 0.182],
        [-0.775, 1.24, 0.306, 0.271],
        [-0.63, 1.246, 0.361, 0.323],
        [-0.481, 1.22, 0.338, 0.304],
        [-0.239, 1.186, 0.322, 0.279],
        [0.018, 1.163, 0.373, 0.335],
        [0.176, 1.183, 0.386, 0.34],
        [0.324, 1.214, 0.393, 0.329],
        [0.483, 1.21, 0.379, 0.301],
        [0.611, 1.217, 0.314, 0.25],
        [0.728, 1.288, 0.174, 0.146],
        [0.769, 1.321, 0.001, 0.001],
      ],
      56,
      38,
    ),
    hairMap(coat),
  )
  const hide = barrel.geometry.attributes.position
  for (let i = 0; i < hide.count; i++) {
    const x = hide.getX(i),
      y = hide.getY(i),
      z = hide.getZ(i)
    const croup = Math.exp(-(((x + 0.651) / 0.257) ** 2))
    hide.setZ(i, z * (1 + 0.073 * croup))
    hide.setY(i, y - 0.097 * croup * (1 - ease((y - 0.847) / 0.431)))
  }
  barrel.geometry.computeVertexNormals()
  barrel.castShadow = barrel.receiveShadow = true
  body.add(barrel, regalia(art, royal))
  const neck = new Batch(),
    groom = shortCoat()
  const upper = neck.add(
    groom,
    form(
      [
        [-0.156, -0.049, 0.076, 0.108],
        [-0.069, 0.017, 0.222, 0.243],
        [0.115, 0.019, 0.323, 0.25],
        [0.272, 0.057, 0.281, 0.217],
        [0.478, 0.134, 0.199, 0.159],
        [0.646, 0.153, 0.153, 0.128],
        [0.786, 0.154, 0.14, 0.103],
        [0.874, 0.119, 0.093, 0.084],
        [0.927, 0.105, 0.056, 0.061],
      ],
      34,
      24,
    ),
    color[coat],
  )
  const fur = new T.Color(color[coat]),
    shade = fur.clone()
  const { uv, color: attribute, position } = upper.attributes
  for (let i = 0; i < uv.count; i++) {
    const x = position.getX(i),
      a = uv.getY(i) * tau
    const tendon = Math.cos(4 * a + x * 2 - 0.83)
    const dark = ease((x - 0.654) / 0.18)
    const flank = 0.902 - 0.18 * dark + 0.176 * tendon + 0.064 * Math.sin(11 * x + 3 * a)
    position.setZ(i, position.getZ(i) * (1 + 0.067 * tendon))
    shade.copy(fur).multiplyScalar(flank)
    attribute.setXYZ(i, shade.r, shade.g, shade.b)
  }
  upper.computeVertexNormals()
  const throat = neck.build('Neck')
  throat.position.set(0.419, 1.303, 0)
  body.add(throat)
  const face = head(art, coat, groom)
  face.position.set(0.879, 0.119, 0)
  throat.add(face)
  const { crest, tail } = mane(art, coat)
  throat.add(crest)
  tail.position.set(-0.816, 1.427, 0)
  body.add(tail)
  const legs = [leg(art, coat, false, 1), leg(art, coat, false, -1), leg(art, coat, true, 1), leg(art, coat, true, -1)]
  legs.forEach((l) => root.add(l.group))
  const shadow = new T.Mesh(
    new T.PlaneGeometry(3.46, 1.96).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      color: 0x1b0908,
      map: route.halo,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  )
  root.add(shadow)
  function pose(x: number, s: number, yaw: number, speed: number, distance: number, jump = 0, pitch = 0) {
    const t = route.time,
      run = ease(speed / 5.3)
    const cycle = (distance / 4.285 + (coat === 'chestnut' ? 0.35 : 0)) % 1
    const rise = run * 0.061 * Math.cos((cycle - 0.873) * tau) + 0.008 * Math.sin(2.18 * t)
    const tilt = pitch + run * 0.064 * Math.sin((cycle - 0.041) * tau)
    root.position.copy(route.point(x, s, jump))
    root.rotation.y = yaw
    shadow.position.y = 0.053 - jump
    shadow.material.opacity = 0.923 - 0.614 * ease(jump)
    shadow.rotation.z = (route.height(x, s + 0.11) - route.height(x, s - 0.11)) / 0.22
    body.position.y = rise
    body.rotation.z = tilt
    throat.rotation.z = 0.743 - 0.241 * run + 0.047 * run * Math.sin(cycle * tau - 0.74) + 0.027 * Math.sin(t * 2.24)
    face.rotation.order = 'ZYX'
    face.rotation.z = -throat.rotation.z - 0.754 + 0.214 * run + 0.029 * Math.cos(t * 2.14)
    face.rotation.y = 0.076 * Math.sin(t * 1.9) + (royal ? -0.311 * (1 - run) : 0)
    crest.rotation.x = 0.073 * Math.sin(t * 7)
    tail.rotation.z = -0.12 - run * 0.552 + 0.082 * Math.sin(4.71 * t + cycle * tau)
    tail.rotation.x = 0.148 * Math.sin(t * 3.64)
    root.updateMatrixWorld()
    for (const l of legs) l.update(route, root, cycle, run, rise, jump, tilt)
  }
  const bit = (side: number) => face.localToWorld(vec(0.267, -0.097, 0.106 * side))
  return { root, pose, bit, feet: legs.map((l) => l.toe) }
}
