import * as T from 'three'
import type { Host, Hud } from '../../game'
import { haloMap, vec } from '../../bow/art'
import { waterField } from '../../bow/hydro'
import { impacts } from '../../bow/impact'
import { arrowAt, contact, deckHeight, headRadius, shoot, Volley, type Arrow, type Fireball } from '../../bow/physics'
import type { Surfaces } from '../../bow/surfaces'
import type { BattleId } from './missions'

export type Target = Fireball & {
  node: T.Object3D
  label: string
  previous: T.Vector3
  active: boolean
  pickable: boolean
  hit: (shot: Arrow, point: T.Vector3) => 'pierce' | void
  expire?: () => void
}

export class Range {
  readonly scene = new T.Scene()
  readonly halo = haloMap()
  readonly water = waterField()
  readonly volley = new Volley()
  readonly targets: Target[] = []
  private readonly effects: ReturnType<typeof impacts>
  readonly hud: Hud = { goal: '' }
  time = 0
  wall = 0
  shots = 0
  score = 0
  lives = 3
  phase = ''
  result?: { won: boolean; title: string; description: string; at: number }
  lastContact?: { target: string; arrow: number; at: number; point: number[] }
  private nextId = 1
  dispose?: () => void
  constructor(
    readonly id: BattleId,
    readonly host: Host,
    readonly s: Surfaces,
    readonly field: T.Data3DTexture,
    readonly archer: T.Group,
  ) {
    this.effects = impacts(this.scene, this.halo, field, this.water)
  }

  splash(shot: Arrow, point: T.Vector3) {
    this.effects.emit({ kind: 'water', time: this.time, point, shot }, this.wall)
    this.host.sound('splash')
  }

  chip(shot: Arrow, point: T.Vector3) {
    this.effects.emit({ kind: 'stone', time: this.time, point, shot }, this.wall)
    this.host.sound('stone', 0.9 + shot.hits * 0.1)
  }

  // A target follows its attachment, even on an animated arm or a chariot wheel.
  target(label: string, node: T.Object3D, radius: number, hit: Target['hit']): Target {
    const position = node.getWorldPosition(vec())
    const target: Target = {
      label,
      node,
      radius,
      hit,
      id: this.nextId++,
      position,
      previous: position.clone(),
      velocity: vec(),
      age: 0,
      duration: Infinity,
      active: true,
      pickable: true,
    }
    this.targets.push(target)
    return target
  }

  end(won: boolean, title: string, description: string, delay = 1.16) {
    if (this.result) return
    this.result = { won, title, description, at: this.wall + delay }
    this.hud.hint = ''
    this.host.sound(won ? 'rumble' : 'hurt')
  }

  fire(tip: T.Vector3, direction: T.Vector3, orientation: T.Quaternion, charge: number) {
    const arrow = shoot(++this.shots, tip, direction, charge)
    arrow.orientation = orientation
    this.volley.arrows.push(arrow)
    this.host.sound('arrow', 0.9 + 0.31 * charge)
  }

  strike(target: Target, shot: Arrow, point: T.Vector3, source?: T.Vector3) {
    this.effects.emit(
      { kind: source ? 'chain' : 'strike', shot, point, source: source ?? shot.origin, time: this.time, target },
      this.wall,
    )
    this.host.sound('hit', 1 + 0.065 * shot.hits)
  }

  // Compare the arrow and the moving target over the same step. Stop at the first solid contact.
  private sweep(shot: Arrow, dt: number) {
    const from = shot.position.clone()
    shot.age += dt
    const next = arrowAt(shot, shot.age)
    shot.position.copy(next.position)
    shot.velocity.copy(next.velocity)
    const to = shot.position
    const sea = this.id === 'samudra' && to.z < -3.8
    const floor = sea ? this.water.height(to.x, to.z, this.wall) : deckHeight
    let fraction = to.y < floor ? T.MathUtils.clamp((from.y - floor) / (from.y - to.y), 0, 1) : Infinity
    let first: Target | undefined
    for (const t of this.targets) {
      if (!t.active) continue
      const f = contact(from, to, t.previous, t.position, t.radius + headRadius)
      if (f < fraction && t.age - dt * (1 - f) <= t.duration) {
        first = t
        fraction = f
      }
    }
    if (first) {
      const point = from.lerp(to, fraction)
      this.lastContact = {
        target: first.label,
        arrow: shot.id,
        at: this.time - (1 - fraction) * dt,
        point: point.toArray(),
      }
      shot.hits++
      return first.hit(shot, point) === 'pierce'
    }
    if (fraction <= 1) {
      const point = from.lerp(to, fraction)
      if (sea) this.splash(shot, point)
      else this.chip(shot, point)
      if (sea && this.phase === 'shore') this.end(false, 'Spare the sea', 'Turn the last arrow to the red shore.')
      return false
    }
    return shot.age < 1.8 && to.z > -80
  }

  advance(dt: number) {
    for (const t of this.targets) {
      if (!t.active) continue
      t.previous.copy(t.position)
      t.node.getWorldPosition(t.position)
      if (dt > 0) t.velocity.subVectors(t.position, t.previous).divideScalar(dt)
      t.age += dt
    }
    if (dt > 0 && !this.result) {
      this.volley.arrows = this.volley.arrows.filter((shot) => !this.result && this.sweep(shot, dt))
      for (const t of this.targets) {
        if (!t.active || t.age < t.duration || this.result) continue
        t.active = false
        this.effects.emit({ kind: 'shield', point: t.position.clone(), target: t, time: this.time }, this.wall)
        t.expire?.()
      }
    }
    this.effects.update(dt, this.wall)
  }
}
