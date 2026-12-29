import * as T from 'three'
import { vec as v, tau, random } from '../../bow/art'
import { Strands } from '../creature'
import { Batch, jewel, patch, rod, turn } from '../../bow/shape'
import dawn from '../../landscape/flight-sky.webp'
import evening from '../../landscape/bow-sky.webp'
import { createSita } from '../trail/sita'
import { fire, gold, lamp, lightGold, lotus, place, ring, type Art } from './art'
import { stage } from './ending'
import { type Finale, type Hall, smooth } from './hall'

// A continuous scalp and face keep the soft shadows intact at a turn of the head.
function restingFace(a: Art, rama: boolean, silk: number, index: number) {
  const head = new Batch()
  const rng = random(512 + index * 3)
  const radius = 0.078 + 0.0023 * Math.sin(1.9 * index)
  const skin = new T.Color(rama ? 0x5685ac : [0xb66d4a, 0x9e5734, 0xbd724c, 0xa65f3d][index])
  const clay = new T.Color(rama ? 0x794d63 : 0xb24039),
    lashes = new T.Color(0x351812)
  const shade = new T.Color()
  const shape = new T.SphereGeometry(1, 92, 62).rotateX(-Math.PI / 2).scale(radius, 0.077, 0.093)
  head.add(a.silk, shape, skin)
  const p = shape.attributes.position,
    rgb = shape.attributes.color
  const ridge = (x: number, s: number) => Math.exp(-((x / s) ** 2))
  // Use the same surface for the closed lids and the line of the lashes.
  function faceHeight(x: number, z: number) {
    const pad = (u: number, w: number, dx: number, dz: number) => ridge(x - u, dx) * ridge(z - w, dz)
    return (
      0.0053 * pad(0, -0.026, 0.052, 0.031) -
      0.0041 * pad(0.024, 0.002, 0.018, 0.014) +
      0.0039 * pad(0.025, 0.0001, 0.014, 0.007) +
      0.0081 * pad(0.031, 0.023, 0.019, 0.018) +
      0.0075 * pad(0, 0.006, 0.008, 0.018) +
      0.008 * pad(0, 0.017, 0.009, 0.006) +
      0.005 * pad(0.01, 0.018, 0.005, 0.005) +
      0.0031 * pad(0.005, 0.033, 0.011, 0.004) +
      0.0048 * pad(0, 0.041, 0.011, 0.004) -
      0.0016 * pad(0, 0.027, 0.0028, 0.005) +
      0.0062 * pad(0, 0.055, 0.023, 0.011)
    )
  }
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(p.getX(i)),
      z = p.getZ(i)
    if (p.getY(i) <= 0) continue
    p.setY(i, p.getY(i) + faceHeight(x, z))
    const cheeks = ridge(x - 0.031, 0.014) * ridge(z - 0.024, 0.011)
    const lips = ridge(x, 0.014) * ridge(z - 0.037 + 0.001 * Math.cos(x * 262), 0.0058)
    const brow = ridge(x - 0.025, 0.012) * ridge(z + 0.01 - 10 * (x - 0.026) ** 2, 0.0025)
    const nostril = ridge(x - 0.007, 0.003) * ridge(z - 0.021, 0.002)
    const socket = ridge(x - 0.025, 0.016) * ridge(z, 0.011)
    const hoodShadow = 0.283 * T.MathUtils.smoothstep(Math.hypot(x * 1.11, z), 0.052, 0.073)
    const shadow = 0.844 + 0.156 * ridge(x, 0.054) - hoodShadow + 0.029 * (rng() - 0.5)
    shade
      .copy(skin)
      .lerp(clay, 0.534 * cheeks + 0.95 * lips)
      .lerp(lashes, 0.46 * brow + 0.941 * nostril)
      .multiplyScalar(shadow * (1 - 0.28 * socket))
    rgb.setXYZ(i, shade.r, shade.g, shade.b)
  }
  shape.computeVertexNormals()
  const skinAt = (x: number, z: number) =>
    v(x, 0.077 * Math.sqrt(Math.max(0, 1 - (x / radius) ** 2 - (z / 0.093) ** 2)) + faceHeight(Math.abs(x), z), z)
  // The lashes, fine brows and short curls use the face as their support.
  const hair = new Strands()
  for (const side of [-1, 1]) {
    for (let k = 0; k < 36; k++) {
      const t = k / 36
      const x = side * (0.012 + 0.028 * t),
        z = 0.005 + 0.0027 * Math.sin(t * Math.PI) - 0.002 * t
      const root = skinAt(x, z)
      hair.add(
        root,
        root.clone().add(v(0.0006 * side, 0.00083, 0.001)),
        root.clone().add(v(0.00115 * side, 0.0009, 0.0021 + 0.0011 * rng())),
        v(0.00052, 0.0003, 0.00026),
        0x301a17,
        3,
      )
      const brow = skinAt(x, -0.011 + 0.003 * Math.cos(5.74 * t))
      hair.add(
        brow,
        brow.clone().add(v(0.0014 * side, 0.00076, -0.0012)),
        brow.clone().add(v(0.0021 * side, 0.00036, -0.0014 * rng())),
        v(0.00013, 0.00038, 0.00057),
        0x64382b,
        3,
      )
    }
  }
  for (let i = 0; i < 213; i++) {
    const a = (rng() - 0.5) * 2.41
    const x = 0.058 * Math.sin(a),
      z = -0.061 * Math.cos(a) + 0.0028 * rng()
    const root = skinAt(x, z)
    const bend = root.clone().add(v(0.008 * Math.cos(a), 0.007 + 0.002 * rng(), 0.006 * Math.sin(a)))
    const end = skinAt(x + 0.006 * Math.cos(a), z + 0.002 + 0.011 * rng())
    hair.add(root, bend, end, v(0.00072, 0.00039, -0.00067), i % 3 ? 0x311715 : 0x50251c, 5)
  }
  hair.build(head, a.silk)
  head.add(
    a.silk,
    patch(29, 6, (u, t) => {
      const x = 2 * u - 1
      const z = 0.0369 + 0.0019 * Math.cos(x * Math.PI) + 0.00068 * t
      return skinAt(0.014 * x, z).add(v(0, 0.0008 * (1 - x * x), 0))
    }),
    rama ? 0x683448 : 0x72282a,
  )
  if (rama)
    head.wire(
      a.silk,
      0xfff4c4,
      [skinAt(-0.011, -0.048), skinAt(-0.008, -0.027), skinAt(0, -0.021), skinAt(0.008, -0.027), skinAt(0.011, -0.048)],
      0.0023,
    )
  head.add(a.silk, jewel(skinAt(0, -0.032), 0.0035, 0.002, 0.006), 0xba1b12)
  const hood = (u: number, t: number, offset = 0) => {
    const angle = tau * u
    const phi = 0.89 + 0.197 * Math.sin(angle) + 1.55 * t
    const fold = offset + 0.0031 * Math.sin(13 * angle + 1.53 * t) + 0.0012 * Math.cos(33 * angle - 7 * t)
    return v(
      (0.092 + fold) * Math.sin(phi) * Math.cos(angle),
      (0.082 + fold) * Math.cos(phi),
      (0.103 + fold) * Math.sin(phi) * Math.sin(angle),
    )
  }
  head.add(a.silk, patch(58, 21, hood), silk)
  head.add(
    a.brocade,
    patch(58, 5, (u, t) => hood(u, t * 0.088, 0.0014)),
    0xffe2bf,
    1.5,
    0.092,
  )
  return head.build('Child at rest')
}

// The folds wrap around the same tapered surface. Each hem follows the cloth to the far side.
function sleeper(a: Art, i: number, palace: boolean) {
  const b = new Batch()
  const rama = palace && i === 0
  const silk = (palace ? [0x226c84, 0xc43c27, 0xd69738, 0x27705e] : [0xda832e, 0xb24b32])[i]
  function wrap(u: number, t: number, extra = 0) {
    const angle = u * tau
    const sn = Math.sin(angle),
      cs = Math.cos(angle)
    const bulge = Math.sin(Math.PI * t) ** 0.327
    const shoulders = 0.017 * Math.exp(-(((t - 0.181) / 0.125) ** 2))
    const knees = 0.014 * Math.exp(-(((t - 0.68) / 0.121) ** 2))
    const radius = bulge * (0.113 - 0.027 * t + shoulders + knees + 0.0051 * Math.sin(5 * angle + t * 7))
    const pleat = Math.sin(t * 53 + sn * 6) * 0.0028 + Math.sin(t * 26 - sn * 4) * 0.004
    const flap = 0.0071 * Math.exp(-(((t - 0.401 + 0.106 * sn) / 0.034) ** 2))
    const seam = (pleat + 0.0011 * Math.sin(99 * t + sn * 7) + flap) * bulge + extra
    return v(
      0.022 * Math.sin(1.54 * Math.PI * t) + (radius + seam) * sn,
      0.078 + 0.015 * Math.cos(t * Math.PI) + (0.755 * radius + seam) * cs,
      -0.139 + 0.423 * t,
    )
  }
  const cloth = b.add(a.silk, patch(57, 83, wrap), silk)
  const { color, uv } = cloth.attributes
  const thread = new T.Color()
  for (let j = 0; j < uv.count; j++) {
    const u = uv.getX(j),
      t = uv.getY(j)
    const sn = Math.sin(u * tau)
    const hem = Math.min(
      Math.abs(t - 0.28 - 0.125 * sn),
      Math.abs(t - 0.486 + 0.144 * sn),
      Math.abs(t - 0.711 - 0.082 * sn),
    )
    const weave = 0.061 * Math.sin(97 * u + 49 * t) * Math.sin(115 * t)
    const shadow = 0.41 * Math.exp(-((hem / 0.028) ** 2))
    thread.setHex(silk).multiplyScalar(0.91 + weave - shadow + 0.119 * Math.cos(t * 49 + 5 * sn))
    color.setXYZ(j, thread.r, thread.g, thread.b)
  }
  for (const [fold, slope] of [
    [0.277, 0.125],
    [0.486, -0.144],
    [0.711, 0.082],
  ]) {
    const strip = (start: number, width: number, y: number) =>
      patch(56, 4, (u, q) => wrap(u, fold + start + q * width + slope * Math.sin(tau * u), y))
    b.add(a.brocade, strip(0, 0.086, 0.004), 0xffe2b2, 1.6, 0.104)
    for (const edge of [-0.005, 0.078]) b.add(a.silk, strip(edge, 0.015, 0.0054), 0xffdc7d)
  }

  // Only the sleeping face shows above the blanket.
  b.add(a.silk, jewel(v(0, 0.093, -0.166), 0.11, 0.095, 0.124, 32), 0xd79e61)
  const body = new T.Group()
  const blanket = b.build('Swaddled child')
  body.add(blanket)
  const face = place(body, restingFace(a, rama, silk, i), 0, 0.136, -0.157)
  const turn = (i % 2 ? 0.137 : -0.102) + (palace ? 0.087 : 0)
  face.rotation.set(0.379 - 0.041 * (i % 3), 0, turn)
  return {
    body,
    rest(t: number) {
      const breath = Math.sin(3.871 * t + i * 2.2) + 0.224 * Math.sin(5.13 * t + i)
      blanket.scale.y = 1 + 0.017 * breath
      face.rotation.z = turn + 0.014 * breath
    },
  }
}

// The rockers use a circular arc. Its radius also sets the travel at the point of contact.
const arc = 0.61,
  reed = 0.017,
  floor = 0.094,
  wheel = arc + reed
const swingSpeed = Math.sqrt(9.81 / 0.455)
const hinge = 0.869,
  cord = 0.552
// The two rim paths also locate the suspension points and the wicker weave.
function cradle(a: Art, palace: boolean) {
  const b = new Batch()
  const wall = (angle: number, t: number, extra = 0) => {
    const x = Math.sin(angle),
      z = Math.cos(angle)
    return v(
      x * (0.178 + t * 0.055 + extra),
      0.01 + t * (0.136 + 0.05 * z * z - 0.019 * z),
      z * (0.316 + t * 0.078 + extra),
    )
  }
  const rim = (t: number, r: number, color: number, plait = 0) => {
    const curve = Array.from({ length: 97 }, (_, j) => {
      const angle = (tau * j) / 96
      return wall(angle, t, plait * Math.cos(16 * angle))
    })
    b.wire(palace ? a.gold : a.silk, color, curve, r, 128)
  }
  b.add(
    palace ? a.carving : a.wood,
    patch(84, 10, (u, t) => wall(tau * u, t)),
    palace ? 0xc17630 : 0x955829,
    6,
    0.78,
  )
  b.add(a.wood, new T.CylinderGeometry(1, 0.89, 0.034, 60).scale(0.186, 1, 0.332).translate(0, 0.014, 0), 0xb07a47)
  b.add(a.brocade, jewel(v(0, 0.084, 0), 0.215, 0.062, 0.375, 42), palace ? 0xffc799 : 0xffebcc, 1.98, 1.67)
  b.add(a.silk, jewel(v(0, 0.137, -0.184), 0.159, 0.075, 0.139, 32), 0xf2ca8c)
  rim(0, 0.012, palace ? gold : 0xd5994d)
  rim(1, 0.014, palace ? lightGold : 0xefbe79)
  if (palace) {
    rim(0.174, 0.007, lightGold)
    rim(0.831, 0.007, lightGold)
    for (let k = 0; k < 24; k++) {
      const angle = (tau * k) / 24
      const center = wall(angle, 0.497, 0.004)
      b.add(a.gold, jewel(center, 0.028, 0.044, 0.027, 10), gold)
      b.add(a.enamel, jewel(wall(angle, 0.497, 0.016), 0.021, 0.031, 0.022, 10), k % 2 ? 0x08767c : 0xaf1025)
    }
  } else {
    for (let k = 0; k < 32; k++) {
      const angle = (tau * k) / 32
      b.add(a.silk, rod(wall(angle, 0, 0.008), wall(angle, 1, 0.008), 0.008, 0.008, 7), 0xe2ab61)
    }
    for (let j = 1; j < 10; j++) rim(j / 10, 0.008, j % 2 ? 0xdf9a54 : 0xf0c476, j % 2 ? 0.011 : -0.011)
  }
  for (const sign of [-1, 1]) {
    if (palace) {
      for (const side of [-1, 1]) {
        const hook = wall(sign * (Math.PI / 2 + 0.617 * side), 1)
        const pivot = v(sign * 0.205, cord, 0)
        b.add(a.gold, rod(hook, pivot, 0.004, 0.004, 8), gold)
        for (let k = 0; k < 13; k++)
          b.add(a.gold, jewel(hook.clone().lerp(pivot, k / 13), 0.0086, 0.012, 0.0086, 7), lightGold)
      }
    } else {
      const bow = Array.from({ length: 22 }, (_, i) => {
        const z = 0.301 * (i / 10.5 - 1)
        return v(sign * 0.109, wheel - Math.sqrt(arc * arc - z * z) - floor, z)
      })
      b.wire(a.wood, 0xd7934e, bow, reed, 26, 8)
      for (const edge of [-1, 1])
        b.add(
          a.wood,
          rod(v(sign * 0.109, -0.051, 0.172 * edge), v(sign * 0.109, 0.017, 0.172 * edge), 0.013, 0.014),
          0xb3723a,
        )
    }
  }
  return b.build(palace ? 'Golden cradle' : 'Woven rocker')
}

function posts(a: Art) {
  const b = new Batch()
  for (const side of [-1, 1]) {
    const x = side * 0.286
    b.add(
      a.carving,
      turn(
        [
          [0, 0.11],
          [0.034, 0.11],
          [0.063, 0.076],
          [0.101, 0.055],
          [0.173, 0.059],
          [0.216, 0.038],
          [0.757, 0.034],
          [0.81, 0.06],
          [0.869, 0.071],
          [0.92, 0.052],
          [0.935, 0.021],
        ],
        26,
      ).translate(x, 0, 0),
      gold,
      2,
      5,
    )
    for (const y of [0.053, 0.217, 0.752, 0.81, 0.912])
      b.add(a.gold, ring(y > 0.79 ? 0.061 : y < 0.16 ? 0.081 : 0.041, 0.009, y, 24).translate(x, 0, 0), lightGold)
    b.add(a.enamel, jewel(v(x, 0.948, 0), 0.039, 0.054, 0.039), 0xb60e25)
    b.add(a.gold, rod(v(x, hinge, 0), v(side * 0.197, hinge, 0), 0.023, 0.016), lightGold)
  }
  b.add(a.carving, rod(v(-0.269, 0.031, 0), v(0.269, 0.031, 0), 0.029, 0.029), gold)
  return b.build('Suspension')
}

export async function nursery(h: Hall): Promise<Finale> {
  const palace = h.id === 'birth',
    a = h.art
  const [{ root, frame }, sita] = await Promise.all([
    stage(h, palace ? evening : dawn),
    palace ? undefined : createSita('seated', 'hermitage'),
  ])
  const bed = cradle(a, palace)
  const columns = palace ? posts(a) : undefined
  const diya = palace ? lamp(a) : undefined
  const children = Array.from({ length: palace ? 4 : 2 }, (_, i) => {
    const base = place(root, new T.Group(), 0, 0, 0)
    if (columns) base.add(columns.clone())
    const pivot = place(base, new T.Group(), 0, palace ? hinge : floor, 0)
    const basket = place(pivot, bed.clone(), 0, palace ? -cord : 0, 0)
    const child = sleeper(a, i, palace)
    place(basket, child.body, 0, 0.121, 0)
    const bowl = diya?.clone()
    if (bowl) place(root, bowl, 0, 0, 0, 0.226)
    const wick = bowl && fire(bowl, h.halo, i * 1.75, 1.36)
    wick?.root.position.set(0, 0.332, 0.392)
    return { base, pivot, child, bowl, wick }
  })
  if (sita) place(root, sita.root, 0, 0, -0.321)
  const bloom = lotus(a, 0xb91632, 0xff9da5)
  for (let i = 0; i < 16; i++) {
    const angle = (tau * i) / 16
    place(
      root,
      bloom.clone(),
      (palace ? 1.85 : 1.08) * Math.sin(angle),
      0.006,
      (palace ? 1.43 : 1.02) * Math.cos(angle),
      0.074 + 0.038 * h.random(),
    )
  }
  const fill = place(root, new T.PointLight(0xffc17a, 1.32, 3.25), 0, 1.6, 0.831)
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  return {
    root,
    animate(t, age, aspect) {
      const q = reduce ? 1 : smooth(age, 0, 3.11)
      const portrait = aspect < 1.09
      const short = 1 - smooth(h.host.canvas.clientHeight, 320, 520)
      const small = 1 - smooth(h.host.canvas.clientHeight, 568, 815)
      const narrow = 1 - smooth(h.host.canvas.clientWidth, 504, 844)
      children.forEach(({ base, pivot, child, bowl, wick }, i) => {
        const side = i % 2 ? 1 : -1
        if (bowl && wick) {
          base.position.y = -root.position.y
          base.position.x = portrait ? side * 0.42 : (i - 1.5) * 0.818
          base.position.z = portrait ? (i < 2 ? -0.513 : 0.513) : Math.abs(i - 1.5) * -0.14
          base.rotation.y = -0.104 * base.position.x
          pivot.rotation.x = reduce ? 0 : 0.062 * Math.sin(1.23 * i + age * swingSpeed)
          bowl.position.set(
            portrait ? side * 0.829 : base.position.x,
            0.003,
            base.position.z + (portrait ? -0.233 : 0.515 - 0.164 * short * narrow),
          )
          wick.update(t)
        } else {
          base.position.set(side * 0.335, 0, 0.423)
          base.rotation.y = side * 0.324
          const angle = reduce ? 0 : 0.041 * Math.sin(1.98 * i + age * 3.68)
          pivot.rotation.x = angle
          // Roll the curved runners without a sideways slide at floor contact.
          pivot.position.z = wheel * angle - (wheel - floor) * Math.sin(angle)
          pivot.position.y = wheel - (wheel - floor) * Math.cos(angle) - root.position.y
        }
        child.rest(t)
      })
      fill.intensity = 1.32 + 0.084 * Math.sin(5 * t)
      if (palace) {
        const heading = (portrait ? 0.026 : 0.151) - 0.205 * short + 0.186 * short * narrow + 0.195 * (1 - q)
        frame(
          (1 - q) * -0.328 + 0.027,
          2.96 - 0.194 * q,
          2.533 + q * 0.434,
          heading,
          portrait ? 3.164 : 2.131 + short * 0.466,
          portrait ? 2.234 : 3.805 + 0.23 * (1 - q),
        )
      } else {
        sita?.animate(t, 0.49 + 0.331 * Math.sin(Math.PI * q))
        const heading = T.MathUtils.lerp(0.128 - 0.147 * small, 0.219, smooth(aspect, 0.55, 0.849)) - 0.148 * short
        frame(
          -0.377 + 0.478 * q,
          1.437 - 0.17 * q,
          2.556 + 0.283 * q,
          heading,
          2.201 + 0.624 * short + 0.154 * small,
          1.974 + 0.112 * (1 - q),
        )
      }
    },
  }
}
