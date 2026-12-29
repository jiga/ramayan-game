import * as T from 'three'
import { random, tau, vec } from '../../bow/art'
import { Batch, jewel, patch, rod, turn } from '../../bow/shape'
import { choices, nearest } from './choice'
import { clamp, ease, type Act, type Route } from './route'
import type { Land } from './land'
import { water } from './water'

const straw = 0xffc66d,
  branch = 0xd39347,
  bamboo = 0xd9b869,
  leaf = 0x5e8125

function sticks(b: Batch, art: Land, start: T.Vector3, end: T.Vector3, r: number) {
  const d = end.clone().sub(start)
  b.add(art.bark, rod(start, end, r, r * 0.89, 11), branch, 0.61, d.length() * 0.8)
  for (const u of [0.11, 0.14, 0.86, 0.89]) {
    const a = start.clone().lerp(end, u)
    b.add(art.silk, rod(a, a.clone().addScaledVector(d, 0.013), r * 1.06, r * 1.06, 11), bamboo)
  }
}

function fan(
  b: Batch,
  art: Land,
  p: T.Vector3,
  yaw: number,
  width: number,
  length: number,
  slope: number,
  tint: number,
) {
  const frond = patch(6, 9, (u, v) => {
    const k = u * 2 - 1
    const w = Math.sin(v * Math.PI) ** 0.59
    const y = (0.063 * v - 0.044 * k * k + 0.062 * Math.abs(k)) * w - 0.068 * v * v
    return vec(length * v, y, k * width * w)
  })
  frond.rotateZ(slope).rotateY(yaw).translate(p.x, p.y, p.z)
  b.add(art.silk, frond, tint)
}

function mat(b: Batch, art: Land, p: T.Vector3, w: number, h: number, angle: number, seed: number) {
  const rng = random(seed)
  for (let j = 0; j < w * 19; j++) {
    const u = j / 19
    const x = p.x + Math.cos(angle) * u,
      z = p.z - Math.sin(angle) * u
    const lower = vec(x, p.y, z)
    b.add(
      art.bark,
      rod(lower, vec(x, p.y + h + rng() * 0.071, z), 0.038, 0.032, 6),
      new T.Color(straw).multiplyScalar(0.63 + 0.42 * rng()),
    )
  }
  for (let j = 0; j < h * 7; j++) {
    const a = p.clone().add(vec(0, 0.075 + j * 0.142, 0.038))
    b.add(
      art.bark,
      rod(a, a.clone().add(vec(Math.cos(angle) * w, 0, -Math.sin(angle) * w)), 0.015, 0.015, 6),
      bamboo,
    )
  }
}

// Each finished part stays on the riverbank. Later scenes reuse the complete shelter.
export function shelter(art: Land) {
  const rng = random(474),
    root = new T.Group()
  const b = new Batch()
  const box = (w: number, h: number, d: number, y: number) => new T.BoxGeometry(w, h, d).translate(0, y, 0)
  b.add(art.sand, box(4.51, 0.24, 3.41, 0.022), 0xa27d55, 2, 2)
  for (let i = 0; i < 16; i++) {
    const x = 0.26 * i - 1.93
    b.add(art.bark, rod(vec(x, 0.14, 1.52), vec(x, 0.14, -1.56), 0.14, 0.131, 9), 0xa47753)
  }
  b.add(art.mud, box(1.61, 0.18, 0.6, 0.055).translate(0, 0, 1.76))
  root.add(b.build('Clay platform'))
  const parts: T.Group[] = []
  for (const s of [-1, 1]) {
    for (const z of [-1.27, 1.27]) {
      const x = s * 1.74
      sticks(b, art, vec(x, 0.13, z), vec(x, 2.19, z), 0.084)
    }
    sticks(b, art, vec(s * 0.55, 0.13, 1.27), vec(s * 0.55, 2.23, 1.27), 0.081)
    sticks(b, art, vec(0, s > 0 ? 2 : 0.17, s * 1.27), vec(0, 3.17, s * 1.27), 0.069)
  }
  parts.push(b.build('Posts'))
  for (let i = 0; i < 2; i++) {
    const z = i ? 1.19 : -1.23
    if (i) {
      mat(b, art, vec(-1.71, 0.19, z), 1.14, 1.81, 0, 62)
      mat(b, art, vec(0.54, 0.19, z), 1.14, 1.81, 0, 171)
    } else mat(b, art, vec(-1.71, 0.19, z), 3.4, 1.83, 0, 913)
    mat(b, art, vec(i ? 1.66 : -1.66, 0.19, 1.21), 2.47, 1.79, Math.PI / 2, i + 321)
    for (let j = 0; j < 63; j++) {
      const x = (j / 62 - 0.5) * 3.45
      b.add(art.bark, rod(vec(x, 1.99, z), vec(x, 3.17 - 0.65 * Math.abs(x), z), 0.031, 0.029, 6), bamboo)
    }
  }
  parts.push(b.build('Reed walls'))
  for (let i = -2; i <= 2; i++) {
    const x = 0.887 * i
    sticks(b, art, vec(x, 3.119 - 0.581 * Math.abs(x), 1.84), vec(x, 3.119 - 0.581 * Math.abs(x), -1.84), 0.074)
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const z = i * 0.423 - 1.692
      sticks(b, art, vec(0, 3.17, z), vec(2.11 * side, 1.957, z), 0.058)
    }
    sticks(b, art, vec(-1.87, 2, 1.27 * side), vec(1.87, 2, 1.27 * side), 0.086)
  }
  parts.push(b.build('Rafters'))
  for (const side of [-1, 1]) {
    const top = patch(9, 8, (u, v) => vec(side * u * 2.19, 3.25 - u * 1.27, (v - 0.5) * 3.51))
    b.add(art.bark, top, 0x988233, 3, 2)
    for (let i = 0; i < 208; i++) {
      const z = rng() * 3.5 - 1.75
      const v = rng()
      const x = v * 2
      const start = vec(side * x, 3.29 - 0.585 * x + rng() * 0.03, z)
      const len = 0.46 + 0.36 * rng()
      const end = start.clone().add(vec(side * len, -0.65 * len - 0.22 * v ** 6, 0.134 * (rng() - 0.5)))
      b.add(art.bark, rod(start, end, 0.026, 0.007, 5), new T.Color(bamboo).multiplyScalar(0.39 + rng() * 0.85))
    }
  }
  parts.push(b.build('Thatch'))
  for (const side of [-1, 1]) {
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 17; i++) {
        const x = side * (0.02 + 0.44 * j)
        const start = vec(x, 3.406 - Math.abs(x) * 0.57 - j * 0.019, (i / 16 - 0.5) * 3.52)
        fan(
          b,
          art,
          start,
          (side < 0 ? Math.PI : 0) + 0.22 * (rng() - 0.5),
          0.153 + 0.09 * rng(),
          0.69 + 0.37 * rng(),
          -0.585,
          new T.Color(leaf).multiplyScalar(0.55 + rng() * 0.76).getHex(),
        )
      }
  }
  sticks(b, art, vec(0, 3.39, -1.96), vec(0, 3.39, 1.96), 0.056)
  parts.push(b.build('Palm roof'))
  for (const side of [-1, 1]) {
    const d = 0.59 * side
    const start = vec(d, 0.23, 1.31)
    for (let i = 0; i < 6; i++) {
      const x = d + side * i * 0.19
      sticks(b, art, vec(x, 0.38, 1.315), vec(x, 1.91, 1.315), 0.024)
    }
    const g = turn(
      [
        [0, 0.08],
        [0.037, 0.13],
        [0.19, 0.18],
        [0.29, 0.07],
        [0.336, 0.08],
        [0.35, 0.062],
      ],
      24,
    )
    b.add(art.sand, g.translate(d * 2.17, 0.236, 1.56), 0xb55328)
    const p = start.add(vec(0, 1.73, 0.121))
    for (let i = 0; i < 42; i++) {
      const t = i / 41
      b.add(
        art.silk,
        jewel(vec(p.x + side * t * 1.14, p.y - 0.41 * Math.sin(t * Math.PI), p.z), 0.046, 0.058, 0.052, 8),
        i % 4 ? 0xff9e1c : 0xf74f09,
      )
    }
  }
  parts.push(b.build('Door screen'))
  root.add(...parts)
  return { root, parts }
}

export function home(route: Route, art: Land, s: number, x = 0) {
  const { root } = shelter(art)
  root.position.copy(route.point(x, s))
  root.rotation.y = 0.116
  route.scene.add(root)
  return root
}

function supplies(art: Land) {
  const b = new Batch()
  for (let j = 0; j < 6; j++) {
    const a = (tau * j) / 6
    const p = vec(-0.392, 0.109 * Math.sin(a), 0.109 * Math.cos(a))
    sticks(b, art, p, p.clone().add(vec(0.75 + 0.039 * Math.cos(a), 0, 0)), 0.061)
  }
  const logs = b.build('Wood')
  for (const k of [-1, 0, 1]) {
    const p = vec(-0.274, k ? 0.04 : 0.207, k * 0.122)
    b.add(art.bark, rod(p, p.clone().add(vec(0.55, 0, 0)), 0.123, 0.123, 28), straw)
    for (let i = 0; i < 4; i++) {
      const x = 0.282 - i * 0.169
      b.add(
        art.silk,
        new T.TorusGeometry(0.121, 0.011, 5, 26).rotateY(Math.PI / 2).translate(x, p.y, p.z),
        0x805028,
      )
    }
  }
  const mats = b.build('Reeds')
  for (let i = 0; i < 20; i++)
    fan(
      b,
      art,
      vec(-0.23, 0.039, 0.04),
      0.64 * Math.sin(8 * i),
      0.16,
      0.62,
      0.3 + 0.26 * Math.sin(i),
      i % 2 ? 0x7faf32 : 0x477124,
    )
  for (const x of [-0.141, -0.107])
    b.add(art.silk, new T.TorusGeometry(0.098, 0.014, 6, 18).rotateY(Math.PI / 2).translate(x, 0.08, 0.063), straw)
  return [logs, mats, b.build('Leaves')]
}

export async function build(route: Route, art: Land): Promise<Act> {
  const { host, scene } = route
  await water(route)
  const { root, parts } = shelter(art)
  root.position.copy(route.point(0, 5.53))
  scene.add(root)
  const suppliesHere = supplies(art)
  const centres = [-1, 0, 1].map((i) => route.point(i * 1.19, 2.24, 0.394))
  const trays = new Batch()
  for (const p of centres) {
    const tray = turn(
      [
        [-0.47, 0.31],
        [-0.19, 0.41],
        [-0.157, 0.47],
        [-0.14, 0.49],
        [-0.11, 0.459],
        [-0.152, 0.417],
        [-0.158, 0.007],
      ],
      36,
    )
    trays.add(art.bark, tray.scale(1.14, 1, 0.78).translate(p.x, p.y, p.z), 0xefce8a, 6, 2)
    for (const y of [-0.14, -0.16, -0.31]) {
      const edge = new T.TorusGeometry(y === -0.31 ? 0.386 : 0.475, 0.014, 5, 36).rotateX(Math.PI / 2)
      trays.add(art.silk, edge.scale(1.14, 1, 0.78).translate(p.x, p.y + y, p.z), bamboo)
    }
  }
  scene.add(trays.build('Trays'))
  suppliesHere.forEach((g, i) => {
    g.position.copy(centres[i])
    g.rotation.y = i * 0.23 - 0.44
    scene.add(g)
  })
  const stage = [0, 1, 0, 1, 2, 0]
  const joints = [
    vec(-1.74, 0.52, 1.3),
    vec(1.07, 1.19, 1.34),
    vec(-1.72, 2.11, 1.31),
    vec(0.79, 2.76, 1.81),
    vec(0, 3.32, 1.93),
    vec(0.55, 1.79, 1.44),
  ].map((p) => p.add(root.position))
  const lamp = route.spark(0xffcb52, 1.42)
  const ring = new T.Mesh(
    new T.TorusGeometry(0.18, 0.014, 7, 38),
    new T.MeshBasicMaterial({ color: new T.Color(2.3, 1.29, 0.239) }),
  )
  const point = new T.PointLight(0xff9e23, 1.32, 2.04)
  ring.add(lamp, point)
  scene.add(ring)
  let current = 0,
    launch = -1,
    chosen = -1
  let drag: { i: number; x: number; y: number; moved: boolean } | undefined
  const from = vec()
  function reset() {
    drag = undefined
    suppliesHere.forEach((g, i) => g.position.copy(centres[i]))
  }
  function place(i: number) {
    if (launch >= 0 || route.done) return
    if (i !== stage[current]) {
      host.flash('Use ' + suppliesHere[stage[current]].name.toLowerCase())
      host.sound('step', 0.81)
      reset()
      return
    }
    chosen = i
    from.copy(suppliesHere[i].position)
    launch = route.time
    host.sound('whoosh')
  }
  const options = () => (launch < 0 && !route.done ? centres : [])
  const selection = choices(route, options, place, 0.128)
  function update() {
    const end = route.done ? ease((route.time - launch) / 1.1) : 0
    const eye = route.point(0.21 * end, -1.29 + 0.47 * end, 1.78)
    route.look(eye, route.point(0, 5.1, 1.568), 57, 0.589)
    ring.visible = !route.done
    if (!route.done) {
      ring.position.copy(joints[current])
      ring.scale.setScalar(1 + 0.093 * Math.sin(route.time * 4.1))
      ring.quaternion.copy(route.camera.quaternion)
    }
    parts.forEach((part, i) => (part.visible = i < current))
    if (launch >= 0 && !route.done) {
      const t = clamp((route.time - launch) / 0.79, 0, 1)
      const g = suppliesHere[chosen]
      g.position.lerpVectors(from, joints[current], ease(t / 0.62))
      g.position.y += 0.46 * Math.sin(Math.PI * clamp(t / 0.62, 0, 1))
      g.scale.setScalar(1 - ease((t - 0.43) / 0.25))
      const part = parts[current]
      part.visible = t > 0.48
      const p = ease((t - 0.48) / 0.51)
      part.scale.set(1, p, 1)
      part.position.y = joints[current].clone().sub(root.position).y * (1 - p)
      if (t >= 1) {
        host.sound('stone', 1.51)
        g.scale.setScalar(1)
        reset()
        selection.clear()
        current++
        launch = -1
        if (current === parts.length) {
          suppliesHere.forEach((g) => (g.visible = false))
          ring.visible = false
          launch = route.time
          route.finish(true, 'A home by the river', 'Lakshmana completes the hut at Panchavati.', 1.63)
        }
      }
    }
    const supply = suppliesHere[stage[current]]
    host.hud({
      goal: parts[current]?.name ?? 'Panchavati',
      progress: current / parts.length,
      detail: supply ? supply.name + ' · ' + current + ' / ' + parts.length : '',
      hint: current === 0 ? 'Drag the wood to the light' : '',
    })
  }
  const pointer: Act['pointer'] = (phase, x, y) => {
    if (phase === 'cancel') {
      reset()
      return
    }
    if (phase === 'down') {
      const i = nearest(route, options(), x, y, 0.128)
      if (i !== -1) drag = { i, x, y, moved: false }
      selection.clear()
    }
    if (!drag) return
    const { i } = drag
    if (Math.hypot((drag.x - x) * route.aspect, drag.y - y) > 0.023) drag.moved = true
    if (phase === 'move' && drag.moved) {
      const ray = new T.Raycaster()
      ray.setFromCamera(new T.Vector2(2 * x - 1, 1 - 2 * y), route.camera)
      ray.ray.intersectPlane(new T.Plane(vec(0, 0, 1), 1.83), suppliesHere[i].position)
    }
    if (phase === 'up') {
      if (!drag.moved || nearest(route, [joints[current]], x, y, 0.153) === 0) place(i)
      else reset()
      drag = undefined
    }
  }
  return {
    update,
    key: selection.key,
    pointer,
    state: () => ({
      current,
      count: stage.length,
      selected: selection.selected(),
      busy: launch >= 0,
      drag: drag?.i,
      targets: options().map((p, i) => ({ ...route.screen(p), material: suppliesHere[i].name })),
      joint: current < parts.length ? route.screen(joints[current]) : undefined,
    }),
  }
}
