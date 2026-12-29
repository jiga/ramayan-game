import * as T from 'three'
import { Batch, jewel, turn } from '../../bow/shape'
import { vec as v, random, tau } from '../../bow/art'
import { type Art, ring, place, lotus, lightGold } from '../court/art'
import { n, held, type Sky, type Level } from '../flight/sky'
import { onRiver, river, tide } from './river'
import { floatingLight } from './ferry'

export async function farewell(s: Sky, a: Art): Promise<Level> {
  const { host, scene } = s
  const world = await river(s, 'dasharatha', 22, a, [])
  const b = new Batch()
  for (let i = 0; i < 4; i++) {
    const z = 2.49 + i * 0.792
    b.add(a.stone, new T.BoxGeometry(21, 0.592, 0.833).translate(0, -0.133 + i * 0.221, z), 0xe7c4a1, 10, 1)
    b.add(a.frieze, new T.BoxGeometry(21, 0.23, 0.149).translate(0, 0.07 + i * 0.221, z - 0.376), 0xffc575, 10, 0.75)
  }
  for (const sign of [-1, 1]) {
    b.add(
      a.carving,
      turn([
        [-0.051, 0.321],
        [0.046, 0.407],
        [0.278, 0.383],
        [0.304, 0.401],
        [0.34, 0.252],
        [0.415, 0.31],
        [0.664, 0.18],
        [0.75, 0.233],
        [0.788, 0.065],
      ]).translate(2.63 * sign, 0, 2.27),
      lightGold,
      3,
      3,
    )
  }
  scene.add(b.build('River steps'))
  const channels = [
    { x: 0, d: 6 },
    { x: -2.04, d: 8.1 },
    { x: 2.226, d: 7.136 },
    { x: -1.03, d: 10 },
  ]
  const wreath = lotus(a, 0xf7c491, 0xffd8bf)
  const torches = channels.map((c, i) => {
    const light = floatingLight(s, a, 0.673, i % 2 ? 0xeb4310 : 0xcb1531)
    const p = onRiver(c.x, c.d)
    const petals = place(scene, new T.Group(), p.x, 0.044, p.z)
    const r = 0.912 + 0.039 * i
    for (let j = 0; j < 12; j++) {
      const q = (tau * j) / 12
      const f = place(petals, wreath.clone(), r * Math.cos(q), 0.021, r * Math.sin(q), 0.188)
      f.rotation.set(0.08 * Math.sin(q), q, 0.07 * Math.cos(q))
    }
    const guide = new T.Mesh(ring(r, 0.035, 0.031), new T.MeshBasicMaterial({ color: new T.Color(2.45, 1.37, 0.32) }))
    petals.add(guide)
    return { petals, light, p, r }
  })
  const positions = new T.Object3D()
  const direction = new T.InstancedMesh(
    new T.SphereGeometry(1, 10, 8),
    new T.MeshBasicMaterial({ color: 0x8dd9ff }),
    22,
  )
  direction.frustumCulled = false
  scene.add(direction)
  const shine = new T.PointLight(0xff9233, 5.8, 3.975)
  scene.add(shine)
  const shine2 = new T.PointLight(0xff8632, 3, 4.6)
  scene.add(shine2)
  const rng = random(980)
  const floating = new Batch()
  for (let j = 0; j < 156; j++) {
    const p = v((rng() > 0.5 ? 1 : -1) * (4.6 + rng() * 3), 0.122, -rng() * 35)
    floating.add(a.gold, new T.CylinderGeometry(0.13, 0.062, 0.068, 12).translate(p.x, 0.045, p.z), 0xd87722)
    floating.add(a.silk, jewel(p, 0.038, 0.075, 0.038, 9), 0xffab23)
    s.light(p, 0xff9216, 0.904)
  }
  scene.add(floating.build('Memorial lamps', false))
  let stage = 0,
    miss = 0,
    launch = -1,
    contact = false,
    heading = 0,
    impact = 0,
    releaseTime = 0
  const released: number[] = []
  function course(power: number, origin: number) {
    const z = 1.421 - power * (torches[stage].p.z * -1 + 1.421)
    const drift = 0.325 * stage * Math.sin(origin * 1.15 + 0.33) * power * power
    const x = Math.tan(heading) * (-z + 1.421) + drift
    return v(x, tide(x, -z, s.time, world.energy) + 0.064, z)
  }
  function push() {
    if (s.ending || launch >= 0) return
    launch = s.time
    releaseTime = launch
    contact = Math.abs(impact) <= torches[stage].r * 0.791
    host.sound('splash', 0.74)
  }
  return {
    dispose: world.dispose,
    pointer(phase) {
      if (phase === 'down') push()
    },
    key(code, down) {
      if (down && held(code)) push()
    },
    update() {
      const time = s.time
      const t = torches[stage]
      const eye = v(0, 5.66 + s.narrow * 4.66, 6.985 + s.narrow * 2.36)
      s.look(eye, v(0, 0, -3.52), 46 + s.narrow * 12)
      s.scene.userData.focalDistance = 10
      s.scene.userData.aperture = 0.42
      world.update(0, -1.42)
      for (let j = 0; j < torches.length; j++) {
        const q = torches[j]
        q.light.root.visible = j <= stage
        q.petals.visible = j <= stage
        if (j < stage) {
          const age = time - released[j]
          const d = channels[j].d + age * 0.427
          q.petals.position.copy(q.p).add(v(-0.07 * Math.sin(age * 1.82), 0.044, -age * 0.427))
          q.light.root.position.copy(q.petals.position)
          q.light.root.position.y = tide(q.p.x, d, time, world.energy) + 0.023
          q.light.animate(time)
        }
        q.petals.rotation.y = time * 0.043 + 0.3 * j
      }
      if (!t) return
      const duration = 1.31 + 0.147 * stage
      direction.visible = launch < 0 && !s.ending
      if (launch < 0) {
        heading = 0.5 * Math.sin((time - 1.55) * (0.909 + 0.092 * stage))
        impact = course(1, time).x - t.p.x
        const aligned = Math.abs(impact) <= t.r * 0.791
        direction.material.color.setRGB(
          ...((aligned ? [5.9, 2.8, 0.46] : [0.416, 0.931, 1.26]) as [number, number, number]),
        )
        for (let k = 0; k < direction.count; k++) {
          const f = (k + 1) / (direction.count + 1)
          positions.position.copy(course(f, time))
          positions.position.y += 0.085
          positions.scale.setScalar(k === direction.count - 1 ? 0.114 : 0.052)
          positions.updateMatrix()
          direction.setMatrixAt(k, positions.matrix)
        }
        direction.instanceMatrix.needsUpdate = true
      }
      const f = launch < 0 ? 0 : Math.min(1, (time - launch) / duration)
      const pos = course(f, launch < 0 ? time : releaseTime)
      t.light.root.position.copy(pos)
      t.light.root.rotation.y = time * 0.23
      t.light.animate(time)
      shine.position.copy(pos)
      shine.position.y += 0.531
      shine2.position.copy(t.p)
      shine2.position.y = 0.567
      if (launch >= 0 && f >= 1 && !s.ending) {
        if (contact) {
          host.sound('chime', 0.924)
          s.burst(t.p)
          released.push(time)
          stage++
          if (stage === 4) {
            direction.visible = false
            s.end(true, 'The lamps sail on', 'The prayers travel downstream.', 1.671)
          }
        } else {
          miss++
          host.sound('splash')
          host.flash('Let the current guide you')
          if (miss >= 5) s.end(false, 'A drifting flame', 'Time the release for the gold trail.')
        }
        launch = -1
      }
      host.hud({
        goal: 'River of lamps',
        detail: stage + ' / 4   ·   ' + (5 - miss) + ' chances',
        hint: !s.ending && launch < 0 ? 'Release a lamp when the trail turns gold' : '',
        progress: (stage + (launch < 0 ? 0 : f)) / 4,
      })
    },
    state: () => ({
      mode: 'river',
      modeName: 'farewell',
      stage,
      miss,
      floating: launch !== -1,
      offset: n(impact),
      aligned: stage < 4 && Math.abs(impact) <= torches[stage].r * 0.791,
    }),
  }
}
