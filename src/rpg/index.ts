import * as T from 'three'
import type { Game, Host } from '../game'
import type { Region } from './contract'
import { createTerrain } from './terrain'
import { createHero } from './hero'
import { createFoe } from './foes'
import { ally } from './foes/allies'
import { clothMap } from './foes/robes'
import { temples } from './temples'
import { Space, clamp, dist, v, lerp, smoothstep, damp, turnTo, spinToward } from './physics'
import { Combat, Opponent } from './combat'
import { chapters, encounters } from './campaign'
import { lighting } from './light'
import { portraitKey, soften } from './portraits'
import { worldLife } from './life'
import { regions, route } from './routes'
import { Lens } from './lens'
import { input, type Action } from './input'
import { hud, type Panel } from './hud'
import { sites } from './sites'
import { causeway } from './bridge'
import { effects } from './effects'
import { studio } from './photo'
import { soundtrack } from './foley'
import { upgrades, type Journey, type Upgrade } from './save'

export type Destination = 'title' | 'journey' | 'books' | 'adventures' | 'memory'
type Navigate = (page: Destination, id?: string) => void
const suffix = (value: number) => Math.round(value * 1000) / 1000

export async function createRealm(
  host: Host,
  record: Journey,
  title: boolean,
  leave: Navigate,
  loaded: () => void,
): Promise<Game> {
  if (record.changed()) record.reload()
  const region = record.current
  const scene = new T.Scene()
  scene.name = chapters[region].place
  scene.userData.cinema = true
  const plan = route(region)
  const sun = lighting(scene, region, host.touch)
  const daylight = sun.sun.intensity
  const part = async <T>(promise: Promise<T>) => {
    const result = await promise
    loaded()
    return result
  }
  // Start the actors while the worker measures the ground. Only foot contact needs the result.
  const terrain = part(createTerrain(scene, plan.layout, sun.sunDirection, host.touch)).then((woods) => ({
    woods,
    space: new Space(woods),
  }))
  const forest = region === 'dandaka' || region === 'kishkindha'
  const exileCloth = forest ? clothMap() : undefined
  const [{ woods, space }, ruins, guide, hero, enemies] = await Promise.all([
    terrain,
    part(terrain.then(({ space }) => temples(scene, plan, space))),
    part(ally(region, exileCloth)),
    part(
      createHero(
        terrain.then(
          ({ space }) =>
            (x: number, z: number) =>
              space.floor(x, z),
        ),
        exileCloth,
      ),
    ),
    part(
      Promise.all(
        encounters(region).map(async (entry) => {
          const { space } = await terrain
          const actor = await createFoe(entry.kind, (x, z) => space.floor(x, z))
          const pt = plan[entry.site]
          const x = pt.x + entry.x,
            z = pt.z + entry.z
          const foe = new Opponent(actor, entry.kind, entry.id, v(x, space.floor(x, z), z), !!entry.boss)
          if (entry.kind === 'indrajit' && record.has(entry.id)) foe.enabled = false
          scene.add(actor.root)
          return foe
        }),
      ),
    ),
  ])
  const lens = new Lens(space, matchMedia('(prefers-reduced-motion: reduce)').matches)
  const bridge = region === 'shore' ? await causeway(scene, woods, ruins.a, record) : undefined
  const points = sites(scene, plan, ruins, space, record, enemies, hero.materials, bridge)
  const fauna = await worldLife(scene, plan, space, host.touch, record.has)
  loaded()
  const fx = effects(scene, ruins)
  const sound = soundtrack(region, woods, lens)
  soften(scene, false)
  scene.add(hero.root, guide.root)
  const modelLight = portraitKey(scene, host.touch)
  soften(hero.root)
  soften(guide.root)
  woods.shade(hero.root, hero.stance)
  woods.shade(guide.root)
  for (const { actor } of enemies) woods.shade(actor.root, actor.stance)
  guide.root.position.copy(points.guide)
  guide.root.rotation.y = Math.PI * 0.8
  const clock = { now: 0 }
  let mode: Panel = title ? 'title' : 'play'
  let prior: Panel = 'play'
  let control: ReturnType<typeof input> | undefined
  let cameraMode: ReturnType<typeof studio> | undefined
  let changed = true
  let ui: ReturnType<typeof hud>
  let born = 0,
    aim = 0,
    panelTime = 0,
    turn = 0,
    opening = false,
    pending = false,
    say = 0,
    questSeen = false
  const c: Combat = new Combat(space, lens, hero, enemies, record, {
    effect(name, p, amount) {
      fx.current(name, p, amount)
      sound.effect(name, p, amount)
    },
    defeated(foe) {
      const amount = foe.boss ? 115 : foe.kind === 'indrajit' ? 62 : foe.kind === 'brute' ? 29 : 17
      const first = record.finish(foe.id, amount)
      if (foe.boss) {
        c.invincible = 2.5
        ui.announce(
          (foe.kind === 'sentinel' || foe.kind === 'tide' ? 'Trial complete' : foe.name + ' falls') +
            '   ·   +' +
            amount +
            ' merit',
          3.21,
        )
        c.events.effect('pass', foe.body.p)
      } else if (first) ui.announce(foe.name + '   ·   +' + amount + ' merit')
    },
    note(text) {
      ui.announce(text)
    },
    obstacle(shot, a, b) {
      return points.arrow(shot, a, b, c)
    },
    target() {
      return points.activeTarget(c)
    },
  })
  function place() {
    c.place(record.shrine === 'rest' ? plan.rest : plan.camp)
    lens.follow(0, c.body, undefined, 0, 0, false, 0)
    points.update(clock.now, 0, c)
    for (const f of enemies) f.actor.root.visible = f.enabled && dist(f.body.p, c.body.p) < 42
  }
  place()
  // The first offscreen view must use the plants near the camera, not the entire allocated forest.
  woods.update(0, 0, c.body.p, lens.camera)
  fauna.update(0, 0, c.body.p, lens.camera)
  ruins.update(0, c.body.p)
  function switchPanel(next: Panel) {
    changed = true
    scene.userData.photo = next === 'photo'
    if (next === 'help' || next === 'travel' || next === 'book' || next === 'skills') prior = mode
    if (next !== 'photo') cameraMode?.exit()
    mode = next
    panelTime = 0
    if (!control) return
    control.clear()
    if (next !== 'photo') c.clearButtons()
    ui.show(next)
    if (next === 'photo') cameraMode?.enter()
    if (next === 'play') host.canvas.focus({ preventScroll: true })
  }
  function restore(revive: boolean) {
    c.restore()
    for (const f of enemies) {
      if ((f.boss && record.has('boss')) || (f.kind === 'indrajit' && record.has('prince'))) {
        f.enabled = false
        f.actor.root.visible = false
        continue
      }
      f.reset()
    }
    if (revive) {
      place()
      safe.copy(c.body.p)
    }
    switchPanel('play')
    ui.announce(revive ? 'Journey resumed' : 'Health and amrita restored')
    c.events.effect('heal', c.body.p)
  }
  function go(where: Destination, id?: string) {
    if (pending) return
    pending = true
    leave(where, id)
  }
  function checkSave() {
    if (!record.changed()) return false
    if (!pending && mode !== 'newer') switchPanel('newer')
    return true
  }
  function menu(action: string) {
    if (pending) return
    if (action === 'refresh') {
      record.reload()
      go('journey')
      return
    }
    if (checkSave()) return
    const [link, id] = action.split('/')
    switch (link) {
      case 'title':
      case 'books':
      case 'adventures':
      case 'memory':
        go(link, id)
        return
      case 'begin':
        record.travel(region)
        opening = !lens.still
        turn = 0
        switchPanel('play')
        // Let the camera clear Rama's face before the region name appears.
        ui.location(opening ? 0.76 : 0)
        c.events.effect('pass', c.body.p)
        return
      case 'back':
        if (mode === 'title' || mode === 'fallen' || mode === 'ending') return
        if (mode === 'skills' || mode === 'travel' || mode === 'book' || mode === 'help') switchPanel(prior)
        else switchPanel('play')
        return
      case 'resume':
        switchPanel('play')
        return
      case 'revive':
        restore(true)
        return
      case 'recover':
        restore(false)
        return
      case 'photo':
      case 'help':
      case 'skills':
      case 'journal':
      case 'book':
        switchPanel(link)
        return
      case 'upgrade': {
        if (!upgrades.includes(id as Upgrade) || !record.upgrade(id as Upgrade)) return
        c.hp = record.hp
        c.stamina = record.stamina
        c.events.effect('spark', c.body.p)
        ui.show('skills')
        return
      }
      case 'travel':
        if (!id) switchPanel('travel')
        else if (regions.includes(id as Region) && record.travel(id as Region)) go('journey')
        return
      case 'onward': {
        const destination = regions[regions.indexOf(region) + 1]
        if (destination && record.travel(destination)) go('journey')
        return
      }
    }
  }
  function use() {
    if (!c.free || !c.body.grounded) return
    const at = points.nearby(c.body.p)
    if (!at) {
      ui.announce(points.goal().detail)
      return
    }
    if (at.kind === 'rest') {
      if (c.danger) {
        ui.announce('A foe is close')
        return
      }
      record.rest(at.id === 'rest' ? 'rest' : 'camp')
      c.yaw = turnTo(c.body.p, at.at)
      switchPanel('rest')
      c.events.effect('spark', at.at)
    } else if (at.kind === 'guide') {
      c.yaw = turnTo(c.body.p, at.at)
      switchPanel('guide')
    } else if (at.kind === 'cache') {
      const capacity = record.flasks
      if (record.finish(at.id, 44)) {
        const gain = record.flasks - capacity
        c.flasks += gain
        c.events.effect('spark', at.at)
        const hint = gain ? '   ·   +1 flask' : at.id === 'spring' && capacity < 6 ? '   ·   1 of 2' : ''
        ui.announce(at.label + hint + '   ·   +44 merit')
      }
    } else if (at.kind === 'task') {
      const task = points.current()?.task
      if (!task) return
      if (task.kind === 'sal' || task.kind === 'mark') {
        c.yaw = task.kind === 'sal' ? 0 : turnTo(c.body.p, at.at)
        lens.face(c.yaw, -0.093)
        ui.announce(host.touch ? 'Hold the bow and release' : 'Hold B or right click, then release')
      } else if (task.kind === 'duel') ui.announce('Defeat Indrajit')
      else if (record.finish(at.id, 24)) {
        c.events.effect('spark', at.at.clone().add(v(0, 1, 0)))
        ui.announce(task.after + '   ·   +24 merit', 2.34)
      }
    } else if (at.kind === 'stone') {
      bridge?.turn()
      host.sound('stone', 0.642)
    } else if (at.kind === 'pass' && points.open()) {
      record.finish('crossed', 45)
      c.events.effect('pass', at.at)
      switchPanel(region === 'sarayu' ? 'ending' : 'pass')
    }
  }
  function button(action: Action, down: boolean) {
    if (!down) {
      if (action === 'guard' || action === 'bow') c.command(action, false)
      return
    }
    if (mode !== 'play') {
      if (action === 'pause' || action === 'map') menu('back')
      return
    }
    if (c.fallen || pending) return
    opening = false
    switch (action) {
      case 'map':
        switchPanel('journal')
        break
      case 'photo':
        switchPanel('photo')
        break
      case 'pause':
        switchPanel('pause')
        break
      case 'help':
        switchPanel('help')
        break
      case 'use':
        use()
        break
      case 'way':
        ui.announce(points.goal().detail)
        break
      case 'lockNext':
        c.cycle()
        break
      case 'sprint':
        break
      default:
        c.command(action)
    }
  }
  ui = hud(host.touch, plan, points, record, c, menu, host.resolution)
  const up = v(0, 1, 0),
    anchor = v(),
    eye = v(),
    center = v(),
    safe = c.body.p.clone()
  function portrait(progress: number) {
    const p = c.body.p,
      t = clock.now
    const camera = lens.camera
    const aspect = camera.aspect
    const tall = aspect <= 5 / 6
    const q = smoothstep(progress, 0, 1)
    // Keep the lens just below the eyes. Compose around the bow on phones and the menu on larger screens.
    const drift = lens.still ? 0 : 0.041 * Math.sin(t * 0.217)
    const distance = 3.24
    const span = tall ? Math.max(1.78, 0.884 / aspect) : Math.max(1.45, 1.7 / aspect)
    const target = (tall ? 1.863 : 1.9) - 0.414 * span
    // Recover the exact trailing camera in the player's frame. It varies with viewport and clearance.
    const forward = camera.getWorldDirection(anchor)
    const yaw = Math.atan2(-forward.x, -forward.z)
    const end = eye.subVectors(camera.position, p).applyAxisAngle(up, -yaw)
    const endHeight = end.y + (end.z * forward.y) / Math.max(0.001, Math.hypot(forward.x, forward.z))
    const angle = lerp(Math.PI - 0.395 + drift, yaw, q)
    const shift = lerp(tall ? 0.082 : -0.19 * span * aspect, end.x, q)
    center
      .set(shift, lerp(target, endHeight, q), 0)
      .applyAxisAngle(up, angle)
      .add(p)
    camera.position
      .set(shift, lerp(1.535, end.y, q), lerp(distance, end.z, q))
      .applyAxisAngle(up, angle)
      .add(p)
    camera.lookAt(center)
    const field = T.MathUtils.radToDeg(2 * Math.atan(span / (2 * distance)))
    camera.fov = lerp(field, 50 + 7 * (1 - smoothstep(aspect, 0.55, 1.25)), q)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    scene.userData.focalDistance = camera.position.distanceTo(center) - 0.09 * (1 - q)
    scene.userData.aperture = lerp(5.2, 0.492, q)
  }
  function meeting(t: number) {
    const guest = guide.root.position
    const aspect = lens.camera.aspect
    const tall = 1 - smoothstep(aspect, 0.77, 1.15)
    const facing = guide.root.rotation.y
    const x = Math.sin(facing),
      z = Math.cos(facing)
    // Match the actor's eye line. Keep the dialogue beside the speaker or under the hands.
    const push = lens.still ? 0 : 0.066 * Math.exp(-t * 1.15)
    // Keep the hands above the phone dialogue. The Vanara needs more width through the shoulders.
    const wide = region === 'kishkindha' || region === 'shore'
    const width = wide ? 0.917 : region === 'lanka' ? 0.734 : 0.538
    const span = Math.max(0.787 + guide.headroom + 0.317 * tall, Math.min(width / aspect, 2.08)) + push
    const down = Math.min(0.167 + tall * (wide ? 0.384 : 0.241), span * (0.35 + 0.054 * tall) - guide.headroom)
    const offset = Math.min(0.65, span * aspect * 0.222) * (1 - tall)
    center.copy(guest).y += guide.eyeHeight
    anchor.copy(center).add(v(z * offset, -down, -x * offset))
    eye.copy(center).add(v(-x * 2.29 - 0.39 * z, 0.017, -z * 2.29 + 0.39 * x))
    lens.compose(eye, anchor, span, 0.71)
    scene.userData.focalDistance = eye.distanceTo(center) - 0.096
    scene.userData.aperture = 4.1
  }
  function devotion() {
    const p = c.body.p
    const shrine = record.shrine === 'rest' ? points.middle.at : points.places.find((o) => o.id === 'camp')!.at
    const tall = 1 - smoothstep(lens.camera.aspect, 0.54, 1.14)
    const face = turnTo(p, shrine),
      z = Math.cos(face),
      x = Math.sin(face)
    const span = Math.min(3.44, dist(shrine, p) + 0.71)
    center.lerpVectors(p, shrine, 0.427)
    // Show Rama and the fire in profile and keep the left of frame free for the menu.
    center.x += x * 0.272 * span * (1 - tall)
    center.z += z * 0.272 * span * (1 - tall)
    center.y += 0.946 - 0.31 * tall
    eye.set(center.x + 4.368 * z, center.y + 0.436, center.z - 4.368 * x)
    eye.lerpVectors(center, eye, Math.max(0.2, space.ray(center, eye, 0.14) - 0.03))
    lens.compose(eye, center, Math.max(2.79, span * 1.2), span * 1.36)
    scene.userData.focalDistance = eye.distanceTo(center)
    scene.userData.aperture = 1.6
  }
  function update(dt: number) {
    const axis = control?.poll(dt)
    if (!control || pending) return
    panelTime += dt
    const passive =
      mode === 'rest' ||
      mode === 'skills' ||
      mode === 'guide' ||
      mode === 'title' ||
      mode === 'pass' ||
      mode === 'ending'
    if (mode !== 'play' && !passive) return
    changed = true
    clock.now += dt
    const t = clock.now
    if (mode === 'play') {
      if (axis) {
        if (axis.x || axis.y) opening = false
        c.axis(axis.x, axis.y)
      }
      c.update(dt, axis?.sprint)
      if (c.fallen && c.age > 1.734) switchPanel('fallen')
      if (c.body.grounded && c.body.p.y > woods.water + 0.026) safe.copy(c.body.p)
      if (c.body.p.y < space.wadingLimit) {
        const channel = bridge && c.body.p.z < -170 && Math.abs(c.body.p.x) < 14
        c.place(safe, c.yaw)
        c.events.effect('land', c.body.p)
        ui.announce(channel ? 'Align the stones before you cross' : 'Back on dry ground')
      }
      const p = c.body.p
      if (!record.has('checkpoint') && dist(p, points.middle.at) < 6.6 && !c.danger) {
        record.finish('checkpoint', 8)
        record.rest('rest')
        c.flasks = record.flasks
        ui.announce('Wayside shrine reached', 2.11)
        c.events.effect('spark', points.middle.at)
      }
      if (c.danger && !questSeen) {
        questSeen = true
        ui.announce('Guard just before impact')
      }
      points.update(t, dt, c)
      fx.tick(c)
      sound.update(c.danger)
      scene.userData.focalDistance = lens.camera.position.distanceTo(p) + 0.67
      scene.userData.aperture = aim * 0.754 + 0.492
      aim = damp(aim, c.aim, 10, dt)
      if (opening) {
        turn += dt
        portrait(turn / 1.41)
        if (turn >= 1.41) opening = false
      }
    } else {
      const ending = mode === 'ending'
      const kneel = mode === 'rest' || mode === 'skills' || ending
      if (mode === 'pass' || ending) c.yaw = spinToward(c.yaw, 0, 3.85, dt)
      hero.root.rotation.y = c.yaw
      hero.animate({
        time: t,
        age: kneel ? born : panelTime,
        dt,
        phase: 0,
        action: kneel ? 'rest' : 'move',
        weapon: mode === 'title' ? 'bow' : 'travel',
        draw: 0,
        pitch: 0,
        forward: 0,
        side: 0,
        vertical: 0,
        grounded: true,
      })
      born = kneel ? born + dt : 0
      if (mode === 'title') portrait(0)
      if (mode === 'guide') meeting(panelTime)
      if (kneel && !ending) devotion()
      if (mode === 'pass' || mode === 'ending') {
        const q = lens.still ? 1 : smoothstep(panelTime, 0, 3.41)
        const orbit = Math.PI - (ending ? 0.473 : 0.517) * (1 - 0.831 * q)
        center.copy(c.body.p).y += ending ? 0.678 : 1.064
        eye.copy(center).add(v(4.41 * Math.sin(orbit), 0.616 - 0.539 * q, 4.41 * Math.cos(orbit)))
        eye.lerpVectors(center, eye, Math.max(0.12, space.ray(center, eye, 0.168, false, true) - 0.014))
        lens.compose(eye, center, ending ? 2.352 - 0.52 * q : 2.873 - 0.616 * q, ending ? 1.941 : 2.261)
        scene.userData.focalDistance = eye.distanceTo(center)
        scene.userData.aperture = 1.41
      }
    }
    say = damp(say, mode === 'guide' ? 1 : 0, 5.77, dt)
    if (mode !== 'title' && dist(c.body.p, guide.root.position) < 21) {
      guide.root.rotation.y = spinToward(guide.root.rotation.y, turnTo(guide.root.position, c.body.p), 2.63, dt)
      guide.animate(t, say, hero.head.getWorldPosition(eye))
    }
  }
  const portraitLights = [
    { offset: v(1.61, 1.92, -1.32), intensity: 2.46, color: 0xd5e5ff },
    { offset: v(0.81, 2.42, 1.29), intensity: 7.28, color: 0xffd9ae },
  ]
  function prepare() {
    const p = c.body.p
    sun.update(p)
    const introduction = mode === 'title' || opening
    const portrait = introduction || mode === 'guide'
    scene.userData.portrait = mode === 'photo' || introduction || mode === 'guide' || mode === 'rest'
    const portraitAmount =
      mode === 'guide' || mode === 'title' || mode === 'pass' || mode === 'ending'
        ? 1
        : opening
          ? 1 - smoothstep(turn, 0, 0.754)
          : 0
    const subject = mode === 'guide' ? guide.root : hero.root
    modelLight(subject, portrait ? portraitAmount : 0, mode === 'guide' ? guide.eyeHeight : 1.648)
    hero.closeUp(introduction || mode === 'photo')
    sun.sun.intensity = lerp(daylight, Math.min(daylight, 2.26), portrait ? portraitAmount : 0)
    for (const [i, l] of points.lights.entries()) {
      const marker = i ? points.middle.at : points.places.find((o) => o.id === 'camp')!.at
      l.color.setHex(0xffa428)
      l.position.copy(marker).y += 1.405
      l.intensity = dist(marker, p) < 8 ? 18.65 + 1.451 * Math.sin(clock.now * 13.5) : 0
      if (portrait && portraitAmount > 0) {
        // Fade each source out before moving it back to the shrine. Keep it away from the skin.
        const light = portraitLights[i]
        if (portraitAmount > 0.28) {
          l.position.copy(light.offset).applyQuaternion(subject.quaternion).add(subject.position)
          l.intensity = light.intensity * smoothstep(portraitAmount, 0.28, 1)
          l.color.setHex(light.color)
        } else l.intensity *= 1 - smoothstep(portraitAmount, 0, 0.28)
      } else if (portraitAmount > 0) {
        const q = v(i ? -1.247 : 1.323, i ? 2.294 : 2.176, i ? 0.693 : -1.663)
        q.applyQuaternion(subject.quaternion).add(subject.position)
        l.position.lerp(q, portraitAmount)
        l.color.setHex(i ? 0xffb45f : 0xffe3c3)
        l.intensity = lerp(l.intensity, i ? 9.78 : 10.84, portraitAmount)
      }
    }
    hero.root.visible = mode !== 'guide' && (mode === 'title' || opening || lens.camera.position.distanceTo(p) > 0.893)
    guide.root.visible = mode !== 'title' && dist(p, guide.root.position) < 35
    if (guide.root.visible && mode !== 'guide') {
      // Let the camera pass a guide without pushing it into Rama's back.
      const eye = lens.camera.position
      const target = p.clone().add(v(0, 1.267, 0))
      const line = target.sub(eye)
      const offset = guide.root.position
        .clone()
        .add(v(0, 1.27, 0))
        .sub(eye)
      const u = clamp(offset.dot(line) / Math.max(0.001, line.lengthSq()), 0, 1)
      if (offset.addScaledVector(line, -u).length() < 0.46) guide.root.visible = false
    }
    woods.update(clock.now, 0, p, lens.camera)
    fauna.update(clock.now, 0, p, lens.camera)
    ruins.update(clock.now, p)
    fx.update(c)
    ui.update(points.nearby(p))
  }
  function pause() {
    if (mode === 'play' && !c.fallen) switchPanel('pause')
  }
  return {
    scene,
    camera: lens.camera,
    mount() {
      host.canvas.parentElement!.append(ui.root)
      cameraMode = studio(ui.root, host.canvas, scene, c, () => switchPanel('play'))
      window.addEventListener('storage', checkSave)
      control = input(host.canvas, ui.root, {
        active: () => mode === 'play',
        button,
        look: (dx, dy) => {
          if (mode !== 'play') return
          opening = false
          const speed = c.aiming ? 0.514 : 1
          if (c.lock && Math.abs(dx) > 0.145) c.lock = undefined
          if (!c.lock) lens.look(speed * dx, speed * dy)
        },
        zoom: (delta) => {
          lens.zoom = clamp(lens.zoom + delta, 2.736, 6.742)
        },
      })
      if (checkSave()) return
      if (!title) record.travel(region)
      switchPanel(mode)
      if (title) update(0)
      ui.location()
      sound.activate()
    },
    suspend: pause,
    playing: () => mode === 'play',
    needsRender: () => changed || (mode === 'photo' && !!cameraMode?.needsRender()),
    beforeRender: prepare,
    afterRender() {
      changed = false
      cameraMode?.capture()
    },
    update,
    resize(w, h) {
      lens.resize(w, h)
      if (mode === 'title') portrait(0)
      else if (mode === 'photo') cameraMode?.ensure()
      else if (mode === 'guide') meeting(panelTime)
      else {
        lens.follow(0, c.body, c.lock?.body, c.aim, c.speed, c.running, 0)
        if (opening) portrait(turn / 1.41)
      }
      prepare()
    },
    key() {},
    pointer() {},
    state() {
      const at = points.nearby(c.body.p),
        goal = points.goal()
      const next = points.waypoint(c.body.p, goal.at)
      const xyz = (p: T.Vector3) => p.toArray().map(suffix)
      return {
        mode,
        region,
        title: chapterName(),
        coordinates: 'Metres, +Y up, north is -Z. Forward yaw 0. Positive yaw turns left.',
        time: suffix(c.time),
        player: {
          position: xyz(c.body.p),
          velocity: xyz(c.body.velocity),
          yaw: suffix(c.yaw),
          hp: c.hp,
          maxHp: record.hp,
          stamina: suffix(c.stamina),
          flasks: c.flasks,
          grounded: c.body.grounded,
          action: c.action,
          phase: suffix(c.phase),
          draw: suffix(c.charge),
          locked: c.lock?.id,
          footfalls: hero.footfall?.count,
          immune: c.immune,
        },
        goal: {
          ...goal,
          at: xyz(goal.at),
          via: next === goal.at ? undefined : xyz(next),
          distance: suffix(dist(c.body.p, goal.at)),
        },
        available: at ? { id: at.id, action: at.prompt } : null,
        places: points.places.map((p) => ({ id: p.id, kind: p.kind, at: xyz(p.at) })),
        save: record.state(),
        next: regions.indexOf(region) + 1,
        persistent: record.persistent,
        camera: {
          eye: xyz(lens.camera.position),
          yaw: suffix(lens.yaw),
          pitch: suffix(lens.pitch),
          fov: suffix(lens.camera.fov),
          subject: lens.project(c.body.p.clone().add(v(0, 1.324, 0))),
        },
        foes: enemies
          .filter((e) => e.enabled)
          .map((e) => ({
            id: e.id,
            kind: e.kind,
            hp: e.hp,
            max: e.maximum,
            action: e.action,
            phase: suffix(e.phase),
            position: xyz(e.body.p),
            distance: suffix(dist(c.body.p, e.body.p)),
            active: e.aware,
            windup: e.tell,
          })),
        arrows: c.shots.map((s) => ({
          kind: s.type,
          position: xyz(s.p),
          velocity: xyz(s.velocity),
          source: s.enemy?.id ?? 'rama',
        })),
        stones: bridge?.state(),
        choices:
          mode === 'play'
            ? undefined
            : [...ui.root.querySelectorAll<HTMLButtonElement>('[data-link]')].map((b) => [
                b.dataset.link,
                b.innerText,
                b.disabled,
              ]),
      }
    },
    dispose() {
      window.removeEventListener('storage', checkSave)
      cameraMode?.dispose()
      control?.dispose()
      ui.root.remove()
      sound.dispose()
      for (const f of enemies) f.actor.dispose()
      fauna.dispose()
      guide.dispose()
      hero.dispose()
      ruins.dispose()
      woods.dispose()
    },
  }
  function chapterName() {
    return points.chapter.place
  }
}
