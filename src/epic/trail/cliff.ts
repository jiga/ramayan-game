import * as T from 'three'
import { random, tau, vec } from '../../bow/art'
import { coconut } from '../../leap/forest'
import { vulture } from './arrival'
import { instances, normalized, transform, type Land } from './land'
import { clamp, ease, type Act, type Route } from './route'
import { runner } from './run'
import { water } from './water'

function coast(route: Route, art: Land) {
  const rng = random(467),
    { scene, end } = route
  const ridge: T.Matrix4[] = [],
    beach: T.Matrix4[] = [],
    palms: T.Matrix4[] = []
  for (let j = 0; j < 23; j++) {
    const s = j * 3.83
    const w = 3.91 + rng() * 2.12
    ridge.push(transform(route.point(-5.33, s, -0.94), tau * rng(), w, 6.13 + rng() * 3.97, w * 1.31))
    if (j % 2) palms.push(transform(route.point(2.92, s, -0.18), 0.1 + rng() * 0.72, 2.4 + 2.76 * rng()))
  }
  for (let j = 0; j < 20; j++) {
    const x = 9 + 41 * rng()
    const s = rng() * (end + 58)
    beach.push(transform(vec(x, -5.6, -s), tau * rng(), 4 + rng() * 7.7, 4.44 + 4 * rng(), 4 + rng() * 10.3))
  }
  instances(scene, coconut(16), palms)
  instances(scene, normalized(art.rocks[1]), ridge)
  instances(scene, normalized(art.rocks[0]), beach)
  const perch = normalized(art.rocks[6])
  perch.position.copy(route.point(0, end + 3.5, -0.46))
  perch.scale.set(3.96, 1.19, 3.1)
  perch.receiveShadow = perch.castShadow = true
  scene.add(perch)
  vulture(route, art, end + 3.49, true)
}

function rockfall(route: Route, art: Land, index: number) {
  const { host, scene } = route
  const r = 0.473 + 0.086 * (index % 3)
  const shape = normalized(art.rocks[index % 4])
  shape.geometry.translate(0, -0.5, 0)
  shape.scale.setScalar(2 * r)
  shape.castShadow = shape.receiveShadow = true
  const shade = new T.Mesh(
    new T.PlaneGeometry(r * 4.1, r * 3.73).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      color: 0x190903,
      transparent: true,
      opacity: 0.95,
      map: route.halo,
      depthWrite: false,
    }),
  )
  const plume = route.spark(0xe8b373, 2.4)
  scene.add(shape, shade, plume)
  const period = 3.19 + (index % 3) * 0.128
  const base = 6.69 + index * 7.97
  const phase = 0.55 + index * 2.3
  const flight = { x: 0, s: base, h: 0, r, hit: false, period, t: 0 }
  let age = 1
  function move(dt: number, at: number) {
    const t = (route.active + phase) % period
    const x = -4.24 + t * 3.37,
      s = base - 0.839 * (t - 1.1)
    const air = (a: number, b: number) => 4.905 * (t - a) * (b - t)
    const h =
      t < 0.97
        ? air(-0.97, 0.97)
        : t < 1.76
          ? air(0.97, 1.76)
          : t < 2.21
            ? air(1.76, 2.21)
            : Math.max(0, air(2.21, 2.44))
    if (route.started && Math.abs(s - at) < 9) {
      for (const bounce of [0.97, 1.76, 2.21]) {
        if (t >= bounce && flight.t < bounce) {
          host.sound('stone', 0.71 + bounce * 0.17)
          plume.position.copy(route.point(x, s, 0.16))
          age = 0
        }
      }
    }
    age += dt
    plume.visible = age < 0.51
    if (plume.visible) {
      plume.scale.setScalar(1.8 + age * 4)
      plume.material.opacity = 0.39 * (1 - age / 0.51)
      plume.position.y += dt
    }
    Object.assign(flight, { t, x, s, h })
    shape.position.copy(route.point(x, s, h + r * 0.88))
    shape.rotation.set(index + t * 1.5, index - 0.61 * t, (-t * 3.37) / r)
    shade.position.copy(route.point(x, s, 0.041))
    shade.rotation.x = 0.18
    shade.material.opacity = clamp(0.93 - h * 0.29, 0.14, 0.93)
    shape.visible = shade.visible = t < 2.95
  }
  return { flight, move }
}

export async function ascent(route: Route, art: Land): Promise<Act> {
  const { host, end } = route
  coast(route, art)
  await water(route)
  const { pointer, player, advance, look } = runner(route)
  const falls = Array.from({ length: 8 }, (_, i) => rockfall(route, art, i))
  let stun = 0,
    health = 3
  const top = 4.86
  function update(dt: number) {
    stun = Math.max(0, stun - dt)
    if (route.started && !route.done && stun <= 0) advance(dt, top)
    const { x, s } = player
    for (const stone of falls) {
      stone.move(dt, s)
      const f = stone.flight
      if (route.done || f.hit || !route.started) continue
      const side = x + route.centre(s) - f.x - route.centre(f.s)
      const high = Math.max(0, f.h + f.r - 1.68)
      if (Math.hypot(side, f.s - s, high) < f.r + 0.254) {
        f.hit = true
        health--
        stun = 0.42
        player.speed = 0
        host.sound('hurt', 0.72)
        if (health) host.flash('Watch the rocks')
        else route.finish(false, 'Rockfall', 'Release to wait. Climb after the rock passes.')
      }
    }
    const close = ease((s - end + 6) / 6)
    const recoil = route.reduced ? 0 : Math.sin((Math.PI * stun) / 0.42) * 0.151
    look(4.68, 1.54 - recoil, 1.26 + 0.22 * close, 63)
    if (s >= end) {
      player.speed = 0
      route.finish(true, 'Sampati’s sight', 'The great vulture sees Sita across the sea.', 1.82)
    }
    host.hud({
      goal: 'Reach Sampati',
      progress: s / end,
      detail: Math.ceil(end - s) + ' m · ' + health + ' chances',
      hint: s < 3 ? 'Hold to climb · Release to wait' : '',
    })
  }
  return {
    update,
    key() {},
    pointer,
    state: () => ({
      player: { ...player },
      top,
      end,
      health,
      stun,
      rocks: falls.map((r) => r.flight).filter((f) => f.s > player.s - 1.4 && f.s < player.s + 14),
    }),
  }
}
