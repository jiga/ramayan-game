import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { tau, vec as v } from '../../bow/art'
import { Batch, jewel, rod, turn } from '../../bow/shape'
import dawn from '../../landscape/flight-sky.webp'
import evening from '../../landscape/bow-sky.webp'
import night from '../../landscape/indigo.webp'
import { passenger } from '../flight/craft'
import { createRama } from '../flight/royal'
import { messenger } from '../trail/arrival'
import { crown, fire, gold, lightGold, oldGold, lotus, place, ring, sandals, type Art } from './art'
import { shower } from './ceremony'
import { stage } from './ending'
import { type Hall, type Finale, smooth } from './hall'

// The empty throne and the coronation use the same carved seat.
export function seat(a: Pick<Art, 'gold' | 'carving' | 'brocade' | 'enamel' | 'wood'>) {
  const work = new Batch()
  for (let i = 0; i < 4; i++) {
    const y = 0.113 * i
    work.add(
      i === 2 ? a.carving : a.wood,
      new T.BoxGeometry(1.88 - i * 0.117, 0.114, 1.44 - i * 0.099).translate(0, y + 0.059, 0),
      i === 2 ? gold : 0x82351d,
      4,
      1,
    )
    work.add(
      a.gold,
      new T.BoxGeometry(1.905 - i * 0.117, 0.018, 1.459 - i * 0.099).translate(0, y + 0.105, 0),
      lightGold,
    )
  }
  const screen = (r: number, z: number, material: T.Material, color: number) => {
    work.add(
      material,
      new T.CylinderGeometry(r, r, 0.13, 72).rotateX(Math.PI * 0.5).translate(0, 1.267, z),
      color,
      3.1,
      3.1,
    )
    work.add(material, new T.BoxGeometry(r * 2, 0.855, 0.13).translate(0, 0.84, z), color, 2.8, 1.72)
  }
  screen(0.778, -0.56, a.carving, gold)
  screen(0.594, -0.513, a.brocade, 0xde9284)
  for (const r of [0.595, 0.64, 0.776])
    work.add(
      a.gold,
      ring(r, 0.011, 0, 84)
        .rotateX(Math.PI / 2)
        .translate(0, 1.267, -0.472),
      lightGold,
    )
  for (let i = 0; i < 45; i++) {
    const angle = (Math.PI * i) / 44
    const x = Math.cos(angle),
      y = Math.sin(angle)
    work.add(a.gold, jewel(v(0.708 * x, 1.267 + 0.708 * y, -0.484), 0.034, 0.034, 0.027), lightGold)
    if (i % 2 === 0) work.add(a.enamel, jewel(v(0.708 * x, 1.267 + 0.708 * y, -0.458), 0.021), 0xa30110)
    if (i % 2 === 0)
      work.add(
        a.gold,
        jewel(v(0, 0.854, -0.532), 0.018, i % 4 === 0 ? 0.132 : 0.082, 0.022)
          .rotateZ(angle - tau / 4)
          .translate(0, 1.267, 0),
        gold,
      )
  }
  work.add(a.brocade, new T.BoxGeometry(1.351, 0.153, 1.048).translate(0, 0.521, 0), 0xf6aa91, 2, 1)
  for (const sign of [-1, 1]) {
    const x = sign * 0.69
    work.add(a.carving, rod(v(x, 0.843, -0.48), v(x, 0.843, 0.408), 0.066, 0.08, 24), gold)
    for (const z of [-0.34, 0.34]) {
      work.add(
        a.carving,
        turn(
          [
            [0.382, 0.082],
            [0.536, 0.088],
            [0.59, 0.069],
            [0.717, 0.04],
            [0.793, 0.091],
            [0.846, 0.08],
          ],
          21,
        ).translate(x, 0, z),
        gold,
      )
    }
    work.add(a.gold, jewel(v(x, 0.855, 0.401), 0.091, 0.123, 0.093), gold)
    work.add(a.enamel, jewel(v(x, 0.86, 0.487), 0.041, 0.054, 0.023), 0x086d74)
    for (let j = 0; j < 4; j++)
      work.add(
        a.gold,
        ring(0.08, 0.008, 0)
          .rotateX(Math.PI / 2)
          .translate(x, 0.844, 0.228 + 0.035 * j),
        lightGold,
      )
  }
  return work.build('The royal seat')
}

export async function succession(h: Hall): Promise<Finale> {
  const empty = h.id === 'sandals',
    a = h.art
  const { root, frame } = await stage(h, empty ? night : evening)
  const throne = place(root, seat(a), 0, 0, empty ? 0 : -0.998, empty ? 1 : 1.134)
  const flowers = lotus(a, 0xe9271b, 0xfab71f)
  for (const side of [-1, 1]) {
    for (let j = 0; j < 6; j++) {
      const rose = place(
        throne,
        flowers.clone(),
        side * (0.45 + 0.16 * j),
        0.041,
        0.88 - 0.261 * j,
        0.144 + h.random() * 0.074,
      )
      rose.rotation.y = h.random() * tau
    }
  }
  if (empty) {
    const padukas = place(throne, sandals(a), 0, 0.612, 0.091, 0.433)
    padukas.rotation.y = Math.PI
    const lamps = [-1, 1].map((sign) => {
      const candelabrum = new Batch()
      candelabrum.add(
        a.carving,
        turn(
          [
            [0, 0.25],
            [0.056, 0.244],
            [0.126, 0.101],
            [0.286, 0.054],
            [0.466, 0.105],
            [0.513, 0.067],
            [0.941, 0.049],
            [1.071, 0.231],
            [1.129, 0.262],
            [1.133, 0],
          ],
          32,
        ),
        gold,
        2,
        4,
      )
      for (const y of [0.219, 0.564, 0.777, 0.839]) candelabrum.add(a.gold, ring(0.066, 0.015, y), lightGold)
      const stand = place(root, candelabrum.build('Lamp of vigil'), 1.115 * sign, 0, 0.118)
      const flame = fire(stand, h.halo, sign, 0.939)
      flame.root.position.y = 1.12
      place(stand, new T.PointLight(0xff8728, 1.78, 2.17), 0, 1.311, 0)
      return flame
    })
    return {
      root,
      animate(t, age) {
        const q = smooth(age, 0, 3.15)
        padukas.position.y = 0.6 + 0.583 * (1 - smooth(age, 0.013, 1.34))
        for (const f of lamps) f.update(t)
        frame(
          -0.648 + 0.938 * q,
          1.456 + 0.435 * q,
          3.121 - q * 0.633,
          0.981 - 0.311 * q,
          2.816 - 1.122 * q,
          2.68 - 0.794 * q,
        )
      },
    }
  }
  const [king, prince] = await Promise.all([messenger(a), messenger(a)])
  const rain = shower(h, root)
  const cap = place(king.head, crown(a), 0, 0.194, 0.02, 0.225)
  king.head.getObjectByName('Diadem')!.visible = false
  place(root, king.root, -0.322, 0, 0.04, 0.95)
  place(root, prince.root, 0.644, 0, 0.063, 0.794)
  prince.mace.visible = false
  const festoon = new Batch()
  for (let i = 0; i <= 30; i++) {
    const q = i / 30,
      x = q * 0.309 - 0.154
    festoon.add(
      a.silk,
      jewel(v(x, 0.434 - 0.344 * Math.sin(Math.PI * q), 0.134 + 0.053 * Math.sin(q * Math.PI)), 0.033, 0.041, 0.032, 8),
      i % 4 > 1 ? 0xffedcb : 0xf59b09,
    )
  }
  king.root.getObjectByName('Chest')!.add(festoon.build('Garland of Kishkindha'))
  return {
    root,
    animate(t, age) {
      const q = smooth(age, 0, 3.15),
        bow = Math.sin(Math.PI * smooth(age, 0, 2.15))
      cap.position.y = 0.199 + 0.598 * (1 - smooth(age, 0.136, 1.66))
      king.root.rotation.y = 0.272 - 0.129 * q
      prince.root.rotation.y = -0.713 + 0.239 * q
      king.animate(t, 0.966 * bow + 0.101)
      prince.animate(t, 0.465 * bow + 0.42)
      rain(age - 0.31)
      frame(0.807 - 1.137 * q, 1.883 - 0.739 * q, 4.65 - 0.77 * q, 1.213, 3.08 - 0.696 * q, 2.345)
    },
  }
}

function instrument(a: Art) {
  const b = new Batch()
  b.add(a.wood, jewel(v(-0.255, -0.074, 0), 0.153, 0.135, 0.122, 22), 0xbe4c1a)
  b.add(a.carving, new T.TorusGeometry(0.121, 0.012, 9, 54).translate(-0.255, -0.062, 0.065), gold)
  b.add(a.wood, rod(v(-0.301, 0, 0), v(0.544, 0, 0), 0.048, 0.027, 20), 0x8f380e)
  b.add(a.wood, jewel(v(0.381, -0.059, 0), 0.074, 0.067, 0.063, 15), 0xbe4c1a)
  for (let i = 0; i < 14; i++)
    b.add(
      a.gold,
      ring(0.042, 0.006, 0, 18)
        .rotateZ(tau / 4)
        .translate(-0.137 + i * 0.032, 0, 0),
      i % 3 ? oldGold : lightGold,
    )
  for (let i = 0; i < 4; i++) {
    const y = 0.011 * (i - 1.5)
    b.add(a.gold, rod(v(-0.28, y, 0.082), v(0.484, y, 0.046), 0.0016, 0.001, 5), lightGold)
    b.add(a.gold, jewel(v(0.406 + i * 0.032, 0.053 * (i % 2 ? 1 : -1), 0), 0.017, 0.036, 0.015), gold)
  }
  return b.build('Veena')
}

export async function recital(h: Hall): Promise<Finale> {
  const [{ root, frame }, rama, bard] = await Promise.all([stage(h, dawn), createRama(), passenger('Lakshmana', h.art)])
  h.cleanup.push(rama.dispose)
  const a = h.art
  place(root, seat(a), 0, 0, -1.441, 1.217)
  place(root, rama.root, 0, 0, -0.361)
  place(rama.root.getObjectByName('CrownAnchor')!, crown(a), 0, 0.009, 0, 0.157)
  const twins = [-1, 1].map((sign) => {
    const boy = place(root, clone(bard), 0.819 * sign, 0, 0.641, 0.774)
    boy.name = sign < 0 ? 'Lava' : 'Kusha'
    const head = boy.getObjectByName('Head')!
    head.scale.setScalar(1.137)
    boy.rotation.y = sign * -2.154
    const veena = place(boy, instrument(a), 0, 1.011, 0.27)
    return { boy, head, veena, sign }
  })
  return {
    root,
    animate(t, age) {
      const q = smooth(age, 0, 3.15)
      for (const { boy, head, veena, sign } of twins) {
        const beat = Math.sin(t * 4.13 + sign * 1.17)
        head.rotation.x = -0.147 + 0.067 * beat
        head.rotation.y = -0.289 * sign
        veena.rotation.x = 0.106 + 0.06 * beat
        boy.rotation.x = 0.014 + 0.024 * beat
      }
      rama.root.rotation.y = 0.383 - 0.731 * q
      rama.animate(t, 0.18 + 0.524 * smooth(age, 1.78, 3.14))
      frame(-1.063 + 1.656 * q, 1.171 + 0.258 * q, 5.32 - 0.26 * q, 1.054, 2.631 - 0.315 * q, 3.059)
    },
  }
}
