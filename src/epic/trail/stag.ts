import * as T from 'three'
import { paint, random, tau, vec } from '../../bow/art'
import { Batch, jewel, patch, rod } from '../../bow/shape'
import { clamp, ease, mix, type Route } from './route'
import { Strands, legSkin, shortCoat, sideEye } from '../creature'

export type Pasture = Pick<Route, 'scene' | 'halo' | 'surface' | 'height' | 'point' | 'time'>
type StagStage = Pasture & Pick<Route, 'spark'>
type Deer = 'Maricha' | 'buck' | 'hind'

// Rings run from rump to breast. The fourth column is the half width of the body.
export function form(rings: number[][], count = 32, sides = 24) {
  const centres = new T.CatmullRomCurve3(rings.map(([x, y, h]) => vec(x, y, h)))
  const radii = new T.CatmullRomCurve3(rings.map(([x, y, , w]) => vec(x, y, w)))
  return patch(count, sides, (u, v) => {
    const c = centres.getPoint(u),
      r = radii.getPoint(u).z,
      a = tau * v
    return vec(c.x, c.y - c.z * Math.cos(a), r * Math.sin(a))
  })
}

function hide(enchanted: boolean) {
  const rng = random(53)
  const map = paint(768, 512, (c) => {
    const tone = c.createLinearGradient(0, 0, 0, 512)
    for (const [k, rgb] of [
      [0, enchanted ? '#183a88' : '#ffefc3'],
      [0.052, enchanted ? '#3574bc' : '#ffefc3'],
      [0.111, enchanted ? '#fff7d7' : '#fada8b'],
      [0.21, '#d78b32'],
      [0.36, '#a65011'],
      [0.484, '#9a4008'],
      [0.5, '#542004'],
      [0.516, '#9a4008'],
      [0.64, '#a65011'],
      [0.79, '#d78b32'],
      [0.889, enchanted ? '#e78271' : '#fada8b'],
      [0.948, enchanted ? '#3574bc' : '#ffefc3'],
      [1, enchanted ? '#183a88' : '#ffefc3'],
    ] as const)
      tone.addColorStop(k, rgb)
    c.fillStyle = tone
    c.fillRect(0, 0, 768, 512)
    for (const side of [-1, 1])
      for (let j = 0; j < 6; j++)
        for (let i = 0; i < 15; i++) {
          if (rng() < 0.22 + 0.06 * j) continue
          const x = 99 + (i + 0.41 * rng()) * 39
          const y = 256 + side * (22 + j * 25 + 16 * rng() + 11 * Math.sin(x * 0.012 + j * 0.34))
          const size = 2.4 + 4.9 * rng()
          const halo = c.createRadialGradient(x, y, size * 0.36, x, y, size * 1.26)
          halo.addColorStop(0, enchanted ? '#fffefe' : '#fff2cf')
          halo.addColorStop(0.67, enchanted ? '#ebf4ff' : '#fce9bd')
          halo.addColorStop(1, '#fff7e100')
          c.fillStyle = halo
          c.beginPath()
          c.ellipse(x, y, size * 1.51, size, 0.17 * rng(), 0, tau)
          c.fill()
        }
    for (let i = 0; i < 39400; i++) {
      const x = rng() * 768,
        y = rng() * 512
      c.strokeStyle = rng() < 0.5 ? '#fff1b425' : '#5a160121'
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + 3 + 9 * rng(), y + (y - 256) * 0.019)
      c.stroke()
    }
  })
  map.anisotropy = 4
  return new T.MeshStandardMaterial({
    map,
    metalness: enchanted ? 0.086 : 0,
    roughness: 0.62,
    bumpMap: map,
    bumpScale: 0.0014,
    emissive: 0xffd08c,
    emissiveMap: map,
    emissiveIntensity: enchanted ? 0.079 : 0,
  })
}

function face(gilt: T.Material, fine: T.Material, fur: T.Material, kind: Deer) {
  const enchanted = kind === 'Maricha'
  const b = new Batch()
  const muzzle = form(
    [
      [-0.126, 0.003, 0.004, 0.004],
      [-0.108, 0.012, 0.071, 0.053],
      [-0.042, 0.009, 0.097, 0.086],
      [0.026, -0.003, 0.089, 0.081],
      [0.08, -0.019, 0.069, 0.061],
      [0.134, -0.041, 0.057, 0.047],
      [0.185, -0.061, 0.049, 0.043],
      [0.21, -0.068, 0.042, 0.038],
      [0.232, -0.068, 0.012, 0.014],
    ],
    54,
    42,
  )
  b.add(fur, muzzle)
  const cheek = new T.Color(),
    rose = new T.Color(0x9a3445),
    blue = new T.Color(0x2a50a3),
    ivory = new T.Color(0xffeacc)
  const brown = new T.Color(0x4b2516)
  const { position, color } = muzzle.attributes
  const ridge = (value: number, width: number) => Math.exp(-((value / width) ** 2))
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i)
    const socket = ridge(x - 0.038, 0.036) * ridge(y - 0.013, 0.029)
    const eyeStripe = ridge(y + 0.239 * (x - 0.012) - 0.044, 0.011) * ridge(x - 0.042, 0.054)
    const snout = ridge(x - 0.184, 0.093) * ridge(y + 0.061, 0.019)
    const lower = 1 - T.MathUtils.smoothstep(y, -0.11, -0.071)
    const gum = ridge(y + 0.079, 0.018) * ridge(x - 0.177, 0.035)
    cheek.setHex(0xc97223).lerp(brown, 0.71 * socket + 0.37 * snout)
    if (enchanted) {
      const spot = ridge(x - 0.021, 0.041) * ridge(y + 0.034, 0.024)
      const blaze = T.MathUtils.smoothstep(y + 0.472 * x, 0.033, 0.077) * ridge(z, 0.022)
      cheek.lerp(z > 0 ? rose : blue, 0.927 * spot).lerp(ivory, 0.713 * blaze)
    }
    cheek
      .lerp(ivory, Math.max(lower, 0.52 * eyeStripe, 0.4 * gum))
      .multiplyScalar(0.891 + 0.12 * Math.cos(x * 66 + y * 33))
    color.setXYZ(i, cheek.r, cheek.g, cheek.b)
    position.setZ(i, z * (1 - 0.094 * socket + 0.059 * eyeStripe + 0.087 * gum))
  }
  muzzle.computeVertexNormals()
  const nose = patch(32, 16, (u, v) => {
    const a = tau * u,
      k = v * Math.PI
    const width = 0.043 * (0.91 - 0.307 * Math.cos(2 * k))
    return vec(
      0.212 + 0.024 * Math.cos(a) * Math.sin(k),
      -0.059 + 0.022 * Math.cos(k),
      width * Math.sin(a) * Math.sin(k),
    )
  })
  b.add(fine, nose, 0x261617)
  const whiskers = new Strands(),
    rng = random(71)
  for (const sign of [-1, 1]) {
    const p = (x: number, y: number, z: number) => vec(x, y, z * sign)
    sideEye(b, fine, p(0.034, 0.014, 0.071), 0.028, sign)
    b.add(fine, jewel(p(0.225, -0.056, 0.038), 0.006, 0.004, 0.011), 0x080506)
    b.wire(
      fine,
      0x532614,
      [p(0.12, -0.076, 0.035), p(0.165, -0.084, 0.042), p(0.204, -0.085, 0.037), p(0.221, -0.087, 0.023)],
      0.0026,
      9,
    )
    for (let j = 0; j < 15; j++) {
      const x = 0.144 + 0.057 * rng(),
        y = -0.08 + 0.019 * rng()
      whiskers.add(
        p(x, y, 0.039),
        p(x + 0.016, y - 0.01, 0.052),
        p(x + 0.039 * rng(), y - 0.012 - 0.027 * rng(), 0.064 + 0.018 * rng()),
        vec(0.00031, 0.00028, 0),
        0xbca28b,
        3,
      )
    }
    if (kind === 'hind') continue
    function antler(nodes: T.Vector3[], base: number) {
      const curve = new T.CatmullRomCurve3(nodes)
      const frames = curve.computeFrenetFrames(18, false)
      const stem = patch(9, 18, (u, v) => {
        const a = u * tau,
          i = Math.round(v * 18),
          r = base * (1 - v ** 2.1) * (0.91 + 0.09 * Math.cos(5 * a + 0.72 * v) + 0.062 * Math.sin(54 * v))
        return curve
          .getPointAt(v)
          .addScaledVector(frames.normals[i], r * Math.cos(a))
          .addScaledVector(frames.binormals[i], r * Math.sin(a))
      })
      b.add(gilt, stem, enchanted ? 0xffcb57 : 0x92643b)
      if (enchanted) {
        const pigment = stem.attributes.color
        const sapphire = new T.Color(0x103799)
        for (let i = 0; i < pigment.count; i++) {
          const t = stem.attributes.uv.getY(i)
          const dye = cheek.setHex(0xffcb57).lerp(sapphire, T.MathUtils.smoothstep(t, 0.61, 0.82))
          pigment.setXYZ(i, dye.r, dye.g, dye.b)
        }
      }
    }
    antler(
      [
        p(-0.043, 0.09, 0.049),
        p(-0.045, 0.169, 0.08),
        p(-0.09, 0.259, 0.144),
        p(-0.214, 0.354, 0.194),
        p(-0.302, 0.454, 0.18),
        p(-0.324, 0.571, 0.146),
      ],
      0.022,
    )
    antler([p(-0.049, 0.156, 0.083), p(0.05, 0.242, 0.112), p(0.092, 0.36, 0.129)], 0.014)
    antler([p(-0.208, 0.354, 0.192), p(-0.168, 0.418, 0.224), p(-0.142, 0.513, 0.211)], 0.014)
    b.add(gilt, jewel(p(-0.043, 0.112, 0.055), 0.029, 0.018, 0.027), 0xd78c2a)
  }
  whiskers.build(b, fine)
  const head = b.build('Maricha')
  for (const sign of [-1, 1]) {
    const parts = new Batch()
    for (const outer of [true, false]) {
      const ear = patch(19, 16, (u, v) => {
        const k = (u - 0.5) * 2,
          l = outer ? 0.186 : 0.158
        const width = Math.sin(v * Math.PI) ** 0.72 * (outer ? 0.049 : 0.035)
        return vec(
          -(outer ? 0.067 : 0.043) * v + 0.037 * k * k * Math.sin(v * Math.PI) + (outer ? 0 : 0.002),
          v * 0.112 + width * k,
          sign * v * l,
        )
      })
      parts.add(fine, ear, enchanted ? (outer ? 0x19367c : 0x629ed3) : outer ? 0xc16a1a : 0xffcf99)
    }
    const tufts = new Strands()
    for (let i = 0; i < 84; i++) {
      const f = 0.08 + 0.769 * rng()
      const k = rng() - 0.5
      const a = vec(-0.047 * f + 0.016 * k * k, 0.111 * f + 0.066 * k, 0.167 * f * sign)
      const tone = enchanted ? (i % 2 ? 0x68a3ca : 0xb1d7f1) : 0xf9debd
      tufts.add(
        a,
        a.clone().add(vec(0.011, 0.003, 0.012 * sign)),
        a.clone().add(vec(0.014 * rng(), 0.017 * k, 0.033 * sign)),
        vec(0.001, 0.00094, 0),
        tone,
        3,
      )
    }
    tufts.build(parts, fine)
    const ear = parts.build('Ear')
    ear.position.set(-0.078, 0.059, sign * 0.058)
    head.add(ear)
  }
  return head
}

function limb(gilt: T.Material, fine: T.Material, fur: T.Material, front: boolean, sign: number, enchanted: boolean) {
  const root = new T.Group()
  const widths = front
    ? [
        0.036, 0.069, 0.077, 0.069, 0.058, 0.047, 0.042, 0.042, 0.046, 0.037, 0.028, 0.022, 0.024, 0.026, 0.019, 0.015,
        0.014, 0.019, 0.022, 0.016,
      ]
    : [
        0.045, 0.113, 0.124, 0.114, 0.095, 0.071, 0.052, 0.051, 0.051, 0.041, 0.032, 0.026, 0.025, 0.026, 0.021, 0.017,
        0.016, 0.02, 0.022, 0.017,
      ]
  const phases = [
    0, 0.05, 0.093, 0.146, 0.201, 0.254, 0.298, 0.333, 0.374, 0.437, 0.506, 0.568, 0.616, 0.659, 0.718, 0.811, 0.913,
    0.958, 0.986, 1,
  ]
  const ivory = new T.Color(0xf9c66d),
    ginger = new T.Color(0xcb7721),
    brown = new T.Color(0x783b1c)
  const skin = legSkin(widths, phases, (j, a) => {
    const inner = 0.5 - 0.5 * sign * Math.sin(a)
    const stripe = Math.sin(a * 3 + j * 0.11)
    const sock = ease((j - 13) / 3)
    return ginger
      .clone()
      .lerp(ivory, 0.66 * sock + 0.27 * (1 - ease(j / 7)))
      .lerp(brown, inner * 0.51)
      .multiplyScalar(0.793 + 0.133 * stripe + 0.05 * Math.cos(a * 4) + 0.116 * Math.sin(j * 0.94))
  })
  const mesh = new T.Mesh(skin.geometry, fur)
  mesh.frustumCulled = false
  mesh.castShadow = mesh.receiveShadow = true
  root.add(mesh)
  const shoe = new Batch()
  shoe.add(gilt, rod(vec(-0.014, 0.084, 0), vec(0.006, 0.033, 0), 0.021, 0.016), 0xce7825)
  for (const s of [-1, 1])
    shoe.add(fine, jewel(vec(0.014, 0.022, s * 0.012), 0.034, 0.022, 0.012), enchanted ? 0x202969 : 0x30241a)
  const hoof = shoe.build('Cloven hoof')
  root.add(hoof)
  const origin = vec(front ? 0.285 : -0.317, front ? 0.807 : 0.833, sign * 0.094)
  const plant = vec()
  let planted = false
  const top = vec(),
    knee = vec(),
    heel = vec(),
    ankle = vec()
  skin.curve.points.push(top, knee, heel, ankle)
  function update(route: Pick<Route, 'surface'>, phase: number, run: number, rise: number, group: T.Group) {
    const t = (phase + (front ? 0.54 : 0) + (sign > 0 ? 0.109 : 0)) % 1
    const stance = 0.183,
      flight = clamp((t - stance) / (1 - stance), 0, 1)
    const sweep = flight
      ? -0.255 * Math.cos(Math.PI * flight) - 0.18 * Math.sin(tau * flight)
      : (0.5 - t / stance) * 0.51
    const height = Math.sin(flight * Math.PI) * (0.178 + 0.12 * Math.cos(Math.PI * (flight - 0.12)))
    const rest = sign * (front ? 0.061 : -0.066) * (1 - run)
    const reach = vec(origin.x + (front ? 0.024 : -0.049) + sweep * run + rest, 0, origin.z + 0.01 * sign)
    const world = group.localToWorld(reach)
    const contact = t <= stance && run > 0.98
    if (contact && planted) world.copy(plant)
    world.y = route.surface(world.x, world.z) + height * run
    if (contact) plant.copy(world)
    planted = contact
    group.worldToLocal(world)
    ankle.copy(world).add(vec(-0.014, 0.072, 0))
    top.copy(origin)
    top.y += rise
    const flex = Math.sin(Math.PI * flight) * run
    knee.lerpVectors(top, ankle, 0.348)
    knee.x += (front ? -0.063 : 0.112) + run * (front ? -0.063 : 0.091) * Math.cos(tau * t)
    heel.lerpVectors(knee, ankle, 0.482)
    heel.x += front ? 0.027 + 0.144 * flex : -0.092 - 0.075 * flex
    heel.y += flex * (front ? 0.019 : -0.034)
    skin.update()
    hoof.position.copy(world)
    hoof.rotation.z = -flex * 0.62
  }
  return { root, update }
}

export function stag(route: StagStage, kind: Deer = 'Maricha') {
  const enchanted = kind === 'Maricha'
  const group = new T.Group(),
    body = new T.Group()
  const shadow = new T.Mesh(
    new T.PlaneGeometry(2.47, 1.34).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      color: 0x130703,
      map: route.halo,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  )
  group.add(shadow)
  route.scene.add(group)
  group.add(body)
  const gilt = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: enchanted ? 0.04 : 0,
    roughness: 0.734,
    emissive: 0xffb652,
    emissiveIntensity: enchanted ? 0.028 : 0,
  })
  const fine = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.4 })
  const back = form(
    [
      [-0.526, 0.747, 0.011, 0.012],
      [-0.49, 0.77, 0.116, 0.112],
      [-0.398, 0.765, 0.191, 0.171],
      [-0.289, 0.781, 0.174, 0.164],
      [-0.125, 0.767, 0.151, 0.141],
      [0.016, 0.74, 0.195, 0.177],
      [0.204, 0.747, 0.217, 0.177],
      [0.35, 0.772, 0.186, 0.147],
      [0.416, 0.82, 0.151, 0.118],
      [0.452, 0.821, 0.079, 0.065],
      [0.464, 0.819, 0.006, 0.005],
    ],
    52,
    36,
  )
  const coat = new T.Mesh(back, hide(enchanted))
  const fur = shortCoat()
  if (!enchanted) {
    const tint = new T.Color(kind === 'hind' ? 0xe5c6b2 : 0xd1b8a5)
    for (const mat of [coat.material, gilt, fine, fur]) mat.color.multiply(tint)
  }
  const chest = back.attributes.position
  for (let i = 0; i < chest.count; i++) {
    const x = chest.getX(i),
      y = chest.getY(i),
      z = chest.getZ(i)
    const thigh = Math.exp(-(((x + 0.339) / 0.146) ** 2))
    const shoulder = Math.exp(-(((x - 0.338) / 0.147) ** 2))
    chest.setZ(i, z * (1 + 0.097 * thigh + 0.105 * shoulder))
    chest.setY(i, y - 0.022 * thigh * (1 - ease((y - 0.57) / 0.211)))
  }
  back.computeVertexNormals()
  coat.castShadow = coat.receiveShadow = true
  body.add(coat)
  const tail = new T.Mesh(
    form([
      [-0.22, 0.052, 0.002, 0.003],
      [-0.15, 0.016, 0.044, 0.036],
      [-0.087, 0.015, 0.046, 0.048],
      [0.015, 0.0, 0.028, 0.03],
    ]),
    new T.MeshStandardMaterial({ color: 0xffde8e, metalness: 0.18, roughness: 0.51 }),
  )
  if (enchanted) {
    const colours = [0x7247ab, 0x175ca2, 0x38a490, 0xffeaa4, 0xffaa37, 0xc34730].map((hex) => new T.Color(hex))
    const p = tail.geometry.attributes.position
    const pigment = new T.BufferAttribute(new Float32Array(3 * p.count), 3)
    const c = new T.Color()
    for (let i = 0; i < p.count; i++) {
      const u = clamp((p.getX(i) + 0.214) / 0.216, 0, 1) * 5
      const j = Math.min(4, Math.floor(u))
      c.copy(colours[j]).lerp(colours[j + 1], u - j)
      pigment.setXYZ(i, c.r, c.g, c.b)
    }
    tail.material.color.setHex(0xffffff)
    tail.material.vertexColors = true
    tail.geometry.setAttribute('color', pigment)
  }
  const tuft = new Strands(),
    fiber = new Batch(),
    rnd = random(521)
  for (let i = 0; i < 308; i++) {
    const a = i * 2.4
    const light = i % 2 === 0
    const x = 0.124 + 0.093 * rnd(),
      y = 0.022 * Math.cos(a),
      z = 0.039 * Math.sin(a)
    const root = vec(-0.047, 0.012 + y * 0.651, z * 0.7)
    const tip = vec(-x - 0.024, 0.05 + y * 1.23, z * 0.683)
    const shade = enchanted ? (light ? 0x487780 : 0x775b8e) : light ? 0xe6be83 : 0xe8d3b1
    tuft.add(root, vec(-0.156, 0.016 + y * 1.82, z * 1.234), tip, vec(0.00076, 0.0014, 0.0007), shade, 5)
  }
  tuft.build(fiber, fine)
  tail.add(fiber.build('Brush'))
  tail.position.set(-0.467, 0.852, 0)
  body.add(tail)
  const neck = new Batch()
  const nape = neck.add(
    fur,
    form([
      [-0.106, 0, 0.001, 0.001],
      [-0.053, 0.022, 0.103, 0.098],
      [0.016, 0.043, 0.152, 0.126],
      [0.093, 0.063, 0.145, 0.113],
      [0.193, 0.095, 0.103, 0.09],
      [0.317, 0.112, 0.078, 0.067],
      [0.411, 0.108, 0.075, 0.065],
      [0.475, 0.11, 0.045, 0.045],
    ]),
    0xe39824,
  )
  // Carry the dark dorsal stripe and pale throat over the moving neck.
  const ivory = new T.Color(0xffdeb1),
    brown = new T.Color(0x8a3c14),
    shade = new T.Color()
  const { uv, color } = nape.attributes
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i),
      h = Math.cos(tau * uv.getY(i))
    const bib = T.MathUtils.smoothstep(h + 0.04 * Math.sin(40 * u), 0.43, 0.93)
    shade
      .setHex(0xda8122)
      .lerp(brown, T.MathUtils.smoothstep(-h, 0.09, 0.99))
      .lerp(ivory, bib)
    shade.multiplyScalar(1 - 0.43 * T.MathUtils.smoothstep(u, 0.8, 0.91))
    color.setXYZ(i, shade.r, shade.g, shade.b)
  }
  const ruff = random(17),
    down = new Strands()
  for (let i = 0; i < 287; i++) {
    const z = 0.106 * (ruff() - 0.5)
    const x = 0.127 + 0.261 * ruff()
    const y = 0.589 * x - 0.138 + 4 * z * z - 0.986 * (x - 0.126) ** 2
    down.add(
      vec(x, y + 0.011, z),
      vec(x - 0.025, y - 0.021, z * 1.16),
      vec(x - 0.029 - 0.043 * ruff(), y - 0.034 - 0.025 * ruff(), z * 1.08),
      vec(0.00058, 0.00068, 0.00061),
      ruff() > 0.43 ? 0xffdca4 : 0xe7ad67,
      4,
    )
  }
  down.build(neck, fine)
  const throat = neck.build('Neck')
  throat.position.set(0.337, 0.825, 0)
  body.add(throat)
  const head = face(gilt, fine, fur, kind)
  head.position.set(0.434, 0.11, 0)
  throat.add(head)
  const legs = [
    limb(gilt, fine, fur, false, 1, enchanted),
    limb(gilt, fine, fur, false, -1, enchanted),
    limb(gilt, fine, fur, true, 1, enchanted),
    limb(gilt, fine, fur, true, -1, enchanted),
  ]
  for (const leg of legs) group.add(leg.root)
  if (enchanted) {
    const aura = route.spark(0xffb220, 2.15)
    aura.position.set(-0.09, 0.81, -0.08)
    aura.material.opacity = 0.083
    const light = new T.PointLight(0xffc579, 0.437, 3.4, 1.7)
    light.position.set(0.05, 0.97, 0.41)
    body.add(aura, light)
  }
  return (x: number, s: number, yaw: number, speed: number, travel: number) => {
    const t = route.time,
      run = ease(speed / 4.5)
    const cycle = (travel / 2.8) % 1
    const dip = run * Math.sin((cycle + 0.34) * tau)
    const rise = 0.072 * dip + 0.015 * run + 0.004 * Math.sin(3 * t)
    group.position.copy(route.point(x, s))
    group.rotation.y = yaw
    shadow.position.y = 0.032
    shadow.rotation.z = (route.height(x, s + 0.1) - route.height(x, s - 0.1)) * 5
    shadow.material.opacity = 0.83 - rise
    body.position.y = rise
    body.rotation.z = -0.084 * run * Math.sin((cycle + 0.084) * tau)
    throat.rotation.z = 1.02 - 0.418 * run + 0.047 * dip + 0.024 * Math.sin(3 * t)
    head.rotation.z = -throat.rotation.z - 0.046 + 0.081 * dip
    head.rotation.order = 'ZYX'
    head.rotation.y = mix(-0.61 + 0.21 * Math.sin(t * 1.61), 0.16 * Math.sin(t * 2.3), run)
    for (const [i, ear] of head.children.slice(-2).entries())
      ear.rotation.x = (i ? 1 : -1) * (0.28 + 0.14 * Math.sin(4 * t + i) + 0.16 * run)
    tail.rotation.z = mix(enchanted ? -0.74 : 0.93, -0.33, run) + 0.16 * Math.sin(6 * t)
    for (const leg of legs) leg.update(route, cycle, run, rise, group)
  }
}
