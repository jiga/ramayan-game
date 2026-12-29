import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { Batch, jewel, turn } from '../../bow/shape'
import { vec as v, glow, tau } from '../../bow/art'
import { crown, signet, sandals, gem, place, ring, gold, lightGold, oldGold } from './art'
import { type Hall, smooth, rounded } from './hall'

// S is the relic, E is its home. The bright stones on the route must all be collected.
export const paths = {
  sandals: { name: 'The padukas', map: ['..E.*', '...#.', '#.#..', '.....', '.#S.#'] },
  kingship: { name: 'The vanara crown', map: ['..E..', '...#.', '.#.#*', '.##.#', '*.S..'] },
  token: { name: 'Sita’s jewel', map: ['..*E..', '#...#.', '.#*#..', '.#..*#', '...#..', '.#.S..'] },
  crown: { name: 'The coronation', map: ['...E##', '...*#.', '..#.#.', '.*.*.#', '....*#', '.#.S#.'] },
}
export type PassageId = keyof typeof paths
const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS']
const delta = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
]
export function slide(h: Hall, id: PassageId) {
  const { scene, host, art: a } = h
  const { map, name } = paths[id]
  const n = map.length,
    grid = map.join(''),
    step = 4.33 / n,
    start = grid.indexOf('S'),
    home = grid.indexOf('E')
  const point = (i: number) => v(((i % n) - (n - 1) / 2) * step, 0.103, (Math.floor(i / n) - (n - 1) / 2) * step)
  const b = new Batch()
  const lamps = new Map<number, T.Group>()
  const focus = h.focus(step * 0.44)
  const baseStep = step * 0.967
  for (let i = 0; i < grid.length; i++) {
    const { x, z } = point(i)
    const blocked = grid[i] === '#'
    const inset = grid[i] === 'E'
    const top = inset ? 0x750f12 : (i + Math.floor(i / n)) % 2 === 0 && n === 6 ? 0x103332 : 0x09232c
    b.add(a.enamel, new RoundedBoxGeometry(baseStep, 0.105, baseStep, 2, 0.038).translate(x, 0.057, z), top)
    if (blocked) {
      const r = step * 0.442
      b.add(
        a.stone,
        new RoundedBoxGeometry(step * 0.886, 0.394, step * 0.886, 3, 0.07).translate(x, 0.295, z),
        0x8a3e1a,
        0.96,
        0.73,
      )
      b.add(
        a.frieze,
        new RoundedBoxGeometry(step * 0.91, 0.139, step * 0.91, 2, 0.027).translate(x, 0.387, z),
        0xd5a056,
      )
      b.add(
        a.carving,
        new RoundedBoxGeometry(step * 0.863, 0.052, step * 0.863, 2, 0.02).translate(x, 0.506, z),
        0xd68239,
      )
      b.add(a.gold, ring(r * 0.803, 0.012, 0.538, 24).translate(x, 0, z), oldGold)
      for (let j = 0; j < 8; j++)
        b.add(
          a.gold,
          new T.OctahedronGeometry(r * 0.202)
            .scale(0.6, 0.26, 1.22)
            .translate(0, 0.551, r * 0.36)
            .rotateY((tau * j) / 8)
            .translate(x, 0, z),
          gold,
        )
    } else if (inset) {
      b.add(a.gold, ring(step * 0.399, 0.041, 0.141).translate(x, 0, z), gold)
      for (let k = 0; k < 8; k++)
        b.add(
          a.gold,
          jewel(
            v(0.215 * step * Math.sin((tau * k) / 8) + x, 0.122, 0.215 * step * Math.cos((tau * k) / 8) + z),
            0.051,
            0.024,
            0.051,
            10,
          ),
          lightGold,
        )
    } else if (grid[i] === '*') {
      const s = new Batch()
      gem(s, a, v(0, 0.085, 0), 0.148, 0x20f5c4)
      s.add(a.gold, ring(0.202, 0.016, 0.063, 32), gold)
      const obj = place(scene, s.build('Moonstone'), x, 0.12, z)
      const light = glow(h.halo, 0x13ffd1, 1.08)
      light.position.y = 0.143
      obj.add(light)
      lamps.set(i, obj)
    } else {
      b.add(a.gold, new T.OctahedronGeometry(0.038).scale(1, 0.14, 1).translate(x, 0.116, z), oldGold)
    }
  }
  b.add(a.wood, new RoundedBoxGeometry(4.51, 0.16, 4.51, 2, 0.068).translate(0, -0.051, 0), 0x54150a)
  for (const side of [-1, 1])
    for (const turn of [0, Math.PI / 2]) {
      b.add(
        a.carving,
        new T.BoxGeometry(4.506, 0.151, 0.097).translate(0, 0.084, 2.218 * side).rotateY(turn),
        gold,
        8,
        1,
      )
      b.add(a.gold, new T.BoxGeometry(4.504, 0.024, 0.018).translate(0, 0.176, 2.182 * side).rotateY(turn), gold)
    }
  scene.add(b.build('Royal procession'))
  const support = new Batch()
  support.add(
    a.carving,
    turn(
      [
        [0, 0.84],
        [0.031, 0.92],
        [0.153, 0.9],
        [0.201, 0.83],
      ],
      48,
    ),
    gold,
    3,
    1,
  )
  support.add(a.gold, ring(0.865, 0.058, 0.164, 42), lightGold)
  support.add(a.brocade, new T.CylinderGeometry(0.83, 0.84, 0.086, 40).translate(0, 0.183, 0), 0xffccb2)
  const base = support.build('Ceremonial carrier')
  const item = id === 'sandals' ? sandals(a) : id === 'token' ? signet(a, 'token') : crown(a, id === 'crown')
  place(base, item, 0, 0.245, id === 'token' ? -0.095 : 0, id === 'token' ? 0.52 : id === 'sandals' ? 0.828 : 0.97)
  if (id === 'token') item.rotation.x = 0.331
  const origin = point(start)
  place(scene, base, origin.x, 0.133, origin.z, step * 0.428)
  const homePos = point(home)
  const halo = glow(h.halo, 0xff8140, 1.21)
  halo.position.copy(homePos)
  halo.position.y = 0.219
  scene.add(halo)
  const total = lamps.size
  let cell = start,
    moves = 0,
    started = 0,
    stop = 0,
    wonAt = 0
  let travelling: number[] = [],
    next = 0
  let hold: { x: number; y: number } | undefined
  const x0 = v(),
    x1 = v()
  function begin(dir: number) {
    if (travelling.length || h.finished || dir < 0) return
    const [u, w] = delta[dir]
    let x = cell % n,
      z = Math.floor(cell / n),
      stars = lamps.size
    while (true) {
      x += u
      z += w
      if (x < 0 || x >= n || z < 0 || z >= n || grid[x + z * n] === '#') break
      const t = x + z * n
      travelling.push(t)
      if (lamps.has(t)) stars--
      if (!stars && t === home) break
    }
    if (!travelling.length) {
      host.sound('stone', 0.6)
      return
    }
    x0.copy(point(cell))
    x1.copy(point(travelling.at(-1)!))
    started = h.time
    stop = h.time + 0.213 + 0.09 * travelling.length
    moves++
    next = 0
    host.sound('step', 0.85)
  }
  return h.play({
    update() {
      const now = h.time
      if (travelling.length) {
        const k = Math.min(1, (now - started) / (stop - started))
        const t = smooth(k, 0, 1)
        base.position.lerpVectors(x0, x1, t)
        base.position.y = 0.128 + 0.039 * Math.sin(Math.PI * t)
        base.rotation.z = -0.053 * Math.sign(x1.x - x0.x) * Math.sin(t * tau)
        base.rotation.x = 0.053 * Math.sign(x1.z - x0.z) * Math.sin(t * tau)
        while (next < travelling.length && next + 0.83 <= travelling.length * t) {
          const i = travelling[next++],
            stone = lamps.get(i)
          if (stone) {
            stone.visible = false
            lamps.delete(i)
            h.flashAt(stone.position, 0x66fff3)
            host.sound('chime', 1 + 0.088 * next)
          }
        }
        if (k >= 1) {
          cell = travelling.at(-1)!
          travelling = []
          host.sound('stone', 0.9)
          if (lamps.size === 0 && cell === home) {
            wonAt = now
            h.flashAt(base.position)
            h.finish(true, 'The procession arrives', moves + ' moves.', 1.65)
          }
        }
      }
      if (h.finished) {
        const f = smooth(now - wonAt, 0, 1.32)
        item.position.y = 0.25 + 1.82 * f
        item.rotation.y = tau * f
        item.scale.setScalar((id === 'token' ? 0.52 : id === 'sandals' ? 0.828 : 0.97) * (1 + f * 0.985))
      }
      focus.position.copy(base.position)
      focus.position.y = 0.129
      focus.visible = !h.finished
      for (const [i, stone] of lamps) stone.position.y = 0.133 + 0.019 * Math.cos(now * 3.91 + i * 3)
      halo.material.opacity = lamps.size ? 0.36 : 0.87 + 0.25 * Math.sin(now * 4)
      h.hud(
        name,
        total - lamps.size + ' / ' + total + (total === 1 ? ' jewel' : ' jewels') + '   ·   ' + moves + ' moves',
        h.finished
          ? ''
          : !lamps.size
            ? 'Return to the golden circle'
            : moves
              ? 'Slide until you meet a block'
              : 'Swipe or use arrows to collect the green jewels',
        (total - lamps.size) / total,
      )
    },
    pointer(phase, x, y) {
      if (phase === 'down') hold = { x, y }
      if (phase === 'cancel') hold = undefined
      if (hold && phase === 'up') {
        let dx = (x - hold.x) * h.aspect,
          dz = y - hold.y
        if (Math.hypot(dx, dz) < 0.028) {
          const q = h.at(x, y, 0.142)
          if (!q) {
            hold = undefined
            return
          }
          dx = q.x - point(cell).x
          dz = q.z - point(cell).z
        }
        hold = undefined
        if (Math.hypot(dx, dz) > 0.005) begin(Math.abs(dx) > Math.abs(dz) ? Number(dx > 0) : 2 + Number(dz > 0))
      }
    },
    key(code, down) {
      if (down && keys.includes(code)) begin(keys.indexOf(code) % 4)
    },
    state: () => ({
      modeName: 'slide',
      map,
      cell,
      home,
      moves,
      moving: !!travelling.length,
      stars: [...lamps.keys()],
      carrier: h.project(base.position),
      timeLeft: rounded(Math.max(0, stop - h.time)),
    }),
  })
}
