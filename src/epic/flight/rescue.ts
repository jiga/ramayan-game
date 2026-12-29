import * as T from 'three'
import { type Sky, type Level, clamp, cursor, held, marker, n, smoothstep } from './sky'
import { vec } from '../../bow/art'
import { sunlight, valley } from './world'
import { raptor } from './raptor'
import { Batch, rod } from '../../bow/shape'
import { towerKit } from '../../bow/citadel'
import { scales, serpent } from './serpent'
import { chariot, passenger, regalia } from './craft'

export async function jatayu(sky: Sky): Promise<Level> {
  const { host, scene } = sky
  const [s, light] = await Promise.all([regalia(), sunlight(sky), valley(sky)])
  const { root: car, wheels, look } = await chariot(s)
  const bird = raptor(s.gold)
  scene.add(car, bird.root)
  const fittings = [
    vec(-0.94, -0.225, 0.98),
    vec(0.94, -0.225, 0.98),
    vec(1.33, 1.55, 0.724),
    vec(-1.33, 1.55, 0.724),
  ].map((pin, i) => {
    const bolt = new T.Mesh(
      new T.SphereGeometry(0.092, 12, 8),
      new T.MeshStandardMaterial({
        color: 0xffbe34,
        emissive: 0xf46c00,
        emissiveIntensity: 1.43,
        roughness: 0.31,
        metalness: 0.83,
      }),
    )
    bolt.position.copy(pin)
    car.add(bolt)
    return { pin, bolt, at: vec(), mark: marker(sky, 0.288), broken: -1, wheel: i < 2 ? wheels[i] : undefined }
  })
  const good = (i: number) => fittings[i].broken < 0
  let score = 0,
    selected = 0,
    strike = -1,
    start = 0,
    phase = 0,
    hit = -9,
    gap = 0
  const limit = 19
  function attack(i: number) {
    if (strike >= 0 || i < 0 || !good(i)) return
    strike = selected = i
    start = sky.time
    host.sound('whoosh', 0.67)
  }
  return {
    pointer(phase, u, v) {
      if (phase !== 'down') return
      const open = fittings.filter((f) => f.broken < 0)
      const i = sky.nearest(
        u,
        v,
        open.map((f) => f.at),
        0.071,
      )
      if (i >= 0) attack(fittings.indexOf(open[i]))
      else host.sound('wind', 0.53)
    },
    key(code, down) {
      if (!down || strike >= 0) return
      if (held(code)) attack(selected)
      else selected = cursor(code, selected, fittings.length, good)
    },
    update(dt) {
      const t = sky.time,
        d = sky.elapsed * 1.92,
        tall = sky.narrow
      const lift = clamp(t - start, 0, 1)
      const reach = strike < 0 ? 0 : smoothstep(lift, 0.036, 0.524) * (1 - smoothstep(lift, 0.54, 0.991))
      const crash = sky.ending && score === fittings.length ? 1.47 + sky.after : 0
      const shock = Math.exp(-6 * (t - hit))
      car.position.set(
        1.36 + d - 0.97 * tall + 0.36 * Math.sin(0.92 * t),
        0.077 + 0.249 * Math.sin(t * 1.85) + 0.33 * tall - 3 * crash ** 2,
        -0.69,
      )
      car.rotation.set(
        0.073 * Math.sin(t * 1.96),
        -0.203 + 0.089 * Math.sin(1.32 * t),
        0.07 * Math.cos(t * 1.41) - shock * 0.133 - 0.4 * crash,
      )
      look(t)
      car.updateMatrixWorld()
      const focus = vec(d + 0.08, 0.347, -0.04)
      const span = Math.max(6.73, (9.12 - tall * 2.61) / sky.aspect)
      sky.frame(vec(d + 1.25, 2.155, 9.76 + 0.528 * (span - 6)), focus, span)
      light.follow(focus)
      for (let i = 0; i < fittings.length; i++) {
        const f = fittings[i]
        f.at.copy(f.pin).applyMatrix4(car.matrixWorld)
        f.mark.root.visible = good(i)
        f.mark.update(f.at, selected === i, 1 + 0.05 * tall)
        if (f.wheel) {
          const age = good(i) ? 0 : t - f.broken
          f.wheel.rotation.z = -t * 3.46 + age * 8
          f.wheel.rotation.x = age * 4
          f.wheel.position.set(f.pin.x - age * 2.4, f.pin.y - 4.905 * age ** 2, 0.791 + age)
          f.wheel.visible = age < 2
        }
      }
      const dive = strike >= 0 ? Math.sin(lift * Math.PI * 2) : 0
      phase += dt * (4.65 + reach * 3)
      const pitch = 0.101 * Math.sin(t * 1.97) - dive * 0.521
      bird.root.scale.setScalar(1.168)
      bird.root.rotation.set(
        pitch,
        -1.452 + 0.169 * Math.sin(t * 1.23) + 0.377 * reach,
        -0.407 + 0.181 * Math.cos(t) - 0.46 * dive,
        'YXZ',
      )
      bird.fly(phase, 0.58 - 0.358 * reach, 0.416 * dive)
      const home = vec(d - 2.07 + tall * 0.897, -0.025 + 0.339 * Math.cos(phase - 0.5) - tall * 1.61, 1.566)
      const beak = bird.beak.clone().multiplyScalar(bird.root.scale.x).applyQuaternion(bird.root.quaternion)
      bird.root.position.copy(home)
      if (strike >= 0) {
        const f = fittings[strike]
        bird.root.position.lerp(f.at.clone().sub(beak), reach)
        bird.root.position.y += dive ** 2 * 0.326
        bird.root.position.z += 0.475 * dive ** 2
        const distance = beak.add(bird.root.position).distanceTo(f.at)
        if (good(strike) && distance < 0.116 && sky.active) {
          gap = distance
          hit = f.broken = t
          f.bolt.visible = f.mark.root.visible = false
          sky.burst(f.at)
          host.sound('hit', 0.81 + score * 0.13)
          score++
          selected = cursor('ArrowRight', strike, fittings.length, good)
          if (score === fittings.length)
            sky.end(
              true,
              'The chariot breaks',
              'Jatayu delays Ravana and lives long enough to tell Rama where Sita went.',
              1.47,
            )
        }
        if (lift >= 1) strike = -1
      }
      sky.wind.speed = sky.active ? 19 : 6
      const left = Math.max(0, limit - sky.elapsed)
      if (!left && sky.active)
        sky.end(false, 'The chariot escapes', 'Strike the glowing fittings before Ravana leaves the valley.')
      host.hud({
        goal: 'Fittings ' + score + ' / ' + fittings.length,
        detail: sky.active ? Math.ceil(left) + ' s to escape' : 'Stop Ravana’s chariot',
        hint: host.touch ? 'Tap a lit fitting' : 'Click a fitting or use the arrows and Space',
        progress: 1 - left / limit,
      })
    },
    state() {
      return {
        score,
        goal: fittings.length,
        selected,
        attacking: strike >= 0,
        contactGap: n(gap),
        secondsLeft: n(limit - sky.elapsed),
        fittings: fittings.map((f, i) => ({ ...sky.project(f.at), broken: !good(i) })),
      }
    },
    dispose: light.dispose,
  }
}

export async function garuda(sky: Sky): Promise<Level> {
  const { host, scene } = sky
  const [s, light] = await Promise.all([regalia(), sunlight(sky, true, 8), valley(sky)])
  const build = await towerKit(s)
  const tower = build('tower')
  const b = new Batch()
  for (const x of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const part = tower.clone()
      part.scale.setScalar(2.87 + i * 0.36)
      part.position.set(x * (5.78 + i * 4), -6, -10 - i * 1.74)
      scene.add(part)
    }
    for (let j = -7; j < 4; j++) {
      b.add(s.stone, new T.BoxGeometry(1.52, 0.48, 1.482).translate(1.43 * x, -0.254, 1.492 * j), 0xe4b585)
      b.add(s.frieze, new T.BoxGeometry(0.48, 1.4, 1.48).translate(2.347 * x, -0.38, 1.492 * j), 0xc9935d)
    }
    b.add(s.gold, rod(vec(2.3 * x, 0.32, -6), vec(2.3 * x, 0.32, 5.24), 0.047, 0.047), 0xffb85f)
    b.add(s.gold, rod(vec(1.933 * x, 0, -6), vec(1.933 * x, 0, 5.24), 0.022, 0.022), 0xffb85f)
  }
  for (let j = -7; j < 4; j++)
    b.add(s.stone, new T.BoxGeometry(1.32, 0.49, 1.483).translate(0, -0.245, 1.492 * j), 0xe8c397)
  scene.add(b.build('Rampart'))
  const bird = raptor(s.gold, true)
  scene.add(bird.root)
  const skin = scales()
  const brothers = await Promise.all([passenger('Rama', s), passenger('Lakshmana', s)])
  const bonds = [-1, 1].flatMap((side, i) => {
    const man = brothers[i]
    man.position.set(0.641 * side, 0.181, 0.713)
    man.rotation.x = -Math.PI * 0.5
    scene.add(man)
    return [true, false].map((back) => {
      const { root, head, uncoil } = serpent(skin, s.gold, side, back)
      const base = vec(0.641 * side, 0.246, back ? -0.29 : 0.225)
      scene.add(root)
      return { base, root, head, uncoil, side, at: vec(), mark: marker(sky, 0.176), released: -1, strain: 0 }
    })
  })
  let score = 0,
    selected = 0,
    press = '',
    tug = 0,
    last = -9
  let drag: T.Vector2 | undefined
  const free = (i: number) => bonds[i].released < 0
  const limit = 26
  return {
    pointer(phase, u, v) {
      if (press && press !== 'drag') return
      if (phase === 'down') {
        const open = bonds.filter((f) => f.released < 0)
        const i = sky.nearest(
          u,
          v,
          open.map((f) => f.at),
          0.079,
        )
        if (i < 0) return
        selected = bonds.indexOf(open[i])
        drag = new T.Vector2(u, v)
        press = 'drag'
      }
      if (!drag) return
      if (phase === 'cancel') {
        drag = undefined
        press = ''
        tug = 0
        return
      }
      const x = (u - drag.x) * bonds[selected].side * sky.width
      tug = clamp(x / (0.117 * Math.min(sky.width, sky.height)), 0, 1)
      if (phase === 'up') {
        drag = undefined
        if (tug < 1) {
          press = ''
          tug = 0
        }
      }
    },
    key(code, down) {
      if (press === 'drag') return
      if (held(code)) {
        if (down && !press) press = code
        else if (!down && press === code) press = ''
      } else if (down && !press) selected = cursor(code, selected, bonds.length, free)
    },
    update(dt) {
      const t = sky.time
      const focus = vec(0, 0.345, -0.854)
      const span = Math.max(6.24, 5.48 / sky.aspect)
      const eye = vec(0, 5.99 + 0.31 * span, 3.52 + 0.13 * span)
      sky.frame(eye, focus, span)
      light.follow(focus)
      const motion = press === 'drag' ? tug : press ? 1 : 0
      for (const [i, f] of bonds.entries()) {
        const age = f.released < 0 ? 0 : t - f.released
        if (f.released < 0) {
          const target = i === selected ? motion : 0
          f.strain += clamp(target - f.strain, -dt * 2.4, dt * (press === 'drag' ? 5.2 : 1.34))
        }
        const distance = f.strain
        f.uncoil(distance)
        f.root.position.copy(f.base)
        f.root.position.x += f.side * (0.302 * distance + age * 3.79)
        f.root.position.y += 0.326 * distance + 0.018 * Math.sin(4 * t + i) + age * (4.3 - 4.905 * age)
        f.root.rotation.z = f.side * (0.036 * Math.cos(5 * t + i) - distance * 0.104 - age * 2)
        f.root.visible = age < 1.5
        f.at.copy(f.head).applyQuaternion(f.root.quaternion).add(f.root.position)
        f.mark.root.visible = free(i)
        f.mark.update(f.at.clone().add(vec(0, 0.1, 0.035)), selected === i, 1 + distance * 0.36)
        if (free(i) && distance >= 1 && sky.active) {
          score++
          f.released = last = t
          f.mark.root.visible = false
          sky.burst(f.at, 0xffae29, 0.77)
          host.sound('gate', 0.83 + 0.128 * score)
          selected = cursor('ArrowRight', i, bonds.length, free)
          drag = undefined
          press = ''
          tug = 0
          if (score === bonds.length)
            sky.end(true, 'The brothers rise', 'Garuda frees Rama and Lakshmana from the serpent arrows.', 1.41)
        }
      }
      const lift = Math.exp(-2.1 * (t - last))
      const revived = score === bonds.length ? smoothstep(t - last, 0.1, 1.31) : 0
      for (const man of brothers) {
        man.rotation.x = (-Math.PI / 2) * (1 - revived)
        man.position.y = 0.181 * (1 - revived) + 0.01 * Math.sin(t * 3.3) * revived
      }
      bird.root.position.set(
        0.39 * Math.sin(t * 0.91),
        1.313 + 0.236 * Math.cos(t * 5.21) + lift * 0.13,
        -1.588 + 0.123 * Math.sin(t * 2.44),
      )
      bird.root.scale.setScalar(0.84)
      bird.root.rotation.set(
        -0.217 + 0.102 * Math.cos(t * 5.21),
        Math.PI - 0.244 * Math.sin(t * 0.91),
        0.128 * Math.cos(t * 0.978),
      )
      bird.fly(t * 5.21, 0.72 + 0.12 * lift, 0.23)
      const left = Math.max(0, limit - sky.elapsed)
      if (!left && sky.active) sky.end(false, 'The bonds hold', 'Pull each serpent away from the brothers.')
      host.hud({
        goal: 'Serpents ' + score + ' / ' + bonds.length,
        hint: host.touch
          ? 'Drag a head away from the brothers'
          : 'Drag a head outwards or select with arrows and hold Space',
        detail: sky.active ? Math.ceil(left) + ' s left' : 'Free Rama and Lakshmana',
        progress: press ? bonds[selected].strain : undefined,
      })
    },
    state() {
      return {
        score,
        goal: bonds.length,
        selected,
        secondsLeft: n(limit - sky.elapsed),
        heads: bonds.map((f, i) => ({ ...sky.project(f.at), outward: f.side, pulled: n(f.strain), free: !free(i) })),
      }
    },
    dispose: light.dispose,
  }
}
