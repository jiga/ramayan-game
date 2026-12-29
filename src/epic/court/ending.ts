import { imageMap } from '../../maps'
import * as T from 'three'
import { tau, vec as v } from '../../bow/art'
import { Batch, jewel, patch, turn } from '../../bow/shape'
import { makeHanuman, preloadHanuman } from '../../leap/hanuman'
import dawn from '../../landscape/flight-sky.webp'
import dusk from '../../landscape/indigo.webp'
import evening from '../../landscape/bow-sky.webp'
import { createRama } from '../flight/royal'
import { messenger } from '../trail/arrival'
import { groundedHanuman } from '../../rpg/foes/allies'
import { createSita } from '../trail/sita'
import { cuts, fire, gold, lightGold, lotus, place, polar, ring, signet } from './art'
import { shower } from './ceremony'
import { type Hall, type Finale, smooth } from './hall'

export async function stage(h: Hall, sky: string) {
  const texture = await imageMap(sky)
  texture.colorSpace = T.SRGBColorSpace
  const root = place(h.scene, new T.Group(), 0, 0.004, 0)
  // Surround the camera so a tall view never sees the edge of the sky.
  const backdrop = new T.Mesh(
    new T.SphereGeometry(61, 64, 32),
    new T.MeshBasicMaterial({ map: texture, side: T.BackSide, fog: false, depthWrite: false }),
  )
  backdrop.scale.x = -1
  backdrop.renderOrder = -2
  root.add(backdrop)
  const fill = new T.DirectionalLight(sky === dusk ? 0xc7deff : 0xffeed8, 1.22)
  place(root, fill, 1.54, 2.34, 2.8)
  place(root, new T.DirectionalLight(sky === dusk ? 0x91baff : 0xffac47, 2.29), -1.91, 2.23, -2.08)
  const target = v()
  // Fit the two actors on a narrow screen. Leave the lower third for the outcome.
  function frame(x: number, y: number, z: number, heading: number, height: number, width: number, center = 0) {
    const camera = h.camera
    camera.position.set(x, y, z)
    target.set(center, heading, 0)
    const distance = camera.position.distanceTo(target)
    camera.lookAt(target)
    camera.fov = (360 / Math.PI) * Math.atan(Math.max(height, width / h.aspect) / (2 * distance))
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    h.scene.userData.aperture = 1.72
    h.scene.userData.focalDistance = distance
  }
  return { root, frame }
}

// A vow before the fire in Kishkindha. Later, Agni restores Sita to Rama.
export async function witness(h: Hall): Promise<Finale> {
  const reunion = h.id === 'agni'
  const [rama, guest, { root, frame }] = await Promise.all([
    createRama(),
    reunion ? createSita('standing', 'reunion') : messenger(h.art),
    stage(h, reunion ? evening : dusk),
  ])
  h.cleanup.push(rama.dispose)
  place(root, rama.root, -0.57, 0, -0.04)
  place(root, guest.root, 0.556, 0, 0, reunion ? 1 : 0.889)
  const rain = shower(h, root)
  if ('head' in guest) {
    const ornament = guest.head.getObjectByName('Diadem')
    if (ornament) ornament.visible = false
  }
  const flames = Array.from({ length: reunion ? 18 : 8 }, (_, i) => {
    const path = reunion ? polar(1.44, (i - 8.5) * 0.216) : polar(0.21, (i * tau) / 8)
    const jet = fire(root, h.halo, i * 4.56, reunion ? 1.42 : 1.27)
    jet.root.position.set(path.x, reunion ? 0.043 : 0.321, path.z + (reunion ? 0 : 0.44))
    return jet
  })
  if (!reunion) {
    const b = new Batch()
    b.add(
      h.art.carving,
      turn(
        [
          [0, 0.386],
          [0.042, 0.378],
          [0.066, 0.262],
          [0.257, 0.203],
          [0.29, 0.34],
        ],
        24,
      ),
      gold,
    )
    for (let i = 0; i < 3; i++) {
      const radius = 0.36 - i * 0.052,
        y = 0.27 + 0.041 * i
      b.add(
        h.art.carving,
        turn(
          [
            [y, radius],
            [y + 0.052, radius],
            [y + 0.052, 0.0],
          ],
          8,
        ),
        gold,
      )
    }
    place(root, b.build('Sacred fire'), 0, 0, 0.44)
  }
  const key = place(root, new T.PointLight(0xff711c, 3.81, 5), 0, 0.56, reunion ? -0.74 : 0.54)
  return {
    root,
    animate(time, age) {
      const q = smooth(age, 0, 3.1)
      const bow = Math.sin(Math.PI * smooth(age, 0.05, 2.53))
      rama.root.rotation.y = 0.92 - 0.417 * q
      guest.root.rotation.y = -0.91 + 0.431 * q
      rama.animate(time, 0.21 + 0.57 * bow)
      guest.animate(time, 0.18 + 0.737 * bow)
      flames.forEach((jet, i) =>
        jet.update(time, 0.834 + 0.199 * Math.sin(i * 19 + time * 2.8) + (reunion ? 0.63 * (1 - q) : 0)),
      )
      key.intensity = 4 + 0.38 * Math.sin(time * 18) + (reunion ? 5 * (1 - q) : 0)
      if (reunion) rain(age - 0.3)
      frame(-0.93 + q * 1.28, 1.63 - 0.42 * q, 4.3 - 0.51 * q, 1.033 + 0.082 * q, 2.83 - 0.61 * q, 2.116)
    },
  }
}

// Keep the ring and the jewel attached to the hands or the gift tray through the change of camera.
export async function grove(h: Hall): Promise<Finale> {
  const gift = h.id === 'token'
  const [sita, hanuman, { root, frame }] = await Promise.all([
    createSita('seated', 'grove'),
    groundedHanuman('grove'),
    stage(h, dusk),
  ])
  h.cleanup.push(hanuman.dispose)
  const a = h.art
  place(root, sita.root, 0.39, 0.043, -0.026)
  sita.root.rotation.y = -0.62
  place(root, hanuman.root, -0.537, 0, 0, 0.56)
  hanuman.root.rotation.y = Math.PI + 0.91
  const listener = sita.root.getObjectByName('Sita · portrait') ?? sita.root
  const eye = v()
  const cushion = new Batch()
  cushion.add(
    a.brocade,
    turn(
      [
        [0, 0.527],
        [0.008, 0.611],
        [0.023, 0.62],
        [0.048, 0.546],
        [0.048, 0],
      ],
      72,
    ),
    0xf7c2aa,
    5,
    0.86,
  )
  cushion.add(a.gold, ring(0.598, 0.009, 0.031, 80), lightGold)
  place(root, cushion.build('Seat beneath the tree'), 0.39, 0, 0.017)
  const pink = lotus(a, 0xc91840, 0xeecdeb)
  for (let i = 0; i < 22; i++) {
    const p = polar(0.903 + 0.213 * Math.sin(i * 3.4), (i * tau) / 22)
    place(root, pink.clone(), p.x, 0.019, p.z, 0.073 + 0.075 * h.random())
  }
  const bowl = new Batch()
  bowl.add(
    a.carving,
    turn(
      [
        [0, 0.19],
        [0.026, 0.219],
        [0.043, 0.136],
        [0.123, 0.097],
        [0.156, 0.245],
        [0.202, 0.273],
        [0.211, 0.23],
        [0.184, 0],
      ],
      48,
    ),
    gold,
    3,
    1,
  )
  bowl.add(a.gold, ring(0.264, 0.012, 0.205), lightGold)
  cuts(bowl, a, 0.232, 0.205, 22, 0.011, lightGold)
  const tray = place(root, bowl.build('The message'), -0.215, 0.015, 0.407, 0.79)
  place(tray, lotus(a, 0xd5173b, 0xfdf1c0), 0, 0.196, 0, 0.172)
  if (gift) {
    // The jewel hangs from a finger of the small Vanara in Sundara 5.38.70.
    const hand = hanuman.offering
    const bail = new Batch()
    bail.add(a.gold, ring(0.00943, 0.00077, 0, 48).translate(0.01, 0.024, -0.0568), lightGold)
    bail.wire(
      a.gold,
      gold,
      [v(0.01, 0.024, -0.04737), v(0.012, 0.024, -0.034), v(0.015, 0.021, -0.022)],
      0.00137,
      12,
      8,
    )
    hand.add(bail.build('Finger clasp'))
    const ruby = place(hand, signet(a, 'token'), 0.015, -0.023, -0.022, 0.044)
    ruby.rotation.set(Math.PI * 0.5, -0.47, 0, 'YXZ')
  } else {
    const piece = place(sita.palm, signet(a, 'ring'), -0.02944, 0.03548, 0.00127, 0.01741)
    piece.rotation.set(0.48175, 0, -0.19076, 'ZXY')
  }
  const speaker = hanuman.root.getObjectByName('Hanuman · eye 1')!
  const attention = v()
  const aura = place(root, new T.PointLight(0xffb540, 0.947, 1.99), -0.211, 0.512, 0.59)
  return {
    root,
    animate(t, age) {
      const q = smooth(age, 0, 3.14),
        bow = Math.sin(Math.PI * q)
      hanuman.animate(t, 0.249 + 0.655 * bow, listener.getWorldPosition(eye))
      sita.palm.getWorldPosition(attention).lerp(speaker.getWorldPosition(eye), gift ? 1 : smooth(q, 0.09, 0.71))
      sita.animate(t, gift ? 0.356 + 0.28 * bow : 0.818 - 0.602 * q, attention)
      aura.intensity = 0.823 + 0.19 * bow
      frame(
        (gift ? -1 : 1) * (0.956 - 0.747 * q),
        1.13 - 0.371 * q,
        2.26 + q * 0.39,
        0.599 + 0.01 * q,
        1.713 - 0.23 * q,
        1.801,
      )
    },
  }
}

export async function earth(h: Hall): Promise<Finale> {
  const [sita, { root, frame }] = await Promise.all([createSita('seated', 'oath'), stage(h, dawn)])
  const a = h.art
  const seat = new Batch()
  seat.add(
    a.carving,
    turn(
      [
        [-0.468, 0.328],
        [-0.329, 0.493],
        [-0.178, 0.532],
        [-0.086, 0.718],
        [-0.038, 0.746],
        [-0.014, 0.72],
        [-0.011, 0],
      ],
      80,
    ),
    gold,
    6,
    1.5,
  )
  seat.add(a.brocade, new T.CylinderGeometry(0.664, 0.677, 0.12, 80).translate(0, 0.047, 0), 0xffbac3, 1.3, 0.72)
  for (const [r, y] of [
    [0.703, 0],
    [0.68, 0.082],
    [0.735, -0.069],
  ])
    seat.add(a.gold, ring(r, 0.014, y, 88), lightGold)
  cuts(seat, a, 0.707, 0.029, 48, 0.031, lightGold)
  for (let i = 0; i < 19; i++) {
    const p = polar(0.63, (i - 9) * 0.16)
    const rise = 0.312 + 0.736 * Math.sin((i * Math.PI) / 18) ** 1.42
    seat.add(a.carving, jewel(v(p.x, rise * 0.5, p.z), 0.078, rise * 0.63, 0.058, 14), gold)
    seat.add(a.gold, jewel(v(p.x, rise * 1.11, p.z), 0.037, 0.047, 0.037), lightGold)
  }
  const throne = place(root, seat.build('Seat of the earth'), 0, 0, -0.04)
  place(throne, sita.root, 0, 0.108, 0)
  const bloom = place(root, lotus(a, 0xc91447, 0xffd8d0), 0, 0.002, 0)
  const rain = shower(h, root)
  const light = place(root, new T.PointLight(0xffbb66, 2.17, 3), 0, 1.21, -0.911)
  return {
    root,
    animate(t, age) {
      const q = smooth(age, 0, 3.15)
      const settle = smooth(age, 1.241, 3.187)
      throne.position.y = 0.451 + 0.16 * Math.sin(Math.PI * q) - 0.328 * settle
      bloom.scale.set(1.312 + 0.22 * q, 0.428 + 0.265 * settle, 1.312 + 0.22 * q)
      bloom.rotation.y = -0.15 + 0.36 * q
      light.intensity = 3.9 + 2.5 * q
      sita.animate(t, 0.21 + 0.68 * settle)
      rain(age)
      frame(-0.783 + 1.07 * q, 1.59 - 0.496 * q, 3.75 - 0.38 * q, throne.position.y + 0.627, 2.218 - 0.261 * q, 1.971)
    },
  }
}

// Hand over to the same flying figure that the player controls in the next level.
export async function wind(h: Hall): Promise<Finale> {
  const [{ root, frame }] = await Promise.all([stage(h, dawn), preloadHanuman()])
  const { hero, animate } = makeHanuman()
  const body = place(root, new T.Group(), 0, 0, 0)
  body.add(hero)
  const cloth = h.art.silk.clone()
  cloth.vertexColors = false
  const leaf = patch(4, 5, (u, w) => v((u - 0.5) * 0.063 * Math.sin(w * Math.PI), 0.027 * w * w, 0.114 * w))
  const leaves = new T.InstancedMesh(leaf, cloth, 148)
  leaves.frustumCulled = false
  root.add(leaves)
  const drift = Array.from({ length: leaves.count }, (_, i) => {
    leaves.setColorAt(i, new T.Color([0xd75e10, 0x81b52c, 0xffb623, 0xefa334][i % 4]))
    return [h.random() * tau, h.random(), h.random() * 1.93 + 0.74]
  })
  const petal = new T.Object3D()
  let launched = false
  return {
    root,
    animate(_t, age) {
      const q = smooth(age, 0.073, 2.891)
      if (!launched) {
        h.host.sound('wind', 0.83)
        launched = true
      }
      const size = 0.484 + 1.359 * q
      body.scale.setScalar(size)
      body.rotation.y = -1.832 - 0.794 * q
      body.position.set(0, 1.473 * size + q * 0.71, 0)
      animate(age, -0.061, 0.091 + 0.23 * q, 0.4 * q, 3 + q * 21)
      for (const [i, [angle, phase, r]] of drift.entries()) {
        const rise = (phase + age * 0.33) % 1
        const theta = angle + age * 1.3 + q
        petal.position.set(Math.cos(theta) * (r + 1.6 * rise), 0.034 + rise * (1.161 + 4.89 * q), Math.sin(theta) * r)
        petal.rotation.set(3.24 * age + i, theta, -3.31 * age + i)
        petal.scale.setScalar(Math.sin(rise * Math.PI) * (0.704 + q))
        petal.updateMatrix()
        leaves.setMatrixAt(i, petal.matrix)
      }
      leaves.instanceMatrix.needsUpdate = true
      frame(
        -0.714 + 0.977 * q,
        1.472 + 0.63 * q,
        5.12 + 5.77 * q,
        body.position.y - 0.203 * q,
        2.722 + 4.082 * q,
        3.47 + 6.16 * q,
      )
    },
  }
}
