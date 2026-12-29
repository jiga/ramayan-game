import { Vector3 } from 'three'
import type { Hero, HeroAction, Foe, FoeMotion, Attack, Fighter, Point, Motion } from './contract'
import type { Lens } from './lens'
import type { Journey } from './save'
import {
  body,
  clamp,
  contact,
  damp,
  delta,
  dist,
  edgeContact,
  gravity,
  drop,
  jumpSpeed,
  takeoff,
  facing,
  right,
  separate,
  smoothstep,
  spinToward,
  turnTo,
  v,
  type Space,
  type Body,
} from './physics'

export type Command = 'cut' | 'heavy' | 'guard' | 'roll' | 'jump' | 'bow' | 'lock' | 'heal'
export type Impact =
  | 'swing'
  | 'heavy'
  | 'block'
  | 'strike'
  | 'wound'
  | 'parry'
  | 'dodge'
  | 'heal'
  | 'draw'
  | 'arrow'
  | 'impact'
  | 'cast'
  | 'step'
  | 'land'
  | 'roar'
  | 'fall'
  | 'break'
  | 'spark'
  | 'pass'
export type Strike = (name: Impact, p: Vector3, force?: number) => void
export type Shot = {
  p: Vector3
  velocity: Vector3
  radius: number
  power: number
  age: number
  enemy?: Opponent
  type: 'arrow' | 'stone' | 'ember'
}
export type CombatEvents = {
  effect: Strike
  defeated(foe: Opponent): void
  note(text: string): void
  obstacle?(shot: Shot, from: Vector3, to: Vector3): boolean
  target?(): Vector3 | undefined
}
const durations: Record<HeroAction, number> = {
  move: Infinity,
  jump: Infinity,
  roll: 0.67,
  cut: 0.59,
  reverse: 0.65,
  heavy: 1.08,
  guard: Infinity,
  parry: 0.31,
  hurt: 0.41,
  down: Infinity,
  heal: 1.12,
  rest: Infinity,
  draw: Infinity,
  release: 0.48,
}
const foeStats: Record<Fighter, [number, number, number, Attack[]]> = {
  guard: [48, 17, 3.35, ['slash', 'crush', 'slash']],
  brute: [87, 24, 2.83, ['sweep', 'crush']],
  archer: [43, 16, 3.18, ['cast', 'slash']],
  tataka: [161, 27, 3.3, ['sweep', 'cast', 'crush', 'sweep']],
  sentinel: [199, 29, 3.7, ['crush', 'slash', 'leap']],
  khara: [218, 30, 4.15, ['sweep', 'leap', 'slash']],
  vali: [246, 31, 4.37, ['crush', 'sweep', 'leap']],
  tide: [280, 29, 3.68, ['cast', 'sweep', 'crush', 'cast']],
  indrajit: [148, 26, 4.03, ['cast', 'slash', 'leap']],
  ravana: [375, 34, 4.1, ['slash', 'sweep', 'crush', 'cast', 'leap', 'slash']],
}
const timeOf: Record<Attack, number> = { slash: 1.371, sweep: 1.704, crush: 2.12, cast: 1.731, leap: 2.132 }
export const names: Record<Fighter, string> = {
  guard: 'Rakshasa guard',
  archer: 'Rakshasa archer',
  brute: 'Mace bearer',
  tataka: 'Tataka',
  khara: 'Khara',
  sentinel: 'The oathkeeper',
  tide: 'Guardian of the tide',
  indrajit: 'Indrajit',
  vali: 'Vali',
  ravana: 'Ravana',
}
const combatPhase = (action: HeroAction) => action === 'cut' || action === 'reverse' || action === 'heavy'
const attack = (action: FoeMotion['action']): action is Attack => action in timeOf
function motion(actor: Body, yaw: number, time: number, dt: number, age: number, phase: number): Motion {
  const { x, y, z } = actor.velocity
  return {
    time,
    dt,
    age,
    phase,
    grounded: actor.grounded,
    vertical: y,
    forward: -x * Math.sin(yaw) - z * Math.cos(yaw),
    side: x * Math.cos(yaw) - z * Math.sin(yaw),
  }
}
class Edge {
  a = v()
  b = v()
  c = v()
  d = v()
  swept = false
  sample(actor: Hero | Foe) {
    this.a.copy(this.c)
    this.b.copy(this.d)
    actor.base.getWorldPosition(this.c)
    actor.tip.getWorldPosition(this.d)
    if (!this.swept) {
      this.a.copy(this.c)
      this.b.copy(this.d)
    }
    this.swept = true
  }
  hits(target: Body, thickness: number) {
    return edgeContact(this.a, this.b, this.c, this.d, target, thickness)
  }
}

export class Opponent {
  kind: Fighter
  id: string
  actor: Foe
  body: Body
  home: Vector3
  boss: boolean
  name: string
  hp: number
  maximum: number
  damage: number
  speed: number
  combo: Attack[]
  edge = new Edge()
  age = 0
  duration = Infinity
  action: FoeMotion['action'] = 'move'
  yaw = Math.PI
  cooldown = 0.51
  aware = false
  engaged = false
  connected = false
  timer = 0
  cursor = 0
  balance = 0
  reaction = 0
  enraged = false
  hurtAt = 0
  stride = 0
  enabled = true
  constructor(actor: Foe, kind: Fighter, id: string, point: Vector3, boss: boolean) {
    this.kind = kind
    this.id = id
    this.actor = actor
    this.boss = boss
    this.name = names[kind]
    const [hp, harm, pace, moves] = foeStats[kind]
    this.hp = this.maximum = hp
    this.damage = harm
    this.speed = pace
    this.combo = moves
    this.home = point.clone()
    this.body = body(point, point.y, actor.height, actor.radius)
    this.pose(0, 0)
  }
  get phase() {
    return this.action === 'down' ? clamp(this.age / 1.56, 0, 1) : clamp(this.age / this.duration, 0, 1)
  }
  get alive() {
    return this.hp > 0 && this.enabled
  }
  get striking() {
    return attack(this.action)
  }
  get windup() {
    return this.action === 'leap' || this.action === 'crush' ? 0.56 : this.action === 'cast' ? 0.58 : 0.47
  }
  get tell() {
    return this.striking && this.phase < this.windup
  }
  get vulnerable() {
    return this.action === 'stagger' || (this.striking && this.phase > 0.74)
  }
  start(action: FoeMotion['action'], duration = Infinity) {
    this.action = action
    this.age = 0
    this.duration = duration
    this.connected = false
    this.edge.swept = false
  }
  pose(t: number, dt: number) {
    const model = this.actor.root
    model.position.copy(this.body.p)
    model.rotation.y = this.yaw
    this.actor.animate({
      ...motion(this.body, this.yaw, t, dt, this.age, this.phase),
      action: this.action,
      enraged: this.enraged,
    })
  }
  reset() {
    this.hp = this.maximum
    this.body.p.copy(this.home)
    this.body.velocity.setScalar(0)
    this.aware = this.engaged = this.enraged = false
    this.balance = this.cursor = this.timer = 0
    this.yaw = Math.PI
    this.start('move')
    this.cooldown = 0.59
    this.pose(0, 0)
  }
}

export class Combat {
  space: Space
  lens: Lens
  hero: Hero
  save: Journey
  events: CombatEvents
  enemies: Opponent[]
  body: Body
  action: HeroAction = 'move'
  shots: Shot[] = []
  time = 0
  age = 0
  yaw = 0
  charge = 0
  pitch = 0
  aim = 0
  hp = 0
  stamina = 0
  flasks = 3
  speed = 0
  hitStop = 0
  invincible = 0
  lastHit = -10
  running = false
  lock?: Opponent
  lastFoe?: Opponent
  fallen = false
  freeze = 0
  private edge = new Edge()
  private connected = new Set<Opponent>()
  private direction = v()
  private releaseAt = -1
  private hold = false
  private pending?: { action: Command; until: number }
  private secondUntil = -1
  private lastFootfall = 0
  private used = false
  private bowUntil = 0
  private alertUntil = 0
  private swing = false
  private exhausted = false
  private regen = 0
  private focus?: Opponent
  private move = v()
  constructor(space: Space, lens: Lens, hero: Hero, enemies: Opponent[], save: Journey, events: CombatEvents) {
    this.space = space
    this.lens = lens
    this.hero = hero
    this.enemies = enemies
    this.save = save
    this.events = events
    this.body = body(v(), 0, 1.826, 0.328)
    this.restore()
  }
  get phase() {
    return clamp(this.age / (this.fallen ? 1.42 : durations[this.action]), 0, 1)
  }
  get guarding() {
    return this.action === 'guard' || this.action === 'parry'
  }
  get free() {
    return this.action === 'move' || this.action === 'guard'
  }
  get aiming() {
    return this.action === 'draw'
  }
  get immune() {
    return this.invincible > 0 || (this.action === 'roll' && this.phase > 0.08 && this.phase < 0.694)
  }
  get danger() {
    return this.enemies.some((f) => f.alive && f.aware)
  }
  get boss() {
    return this.enemies.find((f) => f.alive && f.aware && (f.boss || f.kind === 'indrajit'))
  }
  get target() {
    return this.lock ?? this.focus
  }
  clearButtons() {
    this.hold = false
    this.pending = undefined
    this.releaseAt = -1
    this.move.setScalar(0)
    if (this.aiming || this.guarding) this.start('move')
  }
  restore() {
    this.clearButtons()
    this.hp = this.save.hp
    this.stamina = this.save.stamina
    this.flasks = this.save.flasks
    this.shots.length = 0
    this.lock = this.lastFoe = this.focus = undefined
    this.body.velocity.setScalar(0)
    this.body.grounded = true
    this.running = false
    this.invincible = 1.1
    this.fallen = this.exhausted = false
    this.secondUntil = -1
    this.bowUntil = 0
    this.alertUntil = 0
    this.lastHit = -10
    this.regen = 0
    this.freeze = 0
    this.start('move')
  }
  place(point: Point, yaw = 0) {
    this.body.p.set(point.x, this.space.floor(point.x, point.z), point.z)
    this.body.velocity.setScalar(0)
    this.yaw = yaw
    this.lens.face(yaw)
    this.pose(0)
  }
  axis(x: number, y: number) {
    this.move.copy(facing(this.lens.yaw)).multiplyScalar(y).addScaledVector(right(this.lens.yaw), x)
    if (this.move.lengthSq() > 1) this.move.normalize()
  }
  private start(action: HeroAction) {
    this.action = action
    this.age = 0
    this.used = false
    this.swing = false
    this.edge.swept = false
    this.connected.clear()
    if (action !== 'release') this.charge = 0
    if (action !== 'draw') this.focus = undefined
  }
  private nearest(max: number, arc: number, yaw = this.lens.yaw, except?: Opponent) {
    let best: Opponent | undefined,
      score = Infinity
    const p = this.body.p
    for (const enemy of this.enemies) {
      if (!enemy.alive || enemy === except) continue
      const q = enemy.body.p,
        d = dist(p, q)
      const angle = Math.abs(delta(yaw, turnTo(p, q)))
      if (d > max || angle > arc) continue
      const cost = d + angle * 4.37
      if (cost >= score) continue
      if (this.space.ray(p.clone().setY(p.y + 1.45), q.clone().setY(q.y + enemy.body.height * 0.56)) < 0.992) continue
      score = cost
      best = enemy
    }
    return best
  }
  cycle() {
    this.lock = this.nearest(29, Math.PI, this.lens.yaw, this.lock) ?? this.lock
  }
  private spend(cost: number) {
    if (this.stamina < cost) {
      this.events.note('Catch your breath')
      return false
    }
    this.stamina -= cost
    this.regen = 0.634
    return true
  }
  command(action: Command, down = true) {
    if (this.fallen) return
    if (action === 'guard') this.hold = down
    if (!down) {
      if (action === 'bow' && this.aiming) this.releaseAt = Math.max(this.age, 0.17)
      if (action === 'guard' && this.action === 'guard') this.start('move')
      return
    }
    if (action === 'lock') {
      this.lock = this.lock ? undefined : this.nearest(29, 2.17)
      if (!this.lock) this.lens.face(this.yaw)
      return
    }
    if (action === 'roll' && this.aiming) this.start('move')
    if (!this.free) {
      if (action === 'cut' || action === 'heavy' || action === 'roll')
        this.pending = { action, until: this.time + 0.29 }
      return
    }
    this.pending = undefined
    const p = this.body.p
    const fx = this.events.effect
    if (action === 'roll' && this.body.grounded && this.spend(21)) {
      this.direction.copy(this.move)
      if (this.direction.lengthSq() < 0.01) this.direction.copy(facing(this.yaw)).multiplyScalar(this.lock ? -1 : 1)
      this.direction.normalize()
      this.yaw = Math.atan2(-this.direction.x, -this.direction.z)
      this.start('roll')
      fx('dodge', p)
    } else if (action === 'jump' && this.body.grounded && this.spend(12)) {
      this.start('jump')
    } else if (action === 'heal') {
      if (!this.flasks) return this.events.note('Rest at a shrine to refill')
      if (this.hp >= this.save.hp) return this.events.note('Health full')
      this.start('heal')
    } else if (action === 'guard') {
      if (this.stamina > 7) this.start('guard')
    } else if (action === 'bow' && this.spend(11)) {
      this.start('draw')
      this.releaseAt = -1
      this.bowUntil = this.time + 3.5
      // A sighted ward takes precedence over a foe beyond it. Explicit lock still wins.
      this.focus = this.lock ?? (this.events.target?.() ? undefined : this.nearest(37, 0.18))
      fx('draw', p)
    } else if ((action === 'cut' || action === 'heavy') && this.spend(action === 'cut' ? 15 : 31)) {
      const opponent = this.lock ?? this.nearest(3.16, 1.56)
      if (opponent) this.yaw = turnTo(p, opponent.body.p)
      else if (this.move.lengthSq() > 0.01) this.yaw = Math.atan2(-this.move.x, -this.move.z)
      else this.yaw = this.lens.yaw
      this.direction.copy(facing(this.yaw))
      const reverse = this.time < this.secondUntil
      this.start(action === 'heavy' ? 'heavy' : reverse ? 'reverse' : 'cut')
      this.secondUntil = action === 'cut' && !reverse ? this.time + 1.18 : -1
      this.bowUntil = 0
    }
  }
  private bowTarget() {
    const opponent = this.lock ?? this.focus
    if (!opponent?.alive) return this.events.target?.()
    const q = opponent.body.p.clone()
    q.y += opponent.body.height * 0.603
    const seconds = clamp((dist(this.body.p, q) - 0.86) / (26 + this.charge * 41), 0, 0.6)
    return q.addScaledVector(opponent.body.velocity, seconds * 0.81)
  }
  private attack(dt: number) {
    const phase = this.phase,
      a = this.action
    const pos = this.body.p
    if (a === 'heal' && phase > 0.487 && !this.used) {
      this.used = true
      this.flasks--
      this.hp = Math.min(this.save.hp, this.hp + Math.round(this.save.hp * 0.583))
      this.events.effect('heal', pos.clone().add(v(0, 1.05, 0)))
    }
    if (this.aiming) {
      this.charge = clamp(this.age / 0.8, 0, 1)
      let target = this.bowTarget()
      if (this.focus && !this.lock && Math.abs(delta(this.lens.yaw, turnTo(pos, this.focus.body.p))) > 0.435) {
        this.focus = undefined
        target = this.bowTarget()
      }
      const yaw = target ? turnTo(pos, target) : this.lens.yaw
      this.yaw = spinToward(this.yaw, yaw, 24, dt)
      if (target) {
        const d = Math.max(0.47, dist(pos, target))
        this.pitch = clamp(
          Math.atan2(target.y - pos.y - 1.512, d) + drop(d / (26 + 41 * this.charge)) / d,
          -0.78,
          0.742,
        )
      } else this.pitch = this.lens.pitch
    } else if (a !== 'release') this.pitch = damp(this.pitch, 0, 8, dt)
    if (combatPhase(a) && !this.swing && phase > (a === 'heavy' ? 0.326 : 0.178)) {
      this.events.effect(a === 'heavy' ? 'heavy' : 'swing', pos)
      this.swing = true
    }
  }
  private useWeapon() {
    if (this.aiming && this.releaseAt >= 0 && this.age >= this.releaseAt) {
      const tip = this.hero.point.getWorldPosition(v())
      const nock = this.hero.nock.getWorldPosition(v())
      const velocity = tip
        .clone()
        .sub(nock)
        .normalize()
        .multiplyScalar(26 + 41 * this.charge)
      this.shots.push({
        p: tip,
        velocity,
        radius: 0.055,
        power: (14 + 32 * this.charge ** 1.17) * this.save.damage,
        age: 0,
        type: 'arrow',
      })
      this.start('release')
      this.bowUntil = this.time + 2
      this.events.effect('arrow', tip.clone())
      this.lens.kick()
      return
    }
    const a = this.action
    if (!combatPhase(a)) return
    this.edge.sample(this.hero)
    const heavy = a === 'heavy'
    if (this.phase < (heavy ? 0.48 : 0.31) || this.phase > (heavy ? 0.756 : 0.684)) return
    for (const enemy of this.enemies) {
      if (!enemy.alive || this.connected.has(enemy) || dist(this.body.p, enemy.body.p) > 2.15 + enemy.body.radius)
        continue
      if (!this.edge.hits(enemy.body, 0.095)) continue
      const hit = this.edge.d.clone().lerp(enemy.body.p.clone().add(v(0, enemy.body.height * 0.5, 0)), 0.535)
      if (this.space.ray(this.body.p.clone().add(v(0, 1.16, 0)), hit) < 0.947) continue
      this.connected.add(enemy)
      this.strike(enemy, (heavy ? 47 : a === 'reverse' ? 30 : 24) * this.save.damage, heavy ? 43 : 18, hit)
      this.hitStop = heavy ? 0.082 : 0.051
    }
  }
  private strike(enemy: Opponent, power: number, stun: number, at: Vector3) {
    if (!enemy.alive) return
    const vulnerable = enemy.vulnerable
    const hurt = Math.max(1, Math.round(power * (vulnerable ? 1.249 : 1)))
    enemy.hp = Math.max(0, enemy.hp - hurt)
    enemy.hurtAt = this.time
    enemy.aware = true
    enemy.reaction = 0.31
    enemy.balance += stun
    this.lastFoe = enemy
    this.events.effect('strike', at, hurt)
    this.lens.shake(stun > 24 ? 0.61 : 0.315)
    if (enemy.hp <= 0) {
      enemy.start('down')
      this.events.effect('fall', enemy.body.p)
      this.events.defeated(enemy)
      if (this.lock === enemy) this.lock = undefined
    } else if (enemy.balance > (enemy.boss ? 80 : 43)) {
      enemy.balance = 0
      enemy.start('stagger', enemy.boss ? 1.072 : 1.23)
      this.events.effect('break', at)
    } else if (!enemy.boss && (!enemy.striking || stun >= 30 || vulnerable)) enemy.start('hurt', 0.355)
  }
  private receive(enemy: Opponent, power: number, at: Vector3) {
    if (this.fallen || this.immune) return
    const p = this.body.p
    const front = Math.abs(delta(this.yaw, turnTo(p, enemy.body.p))) < 1.398
    if (this.guarding && front) {
      if (this.action === 'guard' && this.age < 0.245) {
        this.start('parry')
        this.events.effect('parry', at)
        this.hitStop = 0.083
        this.stamina = Math.min(this.save.stamina, this.stamina + 19)
        this.invincible = 0.387
        if (enemy.alive) enemy.start('stagger', 1.389)
        this.lens.shake(0.47)
        return
      }
      const cost = power * 0.83
      if (this.stamina >= cost) {
        this.stamina -= cost
        this.regen = 0.758
        this.events.effect('block', at)
        this.lens.shake(0.57)
        this.invincible = 0.22
        return
      }
      this.stamina = 0
      this.regen = 1.17
      this.hold = false
      this.events.note('Guard broken')
    }
    this.hp = Math.max(0, this.hp - Math.round(power))
    this.lastHit = this.time
    this.invincible = 0.745
    this.start(this.hp > 0 ? 'hurt' : 'down')
    this.events.effect('wound', at, power)
    this.body.velocity.copy(facing(turnTo(enemy.body.p, p))).multiplyScalar(enemy.boss ? 5.9 : 3.4)
    this.hitStop = 0.057
    this.lens.shake(0.966)
    if (!this.hp) {
      this.fallen = true
      this.lock = undefined
    }
  }
  private cast(foe: Opponent) {
    const p = foe.actor.tip.getWorldPosition(v())
    const type = foe.kind === 'archer' ? 'arrow' : foe.kind === 'tataka' ? 'stone' : 'ember'
    const target = this.body.p.clone().add(v(0, 1.04, 0))
    const duration = clamp(target.distanceTo(p) / (type === 'arrow' ? 22.5 : 15), 0.375, 1.72)
    target.addScaledVector(this.body.velocity, 0.167 * duration)
    const initial = target.sub(p).divideScalar(duration)
    initial.y += drop(duration) / duration
    const count = foe.enraged && type === 'ember' ? 3 : 1
    for (let i = 0; i < count; i++) {
      const velocity = initial.clone().applyAxisAngle(v(0, 1, 0), 0.18 * (i - (count - 1) / 2))
      this.shots.push({
        p: p.clone(),
        velocity,
        enemy: foe,
        age: 0,
        type,
        power: foe.damage,
        radius: type === 'arrow' ? 0.056 : type === 'stone' ? 0.318 : 0.223,
      })
    }
    this.events.effect(type === 'arrow' ? 'arrow' : 'cast', p)
  }
  private flight(dt: number) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const shot = this.shots[i],
        from = shot.p.clone()
      shot.p.addScaledVector(shot.velocity, dt)
      shot.p.y -= drop(dt)
      shot.velocity.y -= gravity * dt
      shot.age += dt
      let first = this.space.ray(from, shot.p, shot.radius * 0.43, !shot.enemy)
      let victim: Opponent | true | undefined
      if (shot.enemy) {
        const f = contact(from, shot.p, this.body, shot.radius)
        if (f <= first && !this.immune) {
          first = f
          victim = true
        }
      } else {
        for (const enemy of this.enemies) {
          if (!enemy.alive) continue
          const f = contact(from, shot.p, enemy.body, shot.radius)
          if (f <= first) {
            first = f
            victim = enemy
          }
        }
      }
      const event = !shot.enemy && this.events.obstacle?.(shot, from, shot.p)
      if (first < 1 || victim || event || shot.age > 4.2) {
        this.shots.splice(i, 1)
        const hit = from.lerp(shot.p, first)
        if (victim === true) this.receive(shot.enemy!, shot.power, hit)
        else if (victim) this.strike(victim, shot.power, shot.power > 39 ? 28 : 16, hit)
        else if (shot.age < 4.2) this.events.effect('impact', hit)
      }
    }
  }
  private pose(dt: number) {
    const { hero, body: player } = this
    hero.root.position.copy(player.p)
    hero.root.rotation.y = this.yaw
    if (this.danger || this.lock || combatPhase(this.action) || this.guarding) this.alertUntil = this.time + 3.7
    const travel = (this.action === 'move' || this.action === 'jump') && this.time >= this.alertUntil
    hero.animate({
      ...motion(player, this.yaw, this.time, dt, this.age, this.phase),
      action: this.action,
      weapon: this.aiming || this.time < this.bowUntil ? 'bow' : travel ? 'travel' : 'sword',
      draw: this.charge,
      pitch: this.pitch,
    })
  }
  private pursue(enemy: Opponent, dt: number) {
    const p = this.body.p,
      foe = enemy.body,
      q = foe.p,
      distance = dist(p, q)
    const exposed = enemy.enabled && distance < (enemy.boss ? 88 : 43)
    enemy.actor.root.visible = exposed && (!enemy.alive ? enemy.age < 5 : true)
    if (!exposed || !enemy.actor.root.visible) return
    enemy.age += dt
    enemy.reaction = Math.max(0, enemy.reaction - dt)
    enemy.balance = Math.max(0, enemy.balance - dt * 4.2)
    enemy.cooldown -= dt
    if (!enemy.alive) {
      enemy.pose(this.time, dt)
      q.y -= dt * smoothstep(enemy.age, 2.3, 3.8) * 2.7
      return
    }
    const notice = enemy.boss ? 21 : enemy.kind === 'archer' ? 17 : 11.9
    const rising = enemy.hp < enemy.maximum * 0.49 && enemy.boss && !enemy.enraged
    if (enemy.age >= enemy.duration) {
      enemy.cooldown = enemy.action === 'roar' ? 0.024 : enemy.boss ? 0.52 : 0.889
      enemy.start('move')
    }
    if (!this.fallen && !enemy.aware && distance < notice && Math.abs(q.y - p.y) < 4.5) {
      enemy.aware = this.space.ray(q.clone().add(v(0, foe.height * 0.79, 0)), p.clone().add(v(0, 1.42, 0))) > 0.998
    }
    if (this.fallen || distance > notice + 20 || dist(q, enemy.home) > notice + 13) enemy.aware = false
    const target = enemy.aware ? p : enemy.home
    const bearing = turnTo(q, target)
    const gap = dist(q, target)
    const chasing = enemy.aware
    const u = foe.velocity
    const haste = enemy.enraged ? 1.174 : 1
    let direction = enemy.yaw,
      speed = 0
    if (enemy.action === 'move') {
      if (gap > 0.06) enemy.yaw = spinToward(enemy.yaw, bearing, 4.61, dt)
      if (chasing && enemy.boss && (!enemy.engaged || rising)) {
        enemy.engaged = true
        if (rising) enemy.enraged = true
        enemy.start('roar', 1.43)
        this.events.effect('roar', q)
        if (!this.lock && distance < 19) this.lock = enemy
      } else {
        const reach = enemy.actor.reach
        const ranged = enemy.combo.includes('cast') && distance > 4.4
        const pounce = enemy.combo.includes('leap') && distance > reach + 1.251 && distance < 8.5
        const close = reach * 0.812 + this.body.radius
        const cap = !chasing ? 0.103 : ranged ? 15.04 : pounce ? 8.5 : close
        if (gap > cap) {
          speed = chasing ? enemy.speed * haste * smoothstep(gap - cap, -0.52, 0.75) : 1.69 * smoothstep(gap, 0, 0.65)
          direction = bearing
        } else if (chasing && enemy.cooldown <= 0 && Math.abs(delta(enemy.yaw, bearing)) < 0.33) {
          const active = enemy.combo.filter((c) => c !== 'cast' && c !== 'leap')
          const choice = ranged ? 'cast' : pounce ? 'leap' : (active[enemy.cursor++ % active.length] ?? 'slash')
          enemy.start(choice, timeOf[choice] / haste)
        } else if (chasing && gap < close * 0.56) {
          speed = -1.2
        }
      }
    } else if (attack(enemy.action)) {
      const phase = enemy.phase
      if (phase < enemy.windup - 0.195) enemy.yaw = spinToward(enemy.yaw, bearing, 3.351, dt)
      direction = enemy.yaw
      const jump = enemy.action === 'leap'
      const melee = enemy.action !== 'cast'
      if (melee) {
        if (jump) {
          speed = 8.63 * Math.sin(Math.PI * clamp((phase - 0.21) / 0.408, 0, 1))
          if (phase > 0.217 && phase < 0.26 && foe.grounded) {
            u.y = jumpSpeed
            foe.grounded = false
          }
        } else speed = 1.41 * Math.sin(Math.PI * clamp((phase - 0.331) / 0.31, 0, 1))
      }
      if (!enemy.connected && phase >= enemy.windup - 0.12 && !enemy.stride && melee) {
        this.events.effect(enemy.action === 'crush' ? 'heavy' : 'swing', q)
        enemy.stride = 1
      }
      if (phase < 0.05) enemy.stride = 0
    }
    const pace = facing(direction).multiplyScalar(speed)
    u.x = damp(u.x, pace.x, 14, dt)
    u.z = damp(u.z, pace.z, 14, dt)
    this.space.advance(foe, dt)
    if (foe.p.y < this.space.wadingLimit) {
      foe.p.copy(enemy.home)
      foe.velocity.setScalar(0)
    }
    separate(this.body, foe, enemy.boss ? 0.89 : 0.568)
    this.space.slide(foe.p, foe.radius, foe.height)
    enemy.pose(this.time, dt)
    if (!enemy.striking || enemy.connected) return
    enemy.edge.sample(enemy.actor)
    if (enemy.phase < enemy.windup || enemy.phase > enemy.windup + 0.19) return
    if (enemy.action === 'cast') {
      this.cast(enemy)
      enemy.connected = true
      return
    }
    const radius = enemy.boss ? 0.29 : enemy.kind === 'brute' ? 0.194 : 0.119
    const blade = enemy.edge.hits(this.body, radius)
    const slam =
      (enemy.action === 'crush' || enemy.action === 'leap') &&
      enemy.phase >= 0.64 &&
      dist(p, enemy.edge.d) < (enemy.boss ? 1.38 : 0.87) &&
      this.body.grounded
    if (blade || slam) {
      if (this.space.ray(foe.p.clone().add(v(0, 1.17, 0)), p.clone().add(v(0, 1.128, 0))) < 0.99) return
      enemy.connected = true
      this.receive(enemy, enemy.damage * haste, p.clone().add(v(0, 1.096, 0)))
    }
  }
  update(dt: number, sprint = false) {
    if (this.hitStop > 0) {
      this.hitStop -= dt
      return
    }
    this.time += dt
    this.age += dt
    this.invincible = Math.max(0, this.invincible - dt)
    if (this.action !== 'down' && this.age >= durations[this.action]) {
      this.start('move')
      if (this.hold) this.command('guard')
    }
    if (this.pending && this.free) {
      const queued = this.pending
      this.pending = undefined
      if (queued.until > this.time) this.command(queued.action)
    }
    if (this.lock && (!this.lock.alive || dist(this.lock.body.p, this.body.p) > 33)) this.lock = undefined
    if (this.focus && !this.focus.alive) this.focus = undefined
    this.aim = damp(this.aim, this.aiming ? 1 : 0, 14.8, dt)
    const moving = this.move.lengthSq() > 0.012
    const player = this.body,
      u = player.velocity
    this.regen -= dt
    if (this.stamina < 2) this.exhausted = true
    if (this.stamina > 36) this.exhausted = false
    this.running = sprint && moving && !this.exhausted && this.action === 'move'
    if (this.running && this.danger) {
      this.stamina = Math.max(0, this.stamina - 10.86 * dt)
      this.regen = 0.394
    } else if (this.regen <= 0 && !this.fallen && !this.aiming) {
      this.stamina = Math.min(this.save.stamina, this.stamina + dt * (this.guarding ? 12 : 33))
    }
    const target = this.lock
    if (this.free || this.action === 'jump') {
      if (target) this.yaw = spinToward(this.yaw, turnTo(player.p, target.body.p), 9.33, dt)
      else if (moving) this.yaw = spinToward(this.yaw, Math.atan2(-this.move.x, -this.move.z), 11.39, dt)
    }
    this.attack(dt)
    if (this.action === 'jump' && !this.used && this.age >= takeoff) {
      this.used = true
      player.grounded = false
      u.y = jumpSpeed
      this.events.effect('step', player.p)
    }
    const speed = this.running
      ? 6.7
      : this.guarding
        ? 2.21
        : this.aiming
          ? 1.51
          : this.free
            ? 3.75
            : this.action === 'jump'
              ? 4.17
              : 0
    const desired = this.move.clone().multiplyScalar(speed)
    let change = moving ? 11.6 : 18.3
    if (this.action === 'roll') {
      desired.copy(this.direction).multiplyScalar(2.14 + 5.94 * Math.sin(this.phase * Math.PI))
      change = 38
    } else if (combatPhase(this.action)) {
      const burst = Math.sin(Math.PI * clamp((this.phase - 0.12) / 0.595, 0, 1))
      desired.copy(this.direction).multiplyScalar((this.action === 'heavy' ? 2.39 : 1.92) * burst)
    } else if (this.action === 'hurt') change = 7.6
    if (!player.grounded) change = 3.46
    u.x = damp(u.x, desired.x, change, dt)
    u.z = damp(u.z, desired.z, change, dt)
    const drop = this.space.advance(player, dt)
    if (this.action === 'jump' && player.grounded && this.used) this.start('move')
    if (drop > 3.14) {
      this.events.effect('land', player.p, drop)
      this.lens.shake(0.23)
    }
    for (const f of this.enemies) this.pursue(f, dt)
    this.space.slide(player.p, player.radius, player.height)
    this.speed = Math.hypot(u.x, u.z)
    this.pose(dt)
    const foot = this.hero.footfall
    if (foot && foot.count > this.lastFootfall) {
      this.lastFootfall = foot.count
      if (player.grounded && this.speed > 0.33) this.events.effect('step', foot.position.clone(), this.speed)
    }
    if (!this.fallen) this.useWeapon()
    this.flight(dt)
    this.lens.follow(dt, player, this.lock?.body, this.aim, this.speed, this.running, this.fallen ? this.phase : 0)
  }
}
