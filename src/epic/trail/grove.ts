import * as T from 'three'
import { random, tau, vec } from '../../bow/art'
import { Batch, patch } from '../../bow/shape'
import { broadleaf } from '../../leap/forest'
import { noise } from '../../setu/materials'
import { bendPlant } from '../../setu/wind'
import { instances, normalized, transform, type Land } from './land'
import { ease, night, shore, type Route } from './route'

// A fluted trunk, buttress roots, spreading limbs and hanging aerial roots.
export function tree(art: Pick<Land, 'bark'>, seed: number) {
  const b = new Batch(),
    rng = random(seed),
    tints = [0xa88c68, 0xceb685, 0xb38c61]
  const crowns: T.Vector3[] = []
  function branch(points: T.Vector3[], radius: number, root = false, main = false) {
    const curve = new T.CatmullRomCurve3(points)
    const count = main ? 22 : root ? 8 : 11,
      segments = main ? 19 : 7
    const { normals, binormals } = curve.computeFrenetFrames(count, false)
    const g = patch(segments, count, (u, v) => {
      const i = Math.round(v * count),
        a = u * tau
      const r =
        radius *
        (1 - 0.91 * v ** (root ? 0.83 : 1.41)) *
        (1 + 0.087 * Math.sin(a * 5 + v * 2) + 0.067 * Math.cos(a * 3 - v) + 0.056 * Math.sin(v * 41))
      const flare = main ? 1 + Math.exp(-v * 13) * (0.88 + 0.36 * Math.sin(5 * a)) : 1
      return curve
        .getPointAt(v)
        .addScaledVector(normals[i], Math.cos(a) * r * flare)
        .addScaledVector(binormals[i], Math.sin(a) * r * flare)
    })
    b.add(art.bark, g, tints[seed % 3], Math.max(1, radius * 7), curve.getLength() * 0.55)
  }
  const trunk = [
    vec(0, -0.38, 0),
    vec(),
    vec(0.04, 1.27, -0.12),
    vec(-0.1, 2.91, 0.07),
    vec(0.32, 4.34, 0.38),
    vec(-0.46, 6, 0.63),
    vec(-1, 7.31, 0.72),
  ]
  branch(trunk, 0.46, false, true)
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4 + seed,
      r = 1.21 + rng()
    const p = (d: number, y: number) => vec(Math.cos(a) * d, y, Math.sin(a) * d)
    branch(
      [p(0.16, 0.73 + rng() * 0.4), p(0.45, 0.29), p(0.68, 0.11), p(r * 0.72, 0.043), p(r, -0.26)],
      0.227,
      true,
    )
    const base = trunk[3 + (i % 2)]
    const reach = 1.92 + rng() * 1.11
    const elbow = p(reach * 0.51, base.y + 0.87)
    const tip = p(reach, base.y + 1.4 + rng() * 2.1)
    branch(
      [
        base,
        base
          .clone()
          .lerp(elbow, 0.46)
          .add(vec(0, 0.11, 0.13)),
        elbow,
        p(reach * 0.82, base.y + 1.17),
        tip,
      ],
      0.228,
    )
    crowns.push(tip)
    if (i % 2) continue
    const off = elbow
      .clone()
      .add(p(0.36, 1.34))
      .add(vec(0.92, 0.23, -0.33))
    branch(
      [
        elbow,
        elbow
          .clone()
          .lerp(off, 0.51)
          .add(vec(0.11, 0, 0.12)),
        off,
      ],
      0.093,
    )
    for (let j = 0; j < 4; j++) {
      const s = 0.47 + rng() * 0.55
      const from = p(reach * s, base.y + 1.04)
      const h = 0.48 + rng() * 2
      b.wire(
        art.bark,
        0xb5ad76,
        [
          from.clone().add(vec(0, 0.66, 0)),
          from,
          from.clone().add(vec(0.053, -h * 0.58, 0.063)),
          from.clone().add(vec(0.04, -h, -0.027)),
        ],
        0.009 + rng() * 0.013,
        7,
        4,
      )
    }
  }
  return { trunk: b.build('Banyan'), crowns }
}

function leafMat(route: Route, art: Land) {
  const rng = random(462)
  const b = new Batch()
  const bloom = route.id === 'ashoka',
    gold = route.id === 'deer' || route.id === 'bharata'
  const palette = bloom
    ? [0xe14631, 0xff5916, 0xffad1d]
    : gold
      ? [0xd29b26, 0xecac2e, 0xc7670d, 0x994d14]
      : [0xc1912d, 0xb24924, 0x966423, 0xe29f36]
  for (let i = 0; i < 20; i++) {
    const a = rng() * tau,
      length = 0.046 + 0.082 * rng(),
      width = length * (0.18 + 0.25 * rng())
    const x = (rng() - 0.5) * 0.68,
      z = (rng() - 0.5) * 0.58
    const leaf = patch(2, 3, (u, v) =>
      vec(
        (u - 0.5) * width * Math.sin(Math.PI * v) ** 0.6,
        0.004 + 0.004 * Math.cos(6 * v) + 0.008 * Math.abs(u - 0.5),
        length * (v - 0.5),
      ),
    )
    b.add(art.silk, leaf.rotateY(a).translate(x, 0.002, z), palette[i % palette.length])
  }
  return b.build('Petals', false).children[0] as T.Mesh
}

function grasses(route: Route) {
  const { id } = route,
    rng = random(23),
    g = new T.BufferGeometry()
  const xyz: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  for (let j = 0; j < 48; j++) {
    const a = j * 2.39996,
      x = 0.37 * (rng() - 0.5),
      z = 0.36 * (rng() - 0.5),
      l = 0.168 + rng() * 0.25
    const color = new T.Color().setHSL(
      0.17 + rng() * 0.105,
      0.35 + 0.42 * rng(),
      0.21 + 0.24 * rng(),
      T.SRGBColorSpace,
    )
    const lean = rng() * 0.97 + 0.21
    for (let k = 0; k < 3; k++) {
      const h = k / 2,
        w = (1 - h * h) * (0.006 + 0.009 * rng())
      const i = xyz.length / 3
      for (const side of [-1, 1]) {
        xyz.push(
          x + Math.sin(a) * l * h * h * lean + Math.cos(a) * w * side,
          l * (h - 0.27 * h * h),
          z + Math.cos(a) * l * h * h * lean - Math.sin(a) * w * side,
        )
        colors.push(
          ...color
            .clone()
            .multiplyScalar(0.19 + 1.31 * h)
            .toArray(),
        )
      }
      if (k) indices.push(i - 2, i - 1, i, i - 1, i + 1, i)
    }
  }
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  const mat = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    roughness: 0.84,
    emissive: night(id) ? 0x010300 : 0x0b1502,
  })
  return new T.Mesh(g, mat)
}

export function forest(route: Route, art: Land) {
  const { scene, id, end } = route,
    rng = random(1287 + id.charCodeAt(0) * 139 + id.length * 71)
  const royal = id === 'horse',
    road = id === 'exile',
    river = shore(id),
    climb = id === 'sampati',
    red = id === 'trail' || id === 'sampati'
  const trunk = tree(art, id.length + 4)
  const trees: T.Matrix4[] = [],
    crowns: T.Matrix4[] = [],
    growth: T.Matrix4[] = [],
    litter: T.Matrix4[] = []
  const crown = broadleaf(art.leaves!)
  crown.material.emissiveIntensity = night(id) ? 0.19 : red ? 0.55 : 1
  if (red) crown.material.color.setHex(0xf5b568)
  if (id === 'ashoka') crown.material.color.setHex(0x83b9a4)
  const minimum = road
    ? 6.56
    : royal
      ? 4.63
      : river
        ? id === 'chitrakuta'
          ? 6.72
          : 8.48
        : id === 'panchavati'
          ? 3.91
          : climb
            ? 4.64
            : 3.44
  function plant(x: number, s: number, h: number, yaw: number) {
    const frame = transform(route.point(x, s, -0.18), yaw, h, h * (0.91 + 0.3 * rng()), h)
    trees.push(frame)
    trunk.crowns.forEach((tip, i) => {
      if (Math.abs(x) > 8 && i % 2) return
      const extent = 2.37 + rng() * 2.31
      crowns.push(
        frame
          .clone()
          .multiply(transform(tip.clone().add(vec(0, -1.67, 0)), rng() * tau, extent, 3.2 + rng() * 1.47, extent)),
      )
    })
  }
  for (const side of [-1, 1]) {
    if (side === 1 && climb) continue
    for (let row = 0; row < 3; row++)
      for (let s = -1 + rng() * 3; s < end + 14; s += 3.76 + 2.56 * rng()) {
        const x = side * (minimum + 1.9 * rng() + row * 3.51)
        if (road && s < 54) continue
        plant(x, s, (0.68 + rng() * 0.87) * (row === 1 ? 1.23 : 1), tau * rng())
      }
  }
  if (!climb)
    for (let i = 0; i < 15; i++)
      plant((rng() - 0.5) * 18, end + (road ? 17 : 9) + rng() * 7, 0.61 + rng() * 0.69, tau * rng())
  // Cull a stretch at a time. Otherwise the GPU still draws every tree behind the camera.
  function stretch(source: T.Mesh, sites: T.Matrix4[], shadow = true, depth?: T.MeshDepthMaterial) {
    const length = end > 40 ? 21 : 64
    const cells = new Map<number, T.Matrix4[]>()
    for (const m of sites) {
      const start = Math.max(0, Math.floor(-m.elements[14] / length) * length)
      if (!cells.has(start)) cells.set(start, [])
      cells.get(start)!.push(m)
    }
    const far = scene.fog instanceof T.FogExp2 ? 2.26 / scene.fog.density : route.camera.far
    for (const [start, group] of cells) {
      const mesh = instances(scene, source, group, shadow)
      mesh.receiveShadow = true
      if (depth) mesh.customDepthMaterial = depth
      route.animations.push(() => {
        const s = -route.camera.position.z
        mesh.visible = s < start + length + 9 && s + far + 6 > start
        mesh.castShadow = shadow && s + 32 > start
      })
    }
  }
  stretch(trunk.trunk.children[0] as T.Mesh, trees)
  const clock = { value: 0 }
  route.animations.push((t) => (clock.value = t))
  function sway(source: T.Mesh, sites: T.Matrix4[], shadows = true) {
    if (!sites.length) return
    const mat = source.material as T.MeshStandardMaterial
    bendPlant(mat, 'brush', clock)
    if (shadows) {
      const depth = new T.MeshDepthMaterial({
        depthPacking: T.RGBADepthPacking,
        map: mat.map,
        alphaTest: mat.alphaTest,
        side: mat.side,
      })
      bendPlant(depth, 'brush', clock)
      stretch(source, sites, true, depth)
    } else stretch(source, sites, false)
  }
  sway(crown, crowns)
  const plants = [art.plants[2], art.plants[3], art.plants[4], art.plants[7]]
  const shrubs = plants.map(() => [] as T.Matrix4[])
  const rocks = art.rocks.slice(0, 3).map(() => [] as T.Matrix4[])
  for (let i = 0; i < (end + 10) * (climb ? 4 : 7); i++) {
    const s = rng() * (end + 10),
      side = rng() > 0.5 ? 1 : -1
    if (climb && side > 0 && rng() > 0.13) continue
    const bank = road ? 5.51 : royal ? 2.98 : river ? minimum - 0.33 : 2.24
    if (road && s < 52) continue
    const x = side * (bank + 6.8 * rng() ** 1.92)
    const w = (0.55 + 1.51 * rng()) * (1 + 0.97 * ease((Math.abs(x) - bank) * 0.4))
    shrubs[i % shrubs.length].push(
      transform(route.point(x, s, -0.074), rng() * tau, w, w * (0.34 + 0.29 * rng()), w),
    )
  }
  for (let i = 0; i < (end + 6) * 1.67; i++) {
    const s = rng() * (end + 7),
      side = rng() > 0.5 ? 1 : -1
    if (road && s < 52) continue
    const x = side * (minimum - 0.57 + rng() * 6.4)
    const d = 0.51 + rng() ** 2 * 3.8
    rocks[i % 3].push(transform(route.point(x, s, -0.21 * d), rng() * tau, d, d * (0.33 + rng() * 0.48), d * 0.81))
  }
  for (let i = 0; i < (end + 6) * 23; i++) {
    const s = rng() * (end + 6),
      side = rng() > 0.5 ? 1 : -1
    if (road && s < 52) continue
    const verge =
      (road ? 4.13 : royal ? 2.12 : river ? minimum - 0.42 : climb ? 2 : 1.71) +
      (0.61 * noise(s * 1.23, side) - 0.1)
    const x = side * (verge + 2.77 * rng() ** 1.87)
    const h = 0.38 + 1.26 * rng() ** 2
    growth.push(transform(route.point(x, s, -0.043), rng() * tau, 1.41, h, 1.19))
    if (i % 3 || river || climb || road) continue
    const u = side * (0.51 + rng() * 1.87)
    const matrix = transform(route.point(u, s, 0.008), rng() * tau, 0.7 + rng() * 0.61)
    const dx = (route.height(u + 0.08, s) - route.height(u - 0.08, s)) / 0.16
    const dz = (route.height(u, s + 0.08) - route.height(u, s - 0.08)) / 0.16
    const q = new T.Quaternion().setFromUnitVectors(vec(0, 1, 0), vec(-dx, 1, dz).normalize())
    const tilt = new T.Matrix4().makeRotationFromQuaternion(q)
    const at = route.point(u, s, 0.008)
    matrix.setPosition(0, 0, 0).premultiply(tilt).setPosition(at)
    litter.push(matrix)
  }
  if (litter.length) stretch(leafMat(route, art), litter, false)
  sway(grasses(route), growth, false)
  shrubs.forEach((sites, i) => {
    const bush = normalized(plants[i])
    const m = plants[i].material
    m.map!.anisotropy = 4
    m.alphaTest = 0.41
    m.alphaToCoverage = true
    m.emissiveMap = m.map
    m.emissive.setRGB(0.15, 0.17, 0.073).multiplyScalar(night(id) ? 0.21 : 1)
    sway(bush, sites)
  })
  rocks.forEach((sites, i) => stretch(normalized(art.rocks[i]), sites))
}
