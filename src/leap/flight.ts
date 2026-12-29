import { MathUtils } from 'three'

const { clamp, damp, smoothstep } = MathUtils
const gravity = 9.81
export const finishLine = 1159
export const quota = 10
export const radius = 2.78
export const mountainAt = 343
export const course = [
  // Cross the open water, skim the surface, then climb over Mainaka.
  [0, 7.8, 43],
  [5.9, 5, 112],
  [1.6, 2.96, 181],
  [-6.2, 6.5, 253],
  [0.2, 17.8, 333],
  [5.5, 13.4, 414],
  [-4.1, 7.2, 490],
  [-1.4, 3.05, 555],
  // Turn through the pillars. The last two gates point to the palace.
  [6.35, 8.7, 624],
  [0, 14.3, 699],
  [-7.4, 10.2, 779],
  [-2, 4.75, 848],
  [6.7, 3.04, 911],
  [2.2, 8.7, 976],
  [-6.6, 13.25, 1048],
  [0, 10.8, 1110],
].map(([x, y, d]) => ({ x, y, d }))

// Direction, wave number and amplitude. The sea shader uses the same coefficients.
export const waves = [
  [0.529, 0.848, 0.42, 0.31],
  [-0.614, 0.789, 0.779, 0.12],
  [0.92, 0.392, 1.21, 0.055],
  [-0.205, 0.979, 1.88, 0.047],
  [0.979, 0.205, 2.97, 0.018],
]

export function seaLevel(x: number, d: number, time: number) {
  let height = 0
  for (const [nx, nz, k, a] of waves) height += a * Math.sin(k * (nx * x - nz * d) - Math.sqrt(gravity * k) * time)
  return height
}

export function mountainRise(d: number) {
  // Watch the rock break the surface, then crest before the player reaches the gate.
  return smoothstep(d, mountainAt - 140, mountainAt - 46)
}

export type Ground = (x: number, distance: number, rise: number) => number
export type FlightEvent = 'breakwater' | 'gate' | 'glance' | 'miss' | 'rock' | 'splash' | 'arrival'

export class Flight {
  x = 0
  y = 7.2
  aimX = this.x
  aimY = this.y
  vx = 0
  vy = 0
  speed = 0
  distance = 0
  elapsed = 0
  clock = 0
  bank = 0
  pitch = 0
  boost = 0
  impact = 0
  skim = 0
  next = 0
  score = 0
  streak = 0
  best = 0
  clean = 0
  rockHeight = 0
  touches = 0
  peakSpeed = 0
  active = false
  ended = false
  private lockout = 0
  private dive = 0
  private charge = 0
  private rollSpeed = 0
  private lastGateOffset = 0
  readonly held = new Set<string>()
  readonly ground: Ground
  readonly emit: (type: FlightEvent) => void

  constructor(ground: Ground, emit: (type: FlightEvent) => void) {
    this.ground = ground
    this.emit = emit
  }

  get gate() {
    return course[this.next]
  }
  get rise() {
    return mountainRise(this.distance)
  }
  get water() {
    return seaLevel(this.x, this.distance, this.clock)
  }
  get precision() {
    return Math.max(0, 1 - this.lastGateOffset / radius)
  }
  get storm() {
    return smoothstep(this.distance, 389, 520) * (1 - smoothstep(this.distance, 697, 823))
  }
  get crosswind() {
    return (
      Math.sin(this.distance * 0.045 + this.clock * 0.37) * (1.12 + this.storm * 8.8) +
      0.48 * Math.cos(this.distance * 0.25)
    )
  }
  get climbing() {
    return this.distance > mountainAt - 121 && this.distance < mountainAt - 22
  }
  get diving() {
    return this.dive > 0.16
  }

  setTarget(x: number, y: number) {
    this.aimX = clamp(x, -14.2, 14.2)
    this.aimY = clamp(y, 1.15, 23)
  }

  private move(dt: number) {
    const pressed = (a: string, b: string) => Number(this.held.has(a) || this.held.has(b))
    const horizontal = pressed('ArrowRight', 'KeyD') - pressed('ArrowLeft', 'KeyA')
    const vertical = pressed('ArrowUp', 'KeyW') - pressed('ArrowDown', 'KeyS')
    this.setTarget(this.aimX + horizontal * dt * 13.3, this.aimY + vertical * dt * 11.2)
    if (!this.gate) {
      this.aimX = damp(this.aimX, 0, 1.75, dt)
      this.aimY = damp(this.aimY, 13, 1.7, dt)
    }
    this.dive = this.held.has('Space') && this.gate ? this.dive + dt : 0
    const targetY = this.diving ? 1.1 : this.aimY
    // The same force budget drives pointer pursuit and keyboard turns. Use
    // the airspeed to limit control authority without a position snap.
    const authority = clamp(0.46 + this.speed / 43, 0.46, 1.24)
    const wantX = clamp(4.55 * (this.aimX - this.x) + 4.7 * horizontal, -16, 16)
    const wantY = clamp(4.55 * (targetY - this.y) + 3.8 * vertical, -13.8, 13.8)
    const sideForce = clamp((wantX - this.vx) * 8.9, -41 * authority, 41 * authority)
    const turn = clamp((0.56 * sideForce) / 29 + (0.72 * this.vx) / 14, -1, 1)
    this.rollSpeed += ((turn - this.bank) * 154 - this.rollSpeed * 19) * dt
    this.bank = clamp(this.bank + this.rollSpeed * dt, -1, 1)
    const roll = this.bank * 0.88
    const lift = clamp(gravity + (wantY - this.vy) * 8.75, -20 * authority, gravity + 35 * authority)
    const gust = this.crosswind
    this.vx += (sideForce + 0.22 * lift * Math.sin(roll) + gust) * dt
    this.vy += (lift * Math.cos(roll) - gravity) * dt
    this.pitch = damp(this.pitch, clamp(this.vy / 13, -1, 1), 7.6, dt)
    this.x += this.vx * dt
    this.y += this.vy * dt

    // Powered flight in metres and seconds. A bank spends lift. A descent trades
    // potential energy for airspeed. Each wheel adds a short forward thrust.
    const thrust = 12.9 + 42 * Math.exp(-1.9 * this.elapsed) + this.charge * 25
    const drag = 0.0184 * this.speed ** 2 + 2.1 * this.bank ** 2 + 0.006 * (this.vy * this.vy + this.vx * this.vx)
    const energy = (-gravity * this.vy) / Math.max(10, this.speed)
    this.speed = clamp(this.speed + (thrust + energy - drag) * dt, 0, 47)
    this.charge *= Math.exp(-2.27 * dt)
    this.boost = damp(this.boost, this.charge, 14, dt)
    this.impact = Math.max(0, this.impact - dt * 1.85)
    this.lockout = Math.max(0, this.lockout - dt)
    this.peakSpeed = Math.max(this.peakSpeed, this.speed)
    this.distance = Math.min(finishLine, this.distance + this.speed * dt)
  }

  // A single probe under the hips misses the feet, raised arm and mace.
  // Sweep a rounded volume two metres ahead and sample the remaining span.
  private envelope(x: number, d: number) {
    let peak = -100
    const rise = this.rise
    for (let i = -4; i <= 4; i++) {
      const ahead = i * 0.55
      const span = Math.abs(i) > 2 ? 2 : 4
      for (let j = -span; j <= span; j++) {
        peak = Math.max(peak, this.ground(x + j * 0.55, d + ahead, rise))
      }
    }
    return peak
  }

  private contact(previousX: number, previousD: number) {
    const floor = this.water
    const rock = this.envelope(this.x, this.distance)
    this.rockHeight = rock
    const low = this.y - floor
    this.skim = 1 - smoothstep(low, 1.2, 4.9)
    if (low < 1.06) {
      const incoming = this.vy
      this.y = floor + 1.06
      this.vy = Math.max(1.4, -incoming * 0.34)
      if (incoming < -3.6 && this.lockout === 0) {
        this.impact = clamp(-incoming * 0.055, 0.26, 0.76)
        this.speed *= 0.88
        this.lockout = 0.64
        this.emit('splash')
      }
    }
    if (rock < this.y - 1.55) return
    // A hard contact bleeds speed. Deflect up the slope and away from the
    // rising surface so the body cannot sit inside a cliff.
    const gradient =
      this.ground(this.x + 0.62, this.distance, this.rise) - this.ground(this.x - 0.62, this.distance, this.rise)
    const clearance = rock + 1.56 - this.y
    if (clearance > 0.135) {
      // A cliff face stops forward motion while the hero pulls up.
      this.distance = previousD
      this.x = previousX
      this.rockHeight = this.envelope(previousX, previousD)
    }
    this.y += Math.min(0.135, clearance)
    this.vy = Math.max(7.2, Math.abs(this.vy) * 0.55)
    if (this.lockout > 0) return
    this.impact = 1
    this.lockout = 0.85
    this.touches++
    this.speed *= 0.64
    this.charge = 0
    this.vx = clamp(this.vx * 0.33 - gradient * 3, -10, 10)
    this.aimX = this.x * 0.62
    this.aimY = Math.min(23, Math.max(this.aimY, rock + 4.5))
    this.emit('rock')
  }

  step(dt: number) {
    if (this.ended) return
    this.clock += dt
    if (!this.active) return
    const x0 = this.x,
      y0 = this.y,
      d0 = this.distance
    this.elapsed += dt
    this.move(dt)
    if (d0 < mountainAt - 140 && this.distance >= mountainAt - 140) this.emit('breakwater')
    this.contact(x0, d0)
    const gate = this.gate
    if (gate && d0 < gate.d && this.distance >= gate.d) {
      // Intersect the swept body with the aperture at the instant of crossing.
      const f = (gate.d - d0) / (this.distance - d0)
      const offset = Math.hypot(x0 + (this.x - x0) * f - gate.x, y0 + (this.y - y0) * f - gate.y)
      this.lastGateOffset = offset
      this.next++
      if (offset <= radius - 0.18) {
        this.score++
        this.streak++
        if (offset < 0.83) this.clean++
        this.best = Math.max(this.best, this.streak)
        this.charge = 0.68 + 0.46 * this.precision
        this.emit('gate')
      } else {
        this.streak = 0
        if (offset < radius + 0.87) {
          this.impact = 0.62
          this.speed *= 0.83
          this.vx += (this.x - gate.x) * 1.17
          this.vy += (this.y - gate.y) * 1.17
          this.emit('glance')
        } else this.emit('miss')
      }
    }
    if (this.distance >= finishLine) {
      this.ended = true
      this.emit('arrival')
    }
  }
}
