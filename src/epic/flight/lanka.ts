import * as T from 'three'
import { type Sky, type Level, clamp, damp, marker, n, pilot, smoothstep, steer } from './sky'
import { random, vec } from '../../bow/art'
import { Batch, rod } from '../../bow/shape'
import { sootField, plume } from '../../bow/fire'
import { palaceSurfaces } from '../../bow/surfaces'
import { towerKit } from '../../bow/citadel'
import { texture } from '../../setu/materials'
import canopy from '../../landscape/canopy.webp'
import { broadleaf, coconut } from '../../leap/forest'
import { squall } from '../../leap/squall'
import { hanuman, sea, sunlight, valley } from './world'
import { stormCloud } from './cloud'
import { createRama } from './royal'
import { surface } from '../trail/land'

export async function burn(sky: Sky): Promise<Level> {
  const { host, scene } = sky
  const [s, light, actor, leaves] = await Promise.all([
    palaceSurfaces(),
    sunlight(sky, true, 13),
    hanuman(sky, true),
    texture(canopy, true),
    valley(sky),
  ])
  const { body, hero, animate } = actor
  const build = await towerKit(s)
  const models = [build('dome'), build('tower'), build('hall')]
  const rnd = random(503)
  const plaza = new Batch()
  const height = 3.15
  for (let i = -4; i <= 4; i++)
    for (let j = -5; j <= 4; j++) {
      const x = i * 3.47,
        z = j * 3.47
      plaza.add(s.stone, new T.BoxGeometry(3.463, 2, 3.463).translate(x, -1, z), 0xc58968, 2, 2)
      if (Math.abs(i) <= 2 && Math.abs(j) <= 1) continue
      if (Math.abs(i) <= 2 && j >= 2 && i % 2 === 0) {
        plaza.add(s.frieze, new T.BoxGeometry(3.49, 0.414, 3.49).translate(x, 0.204, z), 0xae704b)
        continue
      }
      const hall = models[Math.floor(rnd() * 3)].clone()
      const far = z < -6 || Math.abs(x) > 9 || z > 7
      const size = far ? 0.726 + rnd() * 0.561 : 0.633
      hall.rotation.y = 0.57 * rnd()
      hall.position.set(x, -0.291, z)
      hall.scale.setScalar(size)
      scene.add(hall)
    }
  plaza.add(s.frieze, new T.CylinderGeometry(1.931, 2.132, 1.416, 28).translate(0, 0.627, 0), 0xce8a4c, 6, 1)
  plaza.add(s.gold, new T.TorusGeometry(1.88, 0.085, 8, 52).rotateX(Math.PI / 2).translate(0, 1.331, 0), 0xffc057)
  scene.add(plaza.build('Lanka terraces'))
  const field = sootField()
  const fly = pilot(sky, vec(0, height, 3.611), 6.62, 4.11, 7.21)
  const torch = plume(field, 3, 3.42, 'lamp')
  torch.group.scale.setScalar(0.261)
  const tail = hero.getObjectByName('Tail5')!
  const hip = hero.getObjectByName('Tail0')!
  const ember = sky.light(vec(), 0xff8a19, 1.65)
  const fire = new T.PointLight(0xff8d24, 6, 4.16)
  scene.add(torch.group, fire)
  body.scale.setScalar(0.672)
  const roofs = [
    [-4.45, 2.39],
    [-4.66, -1.888],
    [-1.311, -3.375],
    [2.73, -3.115],
    [4.9, 0.029],
    [3.342, 3.174],
  ].map(([x, z], i) => {
    const roof = models[0].clone()
    roof.position.set(x, -0.03, z)
    roof.scale.setScalar(0.907)
    scene.add(roof)
    const at = vec(x, height, z)
    const flame = plume(field, i * 1.68, 5.71, 'lamp')
    flame.group.rotation.z = Math.PI * 0.491
    flame.group.position.copy(at).setY(height - 0.71)
    flame.group.visible = false
    const halo = sky.light(at, 0xff8115, 3.67)
    halo.visible = false
    scene.add(flame.group)
    return { at, flame, halo, mark: marker(sky, 0.496), lit: -1 }
  })
  const sanctuary = vec(0, height, 0)
  const grove = new T.Group()
  const tree = broadleaf(leaves)
  const palm = coconut(317)
  for (let i = 0; i < 23; i++) {
    const a = i * 2.39996,
      r = 0.28 + 1.06 * rnd()
    const plant = (i % 9 ? tree : palm).clone()
    plant.scale.setScalar(i % 9 ? 1.3 + rnd() * 0.65 : 2.02)
    plant.position.set(r * Math.cos(a), 1.17, r * Math.sin(a))
    plant.rotation.y = a
    grove.add(plant)
  }
  const safe = 1.89
  const rim = new T.Mesh(
    new T.TorusGeometry(safe, 0.048, 8, 68),
    new T.MeshBasicMaterial({ color: new T.Color(0.078, 3.28, 0.39) }),
  )
  rim.rotation.x = -Math.PI / 2
  rim.position.copy(sanctuary)
  const green = new T.PointLight(0x53fe68, 8, 4.25)
  green.position.copy(sanctuary)
  scene.add(grove, rim, green)
  let score = 0,
    scorch = 0
  const limit = 38
  return {
    pointer: fly.pointer,
    update(dt) {
      const t = sky.time
      const focus = vec(0, height - 0.029, 0.238)
      const eye = vec(0, 15.65 + sky.narrow * 7.27, 9.74 + sky.narrow * 4.75)
      const span = Math.max(12.52, 16.31 / sky.aspect)
      sky.frame(eye, focus, span)
      light.follow(focus)
      fly.update(dt)
      fly.face(body)
      const speed = fly.velocity.length()
      animate(t, 0.126, 0.174, 0.315, 7 + speed * 2.81)
      if (dt > 0 || t === 0) hip.rotation.z = 1.26
      // The pilot steers the burning tuft. The visible tail, flame and contact test use one point.
      const tip = tail.localToWorld(vec(0.008, 0.129, -0.046))
      body.position.add(fly.position.clone().sub(tip))
      torch.group.position.copy(fly.position)
      torch.group.quaternion.setFromUnitVectors(
        vec(1, 0, 0),
        vec(-0.13 * fly.velocity.x, 1, -0.13 * fly.velocity.z).normalize(),
      )
      torch.uniforms.t.value = t
      ember.position.copy(fly.position)
      fire.position.copy(fly.position)
      fire.intensity = 5.91 + 1.081 * Math.sin(t * 17.49)
      sky.wind.speed = speed * 2.6
      const danger = fly.position.distanceTo(sanctuary) < safe
      if (sky.active) scorch = clamp(scorch + dt * (danger ? 1 : -0.96), 0, 1)
      rim.material.color.setRGB(0.081 + 3.68 * scorch, 3.28 * (1 - scorch), 0.33)
      for (const [i, f] of roofs.entries()) {
        if (f.lit < 0 && sky.active && f.at.distanceTo(fly.position) < 0.748) {
          f.lit = t
          score++
          sky.burst(f.at)
          f.mark.root.visible = false
          f.halo.visible = f.flame.group.visible = true
          host.sound('whoosh', 0.768 + 0.08 * score)
          if (score === roofs.length)
            sky.end(true, 'The grove is safe', 'Hanuman returns to see Sita before his flight home.')
        }
        f.mark.update(f.at, false)
        if (f.lit < 0) continue
        const size = 0.464 * smoothstep(t - f.lit, 0, 0.46)
        f.flame.group.scale.setScalar(Math.max(0.001, size))
        f.halo.material.opacity = (0.91 + 0.14 * Math.sin(t * 14 + i)) * size * 1.72
        f.flame.uniforms.t.value = t + i * 1.68
      }
      if (sky.active && (scorch >= 1 || sky.elapsed >= limit))
        sky.end(
          false,
          scorch >= 1 ? 'Protect the grove' : 'The flame fades',
          'Follow the rooftops around the green circle.',
        )
      host.hud({
        goal: 'Roofs ' + score + ' / ' + roofs.length,
        detail: danger
          ? 'Leave the grove'
          : sky.active
            ? Math.ceil(limit - sky.elapsed) + ' s left'
            : 'Spare the green grove',
        hint: host.touch ? 'Tap a roof to guide the flame' : 'Click a roof or steer the flame with the arrows',
        progress: scorch > 0 ? 1 - scorch : undefined,
      })
    },
    state() {
      return {
        score,
        goal: roofs.length,
        secondsLeft: n(limit - sky.elapsed),
        flame: fly.state(),
        grove: { radius: safe, at: sky.project(sanctuary), scorch: n(scorch) },
        roofs: roofs.map((f) => ({ x: f.at.x, z: f.at.z, screen: sky.project(f.at), lit: f.lit >= 0 })),
      }
    },
    dispose() {
      light.dispose()
      field.dispose()
    },
  }
}

function bolt(seed: number) {
  const rnd = random(seed)
  const b = new Batch()
  const arc = new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color(2.6, 3.6, 6.5) })
  const main = Array.from({ length: 23 }, (_, i) => vec((rnd() - 0.5) * 0.94, i * 0.85, (rnd() - 0.5) * 0.694))
  for (let j = 0; j < main.length - 1; j++) {
    const a = main[j]
    b.add(arc, rod(a, main[j + 1], 0.059, 0.06, 5), 0xeeffff)
    if (j > 3 && rnd() > 0.48) {
      const sign = rnd() > 0.5 ? 1 : -1
      const m = a.clone().add(vec(0.657 * sign, -0.646, rnd() - 0.5))
      b.add(arc, rod(a, m, 0.032, 0.018, 4), 0x76cfff)
      b.add(arc, rod(m, m.clone().add(vec(0.541 * sign, -1.37, 0.14)), 0.02, 0.005, 4), 0x5392fe)
    }
  }
  return b.build('Lightning', false)
}

export async function homecoming(sky: Sky): Promise<Level> {
  const { host, scene } = sky
  const { body, hero, animate } = await hanuman(sky, true)
  const [shore, rama, stone] = await Promise.all([sea(sky, hero), createRama(), surface('dark_rock_02')])
  const { air } = shore
  const rain = squall(scene)
  const pilot = steer(sky, 6.48, 10.98)
  const gates = [-3.72, 3.84, 0.06, 4.06, -3.74, 0.28, -3.57, 3.64]
  const gap = 2.48
  const finish = 426
  for (let i = 0; i < 15; i++)
    for (const side of [-1, 1]) {
      shore.island(
        side * (29 + 5 * Math.cos(i * 3.4 + side)),
        -i * 34 - 12 + 4 * side,
        14 + (i % 3) * 6,
        6 + Math.sin(i + side) * 3.52 + (i % 3) * 3.7,
        26,
      )
    }
  for (let i = -3; i <= 3; i++) shore.island(i * 19, -finish - 23, 36, 14.3 - Math.abs(i) * 3.2, 29)
  const landing = vec(2.33, 3.69, -finish - 3.91)
  shore.island(landing.x, landing.z, 12, 3.43, 10.28, 0)
  const ruby = new T.Mesh(
    new T.OctahedronGeometry(0.058),
    new T.MeshStandardMaterial({
      color: 0xff263d,
      emissive: 0xff151e,
      emissiveIntensity: 2.3,
      metalness: 0.25,
      roughness: 0.133,
    }),
  )
  const locket = new T.Mesh(
    new T.TorusGeometry(0.073, 0.012, 7, 26),
    new T.MeshStandardMaterial({ color: 0xffc753, metalness: 0.82, roughness: 0.26 }),
  )
  const gem = new T.Group()
  gem.add(ruby, locket)
  gem.position.set(-0.019, 0.034, -0.112)
  gem.rotation.x = -0.62
  gem.scale.setScalar(0.723)
  hero.getObjectByName('WristL')!.add(gem)
  sky.light(vec(), 0xff5232, 0.497, gem)
  const density = sootField()
  const waves = gates.map((opening, i) => {
    const z = -(53 + i * 46)
    const storm = new T.Group()
    storm.position.z = z
    const cloud = stormCloud(density, i * 81)
    cloud.root.scale.set(16.03, 4.63, 6.867)
    cloud.root.position.set(-0.36 * opening, 18.282, -0.527)
    storm.add(cloud.root)
    const bolts = []
    for (const sign of [-1, 1]) {
      const edge = opening + gap * sign
      for (let j = 0; j < 5; j++) {
        const x = edge + sign * (0.46 + j * 2.8)
        if (Math.abs(x) > 10.43) break
        const flash = bolt(i * 778 + j)
        flash.position.set(x, 0, 0.35 * Math.sin(j * 7))
        const glow = sky.light(vec(0, 0.39, 0), 0x88ddff, 5.2, flash)
        const glare = sky.light(vec(0, 5.6, 0), 0x76b5ee, 8, flash)
        storm.add(flash)
        bolts.push({ flash, glow, glare })
      }
    }
    scene.add(storm)
    return { storm, cloud, bolts, opening, distance: -z }
  })
  shore.illuminate()
  // The storm ends at the last opening. Leave a clear approach to the rock above the water.
  const ledge = new T.Group()
  ledge.position.copy(landing)
  const rock = new Batch()
  rock.add(stone, new T.CylinderGeometry(1.255, 2.47, 1.26, 11).translate(0, -0.631, 0), 0xbb9f77, 2, 2)
  ledge.add(rock.build('Rock above the water'), rama.root)
  rama.root.rotation.y = 0.821
  const light = new T.PointLight(0xffdbaa, 14, 8)
  light.position.set(-0.94, 2.69, 2.47)
  ledge.add(light)
  scene.add(ledge)
  const arrival = 3.15
  const target = vec(),
    hand = vec()
  let offerGap = 0
  let distance = 0,
    lives = 3,
    next = 0,
    shock = 0
  const localFlash = new T.PointLight(0x92dcff, 0, 13.32)
  scene.add(localFlash)
  return {
    pointer: pilot.pointer,
    update(dt) {
      const t = sky.time
      const cover = 1 - smoothstep(distance, finish - 83, finish - 21)
      const drift = (Math.sin(distance * 0.081 + t * 0.23) * 3.5 + 0.73 * Math.cos(distance * 0.2)) * cover
      pilot.update(dt, drift)
      const { x, vx, bank } = pilot
      const active = sky.active
      const speed = active ? (18.81 - 0.55 * bank * bank) * smoothstep(sky.elapsed, 0, 1.16) : 0
      distance += speed * dt
      shock = damp(shock, 0, 3.75, dt)
      const gate = waves[next]
      if (active && gate && distance >= gate.distance) {
        if (Math.abs(x - gate.opening) > gap) {
          lives--
          shock = 1
          sky.burst(body.position, 0x66c8ff, 1.36)
          host.sound('rumble', 0.823)
          if (!lives) sky.end(false, 'The storm drives you back', 'Fly between the forks of lightning.')
        } else host.sound('gate', 1 + 0.017 * next)
        next++
      }
      if (sky.active && distance >= finish)
        sky.end(true, 'The jewel reaches shore', 'Hanuman brings Sita’s message to Rama.', arrival)
      const y = 4.93 + 0.412 * Math.sin(distance * 0.082) + 0.14 * Math.cos(t * 2.7) + 0.42 * shock
      const approach = smoothstep(distance, finish - 31, finish)
      const greeting = distance >= finish ? smoothstep(sky.after + arrival, 0, arrival) : 0
      ledge.visible = distance > finish - 85
      if (ledge.visible) rama.animate(t, 0.116 + 0.64 * Math.sin(Math.PI * 0.95 * greeting))
      body.position.set(
        T.MathUtils.lerp(x, 4.05, approach),
        T.MathUtils.lerp(y, 4.638 + 0.057 * Math.sin(t * 2), approach),
        -distance - 2.894 * greeting,
      )
      body.scale.setScalar(1 - 0.459 * approach)
      body.rotation.y = 0.16 * approach + 0.715 * greeting
      const cruise = speed * (1 - approach * 0.82)
      animate(
        t,
        bank * (1 - approach),
        0.18 * Math.cos(distance * 0.078) * (1 - approach) - 0.43 * greeting,
        (0.361 * cruise) / 19,
        cruise,
        shock,
        y,
      )
      // Keep the stone on Hanuman's wrist. Adjust his hover so the jewel meets Rama's palms.
      if (greeting > 0) {
        rama.offering.getWorldPosition(target)
        gem.getWorldPosition(hand)
        body.position.addScaledVector(hand.subVectors(target, hand), smoothstep(greeting, 0.011, 0.986))
        offerGap = gem.getWorldPosition(hand).distanceTo(target)
      }
      const narrow = sky.narrow
      const eye = vec(x * 0.63 + 1.581 * (1 - narrow), y + 2.164 + 1.386 * narrow, -distance + 6.73 + 2.86 * narrow)
      const focus = vec(x * 0.66, 4.741 + 1.388 * narrow, -distance - 10.29)
      const reveal = approach * 0.314 + greeting * 0.686
      eye.lerp(vec(-1.13, 4.42, -distance + 0.231), reveal)
      focus.lerp(vec(2.998, 4.816, -distance - 3.546), reveal)
      const endingFov = (360 * Math.atan(Math.max(3.293, 4.433 / sky.aspect) / (2 * eye.distanceTo(focus)))) / Math.PI
      sky.look(
        eye,
        focus,
        T.MathUtils.lerp(53 + 17 * narrow + 0.126 * speed, endingFov, reveal),
        -0.052 * bank * (1 - approach),
      )
      for (const [i, wave] of waves.entries()) {
        const reach = wave.distance - distance
        wave.storm.visible = reach > -0.58 && reach < 59
        if (!wave.storm.visible) continue
        wave.cloud.update(t)
        for (const [j, { flash, glow, glare }] of wave.bolts.entries()) {
          const f = sky.reduced ? 0.59 : 0.36 + 0.64 * Math.sin(t * 7.34 + j * 3.619 + i) ** 4
          flash.rotation.y = Math.sin(t * 0.58 + i) * 0.48
          glow.material.opacity = 0.54 + 0.42 * f
          glare.material.opacity = f * 0.817
        }
      }
      localFlash.position.copy(body.position).add(vec(0, 2, -1.641))
      localFlash.intensity = sky.reduced ? 0 : shock * 29
      air.x = x
      air.vx = vx
      air.distance = distance
      air.bank = bank
      air.speed = cruise
      air.drift = drift
      air.cover = 0.923 * cover
      rain(air, dt)
      shore.update()
      const toward = waves[next]
      const direction = toward
        ? Math.abs(x - toward.opening) < gap * 0.77
          ? 'Hold course'
          : x < toward.opening
            ? 'Steer right'
            : 'Steer left'
        : 'Reach the shore'
      if (distance >= finish) return host.hud({ goal: '', detail: '', hint: '' })
      host.hud({
        goal: 'Jewel · ' + Math.max(0, Math.ceil(finish - distance)) + ' m',
        detail: lives + ' chances left',
        hint: active
          ? direction
          : host.touch
            ? 'Drag left or right between the bolts'
            : 'Drag or use ← and → to avoid lightning',
        progress: clamp(distance / finish, 0, 1),
      })
    },
    state() {
      const wave = waves[next]
      return {
        distance: n(distance),
        length: finish,
        hero: pilot.state(),
        speed: n(air.speed),
        lives,
        passed: next,
        greeting: distance >= finish,
        offerGap: distance >= finish ? n(offerGap) : null,
        next: wave
          ? { left: n(wave.opening - gap), right: n(wave.opening + gap), distance: n(wave.distance - distance) }
          : null,
      }
    },
    dispose() {
      rama.dispose()
      shore.dispose()
      density.dispose()
    },
  }
}
