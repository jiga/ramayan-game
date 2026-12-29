import * as T from 'three'
import { random, tau, vec } from '../../bow/art'
import { patch, turn } from '../../bow/shape'
import { coconut } from '../../leap/forest'
import { blossom, petals } from './flowers'
import { instances, normalized, transform, type Land } from './land'
import { choices } from './choice'
import { clamp, ease, mix, type Act, type Route } from './route'
import { water } from './water'
import { home } from './hut'
import { envoy } from './arrival'

function gardens(route: Route, art: Land) {
  const { scene, id, end } = route,
    lake = id === 'pampa',
    rng = random(lake ? 350 : 581)
  const palms = [],
    flowers = [],
    leaves = [],
    stones = []
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const s = i * 5 + rng() * 3
      const x = sign * ((lake ? 8.24 : 6.57) + rng())
      const d = 4 + rng() * 4
      palms.push(transform(route.point(x, s, -0.31), rng() * tau, d))
      stones.push(
        transform(route.point(x * 0.78, s, -0.33), rng() * tau, 2.1 + rng() * 1.43, 0.86 + rng() * 0.52, 2.18),
      )
    }
    for (let i = 0; i < (lake ? 209 : 53); i++) {
      const s = 0.9 + rng() * (end - 2.7)
      const x = sign * ((lake ? 2.51 : 2.84) + rng() * (lake ? 5.5 : 3.24))
      const p = vec(x + route.centre(s), 0.031 + rng() * 0.019, -s)
      const d = 0.15 + rng() * 0.35
      leaves.push(transform(p, tau * rng(), d))
      if (rng() < 0.15) flowers.push(transform(p.clone().add(vec(0, 0.052, 0)), tau * rng(), 0.13 + rng() * 0.117))
    }
  }
  const fern: T.Matrix4[] = []
  for (let i = 0; i < 100; i++) {
    const s = end + 0.34 + 9 * rng()
    const x = (i % 2 ? -1 : 1) * (1.88 + 4.1 * rng())
    const d = 0.89 + rng() * 0.96
    fern.push(transform(route.point(x, s, -0.146), rng() * tau, d, d * 0.61, d))
  }
  instances(scene, normalized(art.plants[1]), fern)
  const leaf = patch(25, 7, (u, v) => {
    const a = u * (tau - 0.32),
      r = 0.025 + 0.975 * v
    return vec(Math.sin(a) * r, 0.064 * Math.sin(3 * v) + 0.034 * Math.sin(a * 5) * v, Math.cos(a) * r)
  })
  const pads = new T.Mesh(
    leaf,
    new T.MeshStandardMaterial({ roughness: 0.43, side: T.DoubleSide, color: 0x477631 }),
  )
  const stems = instances(scene, pads, leaves, false)
  stems.receiveShadow = true
  leaves.forEach((_, i) =>
    stems.setColorAt(i, new T.Color(0.86 + rng() * 0.5, 0.53 + rng() * 0.78, 0.41 + rng() * 0.71)),
  )
  petals(route, art, flowers, true)
  instances(scene, coconut(81), palms)
  instances(scene, normalized(art.rocks[5]), stones)
  const ridge = normalized(art.rocks[lake ? 1 : 4])
  const hills: T.Matrix4[] = []
  for (let i = 0; i < 17; i++) {
    const x = (i % 2 ? 1 : -1) * (7.2 + 8 * rng())
    const s = end + 1 + rng() * 7
    const w = 4 + 5 * rng()
    hills.push(transform(route.point(x, s, -0.82), rng() * tau, w, w * (0.39 + 0.52 * rng()), w * 0.71))
  }
  instances(scene, ridge, hills)
}

function stone(art: Land, seed: number) {
  const top = turn(
    [
      [-0.87, 0],
      [-0.67, 0.74],
      [-0.31, 0.94],
      [-0.13, 0.92],
      [-0.052, 0.845],
      [0, 0.711],
      [0.005, 0.44],
      [0.007, 0],
    ],
    38,
  )
  const p = top.getAttribute('position')
  const uv = top.getAttribute('uv')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      y = p.getY(i),
      a = Math.atan2(x, z)
    const variation = 1 + 0.089 * Math.sin(3 * a + seed) + 0.05 * Math.cos(7 * a - seed) + 0.03 * Math.sin(13 * a)
    const r = 0.91 * variation
    p.setXYZ(
      i,
      x * r,
      y + Math.min(0.092, -y * 0.54) * Math.sin(a * 4 + seed) + 0.022 * Math.sin(x * 7.1) * Math.sin(z * 7.91),
      z * r,
    )
    uv.setXY(i, x * 0.48 + y * 0.7, z * 0.48 + y * 0.53)
  }
  top.computeVertexNormals()
  const surface = art.mud.clone()
  surface.vertexColors = false
  surface.color.setHex(0xd2bea4)
  surface.roughness = 0.7
  const rock = new T.Mesh(top, surface)
  rock.receiveShadow = rock.castShadow = true
  return rock
}

export async function crossing(route: Route, art: Land): Promise<Act> {
  const { scene, host, end } = route
  const lake = route.id === 'pampa',
    count = lake ? 7 : 6,
    space = end / (count + 1)
  const rng = random(401)
  gardens(route, art)
  if (!lake) home(route, art, end + 7.13)
  else await envoy(route, art)
  const stoneModels = [0, 1, 2, 3].map((i) => stone(art, 17 * i))
  const rimGeo = new T.TorusGeometry(0.573, 0.019, 6, 54).rotateX(Math.PI / 2)
  const ring = new T.MeshBasicMaterial({ color: new T.Color(3.1, 1.61, 0.24) })
  const rows = Array.from({ length: count }, (_, i) => {
    const s = space * (i + 1)
    return (lake ? [-1.73, 0, 1.73] : [-1.14, 1.14]).map((x, j) => {
      const boulder = stoneModels[(i + j) % 4].clone()
      boulder.position.set(route.centre(s) + x, 0.21, -s)
      boulder.rotation.y = tau * rng()
      boulder.scale.setScalar(lake ? 0.921 : 1.143)
      scene.add(boulder)
      const bud = lake ? blossom(art, true, true) : null
      if (bud) {
        bud.bloom.scale.setScalar(0.45)
        bud.bloom.position.set(0, 0.035, 0)
        boulder.add(bud.bloom)
      }
      const rim = new T.Mesh(rimGeo, ring)
      rim.position.y = 0.043
      boulder.add(rim)
      const glow = route.spark(0xffc35c, 1.85)
      glow.position.y = 0.159
      boulder.add(glow)
      return { boulder, rim, glow, bud, safe: false, s, x, j }
    })
  })
  const splash = await water(
    route,
    rows.flat().map(({ boulder }) => boulder.position),
  )
  const start = route.point(0, 0)
  const feet = start.clone(),
    from = start.clone(),
    to = start.clone(),
    focus = vec()
  let row = 0,
    remaining = 3,
    progress = 0,
    takeoff = -1,
    duration = 0.79,
    recovery = 0,
    lift = 0
  let resting: (typeof rows)[number][number] | undefined
  function cue(stone: (typeof rows)[number][number], i: number) {
    const { j, boulder, rim, bud, glow } = stone
    const tide = route.time * (lake ? 1.78 : 1.37) + i * 2.12 + (j / (lake ? 3 : 2)) * tau
    const value = 0.5 + 0.5 * Math.cos(tide)
    const open = ease((value - 0.32) * 1.71)
    const fixed = resting === stone
    boulder.position.y = lake ? 0.167 : fixed ? 0.201 : mix(-0.109, 0.263, value)
    stone.safe = fixed || (lake ? open > 0.72 : value > 0.55)
    const show = stone.safe && i >= row
    bud?.open(fixed ? 1 : open)
    rim.visible = show && !lake
    glow.visible = show
    glow.material.opacity = (i === row ? 0.49 : 0.16) + 0.049 * Math.sin(tide * 4)
  }
  function targets() {
    if (takeoff >= 0 || recovery > 0 || row >= count || route.done) return []
    return rows[row].map((p) => p.boulder.position.clone().add(vec(0, lake ? 0.18 : 0.045, 0)))
  }
  function jump(target: T.Vector3) {
    to.copy(target)
    from.copy(feet)
    takeoff = route.time
    duration = clamp(0.18 * from.distanceTo(to), 0.74, 0.94)
    host.sound('whoosh', 1.08)
  }
  function pick(j: number) {
    if (!targets().length) return
    const landing = rows[row][j]
    if (!landing.safe) {
      splash(landing.boulder.position)
      host.sound('splash')
      remaining--
      recovery = 0.53
      if (!remaining)
        route.finish(
          false,
          'Back to the bank',
          lake ? 'Choose an open lotus.' : 'Choose the stone with a gold rim.',
        )
      else host.flash(lake ? 'Wait for the petals' : 'That stone is under water')
      return
    }
    resting = landing
    cue(landing, row)
    jump(landing.boulder.position)
  }
  const input = choices(route, targets, pick, 0.152)
  function update(dt: number) {
    rows.forEach((cells, i) => cells.forEach((stone) => cue(stone, i)))
    recovery = Math.max(0, recovery - dt)
    lift = 0
    if (takeoff >= 0) {
      const t = clamp((route.time - takeoff) / duration, 0, 1)
      feet.lerpVectors(from, to, t)
      lift = 4.905 * duration ** 2 * t * (1 - t)
      progress = (row + t) / (count + 1)
      if (t >= 1) {
        row++
        takeoff = -1
        host.sound('stone', 0.94 + 0.044 * row)
        input.clear()
        if (row <= count) splash(feet)
        if (row === count) jump(route.point(0, end))
        if (row > count)
          route.finish(
            true,
            lake ? 'Hanuman at Pampa' : 'The far bank',
            lake ? 'Rama and Lakshmana reach the foot of Rishyamuka.' : 'The three travellers reach Chitrakuta.',
          )
      }
    }
    const z = feet.z
    const eye = feet.clone().add(vec(0, 1.55 + lift * (route.reduced ? 0.19 : 1), 0))
    const dest = route.centre(-z + space)
    const angle = ease((progress - 0.92) / 0.08)
    focus.set(dest, mix(0.68, lake ? 1.73 : 2.1, angle) + lift * 0.42, z - space)
    route.look(eye, focus, 53, mix(lake ? 0.639 : 0.552, lake ? 0.397 : 0.481, route.reduced ? 0 : angle))
    const hint = lake ? 'Jump to an open lotus' : 'Jump to a gold rim'
    host.hud({
      goal: lake ? 'Cross Lake Pampa' : 'Cross the current',
      detail: Math.min(row, count) + ' / ' + count + '   ·   ' + remaining + ' chances',
      progress,
      hint: row === 0 ? hint : '',
    })
  }
  return {
    update,
    pointer: input.pointer,
    key: input.key,
    state: () => ({
      row,
      count,
      remaining,
      selected: input.selected(),
      inAir: takeoff >= 0,
      height: feet.y + lift,
      lift,
      targets: targets().map((p, j) => ({ ...route.screen(p), safe: rows[row][j].safe })),
    }),
  }
}
