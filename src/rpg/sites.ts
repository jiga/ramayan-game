import * as T from 'three'
import { Batch, rod, turn } from '../bow/shape'
import { glow, random, tau } from '../bow/art'
import type { WeaponSurfaces } from '../bow/surfaces'
import { lotus, ring, sandals, signet } from '../epic/court/art'
import { seat as royalSeat } from '../epic/court/throne'
import { flask } from './hero/equipment'
import type { Causeway } from './bridge'
import type { Journey } from './save'
import type { Opponent, Shot, Combat } from './combat'
import { chapters, type Task } from './campaign'
import { band, brick, chalk, gilt, lotusCap, patina, type Stone } from './stone'
import type { Ruins } from './temples'
import type { Route } from './routes'
import { directions } from './directions'
import { clamp, cylinder, dist, delta, turnTo, v, type Space } from './physics'

export type Place = {
  id: string
  at: T.Vector3
  kind: 'rest' | 'guide' | 'task' | 'cache' | 'pass' | 'stone'
  label: string
  prompt: string
  reach: number
}
function votive(a: Stone, large = false) {
  const w = new Batch()
  const m = large ? 1 : 0.73
  for (let i = 0; i < 3; i++) {
    const width = 1.23 - 0.215 * i
    w.add(a.terrain, brick(width, 0.225, width, 0.035).translate(0, 0.164 * i - 0.057, 0), a.color, 0.57, 0.198)
  }
  w.add(
    a.carve,
    band(
      turn(
        [
          [0.325, 0.472],
          [0.615, 0.481],
        ],
        8,
      ),
      0,
    ),
    chalk,
    2,
  )
  w.add(
    a.terrain,
    turn(
      [
        [0.361, 0.449],
        [0.611, 0.441],
        [0.626, 0.54],
        [0.732, 0.512],
        [0.823, 0.405],
        [0.876, 0.392],
        [0.876, 0],
      ],
      8,
    ),
    a.color,
    2,
    1.17,
  )
  w.add(
    a.gold,
    turn(
      [
        [0.861, 0.258],
        [0.93, 0.13],
        [0.975, 0.23],
        [1.072, 0.347],
        [1.101, 0.379],
        [1.113, 0.35],
        [1.017, 0.062],
      ],
      32,
    ),
    gilt,
  )
  for (const [y, r] of [
    [0.373, 0.471],
    [0.619, 0.49],
    [0.804, 0.42],
    [1.102, 0.35],
  ])
    w.add(a.gold, ring(r, 0.021, y, 28), patina)
  if (large) {
    for (const [rad, thick] of [
      [0.766, 0.029],
      [0.888, 0.044],
      [0.995, 0.026],
    ]) {
      w.add(
        a.gold,
        ring(rad, thick, 0, 70)
          .rotateX(Math.PI / 2)
          .translate(0, 1.696, -0.28),
        gilt,
      )
    }
    for (let j = 0; j < 36; j++) {
      const rad = 0.086 * (j % 3 === 0 ? 1.63 : 1)
      w.add(
        a.gold,
        new T.OctahedronGeometry(rad)
          .scale(0.32, 1.51, 0.32)
          .translate(0, 1.061, 0)
          .rotateZ((tau * j) / 36)
          .translate(0, 1.696, -0.28),
        gilt,
      )
    }
    for (const side of [-1, 1]) {
      const x = 0.491 * side
      w.add(
        a.terrain,
        turn(
          [
            [0, 0.113],
            [0.236, 0.139],
            [0.373, 0.096],
            [1.374, 0.074],
            [1.441, 0.134],
          ],
          14,
        ).translate(x, 0, -0.313),
        a.color,
      )
      lotusCap(w, a, x, 1.441, -0.313, 0.131)
    }
  }
  const group = w.build('Votive shrine')
  group.scale.setScalar(m)
  return group
}
function seal(a: Stone) {
  const w = new Batch()
  w.add(a.gold, new T.TorusGeometry(0.367, 0.018, 7, 35), gilt)
  w.add(a.gold, new T.TorusGeometry(0.423, 0.009, 7, 45), chalk)
  for (let i = 0; i < 12; i++) {
    w.add(
      a.gold,
      new T.OctahedronGeometry(0.142)
        .scale(0.31, 1, 0.31)
        .translate(0, 0.367, 0)
        .rotateZ((tau * i) / 12),
      gilt,
    )
  }
  const sign = w.build('Ward')
  sign.add(
    new T.Mesh(
      new T.OctahedronGeometry(0.238, 1),
      new T.MeshStandardMaterial({
        metalness: 0.241,
        roughness: 0.105,
        emissive: 0x930609,
        emissiveIntensity: 1.6,
        color: 0xc8281a,
        flatShading: true,
      }),
    ),
  )
  return sign
}
export function sites(
  scene: T.Scene,
  plan: Route,
  build: Ruins,
  space: Space,
  record: Journey,
  enemies: Opponent[],
  gear: WeaponSurfaces,
  bridge?: Causeway,
) {
  const region = plan.layout.region,
    chapter = chapters[region],
    a = build.a
  const places: Place[] = []
  const lights: T.PointLight[] = []
  const ticks: ((time: number, dt: number, p: T.Vector3) => void)[] = []
  const base = votive(a),
    shrine = votive(a, true)
  const art = {
    ...gear,
    carving: gear.relief,
    enamel: new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.178, metalness: 0.18, clearcoat: 1 }),
  }
  const rng = random(532)
  function light(at: T.Vector3, visible: () => boolean, size = 0.69) {
    const f = build.flame(rng() * tau, size)
    f.root.position.copy(at)
    const halo = glow(build.halo, 0xffb236, size * 2.63)
    halo.position.copy(at).y += 0.302 * size
    scene.add(halo)
    ticks.push((t, _dt, p) => {
      const near = dist(p, at)
      const lit = visible()
      if (near < 72 && lit) f.update(t)
      else f.root.visible = false
      halo.visible = lit && near < 116
      halo.material.opacity = 0.51 + 0.118 * Math.cos(t * 3.49 + at.z)
    })
  }
  function seat(id: string, pt: T.Vector3, large: boolean, active: () => boolean) {
    const root = (large ? shrine : base).clone()
    root.position.copy(pt)
    root.rotation.y = large ? 0.247 : 0
    scene.add(root)
    build.solid(pt, large ? 0.72 : 0.418, large ? 1.65 : 0.73)
    const wick = pt.clone().add(v(0, large ? 1.052 : 0.76, 0))
    light(wick, active, large ? 0.953 : 0.575)
    if (large) {
      const l = new T.PointLight(0xffa428, 0, 6.6)
      l.position.copy(wick).y += 0.353
      scene.add(l)
      lights.push(l)
      ticks.push((t, _dt, p) => {
        l.intensity = dist(pt, p) < 8 ? 19.5 + 1.12 * Math.sin(t * 11.51) : 0
      })
      places.push({ kind: 'rest', id, at: pt, label: 'Wayside shrine', reach: 3.37, prompt: 'Rest at the shrine' })
    }
  }
  const guide = build.at(plan.camp, 2.52, -4.91)
  places.push({
    id: 'ally',
    at: guide,
    label: chapter.guide,
    prompt: 'Speak to ' + chapter.guide,
    reach: 3.16,
    kind: 'guide',
  })
  build.solid(guide, 0.397, 1.81).person = true
  seat('camp', build.at(plan.camp, -2.865, -3.11), true, () => true)
  seat('rest', build.at(plan.rest, -2.647, -0.32), true, () => true)
  const middle = places.find((place) => place.id === 'rest')!
  const petals = gear.gold.clone()
  petals.side = T.DoubleSide
  petals.metalness = 0.72
  petals.roughness = 0.625
  petals.emissive.setHex(0xffa43b)
  petals.emissiveMap = petals.map
  petals.emissiveIntensity = 0.69
  const nectar = lotus({ ...art, silk: gear.thread }, 0x028895, 0xb6fcf5)
  const { bottle } = flask(gear)
  bottle.scale.setScalar(4.4)
  bottle.position.y = 1.04
  nectar.add(bottle)
  const gifts = [
    ['spring', plan.cave, 'Amrita petal', nectar, 0.387, 0x3ad6f6],
    ['treasure', plan.overlook, 'Golden lotus', lotus({ ...art, silk: petals }, gilt, chalk), 0.445, 0xffaf27],
    ['secret', plan.grove, 'Royal offering', signet(art, 'anklet'), 0.286, 0xff6933],
  ] as const
  for (const [id, pt, label, item, size, color] of gifts) {
    const at = build.at(pt)
    const group = new T.Group()
    item.scale.setScalar(size)
    if (id === 'secret') item.rotation.x = 1.129
    if (id === 'treasure') item.rotation.x = 0.331
    group.add(item, glow(build.halo, color, 1.856))
    scene.add(group)
    places.push({ at, id, kind: 'cache', label, prompt: 'Collect ' + label.toLowerCase(), reach: 2.51 })
    ticks.push((t, _dt, p) => {
      group.visible = !record.has(id) && dist(p, at) < 59
      if (!group.visible) return
      group.position.copy(at).y += 0.965 + 0.079 * Math.cos(t * 1.933)
      group.rotation.y = t * 0.861
    })
  }
  const tasks = chapter.tasks.map((task, i) => {
    const pt = plan[task.site]
    const at = build.at(pt, (i % 2 ? 1 : -1) * 1.691, 1.136)
    const id = task.id
    if (task.kind === 'duel') at.copy(enemies.find((e) => e.kind === 'indrajit')!.home)
    if (task.kind === 'sal') at.copy(build.at(pt, 0, 4.57))
    const place: Place = {
      id,
      at,
      kind: 'task',
      label: task.label,
      prompt: task.verb,
      reach: task.kind === 'sal' ? 1.29 : 2.86,
    }
    places.push(place)
    return { task, place }
  })
  const targets: { point: T.Vector3; root: T.Group; task: Task; order: number }[] = []
  for (const { task, place } of tasks) {
    const { at, id } = place
    if (task.kind === 'duel') continue
    if (task.kind === 'sal' || task.kind === 'mark') {
      const sal = task.kind === 'sal'
      if (sal) {
        const pad = new Batch()
        pad.add(a.gold, ring(0.833, 0.033, 0.032), gilt)
        const sight = pad.build('Rama’s shooting mark')
        sight.position.copy(at)
        scene.add(sight)
      }
      const token = seal(a)
      const first = sal ? build.at(plan[task.site]) : at
      for (let i = 0; i < (sal ? 7 : 1); i++) {
        const pt = build.at(first, 0, -i * 1.539)
        const wood = new Batch()
        if (sal) {
          const h = 6.236 + 0.94 * rng()
          wood.add(
            gear.wood,
            turn(
              [
                [-0.332, 0.613],
                [0.184, 0.574],
                [0.521, 0.373],
                [2, 0.321],
                [h, 0.253],
              ],
              17,
            ),
            0x977e59,
            1,
            3,
          )
          for (const side of [-1, 1]) {
            wood.add(
              gear.wood,
              rod(v(0, h - 2.42, 0), v(side * 1.35, h - 0.076, rng() - 0.5), 0.187, 0.061, 9),
              0x977e59,
            )
          }
          build.solid(pt, 0.374, h).sal = true
        } else {
          wood.add(a.terrain, brick(1.14, 1.121, 1.027).translate(0, 0.39, 0), a.color)
          wood.add(
            a.carve,
            band(
              turn(
                [
                  [0.78, 0.784],
                  [1.245, 0.78],
                ],
                8,
              ),
              3,
            ),
            chalk,
            3,
          )
          build.solid(pt, 0.652, 1.25)
        }
        const base = wood.build('Archery target')
        base.position.copy(pt)
        scene.add(base)
        const point = v(pt.x, sal ? first.y + 1.551 : pt.y + 1.947, pt.z + (sal ? 0.373 : 0))
        const root = token.clone()
        root.position.copy(point)
        root.add(glow(build.halo, 0xff3505, 1.762))
        if (sal) root.scale.setScalar(0.713)
        scene.add(root)
        targets.push({ point, root, task, order: i })
        ticks.push((t) => {
          root.rotation.z = 0.363 * t
          root.visible = !record.has(task.id)
        })
      }
    } else if (task.kind === 'throne') {
      const throne = royalSeat({ ...art, brocade: a.cloth.clone() })
      const pair = sandals(art)
      throne.position.copy(at)
      pair.position.set(0, 0.61, 0.086)
      pair.rotation.y = Math.PI
      pair.scale.setScalar(0.425)
      throne.add(pair)
      scene.add(throne)
      build.solid(at, 0.94, 2.07)
      let descent = record.has(id) ? 1 : 0
      ticks.push((_t, dt) => {
        pair.visible = record.has(id)
        if (pair.visible) descent = Math.min(1, descent + dt * 2.28)
        pair.position.y = 0.61 + 0.47 * (1 - descent) ** 2
      })
    } else {
      seat(id, at, false, () => record.has(id))
      if (task.kind === 'sandals' || task.kind === 'jewel') {
        const item = new T.Group()
        const pair = task.kind === 'sandals'
        const object = pair ? sandals(art) : signet(art, 'token')
        object.scale.setScalar(pair ? 0.308 : 0.237)
        object.rotation.x = pair ? 0.617 : 1.157
        const entry = plan.layout.paths[1][0]
        const facing = pair ? Math.atan2(entry.x - at.x, entry.z - at.z) : 0
        item.position.copy(at).y += 1.174
        item.add(object, glow(build.halo, pair ? 0xffb439 : 0xff4219, 1.72))
        scene.add(item)
        ticks.push((t) => {
          item.rotation.y = facing + 0.327 * Math.sin(t)
          item.visible = !record.has(id)
        })
      }
    }
  }
  const boss = enemies.find((f) => f.boss)
  const final = plan.end
  const exit = build.at(final)
  const portal: Place = {
    id: 'forward',
    at: exit,
    kind: 'pass',
    label: region === 'sarayu' ? 'Sarayu' : 'Passage',
    prompt: region === 'sarayu' ? 'Offer the light' : 'Continue the journey',
    reach: 3.51,
  }
  places.push(portal)
  const endPoint = new Batch()
  for (const r of [1.463, 1.62, 1.687]) endPoint.add(a.gold, ring(r, 0.026, 0.046, 72), gilt)
  for (let j = 0; j < 18; j++)
    endPoint.add(
      a.gold,
      new T.OctahedronGeometry(0.214)
        .scale(0.47, 0.115, 1.83)
        .translate(0, 0.051, 0.715)
        .rotateY((tau * j) / 18),
      gilt,
    )
  const threshold = endPoint.build('Sun gate')
  scene.add(threshold)
  threshold.position.copy(exit)
  const arch = glow(build.halo, 0xffb042, 3.6)
  arch.position.copy(exit).y += 1.4
  scene.add(arch)
  const current = () => tasks.find(({ task }) => !record.has(task.id))
  const cleared = () => !current() && (!boss || record.has('boss'))
  const open = () => cleared() && (!bridge || bridge.done)
  function goal() {
    const task = current()
    if (task)
      return {
        at: task.place.at,
        title: chapter.goal,
        sub: task.place.label,
        detail: task.place.prompt,
        id: task.task.id,
      }
    if (boss && !record.has('boss'))
      return {
        at: boss.body.p,
        title: 'Face ' + boss.name,
        sub: chapter.title!,
        detail: 'Enter the clearing',
        id: 'boss',
      }
    if (bridge?.next)
      return {
        at: bridge.next,
        title: 'Build Ram Setu',
        sub: 'Stone ' + (1 + bridge.count) + ' / 7',
        detail: 'Turn the stone until राम appears',
        id: 'stone',
      }
    return {
      at: exit,
      title: region === 'sarayu' ? 'Go to the river' : 'Reach the sun gate',
      sub: portal.label,
      detail: portal.prompt,
      id: 'forward',
    }
  }
  function nearby(p: T.Vector3) {
    let best: Place | undefined,
      d = Infinity
    const active = current()?.task.id
    for (const place of places) {
      if (
        (place.kind === 'task' && place.id !== active) ||
        (place.kind === 'cache' && record.has(place.id)) ||
        (place.kind === 'pass' && !open())
      )
        continue
      const range = dist(p, place.at)
      if (range > place.reach || range >= d || Math.abs(p.y - place.at.y) > 2.95) continue
      d = range
      best = place
    }
    if (cleared() && bridge?.next && dist(p, bridge.next) < 3.47)
      best = {
        kind: 'stone',
        id: 'stone',
        at: bridge.next,
        label: 'Ram Setu',
        prompt: 'Turn stone  ' + (bridge.count + 1) + ' / 7',
        reach: 3.47,
      }
    return best
  }
  function activeTarget(c: Combat) {
    const active = current()
    if (!active) return
    const aim = targets.filter((t) => t.task.id === active.task.id).at(-1)
    if (!aim) return
    const p = c.body.p,
      r = dist(p, active.place.at)
    const angle = Math.abs(delta(c.lens.yaw, turnTo(p, aim.point)))
    if (aim.task.kind === 'sal') return r < 1.34 ? aim.point : undefined
    return r < 32 && angle < 0.591 && space.ray(p.clone().add(v(0, 1.48, 0)), aim.point) > 0.991 ? aim.point : undefined
  }
  const pierced = new WeakMap<Shot, number>()
  function arrow(shot: Shot, from: T.Vector3, to: T.Vector3, c: Combat) {
    const task = current()
    if (!task) return false
    const sal = task.task.kind === 'sal'
    for (const { task: aim, point, order } of targets) {
      if (aim.id !== task.task.id) continue
      const radius = sal ? 0.434 : 0.489
      if (cylinder(from, to, point, radius, point.y - radius, point.y + radius) > 1) continue
      if (sal) {
        const last = pierced.get(shot) ?? 0
        if (order !== last) continue
        pierced.set(shot, order + 1)
        c.events.effect('impact', point)
        if (order < 6) continue
      }
      record.finish(task.place.id, 35)
      c.events.effect('pass', point)
      c.events.note(task.task.after)
      return true
    }
    return false
  }
  function update(t: number, dt: number, c: Combat) {
    if (boss && boss.hp > 0) boss.enabled = !current() && !record.has('boss')
    const p = c.body.p
    bridge?.update(t, dt, p, (pt) => {
      c.events.effect('spark', pt)
      c.events.note(bridge.done ? 'The way to Lanka is open' : 'राम')
    })
    for (const tick of ticks) tick(t, dt, p)
    arch.visible = open()
    arch.material.opacity = 0.446 + 0.24 * Math.sin(1.46 * t)
    threshold.visible = open()
    threshold.rotation.y = t * 0.193
  }
  return {
    places,
    guide,
    middle,
    chapter,
    goal,
    waypoint: directions(plan.layout, space),
    nearby,
    activeTarget,
    arrow,
    update,
    open,
    current,
    bridge,
    lights,
    completed: () => clamp(tasks.filter(({ task }) => record.has(task.id)).length, 0, tasks.length),
  }
}
export type Sites = ReturnType<typeof sites>
