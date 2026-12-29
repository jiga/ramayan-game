import * as T from 'three'
import { random, tau, vec } from '../../bow/art'
import { towerKit } from '../../bow/citadel'
import { plume, sootField } from '../../bow/fire'
import { Batch, jewel, patch, rod, turn } from '../../bow/shape'
import { palaceSurfaces } from '../../bow/surfaces'
import { instances, transform, type Land } from './land'
import { coconut } from '../../leap/forest'
import { petals } from './flowers'
import type { Route } from './route'

const copper = 0xb36a2c,
  gilt = 0xffcf78,
  vermilion = 0x932312

export async function arcade(route: Route, art: Land) {
  const { scene, end } = route,
    rng = random(518)
  const palace = await palaceSurfaces()
  const tower = await towerKit(palace)
  const b = new Batch(),
    dark = 0x5c4b52,
    sand = 0xecc496
  const window = new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color(3.6, 1.52, 0.34) })
  const gold = palace.gold
  const floor = art.mud.clone()
  floor.roughness = 0.36
  const sidewall = palace.stone
  const relief = palace.frieze
  const deck = new T.BoxGeometry(13.4, 1, 63).translate(0, -0.571, -25)
  b.add(floor, deck, dark, 4, 20)
  for (let j = -2; j < 43; j++) {
    const s = j * 1.31
    for (let i = -2; i <= 2; i++) {
      const shade = new T.Color(i === 0 ? 0xe3b890 : 0xe7d3b8).multiplyScalar(0.72 + rng() * 0.49)
      const slab = new T.BoxGeometry(1.284, 0.2, 1.297).translate(i * 1.3, -0.1, -s)
      b.add(floor, slab, shade)
    }
    for (const sign of [-1, 1]) {
      b.add(gold, new T.BoxGeometry(0.046, 0.023, 1.307).translate(0.696 * sign, 0.003, -s), copper)
      b.add(
        gold,
        new T.BoxGeometry(0.19, 0.017, 0.19).rotateY(Math.PI / 4).translate(0.696 * sign, 0.012, -s),
        gilt,
      )
    }
  }
  for (const sign of [-1, 1]) {
    const x = sign * 3.97
    b.add(sidewall, new T.BoxGeometry(1.69, 1.51, 61).translate(x, 0.22, -26), dark, 9, 0.97)
    b.add(relief, new T.BoxGeometry(1.83, 0.694, 61).translate(x, 0.52, -26), sand, 16, 1)
    b.add(gold, new T.BoxGeometry(1.9, 0.051, 61).translate(x, 0.943, -26), gilt, 12)
    b.add(sidewall, new T.BoxGeometry(5.52, 3.51, 61).translate(sign * 8.76, 1.51, -26), sand, 17, 2)
    b.add(relief, new T.BoxGeometry(5.61, 0.93, 61).translate(sign * 8.76, 2.991, -26), sand, 19, 1)
    for (let j = 0; j < 45; j++) {
      const z = -1.06 * j
      b.add(window, new T.BoxGeometry(0.09, 0.91, 0.35).translate(6 * sign, 1.71, z), j % 3 ? 0xff9e19 : 0x6f3031)
    }
    for (let j = 0; j < 14; j++) {
      const s = j * 3.61,
        x = sign * 3.31
      b.add(
        sidewall,
        turn(
          [
            [0.93, 0.47],
            [1.07, 0.46],
            [1.13, 0.36],
            [1.21, 0.37],
            [1.33, 0.23],
            [3.54, 0.19],
            [3.71, 0.32],
            [3.81, 0.41],
            [4.03, 0.49],
          ],
          12,
        ).translate(x, 0, -s),
        sand,
        1,
        1,
      )
      for (const y of [1.11, 1.24, 3.54, 3.77, 3.94])
        b.add(
          gold,
          new T.CylinderGeometry(
            y < 1.3 ? 0.386 : y > 3.72 ? 0.45 : 0.24,
            y < 1.3 ? 0.394 : y > 3.72 ? 0.46 : 0.25,
            0.081,
            12,
          ).translate(x, y, -s),
          gilt,
        )
      for (let k = 0; k < 8; k++) {
        const a = (k * tau) / 8
        b.add(
          gold,
          jewel(vec(x + 0.261 * Math.cos(a), 3.58, 0.264 * Math.sin(a) - s), 0.047, 0.149, 0.048, 7),
          copper,
        )
      }
      const veil = patch(17, 7, (u, v) =>
        vec(
          sign * (3.23 + 0.14 * Math.cos(u * 53) * v),
          4.21 - (0.81 + 0.33 * v) * Math.sin(Math.PI * u) ** 0.55,
          -s - u * 3.61,
        ),
      )
      b.add(art.silk, veil, vermilion)
      b.add(
        gold,
        patch(19, 2, (u, v) =>
          vec(
            sign * (3.22 + 0.14 * Math.cos(u * 53)),
            4.21 - (1.066 + 0.069 * v) * Math.sin(Math.PI * u) ** 0.55,
            -s - u * 3.61,
          ),
        ),
        gilt,
      )
    }
    b.add(relief, new T.BoxGeometry(1.76, 0.774, 52).translate(3.64 * sign, 4.31, -23), sand, 17)
    b.add(gold, new T.BoxGeometry(1.91, 0.071, 52).translate(3.64 * sign, 3.96, -23), gilt, 11)
    b.add(gold, new T.BoxGeometry(1.99, 0.16, 52).translate(3.64 * sign, 4.75, -23), copper, 12)
  }
  scene.add(b.build('Ravana’s arcade'))
  const skyline: T.Matrix4[] = []
  for (const sign of [-1, 1])
    for (let i = 0; i < 7; i++) {
      const s = 1 + i * 8.16
      const d = 2.51 + rng() * 1.45
      skyline.push(transform(route.point(sign * (11 + rng() * 4), s, 2.71), rng() * 0.44, d))
    }
  for (const child of tower('hall').children) instances(scene, child as T.Mesh, skyline, false)
  const gate = tower('great')
  gate.position.copy(route.point(0, end + 27, -0.91))
  gate.scale.setScalar(5.7)
  scene.add(gate)
  // Beyond the last sentry, an open arch reveals the grove.
  const leaves: T.Matrix4[] = [],
    flowers: T.Matrix4[] = []
  for (const side of [-1, 1]) {
    const x = side * 2.43,
      z = -end - 4.7
    b.add(relief, new T.BoxGeometry(1.34, 2.58, 1.37).translate(x, 1.27, z), sand, 1, 2)
    for (const y of [0.17, 2.48]) b.add(gold, new T.BoxGeometry(1.48, 0.19, 1.46).translate(x, y, z), gilt)
    for (let j = 0; j < 7; j++) {
      const s = end + 6.2 + rng() * 7.25
      leaves.push(transform(route.point(side * (1.44 + rng() * 1.86), s), rng() * tau, 2.7 + rng() * 2.95))
    }
    for (let j = 0; j < 52; j++) {
      flowers.push(
        transform(
          route.point(side * (0.69 + rng() * 1.11), end + 1.3 + rng() * 8.61, 0.044),
          rng() * tau,
          0.047 + 0.116 * rng(),
        ),
      )
    }
  }
  for (let j = 0; j < 23; j++) {
    const a = ((j - 11) * Math.PI) / 23
    const x = 2.05 * Math.sin(a),
      y = 2.51 + 1.866 * Math.cos(a),
      z = -end - 4.7
    b.add(relief, new T.BoxGeometry(0.291, 0.474, 1.05).rotateZ(-a).translate(x, y, z), sand)
    b.add(gold, jewel(vec(x, y, z + 0.57), 0.058), gilt)
  }
  scene.add(b.build('The garden gate'))
  instances(scene, coconut(21), leaves)
  petals(route, art, flowers, true)
  for (const side of [-1, 1]) {
    const fill = new T.PointLight(0xffb660, 6.4, 8.56)
    scene.add(fill)
    route.animations.push((time) => {
      fill.position.copy(
        route.point(2.5 * side, -route.camera.position.z + 3.61, 1.88 + 0.1 * Math.sin(time * 3.4)),
      )
    })
  }
  const exit = new T.PointLight(0xff933e, 17, 8.34)
  exit.position.copy(route.point(0, end + 3, 1.67))
  scene.add(exit)
}

export function fire(route: Route) {
  const density = sootField()
  route.teardown.push(() => density.dispose())
  return (position: T.Vector3, r: number, seed: number) => {
    const { group, uniforms } = plume(density, seed, 4.2, 'lamp')
    group.scale.setScalar(r)
    group.rotation.z = Math.PI / 2
    group.position.copy(position)
    const spark = route.spark(0xff7512, r * 14)
    spark.material.opacity = 0.48
    spark.position.copy(position).add(vec(0, 1.46 * r, 0))
    route.scene.add(group, spark)
    route.animations.push((t) => {
      uniforms.t.value = seed + t * 0.82
      group.rotation.z = 1.53 + 0.089 * Math.sin(seed + t * 3.77)
    })
  }
}

export function watchtower(art: Land, city: boolean) {
  const b = new Batch()
  const { gold, silk, stone } = art
  b.add(
    stone,
    turn(
      [
        [-0.31, 0.57],
        [0.22, 0.58],
        [0.33, 0.44],
        [0.68, 0.39],
        [0.79, 0.48],
        [0.88, 0.51],
        [0.88, 0.01],
      ],
      12,
    ),
    0xd2b592,
  )
  for (const y of [0.127, 0.345, 0.761])
    b.add(gold, new T.TorusGeometry(0.471, 0.036, 7, 24).rotateX(Math.PI / 2).translate(0, y, 0), gilt)
  if (city) {
    const skin = 0x67311e
    for (const sign of [-1, 1]) {
      b.add(silk, rod(vec(sign * 0.19, 0.89, 0), vec(sign * 0.096, 1.69, 0), 0.071, 0.112), skin)
      b.add(gold, rod(vec(sign * 0.163, 0.92, 0), vec(sign * 0.146, 1.16, 0), 0.081, 0.086), copper)
      b.add(silk, jewel(vec(0.163 * sign, 0.911, 0.061), 0.09, 0.044, 0.16), skin)
      b.add(silk, rod(vec(0.22 * sign, 2.14, 0.01), vec(0.31 * sign, 1.875, 0.041), 0.09, 0.064), skin)
      b.add(gold, jewel(vec(0.212 * sign, 2.107, 0.022), 0.122, 0.104, 0.137), copper)
      const hand = vec(0.279 * sign, 1.936 + 0.069 * sign, 0.281)
      b.add(silk, rod(vec(0.31 * sign, 1.875, 0.041), hand, 0.067, 0.039), skin)
      b.add(silk, jewel(hand, 0.06, 0.066, 0.048), skin)
    }
    b.add(
      silk,
      turn(
        [
          [1.16, 0.294],
          [1.49, 0.18],
          [1.739, 0.158],
          [1.991, 0.235],
          [2.098, 0.242],
          [2.18, 0.12],
        ],
        14,
      ).scale(1, 1, 0.86),
      0x541628,
    )
    b.add(
      gold,
      turn(
        [
          [1.61, 0.182],
          [1.73, 0.185],
          [1.83, 0.206],
          [2.021, 0.239],
          [2.072, 0.233],
          [2.16, 0.134],
        ],
        12,
      ).scale(1, 1, 0.87),
      copper,
    )
    b.add(silk, jewel(vec(0, 2.253, 0.011), 0.119, 0.158, 0.132), skin)
    b.add(
      gold,
      turn(
        [
          [2.241, 0.126],
          [2.336, 0.151],
          [2.355, 0.164],
          [2.459, 0.086],
          [2.549, 0.006],
        ],
        12,
      ),
      gilt,
    )
    b.add(silk, jewel(vec(0, 2.24, 0.125), 0.11, 0.084, 0.026), 0x190e17)
    for (const sign of [-1, 1]) b.add(gold, jewel(vec(0.044 * sign, 2.266, 0.151), 0.026, 0.009, 0.016), 0xffd66d)
    b.add(gold, rod(vec(-0.29, 0.862, 0.292), vec(-0.286, 2.79, 0.299), 0.022, 0.019), gilt)
    b.add(gold, new T.OctahedronGeometry(0.083).scale(1, 3, 1).translate(-0.286, 2.765, 0.291), gilt)
    b.add(art.bark, rod(vec(0.33, 1.84, 0.277), vec(0.17, 2.474, 0.441), 0.041, 0.057))
    b.add(
      gold,
      turn(
        [
          [2.363, 0.07],
          [2.429, 0.131],
          [2.468, 0.137],
        ],
        14,
      ).translate(0.17, 0, 0.44),
      copper,
    )
  } else {
    b.add(
      art.bark,
      turn(
        [
          [0.86, 0.151],
          [1, 0.189],
          [1.077, 0.134],
          [2.43, 0.096],
          [2.57, 0.24],
          [2.62, 0.246],
          [2.766, 0.34],
          [2.78, 0.031],
        ],
        18,
      ),
      0xb56725,
    )
    for (const [y, r] of [
      [1.03, 0.174],
      [1.227, 0.151],
      [2.434, 0.134],
      [2.59, 0.24],
      [2.749, 0.331],
    ])
      b.add(gold, new T.TorusGeometry(r, 0.032, 7, 21).rotateX(Math.PI / 2).translate(0, y, 0), gilt)
  }
  return b.build(city ? 'Sentry' : 'Lamp')
}

export function ritual(route: Route, art: Land, flame: ReturnType<typeof fire>) {
  const b = new Batch(),
    rng = random(13)
  const { scene, end } = route
  const center = route.point(0, end + 4.86, 0.08)
  for (let j = 0; j < 5; j++) {
    const r = 3.15 - j * 0.32
    b.add(art.sandstone, new T.BoxGeometry(r, 0.183, r).translate(0, j * 0.168 - 0.076, 0), 0xd4935b)
    b.add(art.gold, new T.BoxGeometry(r + 0.02, 0.041, r + 0.02).translate(0, j * 0.168 - 0.017, 0), copper)
  }
  for (let i = 0; i < 15; i++) {
    const log = new T.CylinderGeometry(0.097, 0.119, 1.43, 7)
      .rotateZ(Math.PI / 2)
      .rotateY(rng() * tau)
      .translate(0, 0.718 + 0.276 * rng(), 0)
    b.add(art.bark, log, 0xa66341)
  }
  for (const side of [-1, 1]) {
    const x = side * 2.151
    b.add(
      art.gold,
      turn(
        [
          [-0.14, 0.446],
          [0.161, 0.442],
          [0.277, 0.246],
          [2.61, 0.189],
          [2.72, 0.41],
          [2.84, 0.41],
        ],
        12,
      ).translate(x, 0, -1.16),
      copper,
    )
    b.add(
      art.silk,
      patch(13, 16, (u, v) =>
        vec(x + (u - 0.49) * 0.62, 3.64 - v * (2.1 + 0.31 * Math.abs(u - 0.5)), Math.sin(u * 17) * 0.079 - 1.031),
      ),
      vermilion,
    )
    flame(center.clone().add(vec(x, 2.86, -1.16)), 0.149, 18 + side)
  }
  const altar = b.build('Sacrificial fire')
  altar.position.copy(center)
  scene.add(altar)
  flame(center.clone().add(vec(0, 1.121, 0)), 0.419, 51)
  const glow = new T.PointLight(0xff701b, 24, 9)
  glow.position.copy(center).add(vec(0, 1.84, 1.03))
  scene.add(glow)
  route.animations.push((t) => (glow.intensity = 33 + 5 * Math.sin(t * 11)))
}
