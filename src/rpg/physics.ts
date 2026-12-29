import { MathUtils, Vector3 } from 'three'
import type { Floor, Point, Solid, Terrain } from './contract'
import { bounds } from './routes.ts'

export const { clamp, lerp, smoothstep, damp } = MathUtils
export const gravity = 9.81
export const takeoff = 0.1
export const jumpSpeed = 3.43
export const drop = (seconds: number) => 0.5 * gravity * seconds * seconds
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export const turnTo = (a: Point, b: Point) => Math.atan2(a.x - b.x, a.z - b.z)
export const delta = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
export const spinToward = (from: number, to: number, rate: number, dt: number) =>
  from + clamp(delta(from, to), -rate * dt, rate * dt)
export const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
export const facing = (yaw: number, h = 0) => new Vector3(-Math.sin(yaw), h, -Math.cos(yaw))
export const right = (yaw: number) => new Vector3(Math.cos(yaw), 0, -Math.sin(yaw))
const side = 6
const index = (x: number, z: number) => Math.floor(x / side) + Math.floor(z / side) * 1024

// First intersection with an upright cylinder. Distances on the segment run from zero to one.
export function cylinder(a: Vector3, b: Vector3, o: Point, r: number, bottom: number, top: number) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    dz = b.z - a.z
  const x = a.x - o.x,
    z = a.z - o.z
  let start = 0,
    end = 1
  if (Math.abs(dy) < 1e-9) {
    if (a.y < bottom || a.y > top) return Infinity
  } else {
    const h0 = (bottom - a.y) / dy,
      h1 = (top - a.y) / dy
    start = Math.max(0, Math.min(h0, h1))
    end = Math.min(1, Math.max(h0, h1))
    if (start > end) return Infinity
  }
  const length = dx * dx + dz * dz,
    c = x * x + z * z - r * r
  if (length < 1e-10) return c <= 0 ? start : Infinity
  const dot = x * dx + z * dz,
    det = dot * dot - length * c
  if (det < 0) return Infinity
  const q = Math.sqrt(det)
  start = Math.max(start, (-dot - q) / length)
  return start <= Math.min(end, (-dot + q) / length) ? start : Infinity
}

// A segment intersects stone only while it lies inside all three pairs of planes.
function boxContact(a: Vector3, b: Vector3, box: Solid, half: Point, r: number) {
  let start = 0,
    end = 1
  for (const axis of ['x', 'z', 'y'] as const) {
    const lo = (axis === 'y' ? box.bottom : box[axis] - half[axis]) - r
    const hi = (axis === 'y' ? box.top : box[axis] + half[axis]) + r
    const d = b[axis] - a[axis]
    if (Math.abs(d) < 1e-9) {
      if (a[axis] < lo || a[axis] > hi) return Infinity
    } else {
      start = Math.max(start, ((d > 0 ? lo : hi) - a[axis]) / d)
      end = Math.min(end, ((d > 0 ? hi : lo) - a[axis]) / d)
      if (start > end) return Infinity
    }
  }
  return start
}

export type Body = { p: Vector3; velocity: Vector3; radius: number; height: number; grounded: boolean }
export function body(point: Point, h: number, height: number, radius: number): Body {
  return { p: v(point.x, h, point.z), velocity: v(), radius, height, grounded: true }
}

// The same collision set handles locomotion, camera clearance, lines of sight and arrow flight.
export class Space {
  readonly floor: Floor
  readonly water: number
  readonly wadingLimit: number
  readonly walls: Solid[] = []
  private cells = new Map<number, Solid[]>()
  constructor(terrain: Pick<Terrain, 'floor' | 'water' | 'solids'>) {
    this.floor = (x, z) => terrain.floor(x, z)
    this.water = terrain.water
    this.wadingLimit = terrain.water - 0.43
    for (const o of terrain.solids) this.add(o)
  }
  add(o: Solid) {
    this.walls.push(o)
    const span = o.r + 1.4
    for (let j = Math.floor((o.z - span) / side); j <= Math.floor((o.z + span) / side); j++)
      for (let i = Math.floor((o.x - span) / side); i <= Math.floor((o.x + span) / side); i++) {
        const key = i + j * 1024,
          group = this.cells.get(key)
        if (group) group.push(o)
        else this.cells.set(key, [o])
      }
    return o
  }
  box(base: Vector3, width: number, depth: number, height: number) {
    const half = { x: width * 0.5, z: depth * 0.5 }
    return this.add({ x: base.x, z: base.z, bottom: base.y, top: base.y + height, half, r: Math.hypot(half.x, half.z) })
  }
  ray(a: Vector3, b: Vector3, r = 0, throughSal = false, camera = false) {
    const length = a.distanceTo(b)
    if (length < 1e-6) return 1
    const steps = Math.max(1, Math.ceil(length / 0.196))
    // The sea is a plane. Clip it exactly, before the sampled search for land.
    if (a.y < this.water + r) return 0
    let cut = b.y < this.water + r ? (a.y - r - this.water) / (a.y - b.y) : 1,
      previous = Infinity
    for (let j = 0; j <= steps; j++) {
      const t = j / steps
      if (t > cut) break
      const x = lerp(a.x, b.x, t),
        z = lerp(a.z, b.z, t),
        h = lerp(a.y, b.y, t) - r
      if (h < this.floor(x, z)) {
        let lo = Math.max(0, t - 1 / steps),
          hi = t
        for (let i = 0; i < 6; i++) {
          const u = (lo + hi) * 0.5
          if (lerp(a.y, b.y, u) - r < this.floor(lerp(a.x, b.x, u), lerp(a.z, b.z, u))) hi = u
          else lo = u
        }
        return Math.min(cut, hi)
      }
      const cell = index(x, z)
      if (cell === previous) continue
      previous = cell
      const walls = this.cells.get(cell)
      if (!walls) continue
      for (const o of walls) {
        if (o.r <= 0 || (throughSal && o.sal) || (camera && o.person)) continue
        cut = Math.min(
          cut,
          o.half ? boxContact(a, b, o, o.half, r) : cylinder(a, b, o, o.r + r, o.bottom - r, o.top + r),
        )
      }
    }
    return cut
  }
  // Resolve the normal component and retain tangential travel.
  slide(p: Vector3, r: number, height: number, velocity?: Vector3) {
    for (let pass = 0; pass < 3; pass++) {
      const walls = this.cells.get(index(p.x, p.z))
      if (!walls) break
      let hit = false
      for (const obstacle of walls) {
        if (obstacle.r <= 0 || p.y >= obstacle.top - 0.018 || p.y + height <= obstacle.bottom) continue
        let x = p.x - obstacle.x,
          z = p.z - obstacle.z
        const h = obstacle.half
        let gap: number
        if (h && Math.abs(x) <= h.x && Math.abs(z) <= h.z) {
          // A spawn or a shove put the centre inside the wall. Exit by the nearest face.
          const dx = h.x - Math.abs(x),
            dz = h.z - Math.abs(z)
          gap = r + Math.min(dx, dz) + 0.0001
          x = dx <= dz ? Math.sign(x) || 1 : 0
          z = dz < dx ? Math.sign(z) || 1 : 0
        } else {
          if (h) {
            x -= clamp(x, -h.x, h.x)
            z -= clamp(z, -h.z, h.z)
          }
          const range = h ? r : obstacle.r + r
          const d2 = x * x + z * z
          if (d2 >= range * range) continue
          const d = Math.sqrt(d2)
          x = d > 0.00001 ? x / d : 1
          z = d > 0.00001 ? z / d : 0
          gap = range - d + 0.0001
        }
        p.x += x * gap
        p.z += z * gap
        if (velocity) {
          const against = Math.min(x * velocity.x + z * velocity.z, 0)
          velocity.x -= x * against
          velocity.z -= z * against
        }
        hit = true
      }
      if (!hit) break
    }
    const x = clamp(p.x, bounds.left + r, bounds.right - r)
    const z = clamp(p.z, bounds.far + r, bounds.near - r)
    if (velocity && (p.x - x) * velocity.x > 0) velocity.x = 0
    if (velocity && (p.z - z) * velocity.z > 0) velocity.z = 0
    p.x = x
    p.z = z
  }
  advance(actor: Body, dt: number) {
    const { p, velocity: u, radius, height } = actor
    const x = p.x,
      z = p.z,
      from = this.floor(x, z)
    p.x += u.x * dt
    p.z += u.z * dt
    this.slide(p, radius, height, u)
    let ground = this.floor(p.x, p.z)
    const rise = ground - from
    const step = Math.hypot(p.x - x, p.z - z)
    let steep = rise > Math.max(step * 0.8, 0.002) && ground > p.y + 0.014
    if (steep && step > 1e-6 && u.y <= 0 && ground <= p.y + 0.18) {
      // A step needs a full foot of tread. A continuous steep slope fails this test.
      const ahead = this.floor(p.x + (0.255 * (p.x - x)) / step, p.z + (0.255 * (p.z - z)) / step)
      steep = ahead > p.y + 0.18 || ahead < ground - 0.08
    }
    // A jump can put a foot below the wading limit. Always allow a step towards shallower ground.
    const deep = ground < this.wadingLimit && ground <= from
    if ((steep || (deep && p.y <= this.water + 0.041)) && step > 1e-6) {
      // Project onto a contour line rather than sticking to a cliff on diagonal input.
      const gx = this.floor(p.x + 0.079, p.z) - this.floor(p.x - 0.079, p.z)
      const gz = this.floor(p.x, p.z + 0.079) - this.floor(p.x, p.z - 0.079)
      const norm = gx * gx + gz * gz + 1e-9
      const dot = ((p.x - x) * gx + (p.z - z) * gz) / norm
      p.x -= gx * dot
      p.z -= gz * dot
      const blocked = (u.x * gx + u.z * gz) / norm
      u.x -= gx * blocked
      u.z -= gz * blocked
      this.slide(p, radius, height, u)
      ground = this.floor(p.x, p.z)
      if (ground > from + 0.84 * step || (ground < this.wadingLimit && ground <= from)) {
        p.x = x
        p.z = z
        ground = from
        u.x = u.z = 0
      }
    }
    p.y += u.y * dt - drop(dt)
    u.y -= gravity * dt
    if (u.y <= 0 && p.y <= ground + (actor.grounded ? Math.max(0.075, step * 1.29) : 0)) {
      const speed = actor.grounded ? 0 : -u.y
      p.y = ground
      actor.grounded = true
      u.y = 0
      return speed
    }
    actor.grounded = false
    return 0
  }
}

export function separate(a: Body, b: Body, share = 0.5) {
  if (a.p.y > b.p.y + b.height || b.p.y > a.p.y + a.height) return
  const distance = dist(a.p, b.p),
    overlap = a.radius + b.radius - distance
  if (overlap <= 0) return
  const x = distance > 0.00001 ? (a.p.x - b.p.x) / distance : 1,
    z = distance > 0.00001 ? (a.p.z - b.p.z) / distance : 0
  a.p.x += share * x * overlap
  a.p.z += share * z * overlap
  b.p.x -= (1 - share) * x * overlap
  b.p.z -= (1 - share) * z * overlap
}
export function contact(a: Vector3, b: Vector3, target: Body, size = 0) {
  return cylinder(a, b, target.p, target.radius + size, target.p.y + 0.04 - size, target.p.y + target.height + size)
}

// A blade can cross a narrow target between two rendered frames. Sweep its length as well as both tips.
export function edgeContact(a: Vector3, b: Vector3, c: Vector3, d: Vector3, target: Body, thickness: number) {
  if (contact(c, d, target, thickness) <= 1) return true
  const steps = Math.max(1, Math.ceil(c.distanceTo(d) / Math.max(0.12, target.radius * 0.77)))
  const old = v(),
    now = v()
  for (let i = 0; i <= steps; i++) {
    if (contact(old.lerpVectors(a, b, i / steps), now.lerpVectors(c, d, i / steps), target, thickness) <= 1) return true
  }
  return false
}
