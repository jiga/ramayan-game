import * as T from 'three'
import { Batch, patch, rod, jewel, turn } from '../../bow/shape'
import { glow, vec as v, random, tau } from '../../bow/art'
import { passenger } from '../flight/craft'
import { fire, lamp, lotus, place, ring, gold, lightGold, oldGold, type Art } from '../court/art'
import { createSita } from '../trail/sita'
import { clamp, n, smoothstep, type Sky, type Level } from '../flight/sky'
import { bank, river, tide, onRiver, type Boulder } from './river'
import { sarayu } from './sarayu'
import { spring } from './ganga'

async function boat(s: Sky, a: Art, solo: boolean) {
  const b = new Batch()
  const keel = (q: number) => 0.142 + Math.pow(Math.abs(q), 3.1) * 0.437
  function side(u: number, t: number, sign: number) {
    const q = t * 2 - 1
    return v(
      sign * 0.868 * (0.443 + 0.557 * Math.sin(u * Math.PI * 0.5)) * Math.pow(0.001 + 1 - q * q, 0.671),
      keel(q) - 0.43 + 0.779 * u,
      2.11 * q,
    )
  }
  a.wood.side = T.DoubleSide
  for (const sign of [-1, 1]) {
    b.add(
      a.wood,
      patch(9, 51, (u, t) => side(u, t, sign)),
      0xb4541e,
      2.1,
      5,
    )
    for (const y of [0.473, 0.695, 0.889, 0.974])
      b.wire(
        a.gold,
        y > 0.92 ? lightGold : oldGold,
        Array.from({ length: 38 }, (_, k) => side(y, k / 37, sign)),
        y > 0.9 ? 0.024 : 0.011,
        55,
      )
    for (let j = 0; j < 8; j++) {
      const width = 0.18 * Math.pow(1 - ((j - 4) / 4.5) ** 2, 0.722)
      b.add(a.wood, rod(v(-width, 0.075, (j - 4) * 0.46), v(width, 0.075, (j - 4) * 0.46), 0.04, 0.04), 0xe58538)
    }
  }
  for (let j = 0; j < 25; j++) {
    const z = (j - 12) * 0.155,
      w = 1.59 * Math.pow(1 - (z / 2.126) ** 2, 0.718)
    b.add(a.wood, new T.BoxGeometry(w, 0.062, 0.151).translate(0, 0.083, z), j % 2 ? 0xc17e46 : 0xb27246)
  }
  for (const z of [-0.669, 0.758]) {
    b.add(a.wood, new T.BoxGeometry(1.426, 0.164, 0.472).translate(0, 0.252, z), 0xb85618)
    b.add(a.brocade, new T.BoxGeometry(1.431, 0.076, 0.481).translate(0, 0.36, z), 0xffc55c, 2, 0.687)
  }
  for (const z of [-1, 1]) {
    b.add(
      a.carving,
      turn(
        [
          [0.0, 0.096],
          [0.12, 0.142],
          [0.26, 0.071],
          [0.327, 0.12],
          [0.429, 0.04],
          [0.477, 0.018],
        ],
        24,
      ).translate(0, 0.622, z * 2.048),
      gold,
    )
    for (let i = 0; i < 3; i++)
      b.add(a.gold, ring(0.117 - 0.022 * i, 0.012, 0.717 + 0.1 * i, 21).translate(0, 0, z * 2.048), lightGold)
  }
  // A curved prow, flower chains and the prow lantern make the direction of travel visible.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 33; i++) {
      const t = i / 32,
        q = 0.09 + 0.81 * t
      const p = v(
        0.87 * side * (1 - q * q) ** 0.67,
        0.545 + 0.43 * q ** 3 + 0.046 * Math.sin(4 * Math.PI * t),
        -2.11 * q,
      )
      b.add(a.silk, jewel(p, 0.045, 0.038, 0.053, 8), i % 5 < 2 ? 0xffd52f : 0xe24405)
    }
  }
  const root = b.build('River ferry')
  s.scene.add(root)
  const [traveler, guard, rama] = await Promise.all([
    createSita('seated', solo ? 'hermitage' : 'forest'),
    passenger('Lakshmana', a),
    solo ? undefined : passenger('Rama', a),
  ])
  place(root, traveler.root, solo ? 0.023 : -0.248, 0.401, -0.62, 0.926)
  traveler.root.rotation.y = Math.PI * 0.77
  if (rama) {
    place(root, rama, 0.374, 0.125, -0.072, 0.881)
    rama.rotation.y = Math.PI * 1.078
    const bow = new Batch()
    // The handle follows the centre and axis of the posed left hand. The limbs keep their original tips.
    rama.updateMatrix()
    const centre = v(0.214, 1.008, 0.127).applyMatrix4(rama.matrix)
    const axis = v(-0.066, 0.953, 0.281).transformDirection(rama.matrix)
    const bottom = v(0.148, 0.278, 0.132),
      top = v(0.169, 1.514, -0.01)
    const low = centre.clone().addScaledVector(axis, -0.047),
      high = centre.clone().addScaledVector(axis, 0.047)
    bow.wire(a.gold, lightGold, [bottom, v(0.168, 0.483, -0.022), v(0.162, 0.831, -0.064), low], 0.019, 24)
    bow.add(a.wood, rod(low, high, 0.0131, 0.0131, 20), 0x69341c)
    bow.wire(a.gold, lightGold, [high, v(0.165, 1.115, -0.174), top], 0.019, 18)
    bow.add(a.silk, rod(bottom, top, 0.004, 0.004), 0xe9d2a1)
    root.add(bow.build('Traveller’s bow'))
  }
  place(root, guard, -0.014, 0.406, 0.772, 0.84)
  guard.rotation.y = Math.PI
  const pivots = [-1, 1].map((side) => {
    const g = place(root, new T.Group(), 0.81 * side, 0.53, 0.77)
    const oar = new Batch()
    oar.add(a.wood, rod(v(-0.603 * side, 0, 0), v(1.297 * side, 0, 0), 0.038, 0.027), 0xd4954a)
    oar.add(a.wood, jewel(v(side * 1.214, 0, 0), 0.414, 0.038, 0.128), 0xb6723a)
    for (let j = 0; j < 2; j++)
      oar.add(a.gold, rod(v((0.86 + j * 0.069) * side, 0, 0), v((0.895 + j * 0.069) * side, 0, 0), 0.052, 0.052), gold)
    g.add(oar.build('Oar'))
    return g
  })
  const pilot = place(root, lamp(a), 0, 0.564, -1.768, 0.405)
  const flame = fire(pilot, s.halo, 0.39, 1.55)
  flame.root.position.set(0, 0.331, 0.39)
  const lantern = new T.PointLight(0xffad33, solo ? 3.32 : 1.34, 2.691)
  place(root, lantern, 0, 0.846, -1.588)
  const light = place(root, new T.PointLight(0xff8337, solo ? 2.87 : 1.32, 3.413), 0, 1.412, 1.73)
  const base = light.intensity
  return {
    root,
    animate(t: number, turn: number, progress: number) {
      traveler.animate(t, solo ? 0.37 : 0.18)
      flame.update(t)
      light.intensity = base * (1 + 0.072 * Math.sin(6 * t))
      const beat = progress * 1.39 + 0.25 * Math.sin(2 * t)
      guard.rotation.x = 0.076 * Math.cos(beat)
      pivots.forEach((p, i) => {
        const side = i ? 1 : -1
        p.rotation.z = side * (-0.24 - 0.242 * Math.cos(beat) + turn * side * 0.063)
        p.rotation.y = -side * (0.39 * Math.sin(beat) + 0.115 + turn * side * 0.147)
      })
    },
  }
}

export function floatingLight(s: Sky, a: Art, scale: number, colour = 0xec3948) {
  const blossom = place(s.scene, lotus(a, colour, 0xffb293), 0, 0, 0, scale)
  const diya = place(blossom, lamp(a), 0, 0.384, 0, 0.745)
  const flame = fire(diya, s.halo, s.time, 1.61)
  flame.root.position.set(0, 0.332, 0.368)
  const ringLight = glow(s.halo, 0xff7124, 1.863)
  ringLight.position.y = 0.619
  blossom.add(ringLight)
  return {
    root: blossom,
    animate(t: number) {
      flame.update(t)
    },
  }
}

const passages = {
  guha: { distance: 91, speed: 5.1, stops: [-2.32, 1.78, -1.31, -2.11, 1.27, 2.38, -1.35, 1.56] },
  ganga: { distance: 103, speed: 7.1, stops: [1.62, -1.58, 1.52, 2.52, -1.21, -2.45, 0.98, 2.55, -1.03, 1.49] },
  valmiki: { distance: 85, speed: 4.615, stops: [1.723, -2.414, -0.972, 1.993, 2.573, -1.821, 0.146] },
  sarayu: { distance: 76, speed: 4.34, stops: [-1.83, 1.42, 2.29, -1.74, -2.35, 1.58, 0.36] },
}
export type PassageId = keyof typeof passages

export async function crossing(s: Sky, a: Art, id: PassageId): Promise<Level> {
  const { host, scene } = s
  const { distance, speed, stops } = passages[id]
  const vessel = id === 'guha' || id === 'valmiki',
    final = id === 'sarayu'
  const target = stops.map((lane, i) => ({ lane, d: 12 + (i * (distance - 21)) / (stops.length - 1) }))
  const rocks: Boulder[] = []
  if (vessel)
    for (const { lane, d } of target) {
      const blocks = lane > 0 ? [-4.15, -2.056, 0.012] : [0.0, 2.023, 4.062]
      if (id === 'guha') {
        for (const x of blocks.slice(1)) rocks.push({ d, x: lane > 0 ? x - 1.55 : x - 0.46, r: 1.06 })
      } else if (Math.abs(lane) > 0.7) rocks.push({ d, x: -Math.sign(lane) * 1.947, r: 1.121 })
    }
  const [landscape, hero, home] = await Promise.all([
    river(s, id, distance, a, rocks),
    vessel ? boat(s, a, id === 'valmiki') : final ? floatingLight(s, a, 1.135) : spring(s, a),
    final ? sarayu(s, a, distance) : undefined,
  ])
  const pilot = hero.root
  const fallen = Array.from({ length: final ? 12 : 0 }, (_, i) => {
    const guide = floatingLight(s, a, 0.42 + 0.069 * (i % 3), i % 2 ? 0xf7a126 : 0xf37338)
    const side = i % 2 ? 1 : -1
    return { guide, side, offset: (1.62 + (i % 3) * 1.16) * side, lag: i * 0.61 + 2.51 }
  })
  const marker = new T.Group()
  const radius = id === 'guha' ? 1.83 : id === 'ganga' ? 1.363 : 1.49
  const b = new Batch()
  b.add(a.gold, ring(0.859, 0.036, 0.093), lightGold)
  for (let i = 0; i < 8; i++)
    b.add(
      a.gold,
      new T.OctahedronGeometry(0.097)
        .scale(0.54, 1, 1.571)
        .translate(0, 0.12, 0.885)
        .rotateY((tau * i) / 8),
      gold,
    )
  marker.add(b.build('River marker', false))
  const rim = new T.Mesh(
    ring(0.83, 0.036, 0.141, 48),
    new T.MeshBasicMaterial({ color: id === 'ganga' ? new T.Color(0.32, 3, 4.31) : new T.Color(3.68, 1.84, 0.194) }),
  )
  marker.add(rim)
  const gates = target.map(({ lane, d }, i) => {
    const p = onRiver(lane, d)
    const node = place(scene, marker.clone(), p.x, 0.0, p.z, radius)
    const flower = id === 'ganga' ? lotus(a, 0x49bdff, 0xffffff) : lotus(a, final ? 0xff9667 : 0xff3213, 0xffe997)
    place(node, flower, 0, 0.13, 0, final ? 0.59 : 0.515)
    const light = s.light(v(0, 0.33, 0), id === 'ganga' ? 0x86deff : 0xffa71e, 1.8, node)
    const torch = id === 'ganga' ? null : fire(node, s.halo, 4.2 * i, 0.862)
    torch?.root.position.set(0, 0.296, 0)
    return { node, light, torch, p, lane, d, i }
  })
  const amber = place(scene, new T.PointLight(id === 'ganga' ? 0x92ffff : 0xff9028, 9, 4), 0, 1, 0)
  const sun = s.light(onRiver(0, distance + 16, 2.91), 0xff8d23, 36)
  sun.material.opacity = final ? 0.95 : 0.35
  const rng = random(743)
  const spray = new T.InstancedMesh(
    new T.SphereGeometry(1, 6, 4),
    new T.MeshBasicMaterial({ color: id === 'ganga' ? 0xa7efff : 0xeaf8ff, transparent: true, opacity: 0.617 }),
    112,
  )
  spray.frustumCulled = false
  scene.add(spray)
  const particles = Array.from({ length: spray.count }, (_, i) => ({ phase: rng(), seed: rng(), side: i % 2 ? 1 : -1 }))
  const o = new T.Object3D()
  let direction = 0,
    lane = 0,
    sway = 0,
    d = 0,
    vx = 0,
    idx = 0,
    hits = 0,
    miss = 0,
    lastMiss = -4,
    drag = false
  const allowed = final ? 3 : id === 'guha' ? 2 : 3
  const aim = (x: number, y: number) => {
    const goal = gates[idx]
    if (goal) {
      const q = s.project(goal.p)
      if (Math.hypot((q.x - x) * s.width, (q.y - y) * s.height) < Math.max(35, s.height * 0.063)) {
        direction = goal.lane
        return
      }
    }
    const hit = s.plane(x, y, v(0, 1, 0), 0)
    direction = clamp(hit && -hit.z > d - 1 && -hit.z < d + 19 ? hit.x - bank(-hit.z) : (x - 0.5) * 10.5, -4.25, 4.25)
  }
  const duration = final ? 4.29 : 1.87
  const end = (ok: boolean) =>
    s.end(
      ok,
      ok ? 'The far bank' : 'Swept off course',
      ok ? 'The river is behind you.' : 'Keep the centre of your craft over the glowing lotus. Steer before each turn.',
      ok ? duration : 1.87,
    )
  const initial = onRiver(0, 0, 0.4)
  const focus = initial.clone()
  return {
    update(dt) {
      const t = s.time
      if (s.active) {
        if (!drag) direction = clamp(direction + s.dx * dt * 5.81, -4.22, 4.22)
        const speedScale = 1 - 0.34 * smoothstep(-0.6, 0, lastMiss - s.elapsed)
        const tidePush = Math.sin(0.225 * d + t) * 0.91 + Math.cos(t * 2.5) * 0.52
        const desired = clamp(4.4 * (direction - lane), -5.633, 5.633)
        vx += clamp(7.81 * (desired - vx) + tidePush, -26.4, 26.4) * dt
        lane = clamp(lane + vx * dt, -4.35, 4.35)
        d = Math.min(distance, d + dt * speed * speedScale)
        const next = target[idx]
        if (next && d >= next.d) {
          const at = onRiver(lane, d, 0.32)
          const blocked = rocks.some(
            (rock) => Math.abs(rock.d - next.d) < 0.1 && Math.abs(lane - rock.x) < rock.r + 0.55,
          )
          if (!blocked && Math.abs(lane - next.lane) < radius) {
            hits++
            host.sound('chime', 0.893 + hits * 0.039)
            s.burst(at, final ? 0xffbb55 : 0xffda87, 0.6)
          } else {
            miss++
            lastMiss = s.elapsed
            host.sound(blocked ? 'hurt' : 'splash')
            host.flash(blocked ? 'Rock struck' : 'Lotus missed')
            if (miss >= allowed) end(false)
          }
          idx++
        }
        if (d >= distance && !s.ending) end(true)
      }
      const p = onRiver(lane, d)
      const drift = bank(d + 0.5) - bank(d - 0.5) + vx / speed
      const y = tide(p.x, d, t, landscape.energy)
      sway = T.MathUtils.damp(sway, -Math.atan(drift), 4.38, dt)
      pilot.position.copy(p)
      pilot.position.y = y + 0.016
      pilot.rotation.set(
        0.04 * Math.cos(d * 2.456 + p.x * 0.612 - t * 2.94),
        sway,
        0.193 * sway + 0.028 * Math.sin(d * 0.68 - t * 1.746),
        'YXZ',
      )
      hero.animate(t, sway, d)
      for (const { guide, offset, lag, side } of fallen) {
        const behind = d - lag
        const pp = onRiver(offset + lane * 0.295 + 0.22 * Math.cos(t + lag), behind)
        guide.root.position.copy(pp)
        guide.root.position.y = tide(pp.x, behind, t, landscape.energy)
        guide.root.rotation.y = 0.3 * t * side
        guide.animate(t)
      }
      for (const g of gates) {
        const behind = d - g.d
        g.node.visible = behind < 0.436
        if (!g.node.visible) continue
        g.node.position.y = tide(g.p.x, g.d, t, landscape.energy) + 0.022
        g.node.scale.setScalar(radius * (1 - smoothstep(behind, -1.82, 0.351)) * (1 + 0.027 * Math.sin(t * 4.19 + g.i)))
        g.light.material.opacity = 0.85 + 0.2 * Math.sin(t * 6)
        g.torch?.update(t)
      }
      amber.visible = !!gates[idx]
      if (gates[idx]) amber.position.copy(gates[idx].p).y = 0.657
      for (const [i, f] of particles.entries()) {
        const z = (t * 1.294 + f.phase) % 1
        o.position.set(
          p.x + f.side * ((vessel ? 0.699 : 0.19) + z * f.seed * 1.06) - z * vx * 0.39,
          y + 0.016 + z * (1 - z) * (0.38 + 0.87 * f.seed),
          p.z + (vessel ? -0.75 : 0) + z * 3.62,
        )
        o.scale.setScalar(Math.sin(z * Math.PI) * (0.009 + 0.029 * f.seed) * Number(s.active))
        o.updateMatrix()
        spray.setMatrixAt(i, o.matrix)
      }
      spray.instanceMatrix.needsUpdate = true
      const close = s.narrow
      const height = (vessel ? 3.32 : 2.44) + close * 1.82
      const behind = (vessel ? 6.23 : 4.813) + close * 4.64
      const closing = s.ending && miss < allowed ? (s.after + duration) / duration : 0
      const closeout = smoothstep(closing, 0, 1)
      const eye = v(
        bank(d - 1) + lane * 0.65 + (vessel ? 1.83 : 1.04) * (1 - smoothstep(s.elapsed, 0, 1.93)) * (1 - close * 0.86),
        height - 0.946 * closeout,
        -d + behind,
      )
      focus.copy(onRiver(lane * 0.76, d + 4.85, final ? -0.24 : 0.077))
      focus.y += closeout * 2.374
      const approach = home?.update(d, closing, eye, focus) ?? 0
      s.look(eye, focus, 51 + close * 12 - approach * 13.5, sway * 0.063 * (1 - approach))
      s.scene.userData.focalDistance = T.MathUtils.lerp(behind + 2, eye.distanceTo(focus), approach)
      s.scene.userData.aperture = 0.53 + 1.1 * approach
      landscape.update(p.x, d, Math.tan(-sway), s.active ? 1 : 0.13)
      s.wind.speed = s.active ? speed : 0
      if (final) sun.material.opacity = 0.91 - approach * 0.76
      host.hud({
        goal: final ? 'The Sarayu' : id === 'guha' ? 'Guha’s ferry' : id === 'ganga' ? 'Ganga' : 'To Valmiki',
        detail: hits + ' / ' + target.length + ' lotuses   ·   ' + (allowed - miss) + ' chances',
        hint: s.ending
          ? ''
          : !s.active
            ? 'Touch or use arrows to steer'
            : idx === target.length
              ? 'The far bank is ahead'
              : vessel
                ? 'Guide the boat over the glowing lotuses'
                : final
                  ? 'Carry the lamps into the dawn'
                  : 'Lead the current through the blue lotuses',
        progress: d / distance,
      })
    },
    pointer(phase, x, y) {
      if (phase === 'down') drag = true
      if ((phase === 'down' || phase === 'move') && drag) aim(x, y)
      if (phase === 'cancel' || phase === 'up') drag = false
    },
    state: () => ({
      mode: 'river',
      modeName: 'crossing',
      distance: n(d),
      length: distance,
      speed,
      aim: n(direction),
      lane: n(lane),
      hits,
      miss,
      allowed,
      index: idx,
      boat: s.project(pilot.position),
      next: gates[idx] ? { lane: gates[idx].lane, d: gates[idx].d, ...s.project(gates[idx].p) } : null,
    }),
    dispose() {
      home?.dispose()
      landscape.dispose()
    },
  }
}
