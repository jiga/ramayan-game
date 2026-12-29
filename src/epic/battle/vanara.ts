import * as T from 'three'
import type { Game } from '../../game'
import { arc } from '../../bow/arc'
import { glow, tau, vec } from '../../bow/art'
import { towerKit } from '../../bow/citadel'
import { ash } from '../../bow/effects'
import { plume } from '../../bow/fire'
import { contact, deckHeight } from '../../bow/physics'
import { Batch, jewel, rod, turn } from '../../bow/shape'
import { project } from '../../bow/sight'
import { makeHanuman, preloadHanuman } from '../../leap/hanuman'
import { seal } from './armour'
import { grove as forest } from './land'
import type { Range } from './range'
import { chariot } from './war'
import { warriors } from './warrior'

const { smoothstep, clamp } = T.MathUtils
type Action = {
  update: (dt: number, held: boolean) => void
  choose: (x: number, y?: number) => void
  release: () => void
  state: () => object
}
type SetUp = (range: Range, camera: T.PerspectiveCamera) => Promise<Action>

export async function vanara(range: Range, disposeActor: () => void): Promise<Game> {
  const { scene, host } = range
  const camera = new T.PerspectiveCamera(45, 1, 0.073, 300)
  const dust = ash(scene)
  const action = await (range.id === 'grove' ? grove : angada)(range, camera)
  let started = false,
    source: string | undefined

  function press(key: string) {
    if (source || range.result) return
    started = true
    source = key
  }
  function release(key: string) {
    if (key !== source) return
    source = undefined
    if (!range.result) action.release()
  }
  function update(dt: number) {
    range.wall += dt
    const step = started && !range.result ? dt : 0
    range.time += step
    action.update(step, !!source)
    camera.updateMatrixWorld()
    dust(range.wall)
    const result = range.result
    if (result && range.wall >= result.at) host.finish(result.won, result.title, result.description)
  }
  range.advance(0)
  return {
    scene,
    camera,
    playing: () => started,
    update,
    resize(width, height) {
      camera.aspect = width / height
      camera.fov = T.MathUtils.radToDeg(2 * Math.atan(Math.max(0.311, 0.451 / camera.aspect)))
      camera.updateProjectionMatrix()
      update(0)
    },
    pointer(phase, x, y) {
      if (phase === 'cancel') source = undefined
      if (source && source !== 'pointer') return
      if (phase === 'down' || (phase === 'move' && source)) action.choose(x, y)
      if (phase === 'down') press('pointer')
      if (phase === 'up') release('pointer')
    },
    key(code, down) {
      if (!down) return release(code)
      if (source === 'pointer') return
      if (code === 'ArrowLeft' || code === 'ArrowRight') {
        action.choose(code === 'ArrowLeft' ? 0 : 1)
        if (range.id === 'angada' && range.phase === 'guards') press(code)
      }
      if (code === 'Space') press(code)
    },
    state: () => ({
      battle: range.id,
      phase: range.phase,
      started,
      held: !!source,
      time: range.time,
      score: range.score,
      lives: range.lives,
      result: range.result,
      coordinates: 'x and y from top left, 0 to 1. Time in seconds. Distances in metres.',
      ...action.state(),
    }),
    dispose() {
      range.field.dispose()
      disposeActor()
    },
  }
}

const grove: SetUp = async (range, camera) => {
  const { scene, host, s } = range
  await Promise.all([forest(range), preloadHanuman()])
  const { hero, animate } = makeHanuman(true)
  const body = new T.Group()
  body.scale.setScalar(0.67)
  body.add(hero)
  scene.add(body)
  const hand = hero.getObjectByName('WristL')!
  const cart = chariot(range)
  cart.root.position.set(0.86, 0.17, -8.87)
  cart.root.scale.setScalar(0.89)
  const prince = warriors(range, 'Aksha')(0, 0, 1.68, 1.086)
  cart.carriage.add(prince.root)
  const crest = seal(range, 0.189)
  crest.position.set(0, 0.213, 0.261)
  prince.joint.Chest.add(crest)
  crest.visible = false
  const build = await towerKit(s)
  const court = build('hall')
  for (const side of [-1, 1]) {
    const wing = court.clone()
    wing.scale.setScalar(2.81)
    wing.position.set(side * 6.17, deckHeight, -17.83)
    scene.add(wing)
  }
  const strike = arc(scene)
  const marks = [
    ...cart.wheels.map((w) => ({ label: w.label, node: w.jewel, hit: w.break })),
    {
      label: 'Aksha',
      node: crest,
      hit() {
        crest.visible = false
        prince.hurt(true)
        range.score++
        range.end(true, 'Aksha falls', 'Hanuman returns to the broken gateway.', 1.32)
      },
    },
  ]
  type Mark = (typeof marks)[number]
  let chosen = marks[0],
    charge = 0,
    age = Infinity,
    impact = -100
  let attacked: Mark | undefined
  const base = vec(-1.48, 0.95, -1.52)
  const start = vec(),
    handBefore = vec(),
    handNow = vec(),
    end = vec(),
    point = vec(),
    previous = vec()
  const velocity = vec()
  let best = Infinity,
    last = 0,
    castOff = Infinity
  const dive = 0.71,
    recover = 0.83
  const projected = (m: Mark) => ({ label: m.label, ...project(m.node.getWorldPosition(vec()), camera) })
  const available = () => marks.filter((m) => m.node.visible)
  camera.position.set(0, 2.391, 5.85)
  camera.lookAt(0, 1.42, -7.61)
  range.phase = 'chariot'
  body.position.copy(base)
  return {
    choose(x, y) {
      if (age < dive + recover) return
      const distance = (m: Mark) => {
        const p = projected(m)
        return Math.hypot((p.x - x) * camera.aspect, y === undefined ? 0 : p.y - y)
      }
      const target = available().sort((a, b) => distance(a) - distance(b))[0]
      if (target) chosen = target
    },
    release() {
      if (age < dive + recover) return
      const destination = chosen.node.getWorldPosition(vec())
      hand.getWorldPosition(handBefore)
      previous.copy(destination)
      start.copy(body.position)
      // Set the flight once. The visible leading hand must meet the moving chariot.
      end
        .copy(destination)
        .sub(handBefore)
        .multiplyScalar(0.56 + 0.44 * charge)
        .add(start)
      end.y += 0.16
      velocity.subVectors(end, start).divideScalar(dive)
      velocity.y += 4.905 * dive
      attacked = chosen
      age = charge = 0
      best = Infinity
      host.sound('whoosh')
    },
    update(dt, held) {
      const elapsed = range.wall - last
      last = range.wall
      age += elapsed
      cart.update()
      if (range.score === 2 && range.phase === 'chariot') {
        scene.attach(prince.root)
        castOff = range.wall
        crest.visible = true
        range.phase = 'Aksha'
      }
      const falling = Math.max(0, range.wall - castOff)
      cart.root.position.y = Math.max(
        deckHeight + 0.051,
        0.17 + 0.159 * Math.sin(range.time * 1.64) - 4.905 * falling ** 2,
      )
      if (Number.isFinite(castOff)) {
        const rise = smoothstep(falling, 0, 0.53)
        prince.root.position.x = cart.root.position.x - 0.68 * rise
        prince.root.position.y = 1.09 + 0.32 * rise + 0.058 * Math.sin(4 * falling)
        prince.root.position.z = cart.root.position.z + 0.96 * rise
        if (range.result?.won)
          prince.root.position.y = Math.max(deckHeight, prince.root.position.y - 4.905 * (range.wall - impact) ** 2)
      }
      prince.pose(range.wall, 0, 0.36)
      prince.joint.KneeBaseL.rotation.x -= 0.67 * smoothstep(falling, 0, 0.52)
      prince.joint.KneeL.rotation.x += 0.78 * smoothstep(falling, 0, 0.48)
      if (!chosen.node.visible) chosen = available()[0] ?? chosen
      const ready = age >= dive + recover
      if (ready) charge = held ? Math.min(1, charge + dt / 0.538) : 0
      const rise = smoothstep(charge, 0, 1)
      const returning = smoothstep(age, dive, dive + recover)
      const d = Math.min(age, dive)
      if (ready) {
        body.position.copy(base)
        body.position.y += rise * 0.91
      } else {
        body.position.copy(start).addScaledVector(velocity, d)
        body.position.y -= 4.905 * d * d
        body.position.lerp(base, returning)
        body.position.y += 1.19 * Math.sin(Math.PI * returning)
      }
      const forward = chosen.node.getWorldPosition(point).sub(base)
      body.rotation.y = -Math.atan2(forward.x, -forward.z) + 0.314 * Math.sin(Math.PI * returning)
      animate(
        range.wall,
        0.11 * Math.sin(range.wall * 2.1),
        ready ? rise * 0.38 : 0.13 - d * 0.72,
        rise,
        ready ? 2 : 17,
        Math.exp(-9 * (range.wall - impact)),
      )
      hand.getWorldPosition(handNow)
      if (attacked && age <= dive + 0.05) {
        const node = attacked.node
        node.getWorldPosition(point)
        best = Math.min(best, handNow.distanceTo(point))
        if (contact(handBefore, handNow, previous, point, 0.633) <= 1) {
          strike.fire(handNow, point, range.score + 882)
          impact = range.wall
          host.sound('hit', 0.83)
          attacked.hit()
          attacked = undefined
        }
        handBefore.copy(handNow)
        previous.copy(point)
      } else if (attacked) {
        attacked = undefined
        host.sound('hurt')
        if (--range.lives === 0)
          range.end(false, 'Aksha drives Hanuman back', 'Hold the target until Hanuman rises, then release.')
      }
      strike.update(elapsed)
      if (range.time > 26) range.end(false, 'Aksha escapes', 'Break the chariot first. Then strike Aksha.')
      host.hud({
        goal: range.phase === 'chariot' ? 'Break the chariot  ' + range.score + ' / 2' : 'Defeat Aksha',
        detail: 'Strength  ' + '◆ '.repeat(range.lives) + '◇ '.repeat(3 - range.lives),
        hint: !ready
          ? ''
          : held
            ? charge === 1
              ? 'Release to dive.'
              : 'Hold to rise.'
            : 'Hold ' +
              chosen.label.replace('Wheel L', 'the left wheel').replace('Wheel R', 'the right wheel') +
              ' or Space. Release to strike.',
        progress: held ? charge : Math.max(0, 1 - range.time / 26),
      })
    },
    state: () => ({
      ready: age >= dive + recover && !range.result,
      charge,
      selected: chosen.label,
      targets: available().map(projected),
      hand: handNow.toArray(),
      handDistance: best,
      flight: age < dive ? 'dive' : age < dive + recover ? 'return' : 'hover',
    }),
  }
}

function throneHall(range: Range) {
  const { scene, s } = range
  const work = new Batch()
  const gilt = 0xffcc72
  work.add(s.stone, new T.BoxGeometry(29, 0.36, 42).translate(0, deckHeight - 0.183, -9), 0xbb8765, 11, 15)
  for (let i = 0; i < 5; i++) {
    work.add(
      i % 2 ? s.frieze : s.stone,
      new T.BoxGeometry(7.38 - i * 0.62, 0.237, 6.14 - 0.41 * i).translate(0, deckHeight + 0.117 + i * 0.235, -13),
      0xf5b86e,
      7,
      1,
    )
  }
  const pillar = [
    [0, 0.72],
    [0.23, 0.72],
    [0.43, 0.61],
    [0.55, 0.69],
    [0.84, 0.46],
    [1.14, 0.5],
    [1.32, 0.4],
    [6.4, 0.34],
    [6.71, 0.56],
    [7.26, 0.85],
  ]
  for (const side of [-1, 1]) {
    for (let j = 0; j < 6; j++) {
      const z = -4.33 - j * 3.81
      work.add(s.stone, turn(pillar, 14).translate(side * 5.04, deckHeight, z), 0xdd9159, 2, 3)
      for (const [y, r] of [
        [0.81, 0.55],
        [1.24, 0.49],
        [5.82, 0.387],
        [6.22, 0.387],
      ]) {
        work.add(
          s.relief,
          rod(vec(side * 5.04, deckHeight + y, z), vec(side * 5.04, deckHeight + y + 0.144, z), r, r, 17),
          gilt,
          9,
        )
      }
      work.add(
        s.thread,
        new T.PlaneGeometry(2.01, 5.04, 8, 16).rotateY((-side * Math.PI) / 2).translate(side * 5.17, 2.04, z - 1.89),
        0x9f0e18,
      )
    }
    work.add(s.frieze, new T.BoxGeometry(1.48, 0.716, 25).translate(side * 5.05, 5.53, -14.3), gilt, 12)
    work.add(s.gold, new T.BoxGeometry(0.051, 0.016, 18).translate(side * 1.87, deckHeight + 0.009, -2.69), gilt)
  }
  work.add(
    s.thread,
    new T.PlaneGeometry(3.64, 17.95).rotateX(-Math.PI / 2).translate(0, deckHeight + 0.002, -2.69),
    0x73121b,
  )
  work.add(
    s.gold,
    new T.TorusGeometry(1.11, 0.018, 7, 56).rotateX(Math.PI / 2).translate(0, deckHeight + 0.015, -6.35),
    gilt,
  )
  for (let i = 0; i < 24; i++) {
    work.add(
      s.gold,
      jewel(vec(0, 0, 0.79), 0.063, 0.009, 0.24, 9)
        .rotateY((i * tau) / 24)
        .translate(0, deckHeight + 0.015, -6.35),
      gilt,
    )
  }
  work.add(s.frieze, new T.BoxGeometry(18, 9, 1).translate(0, 2.06, -17.51), 0xbd6847, 4, 2)
  for (const r of [2.33, 2.56, 2.66])
    work.add(s.relief, new T.TorusGeometry(r, 0.067, 7, 64).translate(0, 2.29, -15.88), gilt, 12)
  scene.add(work.build('The royal chamber'))
  const flames = [-1, 1].map((side) => {
    const fire = plume(range.field, side * 3, 4.85, 'lamp')
    fire.group.rotation.z = 1.65
    fire.group.position.set(side * 3.27, 0.044, -10.36)
    fire.group.scale.setScalar(0.33)
    const torch = new Batch()
    torch.add(
      s.gold,
      turn(
        [
          [0, 0.59],
          [0.19, 0.41],
          [0.32, 0.22],
          [1.24, 0.13],
          [1.51, 0.42],
          [1.71, 0.49],
          [1.83, 0.36],
        ],
        17,
      ).translate(side * 3.27, deckHeight, -10.36),
      gilt,
    )
    const light = new T.PointLight(0xff6917, 36, 9)
    light.position.copy(fire.group.position)
    scene.add(light, fire.group, torch.build('Court lamp'))
    return fire
  })
  return () =>
    flames.forEach((f, i) => {
      f.uniforms.t.value = range.wall + i * 1.79
    })
}

const angada: SetUp = async (range, camera) => {
  const lamps = throneHall(range)
  const { host } = range
  const king = warriors(range, 'Ravana')(0, -13.04, 1.99, deckHeight + 1.175)
  const hero = warriors(range, 'Angada')(0, -6.35, 1.41)
  hero.root.rotation.y = Math.PI + 0.33
  const guard = warriors(range, 'Guard')
  const line = [-1, 1, 1, -1].map((side, i) => {
    const actor = guard(side * 3.68, -7.56 - 0.68 * i, 1.34)
    actor.root.rotation.y = -side * 1.18
    const glowMark = glow(range.halo, 0xffb11d, 2.35)
    glowMark.position.set(0, 0.68, 0.29)
    actor.joint.Chest.add(glowMark)
    return { actor, side, glowMark, at: 1.44 + i * 1.64 }
  })
  let side = 0,
    index = 0,
    charge = 0,
    escaped = Infinity
  let shift = 0,
    velocity = 0,
    bracing = false
  range.phase = 'guards'
  return {
    choose(x) {
      side = x < 0.5 ? -1 : 1
    },
    release() {
      if (range.phase !== 'escape' || range.result || bracing) return
      if (charge < 0.94) {
        host.flash('Hold a little longer')
        charge = 0
        return
      }
      escaped = range.wall
      host.sound('whoosh')
      range.end(true, 'Angada escapes', 'Rama’s envoy springs clear of the court.', 1.27)
    },
    update(dt, held) {
      const t = range.time
      const arm = line[index]
      const leap = Math.max(0, range.wall - escaped)
      const brace = held && range.phase === 'guards' ? side : 0
      lamps()
      king.pose(range.wall, 0, 0.25)
      if (arm && t >= arm.at) {
        if (brace === arm.side) {
          range.score++
          host.sound('hit')
          arm.actor.hurt(true)
          velocity += -arm.side * 1.33
        } else {
          host.sound('hurt')
          velocity += -arm.side * 4.8
          if (--range.lives === 0)
            range.end(false, 'The guards seize Angada', 'Hold the side of the guard who runs towards you.')
        }
        if (++index === line.length && !range.result) {
          range.phase = 'escape'
          bracing = held
          host.sound('chime')
        }
      }
      velocity += (-38 * shift - 6 * velocity) * dt
      shift += velocity * dt
      line.forEach(({ actor, side, glowMark, at }, i) => {
        const attack = smoothstep(t, at - 1.32, at),
          back = smoothstep(t, at, at + 0.59)
        actor.root.position.set(
          side * (3.68 - 2.81 * attack + 2.28 * back),
          deckHeight,
          -6.72 - (0.84 + 0.68 * i) * (1 - attack) - 0.63 * back,
        )
        actor.pose(range.wall + i, 2.86 * attack, attack * (1 - back))
        glowMark.visible = index === i
      })
      if (!held) bracing = false
      if (range.phase === 'escape' && !range.result && !bracing) charge = held ? clamp(charge + dt / 0.73, 0, 1) : 0
      hero.root.position.set(
        shift,
        deckHeight + (leap ? 8.6 * leap - 4.905 * leap * leap : -0.14 * charge),
        -6.35 + leap * 4.86,
      )
      hero.root.rotation.y = Math.PI - 0.57 * brace + 2.84 * smoothstep(leap, 0, 0.64)
      hero.pose(range.wall, 0, brace ? 0.78 : charge)
      hero.joint.Chest.rotation.z += -0.21 * brace + shift * 0.58
      camera.position.set(0, 0.76 + leap * 1.53, 3.47 + leap * 2.1)
      camera.lookAt(0, 0.66 + leap * 1.83, -8.01 + leap * 3.25)
      host.hud({
        goal: range.phase === 'guards' ? 'Hold your ground  ' + index + ' / 4' : 'Escape the court',
        detail: 'Strength  ' + '◆ '.repeat(range.lives) + '◇ '.repeat(3 - range.lives),
        hint: range.result
          ? ''
          : range.phase === 'guards'
            ? 'Hold the side of the guard who rushes you.'
            : charge >= 0.94
              ? 'Release to leap.'
              : 'Hold the screen or Space to jump.',
        progress: range.phase === 'guards' ? 1 - Math.abs(shift) : charge,
      })
    },
    state() {
      const next = line[index]
      return {
        ready: !range.result,
        charge,
        side,
        shift,
        targets: next
          ? [
              {
                label: 'Guard',
                side: next.side,
                secondsLeft: next.at - range.time,
                ...project(next.actor.root.position.clone().add(vec(0, 1.31, 0)), camera),
              },
            ]
          : [{ label: 'Leap', x: 0.5, y: 0.5 }],
      }
    },
  }
}
