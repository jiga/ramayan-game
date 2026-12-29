import { MathUtils, DataTexture, RedFormat, FloatType } from 'three'
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'
import type { Layout, Point, Region, Terrain } from '../contract'

export const contact = `
      uniform highp sampler2D terrainHeight;
      float below(vec2 world){
        vec2 pixel=clamp((world+vec2(112.,220.))*2.,vec2(0.),vec2(447.999,511.999));
        ivec2 i=ivec2(floor(pixel));
        vec2 f=fract(pixel);
        float a=texelFetch(terrainHeight,i,0).r;
        float b=texelFetch(terrainHeight,i+ivec2(1,0),0).r;
        float c=texelFetch(terrainHeight,i+ivec2(0,1),0).r;
        float d=texelFetch(terrainHeight,i+ivec2(1,1),0).r;
        return f.x+f.y<1.?a+f.x*(b-a)+f.y*(c-a):d+(1.-f.x)*(c-d)+(1.-f.y)*(b-d);
      }
`

// Sample every half metre. Each rendered square and its contact query use the same diagonal.
export const west = -112,
  south = -220,
  columns = 448,
  rows = 512,
  spacing = 0.5
export const stride = columns + 1
const { clamp, lerp, smoothstep: ease } = MathUtils
const perlin = new ImprovedNoise()
const count = stride * (rows + 1)
export const rough = (x: number, z: number, seed = 0.751) => perlin.noise(x, seed, z)

export type Cascade = { x: number; z: number; r: number; height: number }
export const springs: Partial<Record<Region, Cascade>> = {
  hermitage: { x: -19, z: -72, r: 5.6, height: 17.3 },
  dandaka: { x: 18, z: -94, r: 4.6, height: 9.7 },
  kishkindha: { x: 62, z: -74, r: 7.47, height: 32 },
}

type Profile = { water: number; heights: number[]; amplitude: number; verge: number; stone: number }
const profiles: Record<Region, Profile> = {
  // First the ten road stops, then the six side clearings, in route order.
  hermitage: {
    water: -1.56,
    heights: [0, 0, -1.3, -0.85, -0.25, 0.35, 1.8, 2.7, 3, 3.15, 2.1, 1.7, 4.2, 0.4, 3.61, -0.63],
    amplitude: 10,
    verge: 1.67,
    stone: 0.95,
  },
  ayodhya: {
    water: 0,
    heights: [0.94, 0.94, 0.98, 1.32, 1.74, 1.97, 2.43, 2.76, 2.93, 2.99, 0.66, 0.78, 0.8, 1.4, 1.95, 0.61],
    amplitude: 3.2,
    verge: 3.5,
    stone: 1,
  },
  dandaka: {
    water: -0.64,
    heights: [0.6, 0.66, 0.06, 0.57, 0.78, 0.41, 1.26, 1.13, 1.02, 1.11, 1.34, 0.34, 3.26, 1.21, 2.74, 1.8],
    amplitude: 9.4,
    verge: 1.46,
    stone: 0.27,
  },
  kishkindha: {
    water: -1.81,
    heights: [2.86, 3.03, 4.73, 6.37, 7.64, 8.84, 10.1, 11.48, 12.4, 12.55, 1.37, 7.64, 2.09, 6.91, 8.79, 6.28],
    amplitude: 18,
    verge: 1.71,
    stone: 0.58,
  },
  shore: {
    water: 0,
    heights: [3.2, 3.2, 1.74, 0.72, 0.32, 0.78, 1.7, 1.17, 0.55, 0.04, 1.7, 0.55, 3.5, 1.94, 2.15, 1.74],
    amplitude: 4.8,
    verge: 1.66,
    stone: 0.3,
  },
  lanka: {
    water: -1.52,
    heights: [1, 1, 1.84, 2.69, 3.81, 5.02, 6.38, 7.6, 8.08, 8.18, 2.39, 4.82, 2.81, 7.38, 4.15, 3.09],
    amplitude: 14,
    verge: 3.74,
    stone: 1,
  },
  sarayu: {
    water: 0,
    heights: [1.8, 1.81, 0.72, 0.42, 0.28, 0.36, 0.47, 0.4, 0.34, 0.3, 0.4, 0.46, 1.47, 0.81, 0.96, 0.48],
    amplitude: 3,
    verge: 2.31,
    stone: 0.94,
  },
}

// Cut a water channel through the southern beach. Both banks rise very gently to the road.
function channel(x: number, d: number, ground: number) {
  const left = 171 + (Math.abs(x) < 2 ? 0 : 0.45 * rough(x * 0.44, 3))
  const right = 185 + (Math.abs(x) < 2 ? 0 : 0.36 * rough(x * 0.53, 6))
  const into = Math.min(d - left, right - d)
  const bed = 0.04 - 1.48 * ease(into, 0, 4.5)
  const high = 0.04 + 0.31 * ease(-into, 0, 6)
  const wet = into > 0 ? bed : high
  const bay = Math.max(Math.abs(x) - 16, d - 196)
  return lerp(ground, lerp(wet, -2.76, ease(bay, 0, 10)), ease(d, 164, 170.9))
}

export function fields(layout: Layout) {
  const { paths, region, clear } = layout
  const { water, heights, amplitude, verge, stone } = profiles[region]
  const shore = region === 'shore',
    river = region === 'sarayu' || region === 'ayodhya'
  const urban = region === 'ayodhya' || region === 'lanka'
  const sites = clear.map(({ x, z, r }, i) => ({ x, z, r, h: heights[i] ?? 0 }))
  const pad = (p: Point) => {
    const stop = sites.find((c) => c.x === p.x && c.z === p.z)
    if (stop) return stop
    // The road descends along Z. Interpolate each bend between its two surveyed stops.
    const i = sites.findIndex((c) => c.z < p.z)
    const a = sites[i - 1],
      b = sites[i]
    return { ...p, r: 0, h: lerp(a.h, b.h, (p.z - a.z) / (b.z - a.z)) }
  }
  const lines = paths.flatMap((path, i) =>
    path.slice(1).map((point, j) => {
      const a = pad(path[j]),
        b = pad(point)
      const x = b.x - a.x,
        z = b.z - a.z,
        len = Math.hypot(x, z) || 1
      const scale = Math.min(0.76, (len * 0.616) / (a.r + b.r || 1))
      return { a, x: x / len, z: z / len, len, from: a.r * scale, to: len - b.r * scale, end: b.h, main: i === 0 }
    }),
  )
  const spring = springs[region]
  const height = new Float32Array(count)
  const road = new Float32Array(count)
  const opening = new Float32Array(count)
  const paved = new Float32Array(count)
  const cover = new Float32Array(count)
  const steep = new Float32Array(count)
  const padLevel = new Float32Array(count)
  for (let k = 0; k < count; k++) {
    const x = west + (k % stride) * spacing,
      z = south + Math.floor(k / stride) * spacing,
      d = -z
    let distance = Infinity,
      primary = false,
      anchors = 0,
      contribution = 0,
      clearance = Infinity
    for (let i = 0; i < lines.length; i++) {
      const path = lines[i],
        ox = x - path.a.x,
        oz = z - path.a.z
      const u = clamp(ox * path.x + oz * path.z, 0, path.len)
      const dx = ox - u * path.x,
        dz = oz - u * path.z,
        r2 = dx * dx + dz * dz
      if (r2 < distance) {
        distance = r2
        primary = path.main
      }
      if (r2 > 1800) continue
      const weight = 1 / ((18 + r2) * (18 + r2))
      contribution += weight * lerp(path.a.h, path.end, ease(u, path.from, path.to))
      anchors += weight
    }
    let anchor = anchors > 0 ? contribution / anchors : 0
    let weight = 0,
      bias = 0,
      lock = 0
    for (let i = 0; i < sites.length; i++) {
      const spot = sites[i],
        dx = x - spot.x,
        dz = z - spot.z
      const r = Math.sqrt(dx * dx + dz * dz)
      clearance = Math.min(clearance, r - spot.r)
      const force = 1 - ease(r / spot.r, 0.692, 1.21)
      if (force > 0) {
        const grip = (force * force) / (1.005 - force)
        bias += grip * spot.h
        weight += grip
        lock = Math.max(lock, force)
      }
    }
    if (weight > 0) anchor = lerp(anchor, bias / weight, lock)
    padLevel[k] = lock
    const trail = Math.sqrt(distance)
    road[k] = trail
    const margin = Math.min(trail - 3.6, clearance)
    opening[k] = margin
    const a = rough(0.034 * x, 0.034 * z)
    const b = rough(x * 0.121, z * 0.121, 2.67)
    const c = rough(x * 0.59, z * 0.59, 13.18)
    const extra = rough(x * 1.154, z * 1.154, 2.34)
    const edge = rough(x * 0.018, z * 0.018, 5.436)
    const slope = ease(margin, 0, 13)
    const grade = lerp(heights[0], heights[8], ease(d, 5, 145))
    let wild = grade + amplitude * (a + edge * 0.622 + b * 0.215)
    if (river || shore) {
      const riverEdge = river ? (region === 'sarayu' ? 45 : 62) : 39
      const bank = Math.abs(x) - riverEdge + a * 10 + edge * 15
      wild -= ease(bank, -6, 9) * 7.7
      wild = lerp(wild, water - 2.44 + 0.81 * a, ease(bank, 8, 16))
    } else {
      const rise = Math.max(Math.abs(x) - 60, d - 183, 5 - d)
      wild += (region === 'kishkindha' ? 15 : 8) * ease(rise, 5, 38)
    }
    if (spring) {
      const dx = x - spring.x,
        dz = z - (spring.z + spring.r * 1.11)
      const plunge = 1 - ease(Math.sqrt(dx * dx + dz * dz), spring.r * 0.82, spring.r * 1.71)
      wild = lerp(wild, water - 1.04 + 0.35 * b, plunge)
    }
    const fine = c + 0.42 * extra
    const mix = lerp(anchor, wild, slope) + fine * (0.026 + 0.22 * slope)
    const safe = anchor + clamp(mix - anchor, -0.018 - 0.61 * Math.max(0, margin), 0.018 + 0.62 * Math.max(0, margin))
    const bounded = river || shore ? safe : Math.max(water - 1.164 + 0.12 * b, safe)
    height[k] = shore && d > 164 ? channel(x, d, bounded) : bounded
    if (spring) {
      const reach = Math.hypot(x - spring.x, z - spring.z - spring.r * 1.196)
      const pool = (1 - ease(reach, spring.r * 0.738, spring.r * 1.47)) * ease(margin, 0, 3.49)
      height[k] = lerp(height[k], water - 0.994 + 0.412 * b, pool)
    }
    const border = (primary ? verge : 1.24) + 0.84 * b + 0.45 * c + extra * 0.22
    const wear = (urban ? 0.12 : 0.62) * (0.42 + b + 0.637 * extra)
    const flag = 1 - ease(trail, border - 0.48, border + 0.6)
    const pavedRoad = stone * (primary ? 1 : 0.46) * (0.881 + 0.34 * a - wear) * flag
    const court = urban ? (1 - ease(clearance, -1.2, 0.7)) * 0.92 : 0
    paved[k] = clamp(Math.max(pavedRoad, court), 0, 1)
    cover[k] = clamp((1 - flag) * (0.882 + 0.6 * c + 0.65 * a + 0.351 * b) * ease(height[k] - water, 0, 0.566), 0, 1)
  }
  // Ease terraces into the hillside. Preserve both lips of the crossing.
  const copy = new Float32Array(count)
  for (let pass = 0; pass < 7; pass++) {
    copy.set(height)
    for (let i = stride; i < count - stride; i++) {
      if (
        !(i % stride) ||
        i % stride === columns ||
        padLevel[i] > 0.99 ||
        (shore && south + Math.floor(i / stride) * spacing < -165)
      )
        continue
      height[i] = lerp(
        copy[i] * 0.2 + 0.2 * (copy[i - 1] + copy[i + 1] + copy[i - stride] + copy[i + stride]),
        copy[i],
        padLevel[i] ** 5,
      )
    }
  }
  for (let i = stride; i < count - stride; i++) {
    const dx = height[i + 1] - height[i - 1]
    const dz = height[i + stride] - height[i - stride]
    steep[i] = Math.hypot(dx, dz)
  }
  return { water, height, cover, paved, road, opening, steep }
}

export function field(layout: Layout, data = fields(layout)) {
  const { height, water, cover, paved, road } = data
  const beach = layout.region === 'shore'
  function sample(values: Float32Array, x: number, z: number) {
    const u = clamp((x - west) / spacing, 0, columns),
      v = clamp((z - south) / spacing, 0, rows)
    const i = Math.min(columns - 1, Math.floor(u)),
      j = Math.min(rows - 1, Math.floor(v))
    const a = i + j * stride,
      fx = u - i,
      fz = v - j
    const h = values[a],
      r = values[a + 1],
      f = values[a + stride],
      opposite = values[a + stride + 1]
    return fx + fz <= 1
      ? h + fx * (r - h) + fz * (f - h)
      : opposite + (1 - fx) * (f - opposite) + (1 - fz) * (r - opposite)
  }
  const floor = (x: number, z: number) => sample(height, x, z)
  const surface: Terrain['surface'] = (x, z) => {
    const h = floor(x, z)
    if (h < water) return 'water'
    if (beach && h - water < 0.74) return 'sand'
    if (sample(paved, x, z) > 0.42) return 'stone'
    if (sample(cover, x, z) > 0.39 && sample(road, x, z) > 1.82) return 'grass'
    return 'earth'
  }
  const altitudes = new DataTexture(height, stride, rows + 1, RedFormat, FloatType)
  altitudes.needsUpdate = true
  return { ...data, sample, floor, surface, region: layout.region, altitudes }
}

export type Field = ReturnType<typeof field>
