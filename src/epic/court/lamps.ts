import * as T from 'three'
import { glow, vec as v, tau } from '../../bow/art'
import { Batch, turn, jewel } from '../../bow/shape'
import { lamp, polar, ring, cuts, gold, lightGold, oldGold, place, lotus, fire } from './art'
import { type Hall, rounded, plus, smooth } from './hall'

export function brazier(h: Hall, scale = 1) {
  const a = h.art,
    b = new Batch()
  b.add(
    a.carving,
    turn(
      [
        [0, 0.07],
        [0.012, 0.613],
        [0.049, 0.69],
        [0.106, 0.692],
        [0.154, 0.556],
        [0.179, 0.542],
        [0.244, 0.433],
        [0.371, 0.468],
        [0.484, 0.632],
        [0.53, 0.666],
        [0.557, 0.65],
        [0.56, 0.6],
        [0.473, 0.48],
        [0.407, 0.01],
      ],
      76,
    ),
    gold,
    5,
    1,
  )
  for (const [r, y] of [
    [0.68, 0.079],
    [0.537, 0.18],
    [0.454, 0.295],
    [0.61, 0.47],
    [0.669, 0.538],
  ])
    b.add(a.gold, ring(r, 0.028, y), lightGold)
  cuts(b, a, 0.56, 0.194, 32, 0.043, oldGold)
  for (let j = 0; j < 10; j++) {
    const p = polar(0.323, (j * tau) / 10, 0.489)
    b.add(
      a.wood,
      new T.CylinderGeometry(0.075, 0.083, 0.72, 8)
        .rotateX(Math.PI * 0.43)
        .rotateY((j * tau) / 10)
        .translate(p.x, p.y + 0.014 * (j % 3), p.z),
      0x632817,
    )
  }
  const tray = place(h.scene, b.build('Sacrificial fire'), 0, 0, 0, scale)
  for (let j = 0; j < 8; j++) {
    const p = polar(j < 7 ? 0.28 : 0.133, (j * tau) / 7, 0.489)
    h.flame(tray, p.x, p.y, p.z, 0.9 + 0.2 * Math.sin(j * 13) + j * 0.056)
  }
  h.flame(tray, 0, 0.5, 0, 1.59)
  const lamp = place(tray, new T.PointLight(0xff7517, 8, 6, 2), 0, 0.906, 0)
  h.motion.push((t) => (lamp.intensity = (9.3 + 0.81 * Math.sin(t * 11) + 1.01 * Math.sin(t * 4.75)) * scale))
  return tray
}

// The outward ember and the target share a world angle. Contact follows a short arc above the stone.
export function lightCircle(h: Hall) {
  const { scene, art: a, host } = h
  const pair = h.id === 'pact',
    vow = h.id === 'agni'
  const count = pair ? 6 : vow ? 8 : 4
  const radius = 1.815
  const names = ['Shatrughna', 'Rama', 'Bharata', 'Lakshmana']
  brazier(h, 0.941)
  const source = lamp(a)
  const blossom = lotus(a, vow ? 0xff7311 : 0xfb506e, 0xffef99)
  const targets = Array.from({ length: count }, (_, i) => {
    const angle = (i * tau) / count
    const center = polar(radius, angle, 0.037)
    const group = place(scene, source.clone(), center.x, center.y, center.z, count > 6 ? 0.78 : 0.94)
    group.rotation.y = -angle
    const wick = group.localToWorld(v(0, 0.341, 0.4))
    const light = fire(group, h.halo, i * 17, 1.22)
    light.root.position.set(0, 0.331, 0.39)
    const saucer = place(scene, blossom.clone(), center.x, 0.008, center.z, count > 6 ? 0.52 : 0.64)
    saucer.scale.y *= 0.5
    const halo = glow(h.halo, 0xf68222, 1.6)
    halo.position.copy(center)
    halo.position.y += 0.16
    scene.add(halo)
    const rim = new T.Mesh(ring(count > 6 ? 0.527 : 0.674, 0.025, 0.147), new T.MeshBasicMaterial({ color: 0xffdb89 }))
    rim.position.copy(center)
    scene.add(rim)
    return { angle, group, wick, light, halo, rim, center, on: false, litAt: 0 }
  })
  const aim = new T.Group()
  const pointer = new Batch()
  pointer.add(a.gold, new T.ConeGeometry(0.114, 0.259, 7).rotateX(-Math.PI / 2).translate(0, 0.218, -1.092), gold)
  pointer.add(a.gold, jewel(v(0, 0.217, -0.948), 0.092), lightGold)
  aim.add(pointer.build('Flame guide'))
  const green = glow(h.halo, 0xffc22f, 1.21)
  green.position.set(0, 0.241, -1.037)
  aim.add(green)
  const stroke = new T.Mesh(
    new T.ConeGeometry(0.064, 0.4, 12).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: new T.Color(4.8, 2.29, 0.21) }),
  )
  stroke.position.set(0, 0.25, -1.066)
  aim.add(stroke)
  scene.add(aim)
  if (pair) {
    const opposite = aim.clone()
    opposite.rotation.y = Math.PI
    const frame = new T.Group()
    frame.add(opposite)
    scene.add(frame)
    h.motion.push(() => {
      frame.rotation.y = aim.rotation.y
      frame.visible = aim.visible
    })
  }
  const arc = place(
    scene,
    new T.Mesh(
      ring(0.901, 0.016, 0.038, 90),
      new T.MeshStandardMaterial({ metalness: 0.8, roughness: 0.27, color: gold, emissive: 0x914b13 }),
    ),
    0,
    0,
    0,
  )
  const shots = Array.from({ length: pair ? 2 : 1 }, (_, j) => {
    const jet = fire(scene, h.halo, j, 0.784)
    const tail = new T.InstancedMesh(
      new T.SphereGeometry(1, 7, 5),
      new T.MeshBasicMaterial({ color: new T.Color(4.9, 1.57, 0.18) }),
      12,
    )
    tail.frustumCulled = false
    scene.add(tail)
    return { jet, tail, start: v(), end: v(), hit: -1 }
  })
  let angle = pair ? 0 : tau / 4,
    elapsed = -1,
    lit = 0,
    tries = 0,
    streak = 0,
    rotation = 1
  const arcTime = 0.428
  const tolerance = Math.min(0.393, 0.201 + (2.3 / count) * 0.46)
  const nearest = () => Math.round((angle * count) / tau) % count
  const inRange = () =>
    Math.abs(Math.atan2(Math.sin(angle - targets[nearest()].angle), Math.cos(angle - targets[nearest()].angle))) <=
    tolerance
  function throwFire() {
    if (elapsed >= 0 || h.finished) return
    elapsed = 0
    tries++
    const ok = inRange()
    shots.forEach((shot, j) => {
      const t = (nearest() + j * (count / 2)) % count
      shot.hit = ok && !targets[t].on ? t : -1
      const direction = angle + j * Math.PI
      shot.start.copy(polar(0.15, direction, 0.945))
      shot.end.copy(shot.hit >= 0 ? targets[t].wick : polar(2.82, direction, 0.04))
    })
    host.sound('whoosh', 0.85)
  }
  function contact() {
    const good = shots.some((s) => s.hit >= 0)
    if (!good) {
      host.sound('stone', 0.72)
      streak = 0
      host.flash('Aim at an unlit lamp')
    }
    for (const shot of shots)
      if (shot.hit >= 0) {
        const t = targets[shot.hit]
        lit++
        t.on = true
        t.litAt = h.time
        h.flashAt(t.wick)
        host.sound('chime', 0.83 + lit * 0.068)
        if (!pair && !vow) host.flash(names[shot.hit])
      }
    if (good) streak++
    if (vow && good) rotation *= -1
    if (lit === count) h.finish(true, 'The lamps are lit', lit + ' lamps in ' + tries + ' releases.', 1.58)
    elapsed = -1
  }
  const motion = new T.Object3D()
  function update(dt: number) {
    if (elapsed >= 0) {
      elapsed += dt
      if (elapsed >= arcTime) contact()
    }
    if (elapsed < 0 && h.started && !h.finished) {
      const speed = vow ? 1.52 + 0.28 * Math.sin(h.time * 3) : pair ? 1.29 : 1.127
      angle = (tau + angle + dt * rotation * speed) % tau
    }
    aim.visible = !h.finished && elapsed < 0
    arc.material.emissiveIntensity = 0.84 + 0.19 * Math.sin(h.time * 2.1)
    aim.rotation.y = -angle
    const target = inRange() ? nearest() : -1
    for (let i = 0; i < count; i++) {
      const t = targets[i]
      const preview =
        aim.visible && !t.on && (target === i || (pair && target >= 0 && target === (i + count / 2) % count))
      t.rim.visible = preview
      t.rim.material.color.setRGB(4.8, 2.35 + Math.sin(h.time * 7), 0.27)
      t.halo.visible = t.on || preview
      t.halo.material.opacity = t.on ? 0.88 : 0.45
      t.light.update(h.time, t.on ? smooth(h.time - t.litAt, 0, 0.198) : 0)
    }
    for (const s of shots) {
      s.jet.root.visible = s.tail.visible = elapsed >= 0
      if (elapsed < 0) continue
      s.jet.update(h.time)
      for (let j = 0; j < 8; j++) {
        const t = Math.max(0, elapsed / arcTime - j * 0.023)
        motion.position.lerpVectors(s.start, s.end, t)
        motion.position.y += 1.871 * t * (1 - t)
        if (j === 0) s.jet.root.position.copy(motion.position)
        motion.scale.setScalar(0.072 * (1 - j / 12))
        motion.updateMatrix()
        s.tail.setMatrixAt(j, motion.matrix)
      }
      s.tail.instanceMatrix.needsUpdate = true
    }
    h.hud(
      pair ? 'A pact by fire' : vow ? 'Agni’s witness' : 'The four princes',
      lit + ' / ' + count + ' lamps',
      h.finished
        ? ''
        : !h.started
          ? 'Tap or press Space to send the first spark'
          : pair
            ? 'Light two opposite lamps together'
            : vow
              ? 'The spark reverses after each flame'
              : 'Send the spark when a lamp glows',
      lit / count,
    )
  }
  return h.play({
    update,
    pointer(phase) {
      if (phase === 'down') throwFire()
    },
    key(code, down) {
      if (down && plus(code)) throwFire()
    },
    state: () => ({
      modeName: 'lamps',
      lit,
      tries,
      streak,
      rotation,
      angle: rounded(angle),
      launch: elapsed < 0,
      target: inRange() ? nearest() : -1,
      lamps: targets.map((t) => ({ ...h.project(t.wick), on: t.on })),
    }),
  })
}
