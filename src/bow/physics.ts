import { Vector3, type Quaternion } from 'three'

// Metres, seconds and kilograms. Positive y points up. Lanka lies along negative z.
export const seaLevel = -5
export const bridgeLip = -7.42
export const deckHeight = -1.71
export const arrowLength = 0.854
export const headRadius = 0.015
export const brace = 0.207
export const nockTime = 0.435
export const reloadTime = 0.68
export const mass = 0.036
const gravity = new Vector3(0, -9.81, 0)
const spring = 794
const efficiency = 0.84
const arrowDrag = 0.088
const omega = Math.sqrt((efficiency * spring) / mass)
export const strokeTime = Math.PI / (2 * omega)
const ballDrag = 0.017

export function drawLength(charge: number) {
  return 0.59 + 0.225 * Math.min(1, Math.max(0, charge))
}

export function releaseEnergy(charge: number) {
  const distance = drawLength(charge) - brace
  return spring * distance * distance * 0.5 * efficiency
}

export function launchSpeed(charge: number) {
  return Math.sqrt((2 * releaseEnergy(charge)) / mass)
}

// This is the exact solution of dv/dt = gravity - drag * v for constant drag.
export function flight(start: Vector3, velocity: Vector3, drag: number, time: number) {
  const travel = drag > 0 ? -Math.expm1(-drag * time) / drag : time
  const fall = drag > 0 ? (time - travel) / drag : 0.5 * time * time
  return {
    position: start.clone().addScaledVector(velocity, travel).addScaledVector(gravity, fall),
    velocity: velocity
      .clone()
      .multiplyScalar(1 - drag * travel)
      .addScaledVector(gravity, travel),
  }
}

type Body = {
  position: Vector3
  velocity: Vector3
  age: number
  id: number
}

export type Fireball = Body & { duration: number; radius: number }
export type Arrow = Body & {
  charge: number
  hits: number
  origin: Vector3
  initialVelocity: Vector3
  orientation?: Quaternion
}
type Pulse = { center: Vector3; reach: number; radius: number; shot: Arrow }
export type Surface = 'water' | 'stone'
export type Obstacle = { surface: Surface; fraction: number }
export type Trace = (from: Vector3, to: Vector3, dt: number) => Obstacle | undefined
export type Impact =
  | { kind: 'shield'; point: Vector3; time: number; target: Fireball }
  | { kind: 'strike' | 'chain'; point: Vector3; time: number; target: Fireball; shot: Arrow; source: Vector3 }
  | { kind: Surface | 'distant'; point: Vector3; time: number; shot: Arrow }

export function towerShot(id: number, x: number, age: number) {
  const firstPair = id <= 2
  const duration = firstPair ? 1.82 : 3.04 + 0.12 * Math.sin(id * 2.17)
  return incoming(id, x, duration, age, firstPair ? -0.63 : undefined)
}

// Vary the launch position and arc. All volleys end at the front of the bridge.
export function incoming(id: number, x: number, duration: number, elapsed = 0, launchHeight = 3.29): Fireball {
  const radius = 1.39 + 0.13 * Math.cos(id * 3.1)
  const start = new Vector3(x, launchHeight + 0.55 * Math.sin(id), -86.4 - 0.206 * Math.abs(x))
  const lip = new Vector3(1.55 * Math.sin(id * 3.8), deckHeight + radius, bridgeLip + 0.36)
  const travel = -Math.expm1(-ballDrag * duration) / ballDrag
  const velocity = lip
    .sub(start)
    .addScaledVector(gravity, -(duration - travel) / ballDrag)
    .divideScalar(travel)
  return { id, radius, age: elapsed, duration, ...flight(start, velocity, ballDrag, elapsed) }
}

export function shoot(id: number, tip: Vector3, direction: Vector3, charge: number): Arrow {
  const velocity = direction.clone().normalize().multiplyScalar(launchSpeed(charge))
  return {
    id,
    position: tip.clone(),
    origin: tip.clone(),
    velocity: new Vector3(),
    initialVelocity: velocity,
    charge,
    hits: 0,
    age: 0,
  }
}

// One quarter of an elastic oscillation drives the arrow. Then it leaves the string.
export function deflection(age: number) {
  return Math.cos(omega * Math.min(strokeTime, age))
}
export function arrowAt(shot: Arrow, age: number) {
  const { origin, initialVelocity } = shot
  const position = origin.clone().addScaledVector(initialVelocity, (1 - deflection(age)) / omega)
  if (age < strokeTime) return { position, velocity: initialVelocity.clone().multiplyScalar(Math.sin(age * omega)) }
  return flight(position, initialVelocity, arrowDrag, age - strokeTime)
}

// Solve the launch angle. The bow uses this direction only at release. Nothing steers a fired shaft.
export function solution(nock: Vector3, ball: Fireball, charge: number) {
  const speed = launchSpeed(charge)
  const extension = arrowLength + drawLength(charge) - brace
  const direction = new Vector3()
  let lo = strokeTime,
    hi = ball.duration - ball.age
  function gap(t: number) {
    const future = flight(ball.position, ball.velocity, ballDrag, t)
    const free = t - strokeTime
    const interval = -Math.expm1(-arrowDrag * free) / arrowDrag
    direction.subVectors(future.position, nock).addScaledVector(gravity, -(free - interval) / arrowDrag)
    return direction.length() - extension - speed * interval
  }
  if (hi <= strokeTime || gap(hi) > 0) return
  for (let i = 0; i < 17; i++) {
    const t = (lo + hi) * 0.5
    if (gap(t) > 0) lo = t
    else hi = t
  }
  return {
    direction: direction.normalize(),
    seconds: hi,
    point: flight(ball.position, ball.velocity, ballDrag, hi).position,
  }
}

// Sweep the relative segment against a sphere. A changing radius represents an expanding shock front.
export function contact(a: Vector3, b: Vector3, c: Vector3, d: Vector3, radius: number, growth = 0) {
  const start = a.clone().sub(c)
  const delta = b.clone().sub(d).sub(start)
  const u = delta.lengthSq() - growth * growth
  const v = start.dot(delta) - radius * growth
  const w = start.lengthSq() - radius * radius
  if (w <= 0) return 0
  if (Math.abs(u) < 1e-12) return v < 0 && w <= -2 * v ? -w / (2 * v) : Infinity
  const disc = v * v - u * w
  if (disc < 0) return Infinity
  const f = (-v - Math.sqrt(disc)) / u
  return f >= 0 && f <= 1 ? f : Infinity
}

function step<T extends Arrow | Fireball>(body: T, dt: number) {
  const from = body.position.clone()
  const next = 'origin' in body ? arrowAt(body, body.age + dt) : flight(body.position, body.velocity, ballDrag, dt)
  body.position.copy(next.position)
  body.velocity.copy(next.velocity)
  body.age += dt
  return { body, from, to: body.position }
}

// Resolve contacts in time order. A target that reaches the bridge first cannot be saved afterwards.
export class Volley {
  time = 0
  balls: Fireball[] = []
  arrows: Arrow[] = []
  pulses: Pulse[] = []
  update(dt: number, trace?: Trace) {
    if (dt <= 0) return [] as Impact[]
    const balls = this.balls.map((b) => step(b, dt))
    const arrows = this.arrows.map((a) => step(a, dt))
    const impacts: Impact[] = []
    const events: { fraction: number; resolve: () => void }[] = []
    const spent = new Set<Arrow>(),
      gone = new Set<Fireball>()
    const at = (fraction: number) => this.time + dt * fraction
    for (const { body, from, to } of balls) {
      const clearance = from.y - body.radius - deckHeight
      if (to.y - body.radius > deckHeight || to.y >= from.y) continue
      const fraction = Math.min(1, Math.max(0, clearance / (from.y - to.y)))
      if (from.z + (to.z - from.z) * fraction < bridgeLip || Math.abs(to.x) > 2.74) continue
      events.push({
        fraction,
        resolve: () => {
          if (gone.has(body)) return
          gone.add(body)
          impacts.push({
            kind: 'shield',
            time: at(fraction),
            target: body,
            point: from.clone().lerp(to, fraction).setY(deckHeight),
          })
        },
      })
    }
    for (const { body: shot, from, to } of arrows) {
      const surface = trace?.(from, to, dt)
      if (surface || shot.age >= 3.1 || to.z < -145) {
        const fraction = surface?.fraction ?? 1
        events.push({
          fraction,
          resolve: () => {
            if (spent.has(shot)) return
            spent.add(shot)
            impacts.push({
              kind: surface?.surface ?? 'distant',
              time: at(fraction),
              point: from.clone().lerp(to, fraction),
              shot,
            })
          },
        })
      }
      for (const ball of balls) {
        const target = ball.body
        const fraction = contact(from, to, ball.from, ball.to, target.radius + headRadius)
        if (!Number.isFinite(fraction)) continue
        events.push({
          fraction,
          resolve: () => {
            if (spent.has(shot) || gone.has(target)) return
            spent.add(shot)
            gone.add(target)
            const point = from.clone().lerp(to, fraction)
            shot.hits = 1
            impacts.push({ kind: 'strike', point, time: at(fraction), target, shot, source: shot.origin })
            const energy = 0.5 * mass * shot.velocity.lengthSq()
            if (shot.charge >= 0.985 && energy > 65) {
              const reach = 1.88 * Math.sqrt(energy)
              const pulse = { center: point, reach, radius: 0, shot }
              this.pulses.push(pulse)
              front(pulse, fraction)
            }
          },
        })
      }
    }
    function front(pulse: Pulse, start: number) {
      const span = Math.min(1 - start, (pulse.reach - pulse.radius) / (56 * dt))
      const growth = 56 * dt * span
      for (const { body: target, from, to } of balls) {
        if (gone.has(target)) continue
        const p = from.clone().lerp(to, start),
          q = from.clone().lerp(to, start + span)
        const part = contact(p, q, pulse.center, pulse.center, target.radius + pulse.radius, growth)
        if (!Number.isFinite(part)) continue
        const fraction = start + part * span
        events.push({
          fraction,
          resolve: () => {
            if (gone.has(target) || pulse.shot.hits >= 3) return
            gone.add(target)
            pulse.shot.hits++
            const center = from.clone().lerp(to, fraction)
            const point = center.clone().addScaledVector(pulse.center.clone().sub(center).normalize(), target.radius)
            impacts.push({ kind: 'chain', time: at(fraction), point, target, shot: pulse.shot, source: pulse.center })
          },
        })
      }
      pulse.radius += growth
    }
    for (const pulse of this.pulses) front(pulse, 0)
    while (events.length) {
      events.sort((a, b) => b.fraction - a.fraction)
      events.pop()!.resolve()
    }
    this.arrows = this.arrows.filter((a) => !spent.has(a))
    this.balls = this.balls.filter((b) => !gone.has(b))
    this.pulses = this.pulses.filter((p) => p.radius < p.reach && p.shot.hits < 3)
    this.time += dt
    return impacts
  }
}
