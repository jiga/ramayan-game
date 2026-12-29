import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { type Sky, type Level, held, n, damp, smoothstep } from './sky'
import { sea, sunlight, valley } from './world'
import { regalia, passenger } from './craft'
import { vec, tau, random } from '../../bow/art'
import { Batch, jewel, patch, turn } from '../../bow/shape'
import { cliffs } from '../../leap/terrain'
import { broadleaf, coconut } from '../../leap/forest'
import { texture } from '../../setu/materials'
import leaves from '../../landscape/canopy.webp'
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'
import { loadVanara } from '../../setu/crew'

type Costume = Awaited<ReturnType<typeof regalia>>

async function troop(scene: T.Scene, s: Costume, center: T.Vector3, count: number) {
  const source = await loadVanara()
  const members = Array.from({ length: count }, (_, i) => {
    // The leader receives a crown. Keep his attachments out of the template.
    const model = clone(source)
    model.traverse((node) => {
      if (!(node instanceof T.Mesh)) return
      node.castShadow = node.receiveShadow = true
      if (node.material.name === 'silk') {
        node.material = node.material.clone()
        node.material.color.setHex([0xffb22e, 0xff6632, 0x42a9ab, 0xb25d23, 0xffd867][i])
      }
    })
    const angle = i % 2 === 0 ? i * 0.538 : -(i + 1) * 0.512
    model.position.set(center.x + Math.sin(angle) * 1.914, center.y - 0.002, center.z - 1.45 * Math.cos(angle))
    model.rotation.y = -angle * 0.637
    model.scale.setScalar(i ? 0.61 : 0.82)
    const head = model.getObjectByName('Head')!
    if (i === 0) {
      const b = new Batch()
      b.add(
        s.gold,
        turn(
          [
            [0.128, 0.119],
            [0.162, 0.151],
            [0.176, 0.123],
            [0.255, 0.079],
            [0.271, 0.094],
            [0.344, 0.001],
          ],
          17,
        ),
        0xffc244,
      )
      head.add(b.build('Sugriva’s crown'))
    }
    scene.add(model)
    return {
      head,
      arm: model.getObjectByName(i % 2 ? 'ArmL' : 'ArmR')!,
      elbow: model.getObjectByName(i % 2 ? 'ElbowL' : 'ElbowR')!,
    }
  })
  return (t: number) => {
    for (const [i, { head, arm, elbow }] of members.entries()) {
      head.rotation.x = -0.543 + 0.076 * Math.cos(3 * t + i)
      head.rotation.y = Math.sin(t * 1.4) * 0.318
      arm.rotation.x = -1.467 - 0.422 * Math.sin(t * 3.6 + i)
      elbow.rotation.x = -0.777 + 0.166 * Math.cos(t * 4.174 + i)
    }
  }
}

function silkBundle(s: Costume) {
  const b = new Batch()
  b.add(
    s.brocade,
    turn(
      [
        [-0.314, 0.012],
        [-0.311, 0.129],
        [-0.268, 0.201],
        [-0.218, 0.222],
        [-0.097, 0.157],
        [-0.014, 0.045],
        [0.041, 0.077],
        [0.109, 0.159],
        [0.124, 0.045],
      ],
      28,
    ),
    0xffd791,
  )
  b.add(s.gold, new T.TorusGeometry(0.079, 0.031, 7, 23).rotateX(Math.PI / 2), 0xffc440)
  for (let i = 0; i < 17; i++) {
    const a = (i * tau) / 17
    b.add(
      s.gold,
      jewel(vec(Math.sin(a) * 0.213, -0.184 - 0.044 * Math.sin(a * 2), Math.cos(a) * 0.213), 0.034, 0.041, 0.034),
      i % 5 === 0 ? 0x288479 : 0xffcd66,
    )
  }
  return b.build('Ornaments wrapped in silk')
}

export async function jewels(sky: Sky): Promise<Level> {
  const { host, scene } = sky
  const [s, light, rocks, canopy] = await Promise.all([
    regalia(),
    sunlight(sky, false, 11),
    cliffs(),
    texture(leaves, true),
    valley(sky),
  ])
  const target = vec(0.96, -1.512, 0.213),
    radius = 1.29
  const group = new T.Group()
  const [sita, ravana] = await Promise.all([passenger('Sita', s, true), passenger('Ravana', s, true)])
  sita.position.set(-0.262, -0.055, 0.232)
  sita.rotation.set(0.083, -0.342, 0.136)
  ravana.rotation.set(-0.176, -0.128, -0.067)
  ravana.scale.setScalar(1.13)
  const shoulder = sita.localToWorld(vec(0.167, 1.222, 0.023))
  const grip = ravana.getObjectByName('Palm')!.getWorldPosition(vec())
  ravana.position.copy(shoulder.sub(grip))
  group.add(sita, ravana)
  const silk = silkBundle(s)
  const hand = sita.getObjectByName('Palm')!
  const shine = sky.light(vec(0, -0.13, 0), 0xffb222, 1.431, silk)
  scene.add(group, silk)
  const wave = await troop(scene, s, target, 5)
  const hill = rocks[1]
  hill.position.set(target.x, target.y - 8.274, target.z - 0.365)
  hill.scale.set(9.49, 8.3, 9.627)
  hill.receiveShadow = hill.castShadow = true
  const noise = new ImprovedNoise()
  const plateau = patch(91, 37, (u, v) => {
    const a = tau * u
    const r = (1 - v) * (4.711 + 0.388 * Math.cos(4 * a) + 0.146 * Math.sin(13 * a))
    const x = Math.sin(a) * r,
      z = Math.cos(a) * r
    const fall = Math.max(0, r - 2.389)
    const cliff = fall ** 1.61 * (1.176 + 0.48 * noise.noise(x * 2, 1.056, z * 1.63) + 0.069 * Math.sin(22 * a))
    return vec(x, -cliff, z)
  })
  const { position, uv } = plateau.attributes
  const colors = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
  for (let j = 0; j < position.count; j++) {
    const x = position.getX(j),
      y = position.getY(j),
      z = position.getZ(j)
    const moss = smoothstep(y, -0.429, 0.056) * (0.58 + 0.37 * noise.noise(x * 1.43, z * 0.874, 44.74))
    colors.setXYZ(j, 1.612 - moss, 1.526 + moss, 1.035 - 0.57 * moss)
    uv.setXY(j, x * 0.36, (z - y) * 0.358)
  }
  plateau.setAttribute('color', colors)
  const cliff = new T.Mesh(plateau, hill.material)
  cliff.receiveShadow = cliff.castShadow = true
  cliff.position.copy(target)
  scene.add(hill, cliff)
  const rnd = random(372)
  const tree = broadleaf(canopy)
  const palm = coconut(163)
  for (let i = 0; i < 46; i++) {
    const a = i * 2.39996,
      r = 2.429 + rnd() * 0.85
    const stem = tree.clone()
    stem.position.set(target.x + r * Math.cos(a), target.y - 0.22 - (r - 2.389) ** 1.61, target.z + r * Math.sin(a))
    stem.scale.setScalar(0.381 + rnd() * 0.661)
    stem.rotation.y = a
    scene.add(stem)
  }
  palm.position.set(target.x + 1.971, target.y - 0.125, target.z - 1.315)
  palm.scale.setScalar(2.633)
  scene.add(palm)
  const guide = new T.Mesh(new T.TorusGeometry(radius, 0.048, 7, 64), new T.MeshBasicMaterial())
  guide.position.copy(target).y += 0.036
  guide.rotation.x = -Math.PI / 2
  scene.add(guide)
  const release = vec(),
    velocity = vec(),
    wind = vec(-0.174, -9.81, 0.157)
  let launch = -1,
    tries = 0,
    landed = false,
    landingX = 0,
    landingZ = 0,
    safe = false
  const base = target.y + 0.314
  function drop() {
    if (launch >= 0 || sky.ending) return
    launch = sky.time
    release.copy(silk.position)
    tries++
    host.sound('wind', 1.38)
  }
  const trajectory = (t: number) =>
    release
      .clone()
      .addScaledVector(velocity, t)
      .addScaledVector(wind, 0.5 * t * t)
  return {
    pointer(phase) {
      if (phase === 'down') drop()
    },
    key(code, down) {
      if (down && held(code)) drop()
    },
    update() {
      const t = sky.time
      const a = t * 0.728 - 1.214
      group.position.set(3.68 * Math.sin(a), 3.175 + 0.198 * Math.sin(t * 1.728), -0.139)
      sita.getObjectByName('Head')!.rotation.x = 0.479 + 0.125 * Math.cos(t)
      ravana.getObjectByName('Head')!.rotation.y = -0.332 + 0.112 * Math.sin(t * 2.04)
      const eye = vec(0.037, 3.837, 11.476 + 5.141 * sky.narrow)
      const focus = vec(0, 1.896, 0)
      const span = Math.max(10.137, 11.45 / sky.aspect)
      sky.frame(eye, focus, span)
      light.follow(focus)
      wave(t)
      if (launch < 0) {
        hand.getWorldPosition(silk.position)
        release.copy(silk.position)
        velocity.set(3.68 * 0.728 * Math.cos(a), 0.198 * 1.728 * Math.cos(t * 1.728), 0)
        silk.rotation.set(0.056 * Math.sin(4 * t), t * 0.37, 0.124 * Math.sin(t * 3.63))
        const flight = (velocity.y + Math.sqrt(velocity.y ** 2 + 19.62 * (release.y - base))) / 9.81
        const p = trajectory(flight)
        landingX = p.x
        landingZ = p.z
        safe = Math.hypot(p.x - target.x, p.z - target.z) <= radius
      } else if (!landed) {
        const age = t - launch
        silk.position.copy(trajectory(age))
        silk.rotation.set(age * 2.541, age * 3.173, age * 4.161)
        if (silk.position.y <= base) {
          const aim = Math.hypot(landingX - target.x, landingZ - target.z)
          if (safe || aim < 2.41 || silk.position.y < target.y - 1.14) {
            landed = true
            if (aim < 2.41) {
              silk.position.set(landingX, base - 0.096, landingZ)
              silk.rotation.set(0, 1.23, -1.49)
            }
            if (safe) {
              sky.burst(silk.position)
              host.sound('chime', 1.32)
              sky.end(true, 'A sign for Sugriva', 'The vanaras see Sita’s ornaments land beside them.', 1.32)
            } else {
              host.sound('stone', 0.669)
              if (tries >= 3)
                sky.end(false, 'The bundle misses', 'Watch the gold ring. Drop the bundle when the ring turns green.')
              else host.flash(landingX < target.x ? 'Too far left' : 'Too far right')
            }
          }
        }
      } else if (!sky.ending && t - launch > 1.733) {
        launch = -1
        landed = false
      }
      guide.material.color.setHex(safe ? 0x52ff82 : 0xffbe31).multiplyScalar(2.627)
      shine.material.opacity = 0.87 + 0.12 * Math.cos(t * 4.8)
      host.hud({
        goal: 'Sita’s ornaments',
        detail: launch >= 0 ? 'Watch the bundle' : safe ? 'Release now' : 3 - tries + ' chances left',
        hint:
          launch >= 0
            ? ''
            : host.touch
              ? 'Tap when the ring turns green'
              : 'Click or press Space when the ring turns green',
      })
    },
    state() {
      return {
        tries,
        landed,
        falling: launch >= 0 && !landed,
        readyToDrop: launch < 0,
        onTarget: safe,
        bundle: { ...sky.project(silk.position), height: n(silk.position.y - base), vx: n(velocity.x) },
        target: { x: target.x, z: target.z, radius },
        forecast: { x: n(landingX), z: n(landingZ) },
      }
    },
    dispose: light.dispose,
  }
}

export async function vibhishana(sky: Sky): Promise<Level> {
  const { host, scene } = sky
  const s = await regalia()
  const [leader, companion, rama] = await Promise.all([
    passenger('Vibhishana', s, true),
    passenger('Companion', s, true),
    passenger('Rama', s),
  ])
  const shore = await sea(sky, leader)
  scene.add(leader)
  const escort = [-1, 1, -1, 1].map((side, i) => {
    const model = i === 0 ? companion : clone(companion)
    model.scale.setScalar(0.876)
    scene.add(model)
    return { model, side, rear: i > 1 }
  })
  const finish = 272
  for (let j = 0; j < 11; j++)
    for (const side of [-1, 1]) {
      shore.island(side * (23 + 4 * Math.sin(3 * j + side)), -j * 29, 18.4, 11.6 + 6 * Math.sin(j + side), 29)
    }
  const rocks = await cliffs()
  const stone = rocks[0].material
  const rnd = random(37)
  const fault = new ImprovedNoise()
  const passes = [true, false, true, false, false, true, false].map((close, i) => {
    const distance = 38 + 32.31 * i
    const height = (x: number, z: number) => {
      const r = close ? Math.abs(x) - 6.801 : x
      const fold = fault.noise(x * 0.62 + 0.692, z * 0.47, i + 0.285)
      const e = (r / (close ? 4.21 : 4.08)) ** 2 + (z / (4.847 + 0.383 * i)) ** 2
      const shelf = Math.max(0, 1.17 - e) * (0.83 * fold + 0.271 * fault.noise(3 * x, z * 2.51, 18.713))
      const slope = close ? 8.67 + 0.892 * Math.sin(x + i) : 4.979
      return slope * Math.exp(-1.42 * e ** 1.297) + shelf - 0.632 - 1.4 * smoothstep(Math.abs(x), 10.24, 12)
    }
    const shape = patch(121, 54, (u, v) => {
      const x = 24 * u - 12,
        z = 23 * (0.5 - v)
      return vec(x, height(x, z), z)
    })
    const { position, uv } = shape.attributes
    const color = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
    for (let j = 0; j < position.count; j++) {
      const moss = smoothstep(position.getY(j), 2, 4.22)
      const tone = 1.329 + rnd() * 0.58
      color.setXYZ(j, tone * (1 - 0.56 * moss), tone, tone * (1 - 0.72 * moss))
      uv.setXY(j, uv.getX(j) * 6, uv.getY(j) * 4)
    }
    shape.setAttribute('color', color)
    const rock = new T.Mesh(shape, stone)
    rock.position.z = -distance
    rock.castShadow = rock.receiveShadow = true
    rock.layers.enable(3)
    scene.add(rock)
    return { distance, close, height, hit: false }
  })
  const beach = vec(0, 0.648, -finish - 6.216)
  const b = new Batch()
  b.add(
    s.stone,
    turn(
      [
        [-2, 18],
        [-0.108, 11],
        [0.331, 8],
        [0.648, 6.1],
        [0.648, 0.001],
      ],
      29,
    ).translate(0, 0, beach.z),
    0xe3c490,
    10,
    4,
  )
  scene.add(b.build('Rama’s camp'))
  rama.position.copy(beach)
  scene.add(rama)
  const welcome = await troop(scene, s, beach.clone().add(vec(3.24, 0, -0.621)), 3)
  const palm = coconut(47)
  for (const side of [-1, 1])
    for (let i = 0; i < 6; i++) {
      const p = palm.clone()
      p.position.set(side * (3.56 + i * 0.753), 0.596 - i * 0.073, beach.z - 2.71)
      p.scale.setScalar(3.17 + 1.11 * Math.sin(i + side))
      scene.add(p)
    }
  for (let i = -2; i <= 2; i++) shore.island(i * 19, beach.z - 21, 24.41, 9.371, 27)
  shore.illuminate()
  let distance = 0,
    fold = 0,
    force = 0,
    lives = 3,
    next = 0,
    shake = 0
  return {
    update(dt) {
      const t = sky.time
      const pace = sky.active
        ? 13.79 * smoothstep(sky.elapsed, 0, 0.991) * (1 - 0.42 * smoothstep(distance, finish - 19, finish))
        : 0
      if (sky.active) {
        distance += pace * dt
        force += ((Number(sky.holding) - fold) * 46 - 12.3 * force) * dt
        fold += force * dt
      }
      shake = damp(shake, 0, 4.8, dt)
      const touchdown = smoothstep(distance, finish - 23, finish)
      const pass = passes[next]
      const at = distance - (pass?.distance ?? 0)
      for (const [i, { model, side, rear }] of escort.entries()) {
        const x = side * ((rear ? 4.894 : 3.458) * (1 - fold) + (rear ? 1.786 : 0.846) * fold)
        const y = 2.394 + 0.139 * Math.sin(t * 2.377 + i) + shake - 0.793 * touchdown
        const trail = rear ? 3.361 : 1.25
        model.position.set(x, y, trail - distance)
        model.rotation.set(0.997 * (1 - touchdown), Math.PI + 0.131 * force * side, side * 0.132 + 0.123 * force, 'YXZ')
        if (pass && sky.active && !pass.hit && Math.abs(at - trail) < 6 && pass.height(x, trail - at) > y) {
          pass.hit = true
          lives--
          shake = 1
          sky.burst(model.position, 0x91defc)
          host.sound('splash', 0.768)
          host.flash(pass.close ? 'Draw closer' : 'Spread out')
          if (!lives)
            sky.end(false, 'The party scatters', 'Hold for a narrow gap. Release to fly around a single rock.')
        }
      }
      if (pass && at > 8.11) {
        next++
        if (!pass.hit) host.sound('gate', 0.918 + 0.083 * next)
      }
      if (distance >= finish && sky.active)
        sky.end(true, 'A place of refuge', 'Rama welcomes Vibhishana and his four companions.')
      leader.position.set(0, 5.727 + 0.19 * Math.sin(t * 2.144) - touchdown * 4.32, -distance)
      leader.rotation.set(0.973 * (1 - touchdown), Math.PI, 0.107 * force, 'YXZ')
      const eye = vec(0, 8.546 + sky.narrow * 2.482, 11.491 + sky.narrow * 9.373 - distance)
      const focus = vec(0, 3.916, -distance - 2.638)
      sky.look(eye, focus, 49 + 23.92 * sky.narrow)
      shore.air.distance = distance
      shore.air.speed = pace
      shore.air.cover = 0.337 * (1 - touchdown)
      shore.update()
      welcome(t)
      const current = passes[next]
      host.hud({
        goal: 'Passes ' + next + ' / ' + passes.length,
        detail: lives + ' chances left',
        hint: !current
          ? 'Rama’s camp'
          : current.close
            ? host.touch
              ? 'Hold to fly close'
              : 'Hold Space or the mouse to fly close'
            : 'Release to spread out',
        progress: distance / finish,
      })
    },
    state() {
      const pass = passes[next]
      return {
        score: next,
        goal: passes.length,
        lives,
        distance: n(distance),
        length: finish,
        speed: n(shore.air.speed),
        holding: sky.holding,
        formation: n(fold),
        members: escort.map((f) => sky.project(f.model.position)),
        next: pass ? { distance: n(pass.distance - distance), close: pass.close, hit: pass.hit } : null,
      }
    },
    dispose: shore.dispose,
  }
}
