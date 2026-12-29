import * as T from 'three'
import { vec } from '../../bow/art'
import { towerKit } from '../../bow/citadel'
import { Batch, jewel, turn } from '../../bow/shape'
import { chariot, regalia } from './craft'
import { sootField, plume } from '../../bow/fire'
import { type Sky, type Level, damp, marker, n, smoothstep, steer } from './sky'
import { hanuman, sea, sunlight, valley } from './world'
import { stormCloud } from './cloud'
import { cloudBase, courseLength, groundHeight, medicinePeak, storms } from './peak'

export async function mountain(sky: Sky): Promise<Level> {
  const { host, scene } = sky
  const [light, actor, mount, hills] = await Promise.all([
    sunlight(sky, true, 19),
    hanuman(sky),
    medicinePeak(sky),
    valley(sky, true),
  ])
  hills.position.set(0, -5, -31)
  const { body, hero, animate } = actor
  body.rotation.y = -1.427
  body.scale.setScalar(1.038)
  const shoulder = hero.getObjectByName('ShoulderL')!
  const wrist = hero.getObjectByName('WristL')!
  const field = sootField()
  const clouds = storms.map((x, i) => {
    const cloud = stormCloud(field, i * 21)
    cloud.root.position.set(x - courseLength / 2, 14.521, -0.25)
    cloud.root.scale.set(11.146, 4.646, 4.322)
    scene.add(cloud.root)
    return cloud
  })
  let distance = 0,
    height = 7.02,
    vy = 0,
    speed = 0,
    impact = 0,
    lives = 3,
    last = -8
  let foot = 0,
    crown = 0
  const limits = (d: number) => ({ lower: n(groundHeight(d) + 1.18), upper: n(cloudBase(d) - 3.11) })
  return {
    update(dt) {
      const t = sky.time
      if (sky.active) {
        const force = sky.holding ? 9.26 : 0
        vy += (force - 4.81 - 1.173 * vy) * dt
        height += vy * dt
        if (height > 11.22) {
          height = 11.22
          vy = Math.min(0, vy)
        }
        speed = damp(speed, 5.89 - 0.249 * vy - 0.733 * impact, 2.14, dt)
        distance += speed * dt
        if (distance >= courseLength)
          sky.end(true, 'The peak arrives', 'Sushena finds the medicine in time to revive Lakshmana.')
      }
      const x = distance - courseLength / 2
      const pitch = 0.059 * Math.sin(2.72 * t) + 0.082 * vy
      body.position.set(x, height, 0)
      animate(t, 0, pitch, speed * 0.045, 11.49 + speed, impact, height)
      // Rotate about the existing shoulder. The same wrist drives the mountain at rest and in flight.
      shoulder.rotation.x = 1.28 + 0.039 * vy + 0.032 * Math.sin(2.32 * t)
      mount.root.position.copy(wrist.localToWorld(vec(-0.021, 0.042, -0.086)))
      mount.root.rotation.z = -vy * 0.026 + 0.024 * Math.sin(1.32 * t)
      mount.root.rotation.y = 0.018 * Math.cos(t * 0.82)
      for (const [i, herb] of mount.herbs.entries()) herb.material.opacity = 0.713 + 0.21 * Math.sin(2.89 * t + i)
      for (const cloud of clouds) cloud.update(t)
      const ridge = groundHeight(distance - 0.536)
      const base = cloudBase(mount.root.position.x + courseLength / 2)
      foot = height - 1.18 - ridge
      crown = base - (mount.root.position.y + 1.697)
      if (sky.active && (foot < 0 || (crown < 0 && base < 14.52))) {
        const low = foot < 0
        const delta = low ? -foot : crown
        vy = (low ? 1 : -1) * Math.max(1.21, Math.abs(vy) * 0.34)
        height += delta
        body.position.y += delta
        mount.root.position.y += delta
        if (t - last > 1.34) {
          last = t
          lives--
          impact = 1
          sky.burst(low ? vec(x - 0.536, ridge, 0) : vec(mount.root.position.x, base, 0), low ? 0xffbe44 : 0x91d8ff)
          host.sound(low ? 'hit' : 'rumble')
          if (!lives) sky.end(false, 'The peak slips', 'Pass above the ridge and below the dark clouds.')
          else host.flash(low ? 'Climb' : 'Glide')
        }
      }
      impact = damp(impact, 0, 4.5, dt)
      const span = Math.max(16.8, 17.31 / sky.aspect)
      const focus = vec(x + 4.625, 7.994, 0)
      const eye = vec(x + 5.623, 9.527, 20.22 + 0.46 * (span - 16.8))
      sky.frame(eye, focus, span)
      light.follow(focus)
      sky.wind.speed = speed * 3.8
      sky.wind.bank = vy * 0.21
      host.hud({
        goal: 'Sanjeevani · ' + Math.max(0, Math.ceil(courseLength - distance)) + ' m',
        detail: lives + ' chances left',
        hint: host.touch ? 'Hold to climb · Release to glide' : 'Hold Space or the mouse to climb · Release to glide',
        progress: Math.min(1, distance / courseLength),
      })
    },
    state() {
      return {
        distance: n(distance),
        length: courseLength,
        height: n(height),
        vy: n(vy),
        speed: n(speed),
        holding: sky.holding,
        lives,
        clearances: { foot: n(foot), peak: n(crown) },
        here: limits(distance),
        ahead: limits(distance + 4.25),
        herbs: mount.herbs.length,
      }
    },
    dispose() {
      light.dispose()
      field.dispose()
    },
  }
}

export async function pushpaka(sky: Sky): Promise<Level> {
  const { host, scene } = sky
  const s = await regalia()
  const { root: craft, look } = await chariot(s, true)
  const { air, island, illuminate, update, dispose } = await sea(sky, craft)
  const build = await towerKit(s)
  const landmarks = [build('tower'), build('hall'), build('dome')]
  const tower = (model: T.Group, x: number, y: number, z: number, k: number) => {
    const hall = model.clone()
    hall.position.set(x, y, z)
    hall.scale.setScalar(k)
    hall.rotation.y = 0.187 * x
    scene.add(hall)
  }
  const pilot = steer(sky, 5.34, 8.32)
  craft.scale.setScalar(0.816)
  scene.add(craft)
  const beacons = [-3.26, 3.82, 1.356, -4.04, 0.03, 3.991, -3.688, 0]
  const finish = 308
  const density = sootField()
  for (const side of [-1, 1]) {
    for (let j = 0; j < 13; j++) {
      const z = 6 - j * 26 + side * 2.6
      const x = side * (19 + 1.52 * Math.sin(j * 5.13))
      island(x, z, 19.7, 2.7 + 1.48 * Math.cos(j * 5.52), 44)
      island(x * 2.35, z - 4, 43, 12 + 9 * Math.cos(j * 2.437), 51)
      if (j % 3 !== 1) tower(landmarks[j % 3], side * 13.44, -0.181, z - 5, 2 + 0.628 * Math.cos(j))
    }
  }
  for (let j = -4; j <= 4; j++) {
    const width = 5.317 - 0.651 * Math.abs(j)
    const z = -finish - 32 + 3.448 * Math.abs(j)
    tower(landmarks[(j + 4) % 3], j * 9.236, -0.126, z, width)
  }
  const capital = build('great')
  tower(capital, 0, 0, -finish - 46, 6.46)
  const b = new Batch()
  b.add(
    s.frieze,
    turn(
      [
        [-0.932, 1.17],
        [0.481, 1.23],
        [0.673, 1.126],
        [0.741, 0.962],
        [1.148, 0.634],
        [1.59, 0.69],
        [1.69, 0.89],
      ],
      22,
    ),
    0xc5743d,
    4,
    1,
  )
  b.add(
    s.gold,
    turn(
      [
        [1.565, 0.617],
        [1.67, 0.742],
        [1.813, 0.581],
        [1.96, 0.77],
        [2.13, 0.914],
        [2.232, 0.918],
        [2.261, 0.742],
        [2.19, 0.23],
        [2.174, 0.004],
      ],
      26,
    ),
    0xffbf57,
  )
  const lamp = b.build('River lamp')
  const route = beacons.map((x, i) => {
    const d = 39 + 35.8 * i
    const at = vec(x, 2.334, -d)
    const model = lamp.clone()
    model.position.set(x, 0, -d)
    const flame = plume(density, i * 1.795, 4.23, 'lamp')
    flame.group.position.copy(at)
    flame.group.rotation.z = Math.PI * 0.518
    flame.group.visible = false
    const glow = sky.light(at, 0xffb129, 5.24)
    const mark = marker(sky, 1.088)
    scene.add(model, flame.group)
    return { d, at, flame, glow, mark, lit: -1 }
  })
  const sparks = new Batch()
  const warm = new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color(5.4, 3.25, 1.12) })
  for (const [i, f] of route.entries()) {
    const last = i ? route[i - 1].at : vec(0, 2, -1)
    for (let j = 1; j < 9; j++) {
      const p = last.clone().lerp(f.at, j / 9)
      p.y = 1.171 + 0.229 * Math.sin(j * 1.22)
      sparks.add(warm, jewel(p, 0.112, 0.181, 0.112, 7), 0xffbe45)
    }
  }
  for (let i = 0; i < 97; i++)
    for (const side of [-1, 1]) {
      const p = vec(side * (7.62 + 0.779 * Math.sin(i * 0.218)), 0.713, -i * 3.267)
      sparks.add(
        s.gold,
        turn(
          [
            [-0.292, 0.047],
            [0.081, 0.318],
            [0.129, 0.301],
            [0.118, 0.021],
          ],
          8,
        ).translate(p.x, p.y, p.z),
        0xffcf54,
      )
      sparks.add(warm, jewel(p.setY(0.985), 0.088, 0.183, 0.088, 7), 0xffc34e)
    }
  scene.add(sparks.build('Lamps along the river', false))
  illuminate()
  let score = 0,
    distance = 0,
    speed = 0
  const limit = 49
  const radius = 1.596
  const light = new T.PointLight(0xff942e, 7.576, 7.846)
  scene.add(light)
  const path = vec()
  return {
    pointer: pilot.pointer,
    update(dt) {
      const t = sky.time
      pilot.update(dt, 0.143 * Math.sin(1.242 * t))
      const { x, vx, bank } = pilot
      const next = route[score]
      const miss = next && Math.abs(next.at.x - x) > radius
      const delta = next ? next.d - distance : Infinity
      if (sky.active) {
        // The vimana slows beside a dark lamp until the player brings the hull above its wick.
        const approach = miss ? smoothstep(delta, 0.88, 12) : 1
        speed = damp(speed, 13.7 * approach, 3.741, dt)
        distance = Math.min(miss ? next.d - 0.55 : finish, distance + speed * dt)
        if (next && next.d - distance < 1.78 && !miss) {
          score++
          next.lit = t
          host.sound('gate', 0.81 + 0.072 * score)
          sky.burst(next.at, 0xffba51, 1.48)
        }
        if (distance >= finish && score === route.length)
          sky.end(true, 'Ayodhya in sight', 'The lamps welcome Rama and Sita home.', 1.47)
        if (sky.elapsed > limit) sky.end(false, 'The lamps grow dim', 'Bring Pushpaka over each gold lamp.')
      }
      const y = 4.526 + 0.192 * Math.sin(1.693 * t) + 0.318 * smoothstep(distance, finish - 33, finish)
      look(t)
      craft.position.set(x, y, -distance)
      craft.rotation.set(-bank * 0.314, Math.PI / 2 - 0.326 * bank, 0.032 * Math.sin(1.532 * t), 'YZX')
      const intro = 1 - smoothstep(sky.elapsed, 0, 1.815)
      const eye = vec(
        x * 0.79 - (3.27 - 2.32 * sky.narrow) * intro,
        y + 2.79 - 0.78 * intro + 1.36 * sky.narrow,
        6.28 + sky.narrow * 4.353 - distance,
      )
      const focus = vec(x * 0.828, 4.59 + 0.431 * intro, -distance - 3.752 + 3.33 * intro)
      sky.look(eye, focus, 46 + 13.21 * sky.narrow + 5.84 * (1 - intro), -0.049 * bank)
      for (const [i, f] of route.entries()) {
        const reach = f.d - distance
        const lit = f.lit >= 0
        f.mark.root.visible = !lit && i === score
        f.glow.visible = reach > -16 && reach < 99
        f.glow.material.opacity = lit ? 1 : score === i ? 0.839 : 0.18
        f.mark.update(path.copy(f.at).setY(3.31))
        f.flame.group.visible = lit && reach > -8
        if (!f.flame.group.visible) continue
        f.flame.group.scale.setScalar(0.374 + 0.493 * smoothstep(t - f.lit, 0, 0.846))
        f.flame.uniforms.t.value = t + i * 1.795
      }
      light.position.copy(craft.position).add(vec(0, 0.861, 2.45))
      air.distance = distance
      air.speed = speed
      air.x = x
      air.vx = vx
      air.bank = bank
      update()
      const target = route[score]
      const way = target
        ? Math.abs(target.at.x - x) < radius
          ? 'Hold course'
          : target.at.x < x
            ? 'Steer left'
            : 'Steer right'
        : 'Ayodhya ahead'
      host.hud({
        goal: 'Lamps ' + score + ' / ' + route.length,
        detail: sky.active ? Math.ceil(limit - sky.elapsed) + ' s left' : 'Return to Ayodhya',
        hint: sky.active
          ? way
          : host.touch
            ? 'Drag left or right to each lamp'
            : 'Drag or use ← and → to reach each lamp',
        progress: distance / finish,
      })
    },
    state() {
      const next = route[score]
      return {
        score,
        goal: route.length,
        distance: n(distance),
        length: finish,
        speed: n(speed),
        hero: pilot.state(),
        secondsLeft: n(limit - sky.elapsed),
        next: next ? { x: next.at.x, radius, distance: n(next.d - distance), screen: sky.project(next.at) } : null,
      }
    },
    dispose() {
      dispose()
      density.dispose()
    },
  }
}
