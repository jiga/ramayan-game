import * as T from 'three'
import { paint, random, tau } from '../bow/art'
import { type Batch, patch } from '../bow/shape'

// Curved roots sit inside the gum. The narrow ridges run from the root to the tip.
export function fang(batch: Batch, material: T.Material, base: T.Vector3, tip: T.Vector3, radius: number, bow: number) {
  const tooth = patch(14, 13, (u, t) => {
    const a = tau * u
    const w = radius * (1 - t ** 1.55) * (0.95 + 0.035 * Math.cos(a * 4 + 1.5 * t) + 0.015 * Math.sin(10 * a))
    const p = base.clone().lerp(tip, t)
    p.x += w * Math.sin(a)
    p.z += w * 0.76 * Math.cos(a) + bow * 4 * t * (1 - t)
    return p
  })
  batch.add(material, tooth)
  const { color, uv } = tooth.attributes
  const tint = new T.Color(),
    enamel = new T.Color(0xe8c990)
  for (let i = 0; i < color.count; i++) {
    const t = uv.getY(i)
    tint.setHex(0x582920).lerp(enamel, T.MathUtils.smoothstep(t, 0.09, 0.57))
    tint.multiplyScalar(0.91 + 0.054 * Math.cos(tau * uv.getX(i) * 8) + 0.11 * t)
    color.setXYZ(i, tint.r, tint.g, tint.b)
  }
}

// Paint the iris and limbus in the plane of the pupil, then project them onto the cornea.
export function cornea(slit: boolean) {
  const rnd = random(37)
  const map = paint(384, 384, (c) => {
    c.translate(192, 192)
    const iris = c.createRadialGradient(0, 0, 12, 0, 0, 194)
    iris.addColorStop(0, '#441704')
    iris.addColorStop(0.26, '#ffb432')
    iris.addColorStop(0.44, slit ? '#d65512' : '#e68216')
    iris.addColorStop(0.652, '#673219')
    iris.addColorStop(0.689, '#341305')
    iris.addColorStop(0.721, slit ? '#902c14' : '#b7702f')
    iris.addColorStop(1, '#37191b')
    c.fillStyle = iris
    c.fillRect(-192, -192, 384, 384)
    c.save()
    for (let i = 0; i < 1140; i++) {
      const r = 21 + rnd() * 54
      c.rotate(0.1217)
      c.strokeStyle = rnd() > 0.45 ? '#ffde894c' : '#30090173'
      c.lineWidth = 0.45 + rnd() * 1.46
      c.beginPath()
      c.moveTo(r, 0)
      c.quadraticCurveTo(79, 8 * rnd() - 4, r + 23 + (104 - r) * rnd(), 3.4)
      c.stroke()
    }
    c.restore()
    c.fillStyle = '#13080a'
    c.beginPath()
    c.ellipse(0, 0, slit ? 22 : 51, slit ? 107 : 55, 0, 0, tau)
    c.fill()
    const shade = c.createLinearGradient(0, -165, 0, 167)
    shade.addColorStop(0, '#120007e2')
    shade.addColorStop(0.48, '#16031130')
    shade.addColorStop(1, '#ffd15c22')
    c.fillStyle = shade
    c.fillRect(-192, -192, 384, 384)
    c.fillStyle = '#fffee6e5'
    c.beginPath()
    c.ellipse(-39, -44, 17, 8, -0.32, 0, tau)
    c.fill()
    c.beginPath()
    c.arc(-59, -25, 4, 0, tau)
    c.fill()
  })
  return new T.MeshStandardMaterial({
    map,
    roughness: 0.128,
    emissiveMap: map,
    emissive: 0xffbf6e,
    emissiveIntensity: slit ? 0.17 : 0.87,
  })
}

export function eyeball(w: number, h: number, d: number, iris: number) {
  const g = new T.SphereGeometry(1, 42, 28).scale(w, h, d)
  const { position, uv } = g.attributes
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, 0.5 + position.getX(i) / iris, 0.5 + position.getY(i) / iris)
  }
  return g
}

// Build tapered locks in one mesh. The bend is a control point, not a straight segment.
export class Strands {
  private points: number[] = []
  private colours: number[] = []
  private index: number[] = []
  private colour = new T.Color()
  add(start: T.Vector3, bend: T.Vector3, end: T.Vector3, across: T.Vector3, tint: T.ColorRepresentation, steps = 5) {
    this.colour.set(tint)
    for (let j = 0; j <= steps; j++) {
      const t = j / steps,
        s = 1 - t
      const k = this.points.length / 3,
        shade = 0.38 + 0.73 * t
      for (const sign of [-1, 1]) {
        const width = sign * (1 - 0.97 * t * t)
        this.points.push(
          s * s * start.x + 2 * t * s * bend.x + t * t * end.x + width * across.x,
          s * s * start.y + 2 * t * s * bend.y + t * t * end.y + width * across.y,
          s * s * start.z + 2 * t * s * bend.z + t * t * end.z + width * across.z,
        )
        this.colours.push(this.colour.r * shade, this.colour.g * shade, this.colour.b * shade)
      }
      if (j) this.index.push(k - 2, k - 1, k, k, k - 1, k + 1)
    }
  }
  build(batch: Batch, mat: T.Material) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.points, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((this.points.length / 3) * 2), 2))
    g.setIndex(this.index)
    g.computeVertexNormals()
    batch.add(mat, g)
    g.setAttribute('color', new T.Float32BufferAttribute(this.colours, 3))
  }
}

// Follow the same joints as the hoof solver. One tube keeps the skin continuous at each bend.
export function legSkin(widths: number[], phases: number[], colour: (row: number, angle: number) => T.Color) {
  const sides = 14
  const geometry = patch(sides, widths.length - 1, () => new T.Vector3())
  const points = widths.map(() => new T.Vector3())
  const curve = new T.CatmullRomCurve3([], false, 'catmullrom', 0.41)
  const position = geometry.getAttribute('position') as T.BufferAttribute
  const normal = geometry.getAttribute('normal') as T.BufferAttribute
  position.setUsage(T.DynamicDrawUsage)
  normal.setUsage(T.DynamicDrawUsage)
  const rgb = new Float32Array(position.count * 3)
  const profile = widths.map((width, j) =>
    Array.from({ length: sides + 1 }, (_, i) => {
      const angle = (tau * i) / sides,
        phase = angle * 3 + 0.311 * j
      colour(j, angle).toArray(rgb, (j * (sides + 1) + i) * 3)
      const r = width * (1 + 0.037 * Math.cos(phase)),
        slope = -0.111 * Math.sin(phase)
      const c = Math.cos(angle),
        s = Math.sin(angle)
      return { x: r * c, z: r * s * 0.794, nx: c + s * slope, nz: (s - c * slope) / 0.794 }
    }),
  )
  geometry.setAttribute('color', new T.BufferAttribute(rgb, 3))
  const dir = new T.Vector3(),
    n = new T.Vector3(),
    flank = new T.Vector3()
  function update() {
    for (let i = 0; i < phases.length; i++) curve.getPoint(phases[i], points[i])
    const origin = points[0],
      side = Math.sign(origin.z),
      outer = Math.abs(origin.z)
    for (let j = 0; j < points.length; j++) {
      const p = points[j],
        before = Math.max(0, j - 1),
        after = Math.min(points.length - 1, j + 1)
      dir.subVectors(points[after], points[before])
      const slope = (widths[after] - widths[before]) / Math.max(0.001, dir.length())
      dir.normalize()
      const shoulder = 1 - T.MathUtils.smoothstep(phases[j], 0.062, 0.314)
      for (let i = 0; i <= sides; i++) {
        const k = j * (sides + 1) + i
        const { x, z, nx, nz } = profile[j][i]
        const px = p.x - dir.y * x,
          py = p.y + dir.x * x,
          pz = p.z + z
        position.setXYZ(k, px, py, pz)
        // Derive the normal from the taper instead of rebuilding every triangle on every step.
        n.set(-dir.y * nx, dir.x * nx, nz)
          .addScaledVector(dir, -slope)
          .normalize()
        if (shoulder > 0 && pz * side > outer) {
          flank.set(px - origin.x, py - origin.y, pz).normalize()
          n.lerp(flank, shoulder * T.MathUtils.smoothstep(pz * side, outer, 1.47 * outer)).normalize()
        }
        normal.setXYZ(k, n.x, n.y, n.z)
      }
    }
    position.needsUpdate = normal.needsUpdate = true
  }
  return { geometry, curve, update }
}

// Short hairs run from the poll towards the body. The same map breaks up broad highlights.
export function shortCoat() {
  const rnd = random(53)
  const map = paint(384, 256, (c) => {
    c.fillStyle = '#e4e0db'
    c.fillRect(0, 0, 384, 256)
    c.lineWidth = 0.83
    for (let i = 0; i < 19800; i++) {
      const x = rnd() * 384,
        y = rnd() * 256
      const shade = rnd()
      c.strokeStyle = shade > 0.43 ? '#ffffff45' : '#4f372433'
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x - 3 - rnd() * 6, y + Math.cos((y * tau) / 128) * 2 + 2 * rnd() - 1)
      c.stroke()
    }
  })
  map.anisotropy = 4
  return new T.MeshStandardMaterial({
    vertexColors: true,
    map,
    bumpMap: map,
    bumpScale: 0.0021,
    roughness: 0.673,
    side: T.DoubleSide,
  })
}

// The upper and lower rims meet at the tear duct. The irises recede below the upper lids.
export function sideEye(batch: Batch, material: T.Material, centre: T.Vector3, width: number, side: number) {
  const at = (x: number, y: number, z: number) =>
    new T.Vector3(centre.x + width * x, centre.y + width * (y - 0.16 * x), centre.z + side * width * (z - 0.233 * x))
  const lens = batch.add(
    material,
    patch(25, 14, (u, v) => {
      const x = 2 * u - 1,
        edge = (1 - x * x) ** 0.67
      const y = edge * (v - 0.5) * 1.194
      return at(x, y, 0.256 + 0.232 * (1 - x * x) - 0.46 * y * y)
    }),
  )
  const { uv, color } = lens.attributes
  const tint = new T.Color(),
    amber = new T.Color(0x84441a)
  for (let i = 0; i < uv.count; i++) {
    const x = 2 * uv.getX(i) - 1,
      y = uv.getY(i) - 0.5
    const r = Math.sqrt(0.78 * x * x + 1.82 * y * y)
    tint.setHex(0x0f0809).lerp(amber, 0.42 * Math.exp(-(((r - 0.473) / 0.16) ** 2)))
    tint.multiplyScalar(1.19 - 0.91 * uv.getY(i))
    color.setXYZ(i, tint.r, tint.g, tint.b)
  }
  for (const dir of [1, -1]) {
    const lid = patch(21, 5, (u, v) => {
      const x = 2 * u - 1,
        edge = (1 - x * x) ** 0.67
      return at(
        x * (1 + 0.22 * v),
        dir * edge * (0.517 + 0.347 * v),
        0.265 + 0.134 * edge + 0.047 * Math.sin(v * Math.PI) - 0.251 * v,
      )
    })
    batch.add(material, lid, dir > 0 ? 0x241414 : 0x533527)
  }
  const glint = at(0.25, 0.234, 0.463)
  batch.add(
    material,
    new T.SphereGeometry(width * 0.101, 7, 5).scale(1.26, 0.78, 0.69).translate(glint.x, glint.y, glint.z),
    0xfff7db,
  )
}
