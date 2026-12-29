import { imageMap } from '../../maps'
import * as T from 'three'
import { Batch, turn, rod, jewel, patch } from '../../bow/shape'
import { vec as v, random, tau } from '../../bow/art'
import { createRama } from '../flight/royal'
import { createSita } from '../trail/sita'
import { crown, lightGold, gold, ring, lotus, place } from './art'
import { brazier } from './lamps'
import { type Hall, plus, smooth } from './hall'
import evening from '../../landscape/bow-sky.webp'

// The mandap stands behind the actors, with folded silk, bells and three hanging garlands.
function mandap(h: Hall, parent: T.Group) {
  const a = h.art,
    b = new Batch()
  for (const side of [-1, 1]) {
    const x = side * 1.68
    b.add(
      a.carving,
      turn(
        [
          [0, 0.215],
          [0.084, 0.213],
          [0.118, 0.161],
          [0.228, 0.164],
          [0.241, 0.12],
          [1.71, 0.102],
          [2.136, 0.155],
          [2.281, 0.196],
          [2.323, 0.244],
          [2.427, 0.19],
        ],
        30,
      ).translate(x, 0, -0.92),
      gold,
      3,
      9,
    )
    for (const y of [0.174, 0.32, 0.386, 1.7, 1.842, 2.138, 2.257])
      b.add(
        a.gold,
        ring(y > 0.4 && y < 1.842 ? 0.119 : y > 2 ? 0.174 : 0.146, 0.018, y, 23).translate(x, 0, -0.92),
        lightGold,
      )
    b.add(
      a.brocade,
      patch(48, 42, (u, t) => {
        const q = Math.sin(t * Math.PI * 0.88)
        const px = 1.12 + u * 0.9 + 0.437 * q * Math.sin(t * 6.11 - 0.9) + 0.264 * q
        return v(px * side, 0.04 + 2.36 * t, -0.876 + 0.082 * Math.sin(8 * u * Math.PI + 0.89 * t) + 0.058 * q)
      }),
      0xf8b99e,
      0.94,
      2,
    )
    const gong = turn(
      [
        [-0.13, 0.138],
        [-0.117, 0.142],
        [-0.08, 0.086],
        [0.004, 0.062],
        [0.039, 0.03],
        [0.063, 0.01],
      ],
      22,
    )
    b.add(a.gold, gong.translate(1.245 * side, 1.93, -0.872), lightGold)
    b.add(a.gold, rod(v(1.245 * side, 2.37, -0.872), v(1.245 * side, 1.82, -0.872), 0.009, 0.009), gold)
    b.add(a.gold, jewel(v(1.245 * side, 1.783, -0.872), 0.026, 0.042, 0.026), gold)
  }
  b.add(a.brocade, new T.BoxGeometry(3.983, 0.24, 1.7).translate(0, 2.461, -0.52), 0xfbd6ad, 2.78, 0.37)
  for (let j = 0; j < 3; j++) {
    const curve = (u: number) => v((j - 1) * 1.173 + (u - 0.5) * 1.19, 2.412 - 0.213 * Math.sin(u * Math.PI), -0.583)
    b.wire(
      a.gold,
      lightGold,
      Array.from({ length: 15 }, (_, i) => curve(i / 14)),
      0.017,
    )
    for (let i = 0; i < 29; i++) {
      const q = curve(i / 28)
      b.add(a.silk, jewel(q, 0.041, 0.053, 0.045, 8), i % 6 < 3 ? 0xff8b17 : 0xe63409)
      if (i % 3 === 0) b.add(a.silk, jewel(q.clone().add(v(0, -0.082, 0)), 0.015, 0.068, 0.024), 0x57a542)
    }
  }
  b.add(a.wood, new T.BoxGeometry(3.415, 0.266, 1.16).translate(0, 0.133, -1.76), 0x652818)
  b.add(a.brocade, new T.BoxGeometry(3.442, 0.134, 1.16).translate(0, 0.298, -1.76), 0xffbf9b, 2.65, 0.86)
  for (const x of [-0.605, 0.605]) {
    b.add(a.carving, new T.BoxGeometry(1.195, 1.06, 0.156).translate(x, 0.754, -1.972), gold)
    b.add(
      a.carving,
      new T.CylinderGeometry(0.598, 0.598, 0.157, 58).rotateX(Math.PI / 2).translate(x, 1.29, -1.972),
      lightGold,
      2,
      2,
    )
    b.add(a.brocade, new T.BoxGeometry(1.026, 1.005, 0.158).translate(x, 0.818, -1.929), 0xf6a7a9)
    b.add(
      a.brocade,
      new T.CylinderGeometry(0.512, 0.512, 0.158, 48).rotateX(Math.PI / 2).translate(x, 1.304, -1.925),
      0xffd279,
    )
    for (let i = 0; i < 21; i++) {
      const theta = i * Math.PI * 0.05
      b.add(a.gold, jewel(v(x + 0.552 * Math.cos(theta), 1.289 + 0.552 * Math.sin(theta), -1.854), 0.037), gold)
    }
  }
  parent.add(b.build('Wedding canopy'))
}

export function shower(h: Hall, root: T.Object3D) {
  const rng = random(213)
  const geo = patch(4, 5, (u, t) =>
    v(
      (u - 0.5) * 0.063 * Math.pow(Math.sin(Math.PI * t), 0.62),
      0.019 * (u - 0.5) ** 2 + 0.016 * Math.sin(t * Math.PI),
      0.079 * t,
    ),
  )
  const petals = new T.InstancedMesh(geo, h.art.silk.clone(), 292)
  petals.material.vertexColors = false
  const fall = Array.from({ length: petals.count }, (_, i) => {
    petals.setColorAt(i, new T.Color([0xf66112, 0xffc319, 0xa20721, 0xff6688, 0xfff5bd][i % 5]))
    // The centre garland sheds petals behind the couple. The outer two fall on the aisle.
    const x = (rng() - 0.5) * 4.89
    const z = Math.abs(x) < 1.02 ? -0.62 - rng() * 0.67 : (rng() - 0.601) * 2.675
    return [x, z, rng() * 1.46, 0.9 + rng() * 0.67]
  })
  petals.frustumCulled = false
  root.add(petals)
  petals.visible = false
  const dummy = new T.Object3D()
  return (clock: number) => {
    petals.visible = clock > 0
    if (!petals.visible) return
    for (const [i, [x, z, delay, s]] of fall.entries()) {
      const t = clock - delay
      const a = 4.6 * t + i
      const y = Math.max(0.03, 3.89 - (t - 0.16 * (1 - Math.exp(-6 * Math.max(t, 0)))) * s * 1.46)
      dummy.position.set(x + 0.223 * Math.sin(a), y, z + 0.244 * Math.cos(a))
      dummy.rotation.set(a, a * 0.4, a * 0.83)
      dummy.scale.setScalar(t < 0 ? 0 : s * smooth(y, 0.034, 0.176))
      dummy.updateMatrix()
      petals.setMatrixAt(i, dummy.matrix)
    }
    petals.instanceMatrix.needsUpdate = true
  }
}

export async function couple(h: Hall, royal = false) {
  const [rama, sita, sky] = await Promise.all([createRama(), createSita(), imageMap(evening)])
  sky.colorSpace = T.SRGBColorSpace
  const root = place(h.scene, new T.Group(), 0, 0.003, 0)
  const back = place(
    root,
    new T.Mesh(new T.PlaneGeometry(55, 28), new T.MeshBasicMaterial({ map: sky, fog: false })),
    0,
    3.72,
    -25,
  )
  back.receiveShadow = false
  const a = h.art
  place(root, rama.root, -0.453, 0, -0.18)
  place(root, sita.root, 0.46, 0.0, -0.142)
  rama.root.rotation.y = royal ? 0.151 : 0.389
  sita.root.rotation.y = royal ? -0.149 : -0.417
  mandap(h, root)
  const head = rama.root.getObjectByName('CrownAnchor')!
  const headpiece = place(head, crown(a), 0.0, 0.003, 0.0, 0.157)
  headpiece.visible = royal
  const hairpin = place(sita.root, crown(a), 0, 1.565, 0.036, 0.134)
  hairpin.visible = royal
  const key = new T.DirectionalLight(0xffedcd, 1.3)
  key.position.set(1.3, 2.1, 2.55)
  root.add(key)
  const red = new T.DirectionalLight(0xffac45, 2.33)
  red.position.set(-0.78, 1.27, -0.96)
  root.add(red)
  const rain = shower(h, root)
  const anchor = rama.root.getObjectByName('GarlandAnchor')!
  const pos = (side: number, t: number) => {
    const u = t * Math.PI
    const x = (t < 0.5 ? -1 : 1) * 0.16 * Math.sqrt(Math.abs(Math.cos(u)))
    const y = -0.502 * Math.sin(u),
      z = 0.086 + 0.16 * Math.sin(u)
    return side === 0 ? anchor.localToWorld(v(x, y, z)) : sita.root.localToWorld(v(0.91 * x, 1.396 + y, 0.012 + z))
  }
  h.cleanup.push(rama.dispose)
  function animate(t: number, celebrate: number, aspect: number) {
    const victory = smooth(celebrate, 0, 1.718)
    const blessing = Math.sin(Math.PI * victory)
    if (royal) {
      const raise = 0.517 * (1 - smooth(celebrate, 0, 1.34))
      headpiece.position.y = raise + 0.008
      hairpin.position.y = raise + 1.565
    }
    rama.animate(t, 0.24 + 0.62 * blessing + 0.076 * Math.sin(t))
    sita.animate(t, 0.29 + 0.53 * blessing)
    rain(celebrate)
    const distance = 3.88
    const view = Math.max(royal ? 2.728 : 2.957, 2.086 / aspect)
    const camera = h.camera
    const offset = 0.054 + 0.087 * Math.cos(t * 0.4)
    camera.position.set(offset, 1.666 - 0.42 * victory, distance - 0.456 * victory)
    camera.lookAt(0, (royal ? 0.971 : 0.867) + 0.185 * victory, 0.0)
    camera.fov = (2 * Math.atan((0.5 * view) / distance) * 180) / Math.PI
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    h.scene.userData.aperture = 1.7
    h.scene.userData.focalDistance = distance
    h.scene.environmentIntensity = 0.42
  }
  return { root, animate, pos }
}

export async function wedding(h: Hall) {
  const { scene, host, art: a } = h
  const family = await couple(h)
  const hearth = brazier(h, 0.378)
  hearth.position.z = 0.371
  const blossom = [lotus(a, 0xfff4db, 0xffffff), lotus(a, 0xc90c22, 0xfe6172), lotus(a, 0xfb8105, 0xffdb17)]
  const names = ['jasmine', 'rose', 'marigold']
  const sequence = [2, 1, 0, 0, 1, 2, 1, 2, 0, 0, 2, 1]
  const b = new Batch()
  const trays = blossom.map((f, i) => {
    const x = (i - 1) * 0.542
    b.add(
      a.gold,
      turn(
        [
          [0, 0.154],
          [0.043, 0.227],
          [0.086, 0.123],
          [0.143, 0.063],
          [0.258, 0.058],
          [0.284, 0.13],
          [0.354, 0.197],
          [0.392, 0.217],
        ],
        32,
      ).translate(x, 0, 1.09),
      gold,
    )
    b.add(
      a.carving,
      turn(
        [
          [0.281, 0.123],
          [0.324, 0.176],
          [0.381, 0.22],
        ],
        38,
      ).translate(x, 0, 1.09),
      lightGold,
      3,
    )
    for (const r of [0.147, 0.195]) b.add(a.gold, ring(r, 0.011, 0.355, 28).translate(x, 0, 1.09), gold)
    const t = place(scene, f.clone(), x, 0.382, 1.09, 0.216)
    t.rotation.x = 0.715
    return t
  })
  scene.add(b.build('Flower trays'))
  const focus = h.focus(0.235)
  const beads: { obj: T.Group; side: number; u: number; start: T.Vector3; at: number }[] = []
  let done = 0,
    selected = -1,
    mistakes = 0,
    won = Infinity,
    cool = 0
  const uValues = [0.01, 0.095, 0.19, 0.29, 0.393, 0.467, 0.533, 0.607, 0.71, 0.81, 0.905, 0.99]
  function choose(i: number) {
    if (h.finished || h.time < cool || i < 0) return
    if (sequence[done] !== i) {
      mistakes++
      host.flash('Choose ' + names[sequence[done]])
      host.sound('stone', 0.763)
      return
    }
    const side = done % 2
    const step = Math.floor(done / 2)
    for (let j = 0; j < 2; j++) {
      const from = trays[i].position.clone()
      const bud = place(scene, blossom[i].clone(), from.x, from.y, from.z, 0.127)
      beads.push({ obj: bud, u: uValues[step * 2 + j], side, start: from, at: h.time + 0.055 * j })
    }
    done++
    cool = h.time + 0.18
    host.sound('chime', 0.918 + 0.042 * i)
    if (done === sequence.length) {
      won = h.time + 0.56
      host.sound('gate', 1.33)
      h.finish(true, 'The wedding fire', 'Both garlands are complete.', 3.12)
    }
  }
  const center = (i: number) => h.project(trays[i].position.clone().add(v(0, 0.074, 0.032)))
  return h.play({
    update() {
      const t = h.time
      family.animate(t, Math.max(0, t - won), h.aspect)
      for (const p of beads) {
        const k = smooth(t - p.at, 0, 0.528)
        p.obj.position.lerpVectors(p.start, family.pos(p.side, p.u), k)
        p.obj.position.y += k * (1 - k) * 0.986
        p.obj.rotation.set(1.17 + 0.298 * k, Math.sin(p.u * 13) * k * 0.26, k * tau)
        p.obj.scale.setScalar(0.112 - 0.041 * k)
      }
      for (const [i, t] of trays.entries()) t.rotation.y = 0.153 * Math.sin(2 * h.time + 3 * i)
      if (selected >= 0) {
        focus.position.copy(trays[selected].position)
        focus.rotation.x = 0.64
      }
      focus.visible = selected >= 0 && !h.finished
      h.hud(
        'Wedding garlands',
        done + ' / ' + sequence.length + ' flowers',
        h.finished ? '' : 'Choose ' + names[sequence[done]] + '  ·  ' + ['white', 'red', 'gold'][sequence[done]],
        done / sequence.length,
      )
    },
    pointer(phase, x, y) {
      if (phase !== 'down') return
      selected = -1
      const hits = trays.map((_, i) => center(i)).map((p) => Math.hypot((p.x - x) * h.aspect, p.y - y))
      const nearest = Math.min(...hits)
      if (nearest < Math.min(0.132, h.aspect * 0.139)) choose(hits.indexOf(nearest))
    },
    key(code, down) {
      if (!down) return
      if (/^Digit[1-3]$/.test(code)) choose(Number(code[5]) - 1)
      if (plus(code)) choose(Math.max(0, selected))
      else if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(code))
        selected = selected < 0 ? 0 : (selected + (['ArrowLeft', 'KeyA'].includes(code) ? 2 : 1)) % 3
    },
    state: () => ({
      modeName: 'wedding',
      strung: done,
      mistakes,
      focus: selected,
      next: names[sequence[done]],
      blooms: trays.map((_, i) => ({ i, color: names[i], ...center(i) })),
    }),
  })
}
