import { imageMap } from '../../maps'
import * as T from 'three'
import { glow, random, tau, vec as v } from '../../bow/art'
import { Batch, turn, jewel } from '../../bow/shape'
import { cuts, gem, ring, polar, place, gold, lightGold, oldGold, type Art } from './art'
import { type Hall, rounded, smooth, plus } from './hall'
import enamelURL from '../assets/enamel.webp'

const symbols = [
  'crown',
  'sandals',
  'lotus',
  'sun',
  'bow',
  'sword',
  'quiver',
  'water pot',
  'anklet',
  'jewel',
  'arrows',
  'conch',
  'fern',
  'berries',
  'jasmine',
  'orchid',
]

function back(a: Art) {
  const b = new Batch()
  b.add(
    a.carving,
    turn(
      [
        [-0.177, 0.09],
        [-0.147, 0.782],
        [-0.102, 0.97],
        [0.025, 1],
        [0.121, 0.962],
        [0.168, 0.858],
        [0.181, 0.001],
      ],
      40,
    ),
    gold,
    4,
    1,
  )
  for (const y of [-0.146, 0.125]) b.add(a.gold, ring(0.917, 0.049, y, 48), lightGold)
  cuts(b, a, 0.828, 0.172, 34, 0.046, lightGold)
  b.add(a.enamel, jewel(v(0, -0.122, 0), 0.777, 0.113, 0.777, 32), 0x702022)
  b.add(a.gold, ring(0.671, 0.041, -0.213, 44), oldGold)
  for (let i = 0; i < 12; i++) {
    const t = (i * tau) / 12
    b.add(
      a.gold,
      new T.OctahedronGeometry(0.179).scale(0.687, 0.19, 1.377).translate(0, -0.229, 0.393).rotateY(t),
      gold,
    )
  }
  gem(b, a, v(0, -0.216, 0), 0.204, 0x20cac3)
  return b.build('Engraved reverse')
}

export async function tokens(h: Hall, ids: number[], ringLayout = false) {
  const { scene, art } = h
  const enamel = await imageMap(enamelURL)
  enamel.colorSpace = T.SRGBColorSpace
  enamel.anisotropy = 8
  const inlay = new T.MeshStandardMaterial({
    map: enamel,
    bumpMap: enamel,
    bumpScale: 0.018,
    metalness: 0.06,
    roughness: 0.62,
    emissive: 0xffdeb4,
    emissiveMap: enamel,
    emissiveIntensity: 0.155,
  })
  const stamp = back(art)
  const cols = ids.length <= 6 ? 3 : 4
  const rows = Math.ceil(ids.length / cols)
  const pitch = cols === 3 ? 1.489 : 1.108
  const radius = ringLayout ? 0.559 : pitch * 0.419
  const frame = new Batch()
  const pieces = ids.map((symbol, i) => {
    const count = Math.min(ids.length - cols * Math.floor(i / cols), cols)
    const pos = ringLayout
      ? polar(1.757, (i * tau) / ids.length)
      : v(((i % cols) - (count - 1) * 0.5) * pitch, 0, (Math.floor(i / cols) - (rows - 1) / 2) * pitch * 1.122)
    const group = place(scene, stamp.clone(), pos.x, radius * 0.273, pos.z, radius)
    const top = new T.RingGeometry(0, 0.761, 76, 16)
    const uv = top.getAttribute('uv')
    for (let j = 0; j < uv.count; j++) {
      const cap = (k: number) => T.MathUtils.clamp(0.5 + (k - 0.5) * 1.29, 0.026, 0.974)
      uv.setXY(j, ((symbol % 4) + cap(uv.getX(j))) / 4, (3 - Math.floor(symbol / 4) + cap(uv.getY(j))) / 4)
    }
    const face = new T.Mesh(top, inlay)
    face.position.y = 0.198
    face.rotation.x = -Math.PI / 2
    face.receiveShadow = true
    group.add(face)
    const glowMat = new T.MeshBasicMaterial({ color: new T.Color(3.1, 1.77, 0.14) })
    const border = new T.Mesh(ring(radius * 1.091, 0.024, 0.041), glowMat)
    scene.add(border)
    border.position.copy(pos)
    const light = glow(h.halo, 0xffaf1f, radius * 3.37)
    scene.add(light)
    light.position.copy(pos)
    light.position.y = 0.473
    frame.add(art.gold, ring(radius * 1.113, 0.038, 0.008, 40).translate(pos.x, 0, pos.z), gold)
    frame.add(
      art.carving,
      new T.CylinderGeometry(radius * 1.115, radius * 1.136, 0.074, 36).translate(pos.x, 0.017, pos.z),
      oldGold,
      2,
      1,
    )
    return { pos, group, face, border, light, glowMat, i, symbol, flip: 1, lit: 0, found: false, twist: 0 }
  })
  scene.add(frame.build('Medallion sockets'))
  let focus = -1
  function show(piece: (typeof pieces)[number], up: boolean, accent: boolean, dt: number) {
    const t = piece
    const k = 1 - Math.exp(-16 * dt)
    t.lit += (Number(accent || t.found) - t.lit) * k
    t.flip = T.MathUtils.clamp(t.flip + dt * (up ? 4.44 : -4.44), 0, 1)
    const turn = smooth(t.flip, 0, 1)
    t.group.rotation.x = (1 - turn) * Math.PI
    t.group.position.y = radius * (0.331 + 0.935 * Math.sin(turn * Math.PI)) + 0.106 * t.lit
    t.group.rotation.y = t.twist
    t.light.material.opacity = t.lit * 0.58
    t.border.visible = focus === t.i || accent || t.found
    if (t.found) t.glowMat.color.setRGB(0.089, 1.97, 0.938)
    else if (accent) t.glowMat.color.setRGB(4.2, 1.568, 0.182)
    else t.glowMat.color.setRGB(0.66, 1.051, 1.26)
  }
  function locate(x: number, y: number) {
    const hit = h.at(x, y, 0.208)
    if (!hit) return -1
    let min = (radius * 1.284) ** 2,
      nearest = -1
    for (const p of pieces) {
      const d = (hit.x - p.pos.x) ** 2 + (hit.z - p.pos.z) ** 2
      if (d < min) {
        min = d
        nearest = p.i
      }
    }
    return nearest
  }
  function move(code: string) {
    const sign = ['ArrowLeft', 'KeyA', 'ArrowUp', 'KeyW'].includes(code) ? -1 : 1
    const byRow = !ringLayout && ['ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'].includes(code)
    focus = focus < 0 ? 0 : (focus + sign * (byRow ? cols : 1) + ids.length) % ids.length
  }
  const read = (hide = false) =>
    pieces.map((p) => ({
      i: p.i,
      ...h.project(p.group.position),
      face: hide && p.flip < 0.97 ? null : symbols[p.symbol],
      matched: p.found,
    }))
  return {
    pieces,
    show,
    locate,
    move,
    read,
    get focus() {
      return focus
    },
    set focus(i: number) {
      focus = i
    },
  }
}

const pairs = {
  boons: { title: 'Two boons', symbols: [0, 1, 3] },
  agastya: { title: 'The armoury', symbols: [4, 5, 6, 10] },
  anklet: { title: 'Find the anklets', symbols: [8, 9, 0, 7, 3] },
  herbs: { title: 'Four medicines', symbols: [12, 13, 14, 15] },
  twins: { title: 'Lava and Kusha', symbols: [2, 4, 5, 7, 10, 11] },
}
export type PairsId = keyof typeof pairs
export const isPairs = (id: string): id is PairsId => id in pairs

export async function memory(h: Hall, id: PairsId) {
  const { host } = h
  const config = pairs[id],
    rng = random(991 + h.id.charCodeAt(1) * 731)
  const ids = [...config.symbols, ...config.symbols]
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
  }
  const board = await tokens(h, ids)
  const { pieces } = board
  const seek = id === 'anklet'
  const goal = seek ? 1 : config.symbols.length
  let preview = true,
    first = -1,
    second = -1,
    guesses = 0,
    found = 0,
    wait = 0
  let remaining = seek ? 3 : config.symbols.length + 5
  const pointing = (code: string) =>
    ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'KeyA', 'KeyS', 'KeyD', 'KeyW'].includes(code)
  function pick(i: number) {
    if (wait > 0 || h.finished) return
    if (preview) {
      preview = false
      wait = 0.352
      host.sound('stone', 1.27)
      return
    }
    if (i < 0 || pieces[i].found || first === i) return
    host.sound('stone', 1.12)
    if (first === -1) {
      first = i
      return
    }
    second = i
    guesses++
    wait = 0.658
  }
  return h.play({
    update(dt) {
      if (wait > 0) {
        wait -= dt
        if (wait <= 0 && second !== -1) {
          const pair = pieces[first].symbol === pieces[second].symbol
          if (pair && (!seek || pieces[first].symbol === 8)) {
            pieces[first].found = pieces[second].found = true
            found++
            host.sound('chime', 0.934 + found * 0.079)
            for (const i of [first, second]) h.flashAt(pieces[i].group.position)
            if (found === goal) h.finish(true, 'A match', found + ' pairs found.')
            if (id === 'twins' && found < goal) host.flash('A matching pair')
          } else {
            remaining--
            host.sound('hurt', 0.887)
            if (seek && pair) host.flash('Look for the anklets')
            if (!remaining)
              h.finish(
                false,
                'One more look',
                'Study the symbols before turning the seals. Try to remember two matching positions at a time.',
                0.68,
              )
          }
          first = second = -1
        }
      }
      for (const p of pieces)
        board.show(p, preview || p.found || p.i === first || p.i === second, first === p.i || second === p.i, dt)
      const note = preview
        ? seek
          ? 'Remember both anklets. Tap to turn the seals.'
          : 'Study the pairs. Tap or press Space to begin.'
        : seek
          ? 'Turn over both anklets'
          : first === -1
            ? 'Choose a seal'
            : 'Find its match'
      h.hud(
        config.title,
        (seek ? '' : found + ' / ' + goal + '  ·  ') + remaining + ' misses left',
        h.finished ? '' : note,
        found / goal,
      )
    },
    pointer(phase, x, y) {
      if (phase === 'down') {
        board.focus = -1
        pick(board.locate(x, y))
      }
    },
    key(code, down) {
      if (!down) return
      if (pointing(code)) board.move(code)
      else if (plus(code)) {
        if (board.focus < 0) board.focus = 0
        pick(board.focus)
      }
    },
    state: () => ({
      modeName: 'memory',
      preview,
      focus: board.focus,
      wait: rounded(Math.max(0, wait)),
      first,
      second,
      guesses,
      remaining,
      found,
      goal,
      tiles: board.read(true),
    }),
  })
}

const chapters = {
  surpanakha: { title: 'Warn the hut', pictures: [3, 11, 6, 10], lengths: [3, 4, 5] },
  gate: { title: 'The private audience', pictures: [7, 0, 5, 2, 11], lengths: [3, 4, 5, 6] },
  recital: { title: 'Lava and Kusha', pictures: [0, 1, 9, 4, 8, 10], lengths: [6] },
}
export type SignalId = keyof typeof chapters
export const isSignal = (id: string): id is SignalId => id in chapters
export async function signal(h: Hall, id: SignalId) {
  const { title, pictures, lengths } = chapters[id]
  const song = id === 'recital'
  const { host } = h
  const board = await tokens(h, pictures, true)
  const { pieces } = board
  const story = [
    'Shiva’s bow',
    'Bharata’s sandals',
    'Sita’s anklets',
    'The crest jewel',
    'The last arrow',
    'The coronation',
  ]
  const rng = random(id.charCodeAt(0) + 9944)
  const seq = song ? [3, 1, 4, 2, 5, 0] : Array.from({ length: Math.max(...lengths) }, () => 0)
  if (!song)
    for (let i = 0; i < seq.length; i++) {
      seq[i] = Math.floor(rng() * pictures.length)
      if (seq[i] === seq[i - 1]) seq[i] = (seq[i] + 1) % pictures.length
    }
  const b = new Batch()
  b.add(
    h.art.carving,
    turn([
      [0.03, 0.761],
      [0.142, 0.809],
      [0.206, 0.758],
      [0.231, 0.001],
    ]),
    gold,
    3,
  )
  b.add(h.art.gold, ring(0.686, 0.042, 0.252), lightGold)
  h.scene.add(b.build('Signal fire'))
  const center = h.flame(h.scene, 0, 0.23, 0, 1.33)
  let round = 0,
    at = 0,
    mistakes = 0,
    beat = -1,
    waiting = !song,
    active = -1,
    heldUntil = -1,
    flash = -1
  const span = id === 'gate' ? 0.63 : 0.76
  function mark(i: number) {
    if (h.finished || waiting) return
    if (i < 0) return
    active = i
    heldUntil = h.time + 0.28
    if (i === seq[at]) {
      at++
      h.flashAt(pieces[i].group.position)
      if (song) pieces[i].found = true
      host.sound('chime', 1)
      if (at === lengths[round]) {
        if (round === lengths.length - 1) {
          h.finish(true, title, 'You kept the order.', 1.4)
          return
        }
        round++
        at = 0
        beat = -1
        waiting = true
        flash = -1
        host.flash('Watch the next signal')
      }
    } else {
      host.sound('hurt')
      mistakes++
      if (mistakes >= (song ? 5 : 3)) {
        h.finish(
          false,
          'Lost the order',
          song
            ? 'Choose each symbol in the order of the story.'
            : 'Read the gold pulse from the first seal to the last.',
        )
        return
      }
      if (song) {
        host.flash('Find ' + story[at])
        return
      }
      beat = -1
      flash = -1
      waiting = true
      at = 0
      host.flash('Watch once more')
    }
  }
  function wake() {
    if (waiting && beat < 0) beat = 0
  }
  return h.play({
    update(dt) {
      if (h.started && waiting && beat < 0) wake()
      if (waiting && beat >= 0 && !h.finished) {
        beat += dt
        const n = Math.floor((beat - 0.84) / span)
        if (n >= lengths[round]) {
          waiting = false
          active = -1
          host.sound('gate', 1.27)
        } else if (n >= 0 && n !== flash) {
          flash = n
          active = seq[n]
          heldUntil = h.time + span * 0.74
          h.flashAt(pieces[active].group.position)
          host.sound('stone', 1.4)
        }
      }
      if (h.time >= heldUntil) active = -1
      for (const p of pieces) board.show(p, true, p.i === active, dt)
      center.scale.setScalar(1.2 + at * 0.253)
      h.hud(
        title,
        song
          ? at + ' / 6 verses'
          : 'Round ' + (round + 1) + ' / ' + lengths.length + '   ·   ' + at + ' / ' + lengths[round],
        h.finished
          ? ''
          : song
            ? 'Find ' + story[at]
            : !h.started
              ? 'Tap or press Space to hear the signal'
              : waiting
                ? 'Watch the gold pulse'
                : 'Repeat the order',
        song ? at / 6 : (round + at / lengths[round]) / lengths.length,
      )
    },
    pointer(phase, x, y) {
      if (phase === 'down') {
        board.focus = -1
        mark(board.locate(x, y))
      }
    },
    key(code, down) {
      if (!down) return
      if (plus(code)) {
        if (board.focus === -1) board.focus = 0
        mark(board.focus)
      } else if (code.startsWith('Arrow') || /^Key[WASD]$/.test(code)) board.move(code)
    },
    state: () => ({
      modeName: 'signals',
      focus: board.focus,
      waiting,
      round: round + 1,
      at,
      mistakes,
      active,
      pulse: flash,
      goal: lengths[round],
      tiles: board.read(),
    }),
  })
}
