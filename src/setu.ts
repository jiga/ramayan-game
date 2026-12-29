import * as T from 'three'
import type { Game, Host } from './game'
import { DECK, PI, PITCH, contactShadows, materials, seeded, v } from './setu/materials'
import { blocks, nameFont, nameOnStone } from './setu/slabs'
import { pathForParty } from './setu/passage'
import { ripples } from './setu/ripples'
import { advanceStones, engage, quarter, rigid, stepOn } from './setu/dynamics'
import { boards, glyph, piece, routeFor, step, trace } from './setu/puzzle'
import { ocean } from './setu/sea'
import { coast, lightWorld } from './setu/coast'
import { lens, type Crossing } from './setu/lens'
import { citadel } from './setu/citadel'
import { palms } from './setu/palms'
import { vanaras } from './setu/party'

export async function createGame(host: Host): Promise<Game> {
  const scene = new T.Scene()
  const view = lens()
  const { camera } = view
  const [assets] = await Promise.all([materials(), document.fonts.load(nameFont, nameOnStone)])
  const sun = lightWorld(scene, assets, host.touch)
  const { land, mountains } = coast(assets)
  const wake = ripples(scene)
  const { stones: tiles, masks, focus, film, dispose } = blocks(assets, wake.texture)
  scene.add(land, mountains, focus, ...tiles.map((s) => s.tile))
  const party = vanaras(scene, assets)
  const walkers = party.members.flatMap((member) => member.feet)
  tiles.forEach((s) => contactShadows(s.tile.material, walkers))
  const flags = citadel(scene, assets, walkers),
    wind = palms(scene, assets)

  const sea = await ocean(scene, land, sun, host.touch, wake, assets.sand.map, film)
  scene.add(sea.sea)
  const random = seeded(52)
  const sparks = new T.InstancedMesh(
    new T.OctahedronGeometry(0.013),
    new T.MeshBasicMaterial({ color: new T.Color(3.63, 1.75, 0.59) }),
    54,
  )
  const spark = new T.Object3D()
  sparks.frustumCulled = false
  scene.add(sparks)
  const motes = Array.from({ length: sparks.count }, () => ({
    u: random(),
    x: random() - 0.5,
    z: random() - 0.5,
  }))

  let time = 0,
    stage = 0,
    turns = 0,
    active = -1,
    emergedAt = -1
  let keyboard = false,
    portrait = false,
    done = false
  let path: ReturnType<typeof trace>['path'] = []
  let crossing: Crossing | undefined

  function hud() {
    const action = keyboard
      ? 'Arrows select  ·  Space turns  ·  Z reverses'
      : host.touch
        ? 'Tap or swipe'
        : 'Click or drag'
    host.hud({
      goal: 'Bridge ' + (stage + 1) + ' / ' + boards.length,
      detail: turns + (turns === 1 ? ' turn' : ' turns'),
      hint: crossing
        ? crossing.time > crossing.duration - 1.38
          ? ''
          : 'The vanaras cross'
        : keyboard
          ? action
          : action + '  ·  Connect the gold path',
    })
  }

  // A portrait board turns a quarter turn. Each name stays fixed to its stone once aligned.
  function orientNames() {
    for (const s of tiles) {
      const angle = (s.rotation - Number(portrait)) * quarter
      s.mark.set(Math.cos(angle), Math.sin(angle), s.correct ? s.mark.z : 0)
    }
  }

  function refresh() {
    const prior = path.length
    const result = trace(tiles)
    path = result.path
    const route = routeFor(stage, tiles, path)
    for (const [i, s] of tiles.entries()) {
      const visit = path.find((p) => p.index === i)
      s.gold = !!visit
      s.correct = s.visible && route[i] === glyph(s.bend, s.rotation)
      s.inlay.value = masks[Number(s.bend)]
      s.channel.x = Number(s.bend)
      s.channel.y = Number(visit?.enter !== ((s.rotation % 4) + 4) % 4)
      if (!s.gold) s.power = 0
    }
    orientNames()
    if (result.solved) {
      const runners = pathForParty(
        path,
        tiles,
        party.members.map((m) => m.footprints),
      )
      crossing = {
        runners,
        time: -0.71,
        duration: Math.max(...runners.map((r) => r.duration)),
        final: stage === boards.length - 1,
      }
      host.sound('gate')
      active = -1
      host.canvas.style.cursor = 'default'
    } else if (prior && path.length > prior) host.sound('chime', 0.75 + path.length * 0.025)
    hud()
  }

  function start() {
    crossing = undefined
    if (stage) emergedAt = time
    path = []
    const board = boards[stage].join('')
    for (const [i, s] of tiles.entries()) {
      const { bend, rotation } = piece(board[i])
      s.bend = bend
      s.rotation = Math.max(0, rotation)
      s.motion = rigid(s.rotation * quarter)
      s.illumination.value = 0
      s.mark.z = 0
      s.tile.rotation.set(0, -s.motion.yaw, 0)
      s.visible = s.tile.visible = rotation >= 0
      s.tile.geometry = s.forms[Number(s.bend)]
    }
    active = keyboard ? 5 : -1
    refresh()
  }

  function turn(index: number, dir = 1, offX = 0.25, offZ = 0.25) {
    const s = tiles[index]
    if (crossing || !s?.visible) return
    s.rotation += dir
    // Discard complete queued revolutions when input outruns the physical turn.
    if ((s.rotation * quarter - s.motion.yaw) * dir > 2 * PI) s.rotation -= 4 * dir
    s.motion.drag = 0
    turns++
    engage(s, dir, s.x + offX, s.z + offZ, wake, time)
    host.sound('stone', 0.94 + 0.036 * Math.min(8, Math.abs(s.motion.spin)))
    refresh()
  }

  function resize(width: number, height: number) {
    portrait = view.resize(width, height)
    orientNames()
    view.update(time, crossing)
  }

  function interrupt() {
    if (!view.interrupt()) return false
    view.update(time)
    return true
  }

  let held:
    | {
        index: number
        x: number
        y: number
        span: number
        offsetX: number
        offsetZ: number
        dragged: boolean
        opening: boolean
      }
    | undefined
  const picker = new T.Raycaster(),
    deck = new T.Plane(v(0, 1, 0), -DECK)
  function pick(x: number, y: number) {
    picker.setFromCamera(new T.Vector2(2 * x - 1, 1 - 2 * y), camera)
    const p = picker.ray.intersectPlane(deck, new T.Vector3())
    if (!p) return
    // The broad test excludes distant meshes before the ray meets a chipped edge.
    for (const s of tiles) {
      if (!s.visible || Math.hypot(s.x - p.x, s.z - p.z) > 1.03) continue
      s.tile.updateMatrixWorld()
      const hit = picker.intersectObject(s.tile, false)[0]
      if (hit) return { s, p: hit.point }
    }
  }
  const pointer: Game['pointer'] = (phase, x, y) => {
    if (crossing) return
    if (keyboard) {
      keyboard = false
      hud()
    }
    const hit = phase === 'cancel' ? undefined : pick(x, y)
    if (phase === 'down') {
      const opening = interrupt()
      if (hit) {
        const { s, p } = hit
        const origin = v(s.x, DECK, s.z).project(camera)
        const right = v(1, 0, 0).applyQuaternion(camera.quaternion).multiplyScalar(PITCH)
        const end = right.add(v(s.x, DECK, s.z)).project(camera)
        held = {
          index: s.index,
          x,
          y,
          span: Math.max(0.018, (end.x - origin.x) * 0.5),
          offsetX: p.x - s.x,
          offsetZ: p.z - s.z,
          dragged: false,
          opening,
        }
        stepOn(s, p.x, p.z, 0.185)
      }
    }
    if (held) {
      const s = tiles[held.index]
      const dx = (x - held.x) / held.span
      const dy = ((y - held.y) * host.canvas.clientHeight) / (Math.max(1, host.canvas.clientWidth) * held.span)
      if (phase !== 'cancel' && (Math.abs(dx) > 0.078 || Math.abs(dy) > 0.215)) held.dragged = true
      if (held.dragged && phase !== 'cancel') {
        s.motion.drag = T.MathUtils.clamp(dx / 0.68, -1, 1) * quarter
      }
      if (phase === 'cancel' || phase === 'up') {
        const intent = s.motion.drag + 0.018 * s.motion.spin
        s.motion.drag = 0
        if (phase === 'up' && held.dragged && Math.abs(intent) >= quarter * 0.45)
          turn(held.index, Math.sign(intent), held.offsetX, held.offsetZ)
        else if (phase === 'up' && !held.dragged && (held.opening || hit?.s === s))
          turn(held.index, 1, held.offsetX, held.offsetZ)
        held = undefined
      }
    }
    active = crossing || phase === 'cancel' || (phase === 'up' && host.touch) ? -1 : (held?.index ?? hit?.s.index ?? -1)
    host.canvas.style.cursor = held ? 'grabbing' : active < 0 ? 'default' : 'grab'
  }

  const key: Game['key'] = (code, down) => {
    if (!down || crossing || held) return
    interrupt()
    const dir = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].indexOf(code)
    if (dir < 0 && code !== 'Space' && code !== 'Enter' && code !== 'KeyZ') return
    if (!keyboard) {
      keyboard = true
      hud()
    }
    if (active < 0) active = 5
    if (dir < 0) {
      turn(active, code === 'KeyZ' ? -1 : 1)
      return
    }
    const [dx, dz] = step[(dir + (portrait ? 1 : 0)) % 4]
    const origin = tiles[active]
    let best = Infinity
    for (const [index, s] of tiles.entries()) {
      if (!s.visible) continue
      const x = s.x - origin.x,
        z = s.z - origin.z
      const distance = x * dx + z * dz
      const score = distance + 2 * Math.abs(x * dz - z * dx)
      if (distance > 0.1 && score < best) {
        best = score
        active = index
      }
    }
  }

  function update(dt: number) {
    if (done) return
    time += dt
    wind.update(time)
    flags(time, dt, crossing ? crossing.time - crossing.duration : -5)
    if (crossing) {
      const before = crossing.time
      // Wait at the shore if several quick turns still carry enough momentum to break the path.
      const unsettled =
        before <= -0.31 &&
        path.some(({ index }) => {
          const s = tiles[index]
          return Math.abs(s.motion.yaw - s.rotation * quarter) > 0.211 || Math.abs(s.motion.spin) > 1.66
        })
      crossing.time = unsettled ? Math.min(-0.31, before + dt) : before + dt
      if (before < 0 && crossing.time >= 0) host.sound('chime')
      if (before <= crossing.duration - 1.38 && crossing.time > crossing.duration - 1.38) hud()
      if (before < crossing.duration - 1.51 && crossing.time >= crossing.duration - 1.51) host.sound('whoosh', 0.81)
      if (before < crossing.duration - 0.78 && crossing.time >= crossing.duration - 0.78) host.sound('rumble', 0.914)
      if (before < crossing.duration && crossing.time >= crossing.duration) host.sound('chime', 1.32)
      if (crossing.time > crossing.duration + 1.28) {
        if (stage === boards.length - 1) {
          done = true
          const record = turns === 23 ? 'Perfect route.' : 'A reverse turn can cut this to 23.'
          host.finish(true, 'Lanka reached', 'You built three bridges in ' + turns + ' turns. ' + record)
          return
        }
        stage++
        start()
      }
    }
    const sink =
      crossing && stage < boards.length - 1 ? T.MathUtils.smoothstep(crossing.time - crossing.duration, 0.932, 1.28) : 0
    const rise = T.MathUtils.smoothstep(time - emergedAt, 0, 0.28)
    const surface = rise * (1 - sink)
    let power = 1
    for (const { index } of path) {
      const s = tiles[index]
      s.power = power
      power *=
        T.MathUtils.smoothstep(s.illumination.value, 0.32, 0.65) *
        T.MathUtils.smoothstep(0.525 - Math.abs(s.motion.yaw - s.rotation * quarter), 0, 0.35)
    }
    advanceStones(tiles, wake, host, time, dt, surface)
    // Let the name appear once the rock has settled, including after a reverse turn.
    for (const s of tiles) {
      const error = Math.abs(s.rotation * quarter - s.motion.yaw)
      s.mark.z = s.correct
        ? (1 - T.MathUtils.smoothstep(error, 0.02, 0.19)) *
          (1 - T.MathUtils.smoothstep(Math.abs(s.motion.spin), 0.3, 2.15))
        : 0
    }
    wake.update(dt, time)
    focus.visible = active >= 0 && surface > 0.9
    if (focus.visible) {
      const s = tiles[active]
      focus.quaternion.copy(s.tile.quaternion)
      focus.position.set(s.x, s.tile.position.y + DECK, s.z)
    }
    party.members.forEach((member, i) => {
      const gait = crossing?.runners[i].sample(crossing.time)
      member.pose(time, dt, gait, surface, host, wake)
    })
    view.update(time, crossing)
    scene.userData.focalDistance = T.MathUtils.clamp(camera.position.y * 1.92, 2.26, 9.46)
    scene.userData.aperture = crossing ? 1.36 : time < 1.42 ? 1.42 : 0.67
    sea.update(time, tiles)
    sparks.count = path.length ? Math.min(54, path.length * 5) : 0
    for (let i = 0; i < sparks.count; i++) {
      const mote = motes[i],
        s = tiles[path[i % path.length].index]
      const f = (mote.u + time * 0.66) % 1
      spark.position.set(s.x + mote.x, DECK + f * 0.85, s.z + mote.z)
      spark.scale.setScalar(Math.sin(f * PI) * 0.63 * surface * s.illumination.value)
      spark.scale.y *= 2
      spark.updateMatrix()
      sparks.setMatrixAt(i, spark.matrix)
    }
    sparks.instanceMatrix.needsUpdate = true
  }

  start()
  resize(Math.max(1, host.canvas.clientWidth), Math.max(1, host.canvas.clientHeight))
  update(0)
  return {
    scene,
    camera,
    resize,
    pointer,
    key,
    update,
    playing: () => turns > 0 || !!held,
    beforeRender: wake.display,
    state() {
      return {
        stage: stage + 1,
        turns,
        phase: done ? 'won' : crossing ? 'crossing' : 'puzzle',
        gateOpen: crossing ? T.MathUtils.smoothstep(crossing.time - crossing.duration, -0.858, 0.26) : 0,
        linked: path.map((p) => p.index),
        focus: active,
        water: wake.state(),
        runners: party.members.map((member) => member.state()),
        dragging: held?.dragged ?? false,
        crossingTime: crossing?.time,
        crossingDuration: crossing?.duration,
        orientation: portrait ? 'Travel up. Rotate the grid 90 degrees left.' : 'Travel right.',
        grid: '5 columns from coast to Lanka, 3 rows. Tap clockwise. Drag left or press Z to reverse. Normalized screen coordinates start at top left.',
        stones: tiles.flatMap((s, i) => {
          if (!s.visible) return []
          const center = v(s.x, DECK, s.z).project(camera)
          return [
            {
              i,
              shape: glyph(s.bend, s.rotation),
              gold: s.gold,
              correct: s.correct,
              mark: s.mark.z > 0.5 ? nameOnStone : null,
              angle: +s.motion.yaw.toFixed(4),
              target: +(quarter * s.rotation).toFixed(4),
              spin: +s.motion.spin.toFixed(4),
              height: +s.motion.y.toFixed(4),
              heave: +s.motion.vy.toFixed(4),
              roll: +s.motion.roll.toFixed(4),
              pitch: +s.motion.pitch.toFixed(4),
              x: +((1 + center.x) * 0.5).toFixed(4),
              y: +((1 - center.y) * 0.5).toFixed(4),
            },
          ]
        }),
      }
    },
    dispose() {
      sea.dispose()
      wind.dispose()
      party.dispose()
      assets.skyline.dispose()
      dispose()
    },
  }
}
