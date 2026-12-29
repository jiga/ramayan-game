import * as T from 'three'
import { Batch, jewel, rod, turn, patch } from '../bow/shape'
import { vec as v, random, tau } from '../bow/art'
import { ring } from '../epic/court/art'
import type { Route } from './routes'
import type { Point } from './contract'
import { band, banner, brick, chalk, gilt, lotusCap, patina, type Stone } from './stone'
import { instances, transform } from '../epic/trail/land'

interface Plot {
  at(point: Point, x?: number, z?: number, y?: number): T.Vector3
  solid(p: T.Vector3, r: number, h: number): unknown
  box(p: T.Vector3, width: number, depth: number, height: number): unknown
  lamp(p: T.Vector3, scale?: number): void
  column(p: T.Vector3, whole: boolean, scale?: number): void
}
// These forms mark the road before the player can see the name of the region.
export function entrance(scene: T.Scene, route: Route, a: Stone, plot: Plot) {
  const { at, solid, lamp, column } = plot
  const { region } = route.layout
  const rng = random(1011)
  const work = new Batch()
  function standard(p: T.Vector3, side: number, color: number, h: number, width: number) {
    solid(p, 0.213, h)
    const { x, y, z } = p
    work.add(
      a.terrain,
      turn(
        [
          [-0.223, 0.336],
          [0.07, 0.356],
          [0.084, 0.316],
          [0.51, 0.17],
          [0.622, 0.221],
          [0.657, 0.08],
        ],
        9,
      ).translate(x, y, z),
      a.color,
    )
    work.add(a.gold, rod(p, v(x, y + h, z), 0.073, 0.044, 10), patina)
    lotusCap(work, a, x, y + h, z, 0.197)
    for (let i = 0; i < 6; i++) work.add(a.gold, ring(0.081, 0.011, y + 0.732 + i * 0.039, 12).translate(x, 0, z), gilt)
    banner(work, a, x + side * width * 0.591, y + h - 0.29, z, width, h * 0.614, color)
  }
  switch (region) {
    case 'ayodhya': {
      for (const side of [-1, 1]) {
        // A roofed approach with a rain channel, carved eaves and red curtains.
        for (let j = 0; j < 8; j++) {
          const p = at(route.camp, side * 5.046, 3.145 - 4.36 * j, -0.12)
          column(p, true, 1.149)
          if (j % 2 === 1) lamp(at(route.camp, side * 3.081, p.z), 0.91)
          if (j === 7) continue
          for (const [height, offset, width] of [
            [5.846, 0.14, 2.46],
            [6.043, 0.45, 3.89],
            [6.26, 0.49, 3.57],
          ]) {
            work.add(
              a.terrain,
              brick(width, 0.23, 4.47).translate(p.x + side * offset, p.y + height, p.z - 2.18),
              chalk,
              2,
              1,
            )
          }
          work.add(a.carve, band(brick(2.58, 0.44, 4.43).translate(p.x, p.y + 5.666, p.z - 2.18), 0), chalk, 3)
          for (let k = 0; k < 3; k++) {
            const xpos = p.x + side * (0.79 + 0.42 * k)
            work.add(
              a.gold,
              rod(v(xpos, p.y + 6.491, p.z + 0.055), v(xpos, p.y + 6.491, p.z - 4.43), 0.088, 0.083, 10),
              gilt,
            )
          }
          if (j % 2 === 0) banner(work, a, p.x, p.y + 5.53, p.z + 1.015, 1.322, 3.78, 0xab3212)
        }
      }
      break
    }
    case 'dandaka': {
      for (const sign of [-1, 1]) {
        const p = at(route.arch, sign * 4.49, -0.63)
        column(p, sign === -1, 1.112)
        column(at(route.arch, sign * 6.02, 3.64), false, 0.943)
        for (let i = 0; i < 5; i++) {
          const block = at(route.arch, sign * (3.721 + rng() * 4.8), 4.6 - 9.316 * rng())
          const diameter = 0.552 + 0.618 * rng()
          work.add(
            a.deep,
            brick(diameter * 1.81, diameter * 0.816, diameter * 1.51, 0.094)
              .rotateY(rng() * tau)
              .rotateZ(0.23 * rng())
              .translate(block.x, block.y + 0.021, block.z),
            0xd3c2a1,
          )
          solid(block, diameter * 0.883, diameter * 0.601)
        }
        const lintel = band(brick(4.773, 0.619, 1.754, 0.077), 1)
          .rotateZ(sign === -1 ? 0.097 : -0.386)
          .translate(p.x + 0.66 * sign, p.y + (sign === -1 ? 6.01 : 1.712), p.z)
        work.add(a.carve, lintel, a.color, 2)
        if (sign === -1) {
          for (let j = 0; j < 14; j++) {
            const root = p.clone().add(v(1.861 - rng() * 4.019, 6.378, 0.96))
            const d = 1.306 + 2.706 * rng()
            work.wire(
              a.deep,
              0x5b6234,
              [
                root,
                root.clone().add(v(0.08, -0.358, 0.138)),
                root.clone().add(v(0.184, -d * 0.73, 0.141)),
                root.clone().add(v(-0.062, -d, 0.18)),
              ],
              0.012 + rng() * 0.025,
              18,
              5,
            )
          }
        }
      }
      break
    }
    case 'kishkindha': {
      for (const sign of [-1, 1]) {
        const p = at(route.arch, sign * 5.11, 0)
        solid(p, 1.31, 8.612)
        for (let i = 0; i < 4; i++) {
          const radius = 2.58 - i * 0.308
          work.add(a.terrain, brick(radius, 0.314, radius).translate(p.x, p.y + 0.248 * i, p.z), a.color)
        }
        work.add(
          a.carve,
          band(
            turn(
              [
                [0.855, 1.128],
                [1.572, 1.103],
              ],
              10,
            ).translate(p.x, p.y, p.z),
            1,
          ),
          chalk,
          3,
        )
        work.add(
          a.terrain,
          turn(
            [
              [1.417, 1.07],
              [1.733, 1.253],
              [1.93, 0.762],
              [2.074, 0.53],
              [2.574, 0.428],
            ],
            10,
          ).translate(p.x, p.y, p.z),
          a.color,
        )
        const pivot = p.y + 1.272
        const stem = turn(
          [
            [0, 0.631],
            [0.26, 0.361],
            [3.951, 0.211],
            [4.657, 0.335],
            [5.113, 0.811],
            [5.614, 1.162],
            [6.086, 1.147],
            [6.705, 0.722],
            [6.874, 0.365],
            [6.953, 0.236],
            [7.31, 0.046],
          ],
          21,
        )
        work.add(a.mineral, stem.rotateZ(-sign * 0.18).translate(p.x, pivot, p.z), 0xffc373, 4, 3)
        for (let i = 0; i < 14; i++) {
          work.add(
            a.gold,
            jewel(v(0, 5.87, 0.995), 0.127, 0.759, 0.238, 8)
              .rotateY((i * tau) / 14)
              .rotateZ(-sign * 0.18)
              .translate(p.x, pivot, p.z),
            gilt,
          )
        }
        for (const [y, r] of [
          [1.3, 0.346],
          [1.44, 0.336],
          [3.621, 0.314],
          [4.092, 0.346],
          [4.44, 0.363],
          [5.02, 0.735],
          [6.893, 0.384],
        ])
          work.add(
            a.gold,
            ring(r, 0.05, y, 24)
              .rotateZ(-sign * 0.18)
              .translate(p.x, pivot, p.z),
            chalk,
          )
        standard(at(route.arch, sign * 3.186, 2.121), sign, 0xe6741f, 4.36, 1.153)
      }
      break
    }
    case 'shore':
      for (const s of [-1, 1]) {
        standard(at(route.arch, 4.153 * s, -0.896), s, 0xff831d, 6.231, 1.747)
        standard(at(route.end, 2.686 * s, -0.163), s, 0xf4902d, 4.211, 1.327)
        for (let i = 0; i < 4; i++) {
          const p = at(route.camp, s * (4.46 + rng()), i * -4.739)
          work.add(
            a.deep,
            rod(p.clone().add(v(0, -0.18, 0)), p.clone().add(v(0.11, 0.91, 0.083)), 0.157, 0.136),
            0xf59252,
          )
          for (let j = 0; j < 5; j++)
            work.add(
              a.terrain,
              ring(0.154, 0.022, 0.56 + 0.041 * j, 14).translate(p.x + 0.061, p.y, p.z + 0.056),
              chalk,
            )
          solid(p, 0.177, 1.052)
        }
      }
      break
    case 'lanka':
      for (const side of [-1, 1]) {
        for (let j = 0; j < 9; j++) {
          const p = at(route.approach, side * (8.12 + j * 3.756), -0.56, 0)
          const height = 8.713 + 1.3 * Math.abs((j % 3) - 1)
          const width = 3.94,
            depth = 3.452
          plot.box(p.clone().add(v(0, -4.606, 0)), width, depth, height + 4.6)
          work.add(
            a.deep,
            brick(width, height + 4.6, depth, 0.015).translate(p.x, p.y + height * 0.5 - 2.306, p.z),
            0xcb6b55,
            1.31,
            4.311,
          )
          for (let i = 0; i < 3; i++)
            work.add(
              a.terrain,
              brick(1.019, 1.96, 2, 0.047).translate(p.x + (i - 1) * 1.296, p.y + height, p.z),
              0xb45a4b,
            )
          for (const top of [1.89, 0.49]) {
            work.add(
              a.carve,
              band(brick(3.991, 0.953, 4.134, 0.043).translate(p.x, p.y + height - top, p.z), 1),
              0xffb884,
              1.2,
            )
          }
          if (j % 2 === 0) banner(work, a, p.x, p.y + height - 0.977, p.z + 2.328, 2.12, 6.26, 0x7b040b)
        }
        for (let j = 0; j < 4; j++) {
          const p = at(route.arch, side * 4.469, 12.831 - 6.6 * j)
          standard(p, side, 0x891009, 7.493 - j * 0.309, 1.942)
          lamp(at(p, -0.844 * side, -0.907), 1.24)
        }
      }
      break
    case 'sarayu': {
      // Rows of lamps lead down the road. The far wicks share one light pass.
      const ceramic = new Batch()
      ceramic.add(
        a.gold,
        turn(
          [
            [-0.036, 0.109],
            [0.015, 0.14],
            [0.11, 0.183],
            [0.123, 0.192],
            [0.118, 0.172],
            [0.102, 0.021],
          ],
          14,
        ),
        patina,
      )
      ceramic.add(a.gold, ring(0.191, 0.011, 0.119, 16), gilt)
      const mat = new T.MeshBasicMaterial({ color: new T.Color(5.8, 2.77, 0.391), vertexColors: true })
      ceramic.add(
        mat,
        turn(
          [
            [0.097, 0.003],
            [0.138, 0.042],
            [0.228, 0.032],
            [0.339, 0.001],
          ],
          9,
        ),
        0xffe2b3,
      )
      const rows = []
      for (const sign of [-1, 1]) {
        for (let j = 0; j < 125; j++) {
          const t = ((j + 0.517) / 125) * (route.road.length - 1)
          const a = route.road[Math.floor(t)],
            b = route.road[Math.ceil(t)]
          const p = at(
            { x: T.MathUtils.lerp(a.x, b.x, t % 1), z: T.MathUtils.lerp(a.z, b.z, t % 1) },
            sign * (2.284 + 0.147 * Math.sin(j * 1.87)),
          )
          const q = 0.86 + rng() * 0.431
          rows.push(transform(p, 0, q, q * 1.27, q))
        }
      }
      for (const o of ceramic.build('The lamps of Ayodhya').children) instances(scene, o as T.Mesh, rows, false)
      break
    }
    case 'hermitage': {
      // Garland ropes sway above the lintel.
      for (const dir of [-1, 1]) {
        for (let j = 0; j < 5; j++) {
          const x = -5.32 + 2.66 * j
          const p = at(route.arch, x, dir * 2.69)
          const shape = patch(34, 6, (u, y) =>
            v(
              p.x + 2.66 * (u - 0.5),
              p.y + 5.421 - 0.652 * Math.sin(u * Math.PI) + 0.065 * Math.sin(y * tau),
              p.z + 0.072 * Math.cos(y * tau),
            ),
          )
          work.add(a.cloth, shape, 0xf9a030, 4, 0.133)
          for (let k = 0; k < 21; k++) {
            const u = k / 20
            work.add(
              a.terrain,
              jewel(
                v(p.x + 2.66 * (u - 0.5), p.y + 5.386 - 0.652 * Math.sin(u * Math.PI), p.z),
                0.084,
                0.093,
                0.094,
                6,
              ),
              k % 4 < 2 ? 0xffaf36 : 0xad2821,
            )
          }
        }
      }
      break
    }
  }
  scene.add(work.build('Road to ' + region))
}
