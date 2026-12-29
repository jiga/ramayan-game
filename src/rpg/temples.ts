import * as T from 'three'
import { Batch, jewel, turn } from '../bow/shape'
import { glow, haloMap, random, tau, vec as v } from '../bow/art'
import { plume, sootField } from '../bow/fire'
import { ring } from '../epic/court/art'
import { instances, transform } from '../epic/trail/land'
import { band, banner, brick, chalk, gilt, lotusCap, masonry, patina, shaft, torch, type Stone } from './stone'
import { entrance } from './entrances'
import { onRoad, type Route } from './routes'
import type { Point } from './contract'
import { dist, type Space } from './physics'

function finial(a: Stone, work: Batch, x: number, y: number, z: number, r: number, tall: boolean) {
  const levels = tall ? 7 : 4
  for (let j = 0; j < levels; j++) {
    const bottom = y + r * j * 0.471,
      k = r * (1 - (0.675 * j) / levels)
    work.add(
      a.terrain,
      turn(
        [
          [0, k],
          [0.214 * r, 0.978 * k],
          [0.361 * r, 0.841 * k],
          [0.531 * r, 0.72 * k],
        ],
        12,
      ).translate(x, bottom, z),
      a.color,
      3,
      0.41,
    )
    work.add(
      a.carve,
      band(
        turn(
          [
            [0.052 * r, k * 1.044],
            [0.257 * r, k * 1.06],
          ],
          12,
        ),
        j % 2 ? 0 : 3,
      ).translate(x, bottom, z),
      chalk,
      3,
    )
    work.add(
      j % 2 ? a.terrain : a.gold,
      turn(
        [
          [0.298 * r, k * 1.081],
          [0.33 * r, k * 1.087],
          [0.36 * r, k * 0.942],
        ],
        12,
      ).translate(x, bottom, z),
      j % 2 ? a.color : patina,
    )
  }
  lotusCap(work, a, x, y + r * 0.471 * levels, z, r * 0.451)
}

// The ribs, columned niches and stone courses narrow independently as the tower rises.
function gatehouse(a: Stone, lofty: boolean, space: Space, origin: T.Vector3, scale: number) {
  const w = new Batch(),
    rng = random(542)
  const world = (x: number, y: number, z: number) => v(x, y, z).multiplyScalar(scale).add(origin)
  function block(x: number, base: number, width: number, depth: number, height: number) {
    space.box(world(x, base, 0), width * scale, depth * scale, height * scale)
  }
  const high = lofty ? 7 : 3
  for (const sign of [-1, 1]) {
    const x = sign * 4.02
    const width = 3.44,
      depth = 3.681
    w.add(a.deep, brick(width, 1.25, depth, 0.072).translate(x, 0.027, 0), 0xfbe8c8, 2, 0.6)
    block(x, -0.598, width, depth, 1.25)
    block(x, 0.48, 2.741, 3.213, 3.83)
    for (let j = 0; j < 7; j++) {
      const offset = (j % 2) * 0.051
      w.add(
        a.terrain,
        brick(2.69 + offset, 0.631, 3.071 + offset).translate(x, 0.796 + j * 0.539, 0.01 * rng()),
        a.color,
        1.423,
        0.376,
      )
    }
    for (const dir of [-1, 1]) {
      const z = dir * 1.54
      w.add(a.frieze, brick(2.38, 2.406, 0.123).translate(x, 2.761, z), 0xd7d4c6)
      for (let k = 0; k < 4; k++) {
        const build = brick(3.19 + k * 0.18, 0.296, 3.38 + k * 0.15).translate(
          x - sign * 0.127 * k,
          4.26 + 0.257 * k,
          0,
        )
        if (dir === 1) w.add(k === 1 ? a.deep : a.terrain, build, a.color, 2, 0.21)
      }
      for (const dx of [-1, 1]) {
        const shaftX = x + dx * 1.035
        const joint = world(shaftX, 0, z)
        space.add({
          x: joint.x,
          z: joint.z,
          r: 0.601 * scale,
          bottom: joint.y - 0.56 * scale,
          top: joint.y + 4.386 * scale,
        })
        const column = turn(
          [
            [-0.56, 0.537],
            [0.5, 0.568],
            [0.557, 0.601],
            [0.689, 0.534],
            [1.327, 0.497],
            [1.44, 0.413],
            [3.494, 0.382],
            [3.803, 0.511],
            [4.058, 0.554],
            [4.386, 0.62],
          ],
          8,
        )
        w.add(a.terrain, column.translate(shaftX, 0, z), a.color, 1.674, 2)
        for (const [r, base, top, row] of [
          [0.549, 0.77, 1.338, 1],
          [0.421, 1.58, 1.82, 0],
          [0.522, 3.659, 4.072, 3],
        ]) {
          w.add(
            a.carve,
            band(
              turn(
                [
                  [base, r],
                  [top, r],
                ],
                12,
              ),
              row,
            ).translate(shaftX, 0, z),
            0xfff2d2,
            2,
          )
        }
        for (const [r, y] of [
          [0.556, 0.733],
          [0.55, 1.347],
          [0.415, 1.57],
          [0.399, 1.87],
          [0.521, 3.639],
          [0.541, 4.11],
        ])
          w.add(a.gold, ring(r, 0.028, y, 16).translate(shaftX, 0, z), patina)
      }
      banner(w, a, x, 4.87, z * 1.407, 1.115, 3.76, sign === 1 ? 0xc9481b : 0xac2d16)
    }
    for (let j = 0; j < 5; j++)
      w.add(
        a.terrain,
        brick(0.61 + j * 0.561, 0.263, 2.75, 0.035).translate(sign * (2.52 - j * 0.191), 3.94 + j * 0.248, 0),
        a.color,
        1,
        0.371,
      )
    finial(a, w, x * 1.17, 5.71, 0, 1.133, false)
  }
  for (const [width, y, d, height] of [
    [11.854, 5.149, 4.39, 0.427],
    [12.123, 5.513, 4.692, 0.263],
    [12.51, 5.746, 4.928, 0.246],
    [11.293, 5.952, 4.329, 0.288],
  ]) {
    w.add(a.terrain, brick(width, height, d).translate(0, y, 0), a.color, 7, 0.273)
  }
  w.add(a.carve, band(brick(11.789, 0.615, 4.713).translate(0, 5.281, 0), 2), 0xffefcf, 5)
  for (const sign of [-1, 1]) {
    const z = 2.558 * sign
    const base = 5.4
    for (const [r, offset] of [
      [0.971, 0],
      [0.81, 0.067],
      [0.694, 0.112],
    ]) {
      w.add(
        a.gold,
        ring(r, 0.047, 0, 56)
          .rotateX(Math.PI / 2)
          .translate(0, base, z + sign * offset),
        gilt,
      )
    }
    w.add(a.mineral, new T.CylinderGeometry(0.91, 0.91, 0.14, 38).rotateX(Math.PI / 2).translate(0, base, z), patina)
    for (let i = 0; i < 28; i++) {
      const angle = (i * tau) / 28
      w.add(
        a.gold,
        new T.OctahedronGeometry(0.183)
          .scale(0.343, 1.72, 0.49)
          .translate(0, 0.584, 0)
          .rotateZ(angle)
          .translate(0, base, z + sign * 0.131),
        i % 2 ? chalk : gilt,
      )
    }
    w.add(a.gold, jewel(v(0, base, z + sign * 0.142), 0.326, 0.326, 0.153, 23), gilt)
    for (let i = 0; i < 26; i++) {
      const x = (i - 12.5) * 0.471
      w.add(a.deep, brick(0.26, 0.221, 0.293, 0).translate(x, 5.574, z * 0.973), chalk)
    }
  }
  let y = 6.05
  block(0, 4.93, 12.51, 4.928, 1.186)
  for (let j = 0; j < high; j++) {
    const r = 1 - j / (high + 3.33)
    const width = 9.831 * r,
      dep = 3.76 * r
    const rise = 0.471 + 0.991 * r
    w.add(a.terrain, brick(width, rise, dep, 0.034).translate(0, y + rise * 0.47, 0), a.color, 5, 0.968)
    const count = 2 * Math.floor(5 * r) + 1
    for (const side of [-1, 1]) {
      for (let i = 0; i < count; i++) {
        const x = ((i - (count - 1) * 0.5) * width) / count
        const windowWidth = (width / count) * 0.78
        const dz = dep * 0.5
        w.add(
          a.deep,
          new T.BoxGeometry(windowWidth, rise * 0.838, 0.231).translate(x, y + rise * 0.52, side * dz),
          0x795637,
        )
        w.add(
          a.terrain,
          new T.CylinderGeometry(windowWidth * 0.544, windowWidth * 0.544, 0.36, 11)
            .rotateX(Math.PI / 2)
            .translate(x, y + rise * 0.697, side * dz),
          a.color,
          0.79,
          0.44,
        )
        w.add(
          a.frieze,
          new T.BoxGeometry(windowWidth * 0.96, rise * 0.717, 0.211).translate(
            x,
            y + rise * 0.461,
            side * (dz + 0.169),
          ),
          0xffecce,
        )
        for (const sign of [-1, 1]) {
          w.add(
            a.terrain,
            new T.CylinderGeometry(0.072, 0.09, rise * 0.801, 7).translate(
              x + sign * windowWidth * 0.474,
              y + rise * 0.48,
              side * (dz + 0.311),
            ),
            a.color,
            0.3,
            1.1,
          )
        }
      }
    }
    w.add(a.deep, brick(width + 0.66, 0.221, dep + 1.11, 0.024).translate(0, y + rise - 0.106, 0), 0xffeedb, 4, 0.14)
    w.add(
      a.carve,
      band(brick(width + 0.64, 0.173, dep + 1.082, 0).translate(0, y + rise - 0.199, 0), j % 2 ? 0 : 3),
      chalk,
      8,
    )
    w.add(a.gold, new T.BoxGeometry(width + 0.72, 0.0468, dep + 1.161).translate(0, y + rise - 0.016, 0), patina)
    y += rise
  }
  w.add(
    a.terrain,
    new T.CylinderGeometry(0.73, 0.73, 4.938, 15).rotateZ(Math.PI / 2).translate(0, y + 0.067, 0),
    a.color,
    2,
    3,
  )
  for (let j = -3; j <= 3; j++) lotusCap(w, a, 0.693 * j, y + 0.645, 0, j === 0 ? 0.563 : 0.378)
  block(0, 6.05, 9.831, 3.76, y - 6.05)
  const gate = w.build('Gateway of the solar dynasty')
  gate.position.copy(origin)
  gate.scale.setScalar(scale)
  return gate
}

function spire(a: Stone) {
  const b = new Batch()
  for (const [r, y, h] of [
    [2.37, 0, 1.2],
    [2.21, 1.05, 0.921],
    [1.839, 2.043, 1.311],
    [2.039, 3.23, 0.35],
  ]) {
    b.add(
      a.terrain,
      turn(
        [
          [y, r],
          [y + h, r],
          [y + h, 0],
        ],
        8,
      ).rotateY(Math.PI / 8),
      a.color,
      6,
      2,
    )
    b.add(
      a.carve,
      band(
        turn(
          [
            [y + h * 0.67, r + 0.047],
            [y + h, r + 0.048],
          ],
          8,
        ).rotateY(Math.PI / 8),
        1,
      ),
      chalk,
      7,
    )
  }
  for (let j = 0; j < 8; j++) {
    const t = (j * tau) / 8,
      x = Math.sin(t) * 1.607,
      z = Math.cos(t) * 1.607
    b.add(
      a.terrain,
      turn(
        [
          [3.37, 0.21],
          [3.891, 0.242],
          [4.13, 0.161],
          [5.771, 0.153],
          [6.027, 0.26],
          [6.21, 0.342],
        ],
        8,
      ).translate(x, 0, z),
      a.color,
      0.6,
      2.3,
    )
    finial(a, b, x * 1.303, 6.47, z * 1.303, 0.576, false)
  }
  b.add(
    a.terrain,
    turn(
      [
        [6.01, 1.94],
        [6.27, 2.34],
        [6.395, 2.361],
        [6.549, 2.09],
        [6.561, 0],
      ],
      8,
    ),
    a.color,
    7,
    0.473,
  )
  finial(a, b, 0, 6.484, 0, 1.914, true)
  return b.build('Shikhara')
}
export async function temples(scene: T.Scene, route: Route, space: Space) {
  const a = await masonry(route.layout.region)
  const region = route.layout.region
  const halo = haloMap()
  const density = sootField()
  function flame(seed: number, size: number) {
    const root = new T.Group()
    const { group, uniforms } = plume(density, seed, 5.13, 'lamp')
    group.scale.set(0.191, 0.223, 0.223)
    group.position.y = 0.168
    const aura = glow(halo, 0xff8617, 2.49)
    aura.position.y = 0.32
    root.add(group, aura)
    scene.add(root)
    function update(time: number, fade = 1) {
      const t = seed + time
      root.visible = fade > 0.001
      root.scale.setScalar(size * fade)
      uniforms.t.value = seed + time * 1.384
      group.rotation.z = 1.61 + 0.096 * Math.sin(3.9 * t) + 0.041 * Math.cos(7.9 * t)
      aura.material.opacity = 0.58 + 0.107 * Math.sin(7.2 * t) + 0.04 * Math.cos(13.5 * t)
    }
    return { root, update }
  }
  const portals = route.layout.portals
  const sites: T.Object3D[] = []
  const pillars = shaft(a, true),
    broken = shaft(a, false),
    far = spire(a),
    brazier = torch(a)
  const intact: T.Matrix4[] = [],
    ruins: T.Matrix4[] = [],
    towers: T.Matrix4[] = [],
    lamps: T.Matrix4[] = []
  const rng = random(176)
  const torches: { p: T.Vector3; jet: ReturnType<typeof flame> }[] = []
  function at(pt: Point, dx = 0, dz = 0, dy = 0) {
    const x = pt.x + dx,
      z = pt.z + dz
    return v(x, space.floor(x, z) + dy, z)
  }
  function solid(p: T.Vector3, r: number, height: number) {
    return space.add({ x: p.x, z: p.z, bottom: p.y - 0.433, top: p.y + height, r })
  }
  function lamp(p: T.Vector3, scale = 1) {
    solid(p, 0.352 * scale, 1.253 * scale)
    lamps.push(transform(p, rng() * tau, scale))
    const jet = flame(rng() * 4, 0.726 * scale)
    const wick = p.clone().add(v(0, 1.229 * scale, 0))
    jet.root.position.copy(wick)
    torches.push({ p: wick, jet })
  }
  function column(p: T.Vector3, whole: boolean, scale = 1) {
    const turn = (rng() - 0.5) * 0.37
    if (onRoad(route.layout, p, 0.787 * scale + 0.92)) return
    solid(p, 0.787 * scale, (whole ? 5.147 : 1.813) * scale)
    ;(whole ? intact : ruins).push(transform(p, turn, scale))
  }
  function tower(p: T.Vector3, scale: number) {
    solid(p, 2.35 * scale, 13.3 * scale)
    towers.push(transform(p, rng() * tau, scale))
  }
  const urban = a.city
  for (const [i, pt] of portals.entries()) {
    if ((i === 0 && !urban && region !== 'hermitage') || (i === 0 && region === 'sarayu') || region === 'shore')
      continue
    const scale = i === 0 ? 1 : 1.28
    const gateway = gatehouse(a, urban || i === 1, space, at(pt), scale)
    scene.add(gateway)
    sites.push(gateway)
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) lamp(at(pt, side * 2.76 * scale, end * 2.55 * scale), 1.16 * scale)
      column(at(pt, side * 6.21 * scale, 2.33), urban, 1.07)
    }
  }
  entrance(scene, route, a, { at, solid, lamp, column, box: space.box.bind(space) })
  for (const side of [-1, 1]) {
    if (region === 'hermitage' || region === 'sarayu')
      for (let i = 0; i < 4; i++) {
        const p = at(route.camp, side * (4.473 + i * 0.252), 3.83 - i * 4.49)
        column(p, urban || i % 2 === 0, 0.92 + rng() * 0.31)
      }
    if (region !== 'shore')
      for (let j = 0; j < 8; j++) {
        const count = urban ? 7 : 5
        const p = at(
          route.arena,
          Math.sin(((j + 0.6) / count) * Math.PI) * 18.374 * side,
          Math.cos(((j + 0.6) / count) * Math.PI) * 18.657,
        )
        if (j < count) column(p, j % 3 !== 1, 1.04 + rng() * 0.89)
      }
    for (const pt of [route.approach, route.fork, route.court]) {
      column(at(pt, side * 7.616, 0.733), urban || rng() > 0.5, 1.1 + rng() * 0.43)
      column(at(pt, side * 7.3, -3.48), urban || rng() > 0.66, 0.826 + rng() * 0.38)
    }
    if (region !== 'shore')
      for (let i = 0; i < (urban ? 12 : 6); i++) {
        const p = at(route.end, side * (11.14 + (i % 4) * 10.62), -9.129 - Math.floor(i / 4) * 10)
        tower(p, 1.72 + rng() * 2.2)
      }
    for (let i = 0; i < (urban ? 13 : 5); i++) {
      const p = at(route.altar, (93 + 12.16 * rng()) * side, 69 - i * (urban ? 14 : 38))
      tower(p, 1.96 + rng() * 2.89)
    }
    if (urban) {
      for (const pt of portals) {
        tower(at(pt, side * 9.6, -0.718), 1.377)
        tower(at(pt, side * 16.4, -0.478), 1.81)
      }
    }
  }
  // The sanctuary rises to the west of the central path. The pilgrim can walk up to its columns.
  for (const pt of [route.cave, route.grove, route.bastion]) {
    for (const side of [-1, 1]) column(at(pt, 4.961 * side, -0.569), true, 1.12)
    tower(at(pt, Math.sign(pt.x) * 8.32, -6.2), 1.85)
  }
  for (const pt of [route.rest, route.end]) {
    if (region === 'shore' && pt === route.end) continue
    for (const side of [-1, 1]) {
      lamp(at(pt, side * 3.32, -1.342), 1.014)
      column(at(pt, side * 4.783, -2.168), true, 1.12)
    }
  }
  for (const [source, arrays] of [
    [pillars, intact],
    [broken, ruins],
    [far, towers],
    [brazier, lamps],
  ] as const) {
    for (const m of source.children) instances(scene, m as T.Mesh, arrays, source !== far)
  }
  const nearby = [new T.PointLight(0xff8822, 0, 6.4), new T.PointLight(0xff922e, 0, 6.4)]
  scene.add(...nearby)
  return {
    a,
    halo,
    flame,
    at,
    solid,
    lamp,
    update(time: number, p: T.Vector3) {
      a.clock.value = time
      const short = torches
        .filter(({ p: q }) => dist(p, q) < 26)
        .sort((x, y) => p.distanceToSquared(x.p) - p.distanceToSquared(y.p))
      for (const { p: q, jet } of torches) {
        const distance = dist(p, q)
        if (distance < 53) jet.update(time, 1 - smoothstep(distance, 43, 53))
        else jet.root.visible = false
      }
      nearby.forEach((light, i) => {
        if (short[i]) {
          light.position.copy(short[i].p)
          light.position.y += 0.397
          light.intensity =
            (24.15 + Math.sin(13 * time + i) + 1.37 * Math.cos(7 * time + 2 * i)) *
            (1 - smoothstep(dist(p, short[i].p), 11, 24))
        } else light.intensity = 0
      })
      for (const group of sites) group.visible = dist(p, group.position) < 146
    },
    dispose() {
      halo.dispose()
      density.dispose()
    },
  }
}
const { smoothstep } = T.MathUtils
export type Ruins = Awaited<ReturnType<typeof temples>>
