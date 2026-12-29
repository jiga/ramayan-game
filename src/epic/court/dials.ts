import * as T from 'three'
import { Batch, turn, jewel, rod } from '../../bow/shape'
import { glow, vec as v, tau } from '../../bow/art'
import { ring, signet, crown, lotus, cuts, gem, gold, oldGold, lightGold, polar, place, type Art } from './art'
import { type Hall, smooth, rounded, plus } from './hall'

// The outer circles can drive an inner circle. The player can always work from the rim inwards.
export const patterns = {
  training: { title: 'Bala and Atibala', stops: 6, start: [2, 4], drive: 0 },
  ahalya: { title: 'Morning light', stops: 8, start: [1, 5, 6], drive: 0 },
  wind: { title: 'Gather the wind', stops: 6, start: [1, 4, 3], drive: -1 },
  ring: { title: 'Rama’s signet', stops: 8, start: [6, 2, 4], drive: 1 },
  sun: { title: 'The solar wheel', stops: 10, start: [1, 7, 6, 8], drive: -1 },
  earth: { title: 'Open the lotus', stops: 8, start: [6, 3, 1, 5], drive: 1 },
}
export type DialId = keyof typeof patterns

export function mace(a: Art) {
  const b = new Batch()
  b.add(
    a.carving,
    turn(
      [
        [-1.1, 0.01],
        [-1.076, 0.085],
        [-1.01, 0.106],
        [-0.945, 0.068],
        [-0.31, 0.089],
        [0.056, 0.126],
        [0.14, 0.145],
        [0.192, 0.084],
      ],
      32,
    ),
    gold,
    2,
    4,
  )
  b.add(
    a.gold,
    turn(
      [
        [0.1, 0.064],
        [0.18, 0.299],
        [0.259, 0.37],
        [0.42, 0.437],
        [0.563, 0.427],
        [0.72, 0.381],
        [0.83, 0.276],
        [0.914, 0.108],
        [1.09, 0.02],
      ],
      48,
    ),
    gold,
  )
  for (let i = 0; i < 14; i++)
    b.add(a.carving, jewel(v(0, 0.514, 0.381), 0.072, 0.274, 0.08).rotateY((i * tau) / 14), lightGold)
  for (const [y, r] of [
    [0.115, 0.162],
    [0.89, 0.164],
    [0.949, 0.077],
    [-0.867, 0.077],
    [-0.677, 0.08],
    [-0.325, 0.097],
    [-0.17, 0.118],
  ])
    b.add(a.gold, ring(r, 0.028, y, 32), oldGold)
  return b.build('Gada')
}
function emblem(h: Hall, id: DialId) {
  const a = h.art
  if (id === 'ring') return signet(a, 'ring')
  if (id === 'wind') return mace(a)
  if (id === 'earth') {
    const group = lotus(a, 0xe51438, 0xffdfb1)
    const seat = crown(a)
    place(group, seat, 0, 0.41, 0, 0.47)
    return group
  }
  if (id === 'ahalya') return lotus(a, 0xde6df3, 0xffede5)
  const b = new Batch()
  if (id === 'training') {
    for (const sign of [-1, 1]) {
      const tilt = sign * 0.682
      b.add(a.wood, rod(v(0, 0, -0.87), v(0, 0, 0.89), 0.041, 0.038).rotateY(tilt), 0xde8f43)
      b.add(
        a.gold,
        new T.ConeGeometry(0.139, 0.348, 4)
          .rotateX(-Math.PI / 2)
          .translate(0, 0, -0.87)
          .rotateY(tilt),
        lightGold,
      )
      for (const side of [-1, 1])
        b.add(a.silk, jewel(v(side * 0.074, 0.01, 0.704), 0.051, 0.029, 0.231).rotateY(tilt), 0xf4dabc)
    }
    gem(b, a, v(0, 0.07, 0), 0.156)
  } else {
    b.add(a.gold, jewel(v(0, 0.0, 0), 0.603, 0.255, 0.603), gold)
    for (let i = 0; i < 24; i++) {
      const t = (i * tau) / 24
      b.add(
        a.carving,
        new T.ConeGeometry(0.088, 0.47 + 0.136 * (i % 2), 5)
          .rotateX(-Math.PI / 2)
          .translate(0, 0, -0.776)
          .rotateY(t),
        gold,
      )
    }
    gem(b, a, v(0, 0.249, 0), 0.372, 0xf97813)
  }
  return b.build('Heart of the dial')
}

export function align(h: Hall, id: DialId) {
  const { scene, art: a, host } = h
  const rule = patterns[id],
    n = rule.start.length,
    step = tau / rule.stops
  const inside = 0.836,
    width = (2.566 - inside) / n
  const fixed = new Batch()
  fixed.add(
    a.carving,
    turn(
      [
        [0.004, 2.606],
        [0.171, 2.608],
        [0.18, 2.55],
      ],
      112,
    ),
    gold,
    15,
    1,
  )
  fixed.add(
    a.enamel,
    new T.CylinderGeometry(inside - 0.026, inside - 0.026, 0.123, 88).translate(0, 0.097, 0),
    0x094348,
  )
  fixed.add(a.gold, ring(inside - 0.025, 0.04, 0.144, 96), gold)
  fixed.add(a.gold, ring(2.579, 0.047, 0.154, 112), lightGold)
  fixed.add(a.gold, new T.ConeGeometry(0.183, 0.33, 6).rotateX(Math.PI / 2).translate(0, 0.246, -2.671), lightGold)
  gem(fixed, a, v(0, 0.233, -2.812), 0.162, 0xf3190d)
  scene.add(fixed.build('Alignment mark'))
  const north = glow(h.halo, 0xffd32e, 0.881)
  scene.add(north)
  north.position.set(0, 0.352, -2.73)
  const pearl = place(scene, emblem(h, id), 0, 0.244, 0, id === 'ring' ? 0.414 : 0.656)
  const center = glow(h.halo, 0xff8412, 2.03)
  center.position.set(0, 0.231, 0)
  scene.add(center)
  const bands = rule.start.map((offset, i) => {
    const r = inside + (i + 0.5) * width,
      low = r - 0.5 * width + 0.012,
      high = low + width - 0.024
    const b = new Batch()
    const surface = turn(
      [
        [0.038, low],
        [0.135, low],
        [0.141, high],
        [0.04, high],
      ],
      100,
    )
    b.add(a.carving, surface, i % 2 ? 0xffe5be : 0xd2aa6e, 12, 0.95)
    b.add(
      a.enamel,
      new T.RingGeometry(low + 0.027, high - 0.027, 128).rotateX(-Math.PI * 0.5).translate(0, 0.155, 0),
      i % 2 === 1 ? 0x225257 : 0x111a31,
    )
    for (const r0 of [low + 0.02, high - 0.02]) b.add(a.gold, ring(r0, 0.016, 0.162, 96), gold)
    cuts(b, a, low + 0.074, 0.162, rule.stops * 4, 0.023, lightGold)
    for (let k = 1; k < rule.stops; k++) {
      const t = step * k
      const p = polar(r, t, 0.174)
      b.add(
        a.gold,
        new T.OctahedronGeometry(0.086).scale(0.96, 0.4, 1.32).rotateY(-t).translate(p.x, p.y, p.z),
        oldGold,
      )
      for (const side of [-1, 1]) {
        const q = polar(r, t + side * 0.162, 0.175)
        b.add(a.gold, jewel(q, 0.034, 0.028, 0.034, 8), gold)
      }
    }
    b.add(a.gold, new T.BoxGeometry(0.124, 0.026, width - 0.011).translate(0, 0.178, -r), lightGold)
    gem(b, a, v(0, 0.195, -r), width * 0.306, i % 2 ? 0x047aba : 0xcd0609)
    const root = b.build('Inlaid sun wheel')
    const jewelGlow = glow(h.halo, 0xff9226, 0.824)
    jewelGlow.position.set(0, 0.224, -r)
    root.add(jewelGlow)
    const halo = new T.Mesh(ring(r, 0.012, 0.176, 116), new T.MeshBasicMaterial({ color: new T.Color(2, 1, 0.49) }))
    root.add(halo)
    scene.add(root)
    return { root, r, halo, jewelGlow, turn: offset, angle: offset * step, velocity: 0 }
  })
  let focus = n - 1,
    held: { x: number; y: number; i: number } | undefined
  let moves = 0,
    cleared = 0
  const aligned = (s: (typeof bands)[number]) => ((s.turn % rule.stops) + rule.stops) % rule.stops === 0
  function spin(index: number, dir: number) {
    if (h.finished || index < 0) return
    moves++
    focus = index
    bands[index].turn += dir
    if (index > 0) bands[index - 1].turn += dir * rule.drive
    host.sound('stone', 0.79 + 0.082 * index)
    if (aligned(bands[index])) host.sound('chime', 0.78 + index * 0.14)
  }
  function hit(x: number, y: number) {
    const p = h.at(x, y, 0.151)
    const r = p ? Math.hypot(p.x, p.z) : 0
    return r < inside - 0.065 || r > 2.681 ? -1 : T.MathUtils.clamp(Math.floor((r - inside) / width), 0, n - 1)
  }
  return h.play({
    update(dt) {
      const count = bands.filter(aligned).length
      let still = true
      for (let j = 0; j < n; j++) {
        const b = bands[j],
          off = b.turn * step - b.angle
        b.velocity += (272 * off - 28 * b.velocity) * dt
        b.angle += b.velocity * dt
        b.root.rotation.y = -b.angle
        b.halo.visible = j === focus && !h.finished
        b.halo.material.color.setRGB(2.71 + Math.sin(5 * h.time), 1.17, 0.15)
        b.jewelGlow.material.color.set(aligned(b) ? 0x39ffbd : 0xff941d)
        b.jewelGlow.material.opacity = aligned(b) ? 1 : 0.46
        if (Math.abs(off) > 0.027 || Math.abs(b.velocity) > 0.21) still = false
      }
      if (count === n && still && !h.finished) {
        cleared = h.time
        h.flashAt(v(0, 0.732, 0))
        h.finish(true, rule.title, moves + ' turns.', 1.86)
        host.sound('chime')
      }
      const victory = h.finished ? smooth(h.time - cleared, 0, 1.53) : 0
      north.material.opacity = 0.61 + 0.34 * Math.sin(h.time * 4) ** 2
      if (id === 'wind') {
        pearl.rotation.x = -1.18
        pearl.rotation.z = 0.548
      }
      if (id === 'ring') pearl.rotation.x = 0.361
      pearl.rotation.y = (id === 'sun' ? h.time * 0.12 : Math.sin(h.time) * 0.21) + victory * tau
      pearl.position.y = 0.364 + 0.041 * Math.sin(h.time * 2) + victory * 0.67
      if (id === 'earth') pearl.position.y = 0.186 + 0.398 * Math.sin(Math.PI * victory) - 1.46 * victory
      center.material.opacity = 0.21 + (0.54 * count) / n + Math.sin(Math.PI * victory)
      h.hud(
        rule.title,
        count + ' / ' + n + ' aligned',
        h.finished
          ? ''
          : rule.drive && moves > 1
            ? 'Outer rings move the next ring inside'
            : 'Turn the gems to the gold pointer',
        count / n,
      )
    },
    pointer(phase, x, y) {
      if (phase === 'cancel') {
        held = undefined
        return
      }
      if (phase === 'down') {
        const i = hit(x, y)
        if (i >= 0) {
          focus = i
          held = { x, y, i }
        }
      } else if (phase === 'up' && held) {
        const cross = (held.x - 0.5) * (y - 0.5) - (held.y - 0.5) * (x - 0.5)
        spin(held.i, cross < -0.007 ? -1 : 1)
        held = undefined
      }
    },
    key(code, down) {
      if (!down) return
      if (code === 'ArrowUp' || code === 'KeyW') focus = (focus + 1) % n
      if (code === 'ArrowDown' || code === 'KeyS') focus = (focus + n - 1) % n
      if (plus(code) || code === 'ArrowRight' || code === 'KeyD') spin(focus, 1)
      if (code === 'ArrowLeft' || code === 'KeyA') spin(focus, -1)
    },
    state: () => ({
      modeName: 'dial',
      moves,
      focus,
      stops: rule.stops,
      drive: rule.drive,
      bands: bands.map((b) => ({
        offset: ((b.turn % rule.stops) + rule.stops) % rule.stops,
        angle: rounded(b.angle),
        aligned: aligned(b),
        ...h.project(v(b.r, 0.153, 0)),
      })),
    }),
  })
}
