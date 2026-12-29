import * as T from 'three'
import { random, tau, vec } from '../../bow/art'
import { Batch, jewel, patch, rod, turn } from '../../bow/shape'
import type { Land } from './land'
import { horse } from './horse'
import { damp, ease, mix, type Act, type Route } from './route'

const gilt = 0xffc478,
  crimson = 0xb52712

export function streamers(art: Land, royal: boolean) {
  const b = new Batch()
  b.add(art.bark, rod(vec(0, -0.15), vec(0, 2.13), 0.041, 0.031), 0xecad4f)
  b.add(art.gold, jewel(vec(0, 2.13), 0.067, 0.121, 0.067), gilt)
  b.add(
    art.gold,
    turn(
      [
        [0, 0.147],
        [0.053, 0.147],
        [0.09, 0.103],
        [0.32, 0.052],
        [0.36, 0.077],
      ],
      10,
    ),
    gilt,
  )
  const flag = (u: number, v: number) =>
    vec(0.096 * Math.sin(v * 5.2) * v, 2.04 - 0.421 * u * (1 - v) - 0.166 * v, 0.96 * v)
  b.add(art.silk, patch(6, 14, flag), royal ? crimson : 0xffaa22)
  b.add(
    art.gold,
    patch(2, 14, (u, v) => flag(u * 0.086, v).add(vec(0.003, 0, 0))),
    gilt,
  )
  return b.build('Pennant')
}

function branches(route: Route, art: Land) {
  const { scene } = route,
    rng = random(27)
  const b = new Batch(),
    banner = streamers(art, true)
  const end = route.end
  for (const side of [-1, 1]) {
    const x = side * 2.14,
      z = -end - 5
    for (let j = 0; j < 2; j++) {
      const p = vec(x + side * j * 0.51, -0.05, z)
      b.add(art.bark, rod(p, p.clone().add(vec(0, 3.91)), 0.081, 0.073), 0xdfb467)
      b.add(art.gold, jewel(p.clone().add(vec(0, 3.94)), 0.147), gilt)
    }
    for (let i = 0; i < 9; i++) {
      const flag = banner.clone()
      flag.position.copy(route.point(side * 2.23, end - 5 + i * 2.16))
      flag.rotation.y = side * 1.51
      scene.add(flag)
    }
  }
  const drape = (u: number, v: number) =>
    vec(
      (u - 0.5) * 5.31,
      3.83 - (0.59 + 0.61 * v) * Math.sin(u * Math.PI) ** 0.7,
      -end - 5 + 0.15 * Math.sin(u * 74),
    )
  b.add(art.silk, patch(71, 9, drape), crimson)
  b.add(
    art.gold,
    patch(71, 2, (u, v) => drape(u, 0.967 + 0.03 * v).add(vec(0, 0, 0.008))),
    gilt,
  )
  scene.add(b.build('Naimisha'))
  const marker = new T.MeshBasicMaterial({ color: new T.Color(3.5, 1.76, 0.26) })
  return [15, 29, 42, 54.3, 68.4, 81, 93, 105].map((s, i) => {
    const r = i % 3 === 0 ? 0.193 : 0.161
    const center = route.point(0, s, 0.314)
    const branch = new Batch()
    branch.add(art.bark, rod(vec(-2.17, 0, 0), vec(2.17, 0, 0), r, r * 0.89, 15), 0xb99067, 1, 3)
    for (let j = 0; j < 11; j++) {
      const x = (rng() - 0.5) * 4.09
      const length = 0.141 + rng() * 0.164
      const y = j % 3 === 0 ? -0.224 : 0.093
      branch.add(art.bark, rod(vec(x, 0, 0), vec(x + length, y, length), 0.079, 0.021, 9), 0xc79867)
    }
    const log = branch.build('Fallen branch')
    log.position.copy(center)
    log.rotation.z = 0.037 * Math.sin(3 * s)
    const sign = new T.Group()
    for (const side of [-1, 1]) {
      const flag = banner.clone()
      flag.position.copy(route.point(side * 2.05, s - 4.41))
      flag.rotation.y = side * 1.43
      sign.add(flag)
      const post = route.point(side * 1.717, s, 0.11)
      const trunk = rod(post, post.clone().add(vec(0, 0.24, 0)), 0.272, 0.244, 11)
      b.add(art.bark, trunk, 0xe3b682)
    }
    const goldLine = patch(40, 6, (u, v) => route.point((u - 0.5) * 4.06, s - 4.41 + 0.12 * v, 0.048))
    sign.add(new T.Mesh(goldLine, marker))
    const dot = route.spark(0xffb831, 1.87)
    dot.position.copy(route.point(0, s - 4.38, 0.12))
    dot.material.opacity = 0.39
    sign.add(dot)
    scene.add(log, sign, b.build('Stumps'))
    return { s, log, sign, center, r, hit: false, passed: false, roll: 0 }
  })
}

export function escort(route: Route, art: Land): Act {
  const { host, end } = route
  const steed = horse(route, art, 'dapple')
  const obstacles = branches(route, art)
  let s = 0,
    speed = 0,
    height = 0,
    vertical = 0,
    previous = 0,
    health = 3,
    cleared = 0,
    jumps = 0
  let started = false,
    landing = 0
  const from = vec(),
    to = vec()
  function go() {
    if (!started) {
      started = true
      host.sound('step', 0.79)
      return
    }
    if (vertical || height > 0 || landing > 0 || route.done) return
    host.sound('whoosh', 0.76)
    vertical = 4.91
    jumps++
  }
  function update(dt: number) {
    if (started && !route.done) {
      speed = damp(speed, 7.41, 2.81, dt)
      s = Math.min(end, s + speed * dt)
    }
    if (route.done) speed = damp(speed, 0, 8, dt)
    landing = Math.max(0, landing - dt)
    if (vertical || height > 0) {
      height += vertical * dt - 4.905 * dt * dt
      vertical -= 9.81 * dt
      if (height <= 0) {
        height = vertical = 0
        landing = 0.178
        host.sound('stone', 0.87)
      }
    } else if (started && s - previous > 1.972) {
      host.sound('step', 0.86 + 0.076 * Math.cos(s))
      previous = s
    }
    const run = ease(s / 3.74)
    const tilt = ease(height / 0.231) * vertical * 0.034
    const yaw = mix(-0.211, Math.atan2(1, (route.centre(s + 0.16) - route.centre(s - 0.16)) / 0.32), ease(s / 1.27))
    steed.pose(0, s, yaw, speed, s, height, tilt)
    // A log can catch any hoof. A hit knocks the branch off the stumps.
    for (const o of obstacles) {
      if (o.passed) continue
      if (o.hit) {
        o.roll += dt
        o.log.position.y = o.center.y - 4.905 * o.roll ** 2
        o.log.position.z = o.center.z - 1.07 * o.roll
        o.log.rotation.x += dt * 5.94
        o.log.visible = o.roll < 0.48
      } else if (
        Math.abs(o.s - s) < 1.45 &&
        steed.feet.some((p) => Math.abs(o.s + p.z) < o.r + 0.041 && p.y < o.center.y + o.r + 0.051)
      ) {
        o.hit = true
        speed *= 0.54
        health--
        host.sound('hurt', 0.71)
        if (health) host.flash('Jump at the gold line')
        else route.finish(false, 'The horse stops', 'Jump at the gold line before each fallen branch.')
      }
      if (s >= o.s + 1.14) {
        o.passed = true
        if (!o.hit) {
          cleared++
          host.sound('gate', 0.86 + 0.039 * cleared)
        }
      }
    }
    if (s >= end) route.finish(true, 'The royal horse returns', 'Lakshmana leads the horse to Naimisha.', 1.48)
    const next = obstacles.find((o) => !o.passed && !o.hit)
    const gap = (next?.s ?? Infinity) - s
    const cue = gap > 2.52 && gap < 5.44 && height === 0 && landing === 0
    const ride = route.reduced ? height * 0.16 : height * 0.44 + Math.sin(s * 2.91) * 0.021 * run
    from.copy(route.point(0, s, 0))
    from.x += mix(1.03, 1.47, run)
    from.y += mix(1.39, 2.14, run) + ride
    from.z += mix(4.61, 4.43, run)
    to.copy(route.point(0.144, s + 0.98 * run, 1.18 + ride))
    route.look(from, to, mix(41, 58, run), mix(0.429, 0.524, run))
    const hint = !started ? 'Tap or press Space to ride' : cue ? 'Jump' : s < 9 ? 'Jump at the gold line' : ''
    host.hud({
      goal: 'The royal horse',
      progress: s / end,
      detail: cleared + ' clear · ' + health + ' chances',
      hint,
    })
  }
  const key: Act['key'] = (code, down) => {
    if (down && ['Space', 'Enter', 'ArrowUp', 'KeyW'].includes(code)) go()
  }
  return {
    key,
    pointer(phase) {
      if (phase === 'down') go()
    },
    update,
    state: () => ({
      s,
      end,
      speed,
      height,
      vertical,
      jumps,
      health,
      cleared,
      count: obstacles.length,
      landing,
      logs: obstacles
        .filter((o) => !o.passed && o.s - s < 19)
        .map((o) => ({ s: o.s, gap: o.s - s, hit: o.hit, screen: route.screen(o.center) })),
      feet: steed.feet.map((p) => ({ s: -p.z, height: p.y - route.surface(p.x, p.z) })),
    }),
  }
}

export function wheel(art: Land) {
  const b = new Batch(),
    { gold, bark } = art
  const rim = new T.TorusGeometry(0.57, 0.073, 10, 39).rotateY(Math.PI / 2)
  b.add(bark, rim, 0xd89647, 2, 4)
  for (const side of [-1, 1]) {
    b.add(gold, new T.TorusGeometry(0.583, 0.019, 7, 44).rotateY(Math.PI / 2).translate(0.069 * side, 0, 0), gilt)
    b.add(gold, rod(vec(0, 0, 0), vec(0.14 * side, 0, 0), 0.154, 0.123, 15), 0xc48b39)
  }
  for (let i = 0; i < 12; i++) {
    const p = vec(0, Math.cos((i * tau) / 12), Math.sin((i * tau) / 12))
    b.add(bark, rod(vec(), p.clone().multiplyScalar(0.551), 0.046, 0.029, 7), 0xe7ad53)
  }
  return b.build('Chariot wheel')
}
