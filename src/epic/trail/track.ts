import * as T from 'three'
import { paint, random, tau } from '../../bow/art'
import { patch } from '../../bow/shape'
import { choices } from './choice'
import { clamp, ease, mix, type Act, type Route } from './route'
import { instances, normalized, transform, type Land } from './land'
import { flowersAt, petals } from './flowers'
import { home } from './hut'
import { vulture } from './arrival'

function tracks(human: boolean) {
  const map = paint(128, 256, (c) => {
    const rng = random(4721)
    function oval(x: number, y: number, rx: number, ry: number, a = 0) {
      c.beginPath()
      c.ellipse(x, y, rx, ry, a, 0, tau)
      c.fill()
    }
    c.fillStyle = human ? '#ffda83' : '#d7b08c'
    c.shadowColor = '#301404'
    c.shadowBlur = 4
    c.shadowOffsetY = 4
    if (human) {
      c.beginPath()
      c.moveTo(32, 195)
      c.bezierCurveTo(23, 161, 66, 146, 26, 109)
      c.bezierCurveTo(-4, 64, 33, 40, 81, 55)
      c.bezierCurveTo(131, 60, 89, 143, 97, 185)
      c.bezierCurveTo(113, 255, 34, 260, 32, 195)
      c.fill()
      for (let i = 0; i < 5; i++) oval(23 + 21 * i, 23 + 1.39 * i * i, 14 - i * 1.68, 18 - i * 2, 0.15)
    } else {
      for (const side of [-1, 1]) {
        oval(64 + side * 27, 116, 21, 67, -side * 0.174)
        oval(64 + side * 32, 198, 12, 17, -side * 0.337)
      }
    }
    c.globalCompositeOperation = 'source-atop'
    c.shadowColor = 'transparent'
    for (let i = 0; i < 1284; i++) {
      c.fillStyle = rng() < 0.52 ? '#fff7a737' : '#460b0357'
      oval(rng() * 128, rng() * 256, rng() * 2, rng() * 2)
    }
  })
  map.anisotropy = 4
  return new T.MeshStandardMaterial({
    map,
    transparent: true,
    roughness: 0.93,
    depthWrite: false,
    emissiveMap: map,
    emissive: human ? 0xffb44c : 0x652513,
    emissiveIntensity: human ? 0.69 : 0.28,
  })
}

function foot(
  route: Route,
  steps: T.MeshStandardMaterial,
  x: number,
  s: number,
  sign: number,
  d: number,
  scale: number,
) {
  // Drape each impression over the same height field as the viewer's feet.
  const g = patch(7, 11, (u, v) => {
    const k = (u - 0.5) * 0.301 * scale
    const a = (v - 0.5) * 0.601 * scale
    const p = route.point(x + k + a * d, s + a - k * d, 0.019)
    return p
  })
  if (sign < 0) {
    const uv = g.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i))
  }
  const mesh = new T.Mesh(g, steps)
  mesh.receiveShadow = true
  route.scene.add(mesh)
}

export function tracking(route: Route, art: Land): Act {
  const { scene, id, host, end } = route,
    trail = id === 'trail'
  const sides = trail ? [1, -1, -1, 1, 1, -1, 1] : [-1, 1, -1, -1, 1, 1]
  const length = end / sides.length
  const path = (t: number) => 1.37 * Math.sin(t * Math.PI) ** 2
  const human = tracks(true),
    animal = tracks(false)
  const rng = random(99)
  const shrubs: T.Matrix4[] = [],
    stone: T.Matrix4[] = [],
    flowers: T.Matrix4[] = []
  const points = sides.map((side, i) => {
    const mid = (i + 0.5) * length
    stone.push(transform(route.point(0, mid, -0.12), rng() * tau, 1.19, 0.56 + rng() * 0.934, 1.41))
    for (let j = 0; j < 8; j++) {
      const a = (j * tau) / 8
      const x = 0.58 * Math.cos(a)
      const p = route.point(x, mid + 1.34 * Math.sin(a), -0.067)
      shrubs.push(transform(p, rng() * tau, 0.691, 0.41 + 0.32 * rng(), 0.71))
    }
    for (const k of [-1, 1]) {
      for (let j = 0; j < 6; j++) {
        const t = 0.257 + 0.085 * j
        const x = k * path(t),
          s = (t + i) * length
        if (trail && k === side) flowers.push(...flowersAt(route, x, s, 3))
        else {
          const sign = j % 2 ? -1 : 1
          const d = (k * 1.37 * Math.sin(2 * t * Math.PI) * Math.PI) / length
          foot(route, k === side ? human : animal, x + 0.154 * sign, s, sign, d, k === side ? 1 : 0.84)
        }
      }
    }
    return [-1, 1].map((k) => route.point(k * path(0.426), (i + 0.426) * length, 0.081))
  })
  if (flowers.length) petals(route, art, flowers, false)
  instances(scene, normalized(art.plants[5]), shrubs)
  instances(scene, normalized(art.rocks[3]), stone)
  if (trail) vulture(route, art, end + 3.11)
  else home(route, art, end + 6.3)
  let index = 0,
    remaining = 3,
    walk = -1,
    delay = 0,
    step = 0
  const player = { x: 0, s: 0 }
  const options = () => (!route.done && walk < 0 && delay === 0 ? points[index] : [])
  function pick(j: number) {
    if (!options().length) return
    if (sides[index] !== j * 2 - 1) {
      host.sound('hurt', 0.87)
      remaining--
      delay = 0.69
      if (!remaining)
        route.finish(
          false,
          'The trail is lost',
          trail ? 'Look for the bright flowers on the ground.' : 'Look for heels and five toes in the dust.',
        )
      else host.flash('Hoofprints')
      return
    }
    host.sound('chime', 0.93 + 0.032 * index)
    walk = route.time
  }
  const input = choices(route, options, pick, 0.217)
  function update(dt: number) {
    delay = Math.max(0, delay - dt)
    let bob = 0
    if (walk >= 0) {
      const t = clamp((route.time - walk) / 1.882, 0, 1)
      const f = t - Math.sin(t * tau) * 0.094
      player.s = (index + f) * length
      player.x = sides[index] * path(f)
      if (!route.reduced) bob = Math.sin(player.s * 4.61) * 0.033 * Math.sin(t * Math.PI)
      if (player.s - step > 1.131) {
        host.sound('step', 0.91 + 0.081 * Math.sin(8 * player.s))
        step = player.s
      }
      if (t >= 1) {
        walk = -1
        input.clear()
        index++
        if (index === sides.length) {
          if (trail) route.finish(true, 'Jatayu', 'The great vulture tells Rama who took Sita.', 1.73)
          else route.finish(true, 'The brothers meet', 'Bharata finds Rama at Chitrakuta.', 1.36)
        }
      }
    }
    const { x, s } = player
    const close = ease((s - end + 4.2) / 4.2)
    const eye = route.point(x, s, 1.62 + bob - (trail ? 0.5 : 0) * close)
    const to = route.point(0.66 * x, s + 4, mix(0.84, trail ? 0.293 : 1.46, close))
    route.look(eye, to, 54, 0.639)
    host.hud({
      goal: trail ? 'Follow the flowers' : 'Follow Rama’s footprints',
      progress: s / end,
      detail: index + ' / ' + sides.length + ' · ' + remaining + ' chances',
      hint: index === 0 ? (trail ? 'Tap the golden flowers' : 'Tap the bare footprints') : '',
    })
  }
  return {
    pointer: input.pointer,
    key: input.key,
    update,
    state: () => ({
      player: { ...player },
      index,
      count: sides.length,
      remaining,
      walking: walk >= 0,
      selected: input.selected(),
      targets: options().map((p, i) => ({
        ...route.screen(p),
        mark: sides[index] === 2 * i - 1 ? (trail ? 'flowers' : 'bare feet') : 'hooves',
      })),
    }),
  }
}
