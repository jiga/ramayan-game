import * as T from 'three'
import { random, tau, vec } from '../../bow/art'
import { Batch, patch, turn } from '../../bow/shape'
import { coconut } from '../../leap/forest'
import { noise, texture } from '../../setu/materials'
import day from '../../landscape/flight-sky.webp'
import { choices } from './choice'
import { instances, normalized, transform, type Land } from './land'
import { ease, type Act, type Route } from './route'

const tones = [0x1cbfff, 0xff6a15, 0xc551ff]

async function corridor(route: Route, art: Land) {
  const { scene, end } = route,
    rng = random(918)
  const length = end + 6
  const vault = patch(90, 131, (u, v) => {
    const s = v * length - 2,
      a = u * 3.5 - 0.18
    const taper = 1 - 0.46 * ease((s - end + 1) / 5)
    const r = 4.57 + 1.41 * noise(u * 9, v * 11) + 0.76 * noise(u * 22, v * 27) + 0.48 * noise(76 * u, 100 * v)
    return vec(Math.cos(a) * r * taper, Math.sin(a) * r * taper + 0.33, -s)
  })
  const stone = art.mud.clone()
  stone.vertexColors = false
  stone.side = T.DoubleSide
  stone.roughness = 0.54
  stone.map!.repeat.set(1, 1)
  const uv = vault.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4.6, uv.getY(i) * 9.6)
  scene.add(new T.Mesh(vault, stone))
  const rocks: T.Matrix4[] = [],
    drips: T.Matrix4[] = []
  for (let i = 0; i < 92; i++) {
    const s = rng() * length - 1
    const x = (i % 2 ? -1 : 1) * (3.3 + rng() * 0.9)
    const w = 0.78 + 2.28 * rng()
    rocks.push(transform(route.point(x, s, -0.32 * w), rng() * tau, w, w * (0.54 + 1.07 * rng()), w * 0.73))
    const p = vec((rng() - 0.5) * 5.8, 4.96, -s)
    const h = 0.94 + 1.17 * rng()
    drips.push(transform(p, rng() * tau, h * 0.24, h, h * 0.28))
  }
  const cliff = normalized(art.rocks[4])
  instances(scene, cliff, rocks)
  const spike = turn(
    [
      [-1, 0.01],
      [-0.49, 0.41],
      [-0.38, 0.39],
      [-0.23, 0.72],
      [0, 1.01],
    ],
    9,
  )
  instances(scene, new T.Mesh(spike, stone), drips)
  const horizon = route.spark(0xffcb73, 7.8)
  horizon.position.copy(route.point(0, end + 6.7, 2.2))
  horizon.material.opacity = 0.48
  const dawn = new T.PointLight(0xffb653, 44, 12)
  dawn.position.set(0, 1.5, -end - 3)
  scene.add(dawn, horizon)
  const sea = new T.Mesh(
    new T.PlaneGeometry(83, 35.5),
    new T.MeshBasicMaterial({ map: await texture(day, true), fog: false, color: new T.Color(1.64, 1.61, 1.59) }),
  )
  sea.position.set(-7, 10.28, -end - 37)
  scene.add(sea)
  const palm = coconut(47)
  palm.position.copy(route.point(-2.15, end + 5.89, -0.115))
  palm.scale.setScalar(3.07)
  scene.add(palm)
  const stones = normalized(art.rocks[0])
  const outcrop: T.Matrix4[] = []
  for (let i = 0; i < 31; i++) {
    const s = end + 2.81 + 8.2 * rng()
    const x = (i % 2 ? 1 : -1) * (1.79 + 2.78 * rng())
    const d = 0.63 + 2.2 * rng()
    outcrop.push(transform(route.point(x, s, -0.29), tau * rng(), d, d * (0.27 + rng() * 0.66), d))
  }
  instances(scene, stones, outcrop)
  const sun = new T.DirectionalLight(0xffc385, 2.79)
  sun.position.set(-3, 7, -3)
  scene.add(sun)
}

function beacon(route: Route, art: Land, j: number) {
  const root = new T.Group()
  const b = new Batch()
  b.add(
    art.sandstone,
    turn(
      [
        [-0.12, 0.5],
        [0.04, 0.57],
        [0.11, 0.54],
        [0.17, 0.46],
        [0.28, 0.39],
        [0.32, 0.36],
        [0.44, 0.33],
        [0.53, 0.39],
        [0.59, 0.44],
        [0.69, 0.41],
        [0.72, 0.35],
        [0.72, 0.01],
      ],
      12,
    ),
    0xf7d9ba,
  )
  for (const [r, h] of [
    [0.53, 0.09],
    [0.4, 0.234],
    [0.336, 0.392],
    [0.421, 0.643],
  ]) {
    b.add(art.gold, new T.TorusGeometry(r, 0.023, 7, 36).rotateX(Math.PI / 2).translate(0, h, 0), 0xffbe57)
  }
  root.add(b.build('Lamp base'))
  const tone = new T.Color(tones[j])
  const mat = new T.MeshStandardMaterial({
    color: tone,
    emissive: tone,
    emissiveIntensity: 0.41,
    metalness: 0.54,
    roughness: 0.13,
    flatShading: true,
  })
  const rock = turn(
    [
      [0, 0.031],
      [0.094, 0.196],
      [0.294, 0.235],
      [0.767, 0.215],
      [1.16, 0],
    ],
    6,
  )
  const shard = new T.Mesh(rock, mat)
  shard.position.y = 0.677
  root.add(shard)
  for (let k = 0; k < 5; k++) {
    const a = (k * tau) / 5
    const p = new T.Mesh(rock, mat)
    p.position.set(0.143 * Math.sin(a), 0.69, 0.143 * Math.cos(a))
    p.rotation.set(0.41 * Math.cos(a), a, -0.41 * Math.sin(a))
    p.scale.set(0.47, 0.39 + ((j + k) % 3) * 0.107, 0.48)
    root.add(p)
  }
  const spark = route.spark(tones[j], 2.35)
  spark.position.set(0, 1.28, 0.23)
  root.add(spark)
  const light = new T.PointLight(tones[j], 1.9, 4.8, 1.65)
  light.position.y = 1.39
  root.add(light)
  const effect = (t: number, lit: boolean) => {
    const glow = lit ? 1 : 0.0
    shard.rotation.y = t * 0.49
    shard.position.y = 0.71 + 0.041 * Math.sin(t * 2 + j) + glow * 0.151
    light.intensity = 1.8 + 0.32 * Math.sin(t * 2 + j) + 12 * glow
    spark.material.opacity = 0.34 + glow * 0.57
    mat.emissiveIntensity = 0.17 + glow * 1.72
    mat.emissive.copy(tone).lerp(new T.Color(0xfffee9), 0.19 * glow)
  }
  return { root, effect }
}

// A lapse replays this room. The cave stays safe while the player watches.
export async function memory(route: Route, art: Land): Promise<Act> {
  const { scene, host, end } = route
  await corridor(route, art)
  const routes = [
    [0, 2],
    [1, 0, 2],
    [2, 1, 2, 0],
  ]
  const step = end / routes.length
  const stones = tones.map((_, i) => {
    const stone = beacon(route, art, i)
    scene.add(stone.root)
    return stone
  })
  let room = 0,
    correct = 0,
    remaining = 3,
    highlight = -1,
    clock = 0,
    pulse = -1,
    pulseTime = 0,
    advance = 0
  let phase: 'show' | 'repeat' | 'move' = 'show'
  const targets = () =>
    phase === 'repeat' && !route.done ? stones.map((s) => s.root.position.clone().add(vec(0, 1.25, 0))) : []
  function pick(i: number) {
    if (phase !== 'repeat' || route.done) return
    const chord = routes[room][correct]
    clock = 0
    if (i === chord) {
      pulse = i
      pulseTime = 0.31
      host.sound('chime', 0.78 + 0.21 * i)
      correct++
      if (correct === routes[room].length) {
        phase = 'move'
        host.sound('rumble', 0.62)
      }
    } else {
      host.sound('hurt', 0.87)
      pulse = -1
      correct = 0
      phase = 'show'
      if (!--remaining) route.finish(false, 'Lost in the dark', 'Repeat each light in the order it appears.')
      else host.flash('Watch again')
    }
  }
  const input = choices(route, targets, pick, 0.137)
  function update(dt: number) {
    clock += dt
    pulseTime = Math.max(0, pulseTime - dt)
    let drop = 0,
      lit = -1
    const cue = routes[room]
    if (phase === 'show') {
      const time = clock - 0.61,
        j = Math.floor(time / 0.88)
      if (j >= cue.length) {
        phase = 'repeat'
        clock = 0
      } else if (j >= 0 && time % 0.88 < 0.55) lit = cue[j]
      if (lit !== highlight && lit >= 0) host.sound('chime', 0.78 + 0.21 * lit)
    } else if (phase === 'repeat' && clock > 5.7 && correct === 0) {
      phase = 'show'
      clock = 0
    } else if (phase === 'move') {
      drop = ease((clock - 0.4) / 0.92)
      const progress = ease((clock - 0.63) / 2.37)
      advance = (room + progress) * step
      if (clock < 0.42) lit = pulse
      if (progress >= 1 && !route.done) {
        if (room === routes.length - 1)
          route.finish(true, 'Daylight', 'Swayamprabha guides the searchers to the coast.', 1.37)
        else {
          room++
          phase = 'show'
          correct = clock = drop = 0
          input.clear()
        }
      }
    }
    if (pulseTime > 0) lit = pulse
    highlight = lit
    for (const [j, stone] of stones.entries()) {
      const s = room * step + 3.36 + 0.31 * (j % 2)
      stone.root.position.copy(route.point((j - 1) * 1.34, s, -drop * 2.71))
      stone.effect(route.time, lit === j)
    }
    const bob = route.reduced ? 0 : 0.019 * Math.sin(4 * advance)
    const eye = route.point(0, advance, 1.57 + bob)
    route.look(eye, route.point(0, advance + 4, 1.31), 52, 0.63)
    host.hud({
      goal: route.done
        ? 'Daylight'
        : phase === 'show'
          ? 'Watch the lights'
          : phase === 'repeat'
            ? 'Repeat the order'
            : 'The path opens',
      detail: 'Cave ' + (room + 1) + ' / 3 · ' + remaining + ' chances',
      progress: (room + correct / routes[room].length) / routes.length,
      hint: phase === 'repeat' ? correct + ' / ' + routes[room].length + ' lights' : '',
    })
  }
  return {
    pointer: input.pointer,
    key: input.key,
    update,
    state: () => ({
      room,
      phase,
      clock,
      correct,
      remaining,
      lights: routes[room].length,
      selected: input.selected(),
      lit: highlight,
      targets: targets().map((p) => route.screen(p)),
    }),
  }
}
