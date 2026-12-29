import * as T from 'three'
import { vec, tau } from '../../bow/art'
import { palaceSurfaces } from '../../bow/surfaces'
import { type Sky, type Level, clamp, damp, held, marker, n, pilot, smoothstep } from './sky'
import { hanuman, sea } from './world'
import { leviathan } from './serpent'

async function crossing(sky: Sky, queen: boolean) {
  const [actor, materials] = await Promise.all([hanuman(sky), palaceSurfaces()])
  const shore = await sea(sky, actor.hero)
  const beast = leviathan(materials.gold, queen)
  sky.scene.add(beast.root)
  for (const side of [-1, 1]) {
    shore.island(side * 17, -23, 16, 5)
    shore.island(side * 32, -55, 37, 12)
    shore.island(side * 66, -107, 63, 28)
  }
  shore.island(-5, -77, 29, 6)
  shore.illuminate()
  return { ...actor, shore, beast }
}

export async function surasa(sky: Sky): Promise<Level> {
  const { host } = sky
  const { shore, body, animate, beast } = await crossing(sky, true)
  const breaths = [
    { open: 0.84, close: 1.71 },
    { open: 1.37, close: 2.1 },
    { open: 0.72, close: 1.33 },
  ]
  const halo = sky.light(vec(), 0x75ff8c, 3.74)
  const arc = new T.Mesh(
    new T.RingGeometry(1, 1.035, 120),
    new T.MeshBasicMaterial({ color: 0xffba34, side: T.DoubleSide }),
  )
  sky.scene.add(arc)
  let press = '',
    score = 0,
    mistakes = 0,
    charge = 0,
    size = 0,
    at = -9,
    ring = false
  const breath = () => breaths[Math.min(score, breaths.length - 1)]
  function respond(code: string, down: boolean) {
    if (down) {
      if (!press) {
        press = code
        host.sound('draw', 0.66 + score * 0.15)
      }
      return
    }
    if (code !== press) return
    at = sky.time
    if (ring) {
      score++
      host.sound('gate', 0.92 + score * 0.17)
      sky.burst(body.position, 0x93ffc9)
      if (score === breaths.length)
        sky.end(true, 'A test of wit', 'Hanuman shrinks, passes through Surasa’s mouth and wins her blessing.', 2.13)
      else host.flash(score === 2 ? 'One last breath' : 'Surasa grows')
    } else {
      mistakes++
      host.sound('hurt', 0.79)
      if (mistakes >= 3)
        sky.end(false, 'Surasa blocks the way', 'Hold until the circle turns green. Release before the circle fades.')
      else host.flash(charge < breath().open ? 'Hold a little longer' : 'Release sooner')
    }
    press = ''
    charge = 0
    ring = false
  }
  return {
    pointer(phase) {
      if (phase === 'cancel' && press) {
        press = ''
        charge = 0
        ring = false
      }
      if (phase === 'down' || phase === 'up') respond('touch', phase === 'down')
    },
    key(code, down) {
      if (held(code)) respond(code, down)
    },
    update(dt) {
      const t = sky.time,
        tall = sky.narrow
      const { open, close } = breath()
      if (press && sky.active) {
        charge += dt
        if (charge >= open && !ring) host.sound('chime', 1.33)
        ring = charge >= open && charge <= close
        if (charge > close) respond(press, false)
      }
      const success = score === breaths.length
      const passing = success ? t - at : 0
      const step = Math.min(2, score)
      const targetSize = success ? -0.85 : 0.169 * step + Math.min(1.24, charge * 0.73)
      size = damp(size, targetSize, success ? 9.3 : 5.9, dt)
      const mouth = 0.719 + 0.217 * Math.sin(t * 2.33) + 0.28 * Math.max(0, size) + 0.343 * step
      beast.open(Math.min(1.44, mouth))
      beast.root.position.set(1.77 - 1.33 * tall, 3.42 + 0.156 * Math.sin(t * 1.63) + 0.57 * tall, -1.33 - tall)
      beast.root.rotation.set(
        0.04 + 0.056 * Math.sin(t * 2.21),
        -0.77 + 0.412 * tall,
        0.066 * Math.cos(t * 1.54),
        'YXZ',
      )
      beast.root.scale.setScalar((1.873 + 0.086 * step) * (0.988 - 0.197 * tall))
      const start = vec(-2.03 + 1.124 * tall, 2.864 + 0.154 * Math.sin(t * 2.27) - 1.28 * tall, 1.497 + 0.33 * tall)
      const throat = beast.root.localToWorld(vec(0, -0.125, 1.004))
      const enter = smoothstep(passing, 0.202, 1.021)
      const escape = smoothstep(passing, 1.042, 2.147)
      start.lerp(throat, enter)
      start.lerp(vec(-1.794, 5.4, -3.556), escape)
      start.z += Math.sin(Math.PI * escape) * 2.8
      body.position.copy(start)
      body.scale.setScalar((0.812 + 0.68 * size) * (1 - 0.168 * tall))
      body.rotation.y = -0.963 + 0.39 * tall + 0.836 * escape
      const speed = 6.5 + 13 * enter
      animate(t, -0.21, 0.29 + escape * 0.63, 0.23 * size, speed)
      const focus = vec(0.06 - 0.328 * Math.max(0, size), 3.49 - 0.33 * tall, -0.062)
      const eye = vec(-0.54, 4.462, 9.47 + tall * 3.21)
      const span = Math.max(7.21, (9.52 - 3.26 * tall) / sky.aspect) * (1 + Math.max(0, size) * 0.289)
      sky.frame(eye, focus, span)
      arc.visible = !!press
      arc.position.copy(start)
      arc.quaternion.copy(sky.camera.quaternion)
      arc.scale.setScalar((1.08 + size) * (1 - 0.168 * tall))
      arc.geometry.setDrawRange(0, 6 * Math.floor(120 * Math.min(1, charge / open)))
      arc.material.color.setHex(ring ? 0x49ff72 : 0xffbc30).multiplyScalar(3.34)
      halo.visible = ring
      halo.position.copy(start)
      shore.air.speed = press ? 14 : speed
      shore.air.x = start.x
      shore.air.distance = -start.z
      shore.update()
      if (sky.elapsed > 28 && sky.active)
        sky.end(false, 'The way closes', 'Match the three breaths before Surasa blocks the strait.')
      host.hud({
        goal: 'Breaths ' + score + ' / 3',
        detail: mistakes ? 3 - mistakes + ' chances left' : 'Match Surasa’s size',
        hint: sky.ending
          ? ''
          : ring
            ? score === 2
              ? 'Release now to shrink'
              : 'Release now'
            : press
              ? 'Hold until the circle turns green'
              : host.touch
                ? 'Hold to grow · Release on green'
                : 'Hold the mouse or Space · Release on green',
        progress: Math.min(1, charge / open),
      })
    },
    state() {
      return {
        score,
        goal: breaths.length,
        mistakes,
        holding: !!press,
        green: ring,
        holdSeconds: n(charge),
        releaseWindow: breath(),
        heroScale: n(body.scale.x),
        secondsLeft: n(28 - sky.elapsed),
      }
    },
    dispose: shore.dispose,
  }
}

export async function simhika(sky: Sky): Promise<Level> {
  const { host, scene } = sky
  const { shore, body, animate, beast } = await crossing(sky, false)
  const height = 2.55
  const fly = pilot(sky, vec(0, height, 3.26), 4.86, 3.96, 6.3)
  const shadow = new T.Mesh(
    new T.CircleGeometry(2.04, 72),
    new T.MeshBasicMaterial({
      color: 0x290328,
      transparent: true,
      opacity: 0.53,
      depthWrite: false,
    }),
  )
  shadow.rotation.x = -Math.PI / 2
  const line = new T.Mesh(new T.TorusGeometry(2.04, 0.027, 8, 72), new T.MeshBasicMaterial({ color: 0xea4f6d }))
  line.rotation.x = -Math.PI / 2
  scene.add(line)
  scene.add(shadow)
  const links = [
    [-3.51, 1.67],
    [-3.64, -2.24],
    [0, -3.22],
    [3.61, -1.83],
    [3.46, 2.04],
  ].map(([x, z]) => {
    const at = vec(x, height, z)
    const chain = new T.Mesh(new T.CylinderGeometry(0.019, 0.053, 1, 7), new T.MeshBasicMaterial({ color: 0x65215f }))
    const stone = new T.Mesh(
      new T.OctahedronGeometry(0.245),
      new T.MeshStandardMaterial({
        color: 0xffdb48,
        metalness: 0.63,
        emissive: 0xff7a0c,
        emissiveIntensity: 2.3,
        roughness: 0.26,
      }),
    )
    scene.add(stone, chain)
    return { at, stone, chain, mark: marker(sky, 0.467), broken: false }
  })
  let score = 0,
    loss = 0,
    heat = 0
  const centre = vec(0, height, -0.36)
  const up = vec(0, 1, 0)
  const limit = 31
  body.scale.setScalar(0.54)
  beast.root.scale.setScalar(1.348)
  return {
    pointer: fly.pointer,
    update(dt) {
      const t = sky.time
      const delta = fly.position.clone().sub(centre)
      if (sky.active) centre.add(delta.clone().clampLength(0, dt * (0.789 + 0.112 * score)))
      const inside = delta.length() < 2.04
      if (sky.active && inside) loss += dt
      heat = damp(heat, inside ? 1 : 0, 8, dt)
      const pull = delta
        .clone()
        .normalize()
        .multiplyScalar(-heat * 1.46)
      fly.update(dt, pull)
      fly.face(body)
      const speed = fly.velocity.length()
      animate(t, clamp(fly.velocity.x / 12, -0.6, 0.6), 0.21, (0.49 * speed) / 6, 5 + speed * 3, heat * 0.355)
      const won = score === links.length
      const sink = won ? 1.37 + sky.after : 0
      beast.root.position.set(centre.x, 0.856 + 0.16 * Math.sin(t * 2.31) - sink * sink * 3, centre.z)
      beast.root.rotation.set(-1.152 - 0.12 * heat, 0, 0.046 * Math.sin(t), 'YXZ')
      beast.open(0.72 + 0.132 * Math.sin(t * 3.58) + 0.389 * heat)
      shadow.position.set(centre.x, 0.529, centre.z)
      shadow.material.opacity = (0.48 + 0.26 * heat) * (1 - smoothstep(sink, 0, 0.48))
      line.visible = sink < 0.29
      line.position.copy(centre)
      const focus = vec(0, height, -0.28)
      const eye = vec(0, 13.29 + sky.narrow * 6.82, 6.78 + sky.narrow * 4.237)
      const span = Math.max(11.77, 11.7 / sky.aspect)
      sky.frame(eye, focus, span)
      const source = vec(centre.x, 0.67, centre.z)
      for (const [i, f] of links.entries()) {
        if (f.broken) continue
        f.stone.position.copy(f.at)
        f.stone.rotation.set(t * 2 + i, t * tau * 0.25, 0)
        f.mark.update(f.at, false)
        f.chain.position.copy(source).lerp(f.at, 0.5)
        const axis = f.at.clone().sub(source)
        f.chain.scale.y = axis.length()
        f.chain.quaternion.setFromUnitVectors(up, axis.normalize())
        if (sky.active && f.at.distanceTo(fly.position) < 0.71) {
          score++
          f.broken = true
          f.mark.root.visible = f.chain.visible = f.stone.visible = false
          sky.burst(f.at)
          host.sound('gate', 0.8 + score * 0.13)
          if (score === links.length)
            sky.end(true, 'The shadow lets go', 'Hanuman breaks Simhika’s hold and continues to Lanka.', 1.37)
        }
      }
      if (sky.active && (loss >= 3.35 || sky.elapsed >= limit))
        sky.end(false, 'Simhika catches the shadow', 'Break the gold links and keep clear of the dark circle.')
      shore.air.cover = 0.39
      shore.air.speed = speed * 3
      shore.air.x = fly.position.x
      shore.air.distance = -fly.position.z
      shore.update()
      host.hud({
        goal: 'Links ' + score + ' / ' + links.length,
        detail: inside
          ? 'Escape the shadow'
          : sky.active
            ? Math.ceil(limit - sky.elapsed) + ' s left'
            : 'Break Simhika’s hold',
        hint: host.touch ? 'Drag through the gold links' : 'Drag or use the arrows to reach the gold links',
        progress: 1 - clamp(loss / 3.35, 0, 1),
      })
    },
    state() {
      return {
        score,
        goal: links.length,
        hero: fly.state(),
        shadow: { x: n(centre.x), z: n(centre.z), radius: 2.04, remaining: n(3.35 - loss) },
        secondsLeft: n(limit - sky.elapsed),
        links: links.map((f) => ({ x: f.at.x, z: f.at.z, screen: sky.project(f.at), broken: f.broken })),
      }
    },
    dispose: shore.dispose,
  }
}
