import * as T from 'three'
import { random, tau, vec } from '../../bow/art'
import { towerKit } from '../../bow/citadel'
import { Batch, jewel, patch, rod, turn } from '../../bow/shape'
import { palaceSurfaces } from '../../bow/surfaces'
import { horse } from './horse'
import { water } from './water'
import { instances, transform, type Land } from './land'
import { streamers, wheel } from './ride'
import { clamp, damp, ease, type Act, type Route } from './route'

const brass = 0xffbb4e,
  dark = 0x72411f,
  red = 0xb63313
async function ayodhya(route: Route, art: Land) {
  const { scene, end } = route,
    rng = random(675)
  const b = new Batch()
  const { gold, frieze, stone } = await palaceSurfaces()
  const tower = await towerKit({ gold, frieze, stone })
  const warm = new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color(2.41, 1.28, 0.44) })
  const lanterns: T.Matrix4[] = [],
    towers: T.Matrix4[] = [],
    flags: T.Matrix4[] = []
  for (let i = 0; i < 43; i++) {
    const z = 3.76 - 1.371 * i
    for (let j = -3; j <= 3; j++) {
      const tint = new T.Color(0xa38b81).multiplyScalar(0.74 + 0.46 * rng())
      b.add(art.sandstone, new T.BoxGeometry(1.389, 0.132, 1.367).translate(1.392 * j, -0.023, z), tint)
    }
  }
  for (const side of [-1, 1]) {
    for (const y of [0, 3.11]) {
      b.add(
        stone,
        new T.BoxGeometry(4, 3.1, 61).translate(side * (8.94 + y * 0.26), y + 1.41, -25),
        0xeec29a,
        18,
        2,
      )
      b.add(
        frieze,
        new T.BoxGeometry(4.6, 0.66, 61).translate(side * (8.94 + y * 0.26), y + 2.71, -25),
        0xd69553,
        18,
        1,
      )
      b.add(gold, new T.BoxGeometry(4.9, 0.123, 61).translate(side * (8.94 + y * 0.26), y + 3.02, -25), brass, 16)
      for (let i = 0; i < 29; i++) {
        const z = 0.38 - 2.122 * i,
          x = side * (6.93 + y * 0.26)
        b.add(frieze, new T.BoxGeometry(0.46, 2.68, 0.43).translate(x, y + 1.11, z), 0xe5c18e)
        const toe = vec(x, y + 1.29, z - 1.06)
        const light = rng() > 0.32 ? 0xff9a2c : 0x29171a
        b.add(warm, new T.BoxGeometry(0.071, 1.071, 0.781).translate(toe.x, toe.y, toe.z), light)
        b.add(
          warm,
          new T.CylinderGeometry(0.39, 0.39, 0.071, 16).rotateZ(Math.PI / 2).translate(toe.x, toe.y + 0.519, toe.z),
          light,
        )
        for (const k of [-1, 0, 1])
          b.add(
            stone,
            new T.BoxGeometry(0.091, 1.17, 0.051).translate(x - side * 0.052, toe.y, z - 1.06 + k * 0.207),
            dark,
          )
      }
    }
    for (let j = 0; j < 9; j++) {
      const s = j * 6 + 1.67
      const h = 1.74 + rng() * 0.73
      towers.push(transform(route.point(side * 9, s, 5.38), rng() * 0.37, h, h * 0.83, h))
    }
    for (let j = 0; j < 16; j++) {
      const s = j * 7 + 1
      lanterns.push(transform(route.point(side * 4.33, s), 0, 1))
      if (j < 8) flags.push(transform(route.point(side * 5.18, s), side * 1.54, 1.73))
    }
  }
  for (const child of tower('dome').children) instances(scene, child as T.Mesh, towers, false)
  for (const child of streamers(art, false).children) instances(scene, child as T.Mesh, flags)
  for (const s of [11.1, 33.4, 54.84]) {
    const z = -s
    for (const side of [-1, 1]) {
      const x = side * 5.13
      for (const [y, h, w] of [
        [0, 0.62, 2.17],
        [0.59, 3.13, 1.63],
        [3.71, 0.73, 1.92],
        [4.42, 2.44, 2.11],
      ]) {
        b.add(
          y === 0.59 ? frieze : stone,
          new T.BoxGeometry(w, h, 2.93).translate(x, h * 0.5 + y, z),
          0xe1ad69,
          1,
          1,
        )
        b.add(gold, new T.BoxGeometry(w + 0.14, 0.083, 3.02).translate(x, y + h, z), brass)
      }
      const portico = tower('tower')
      portico.position.set(x, 6.31, z)
      portico.scale.setScalar(1.91)
      scene.add(portico)
    }
    for (let j = 0; j < 31; j++) {
      const a = -Math.PI / 2 + (Math.PI * (j + 0.5)) / 31
      const x = 4.39 * Math.sin(a),
        y = 3.61 + 3.37 * Math.cos(a)
      b.add(
        frieze,
        new T.BoxGeometry(0.481, 0.66, 1.33).rotateZ(-a).translate(x, y, z),
        j % 2 ? 0xebc17d : 0xe8994d,
      )
      b.add(gold, jewel(vec(x, y, z + 0.713), 0.119, 0.129, 0.09, 8), brass)
    }
    for (const y of [6.93, 7.58]) b.add(gold, new T.BoxGeometry(11.82, 0.16, 2.29).translate(0, y, z), brass, 4)
    b.add(frieze, new T.BoxGeometry(11.74, 0.645, 2.2).translate(0, 7.25, z), 0xe69442, 4)
    b.add(gold, new T.TorusGeometry(0.67, 0.15, 9, 38).translate(0, 6.79, z + 1.21), brass)
    for (let i = 0; i < 16; i++) {
      const a = (tau * i) / 16
      b.add(
        gold,
        rod(vec(0, 6.79, z + 1.21), vec(0.607 * Math.sin(a), 6.79 + 0.607 * Math.cos(a), z + 1.21), 0.081, 0.031),
        brass,
      )
    }
  }
  scene.add(b.build('Ayodhya · eastern gates'))
  b.add(
    art.sandstone,
    turn(
      [
        [0, 0.233],
        [0.26, 0.219],
        [0.37, 0.114],
        [0.98, 0.059],
        [1.06, 0.162],
        [1.24, 0.216],
      ],
      14,
    ),
    0xd49f57,
  )
  b.add(
    art.gold,
    turn(
      [
        [1.12, 0.193],
        [1.16, 0.232],
        [1.21, 0.23],
        [1.247, 0.144],
      ],
      17,
    ),
    brass,
  )
  b.add(warm, jewel(vec(0, 1.35, 0), 0.124, 0.188, 0.124), 0xffb539)
  for (const part of b.build('Lamp').children) instances(scene, part as T.Mesh, lanterns)
  for (const m of lanterns) {
    const spot = route.spark(0xff9524, 1.94)
    spot.position.setFromMatrixPosition(m).add(vec(0, 1.34, 0))
    spot.material.opacity = 0.68
    scene.add(spot)
  }
  for (const side of [-1, 1]) {
    const glow = new T.PointLight(0xff8d34, 9, 7.74)
    scene.add(glow)
    route.animations.push(() => {
      const focus = 2 - route.camera.position.z
      const s = 1 + 7 * Math.round((focus - 1) / 7)
      glow.position.copy(route.point(side * 4.26, s, 1.74))
      glow.intensity = 9 * (1 - ease(Math.abs(focus - s) / 3.5)) * (1 - ease((s - end) / 10))
    })
  }
}

function handcart(art: Land) {
  const b = new Batch(),
    rim = wheel(art)
  for (let j = -4; j <= 4; j++) {
    b.add(art.bark, new T.BoxGeometry(1.703, 0.128, 0.237).translate(0, 0.791, j * 0.24), 0xd48d3b, 1, 1)
  }
  for (const side of [-1, 1]) {
    b.add(art.bark, rod(vec(side * 0.684, 0.659, 1.07), vec(side * 0.684, 0.659, -2.35), 0.086, 0.091, 9), 0x985d2f)
    for (const z of [-1, 1]) {
      b.add(art.bark, rod(vec(side * 0.823, 0.713, z), vec(side * 0.823, 1.541, z), 0.056, 0.041, 8), 0xb7864a)
      b.add(art.gold, jewel(vec(side * 0.823, 1.541, z), 0.062), brass)
    }
    for (const y of [1.06, 1.27, 1.44]) {
      b.add(art.bark, new T.BoxGeometry(0.071, 0.109, 2.12).translate(side * 0.823, y, 0), 0x9c5d39)
      b.add(art.bark, new T.BoxGeometry(1.74, 0.109, 0.071).translate(0, y, side * 1.03), 0xcf8b3b)
    }
  }
  b.add(art.bark, rod(vec(-1.09, 0.648, 0), vec(1.09, 0.648, 0), 0.117, 0.117), 0x9a622a)
  for (let i = 0; i < 8; i++) {
    const p = vec(i % 2 ? 0.387 : -0.387, 1.032 + Math.floor(i / 6) * 0.463, ((i % 3) - 1) * 0.599)
    const bag = turn(
      [
        [0, 0.072],
        [0.03, 0.297],
        [0.13, 0.36],
        [0.34, 0.363],
        [0.54, 0.294],
        [0.61, 0.076],
        [0.673, 0.051],
        [0.729, 0.116],
      ],
      14,
    )
    b.add(art.sand, bag.translate(p.x, p.y, p.z), i % 2 ? 0xeab564 : 0xdfaa79)
  }
  const cloth = patch(32, 14, (u, v) =>
    vec(
      (u - 0.5) * 0.716,
      1.784 - 0.89 * v + 0.131 * Math.sin(2.91 * v),
      0.27 + 1.02 * ease(v * 1.69) + 0.029 * Math.sin(51 * u),
    ),
  )
  b.add(art.silk, cloth, red)
  for (const x of [-0.34, 0.34])
    b.add(art.gold, rod(vec(x, 1.401, 1.306), vec(x, 0.907, 1.306), 0.012, 0.012), brass)
  const wagon = b.build('Merchant’s cart')
  for (const side of [-1, 1]) {
    const tire = rim.clone()
    tire.position.set(side * 0.973, 0.647, 0)
    wagon.add(tire)
  }
  return wagon
}

function carriage(route: Route, art: Land) {
  const b = new Batch(),
    rim = wheel(art)
  b.add(art.bark, new T.BoxGeometry(1.97, 0.173, 2.72).translate(0, 0.741, 3.94), 0xef9c4d, 2, 1)
  const root = new T.Group()
  const wheels: T.Group[] = []
  for (const side of [-1, 1]) {
    const wheel = rim.clone()
    wheel.position.set(side * 0.929, 0.657, 3.919)
    root.add(wheel)
    wheels.push(wheel)
    b.add(art.bark, new T.BoxGeometry(0.14, 1.11, 1.55).translate(side * 0.916, 1.22, 3.617), 0xe99349)
    b.add(art.gold, rod(vec(side * 0.92, 1.823, 2.686), vec(side * 0.92, 1.823, 4.66), 0.071, 0.063), brass)
    b.add(art.gold, jewel(vec(side * 0.92, 1.9, 2.729), 0.121), brass)
    b.add(art.gold, jewel(vec(0.951 * side, 1.621, 0.026), 0.059), brass)
    const yoke = [
      vec(0.219 * side, 1.586, 0.038),
      vec(0.326 * side, 1.718, 0.028),
      vec(0.627 * side, 1.738, 0.028),
      vec(0.961 * side, 1.691, 0.028),
      vec(1.03 * side, 1.56, 0.038),
    ]
    b.wire(art.bark, 0xa55f27, yoke, 0.048, 18, 8)
    for (const x of [0.291, 0.982])
      b.add(art.gold, rod(vec(side * x, 1.59, 0.026), vec(side * x, 1.72, 0.026), 0.033, 0.036), brass)
  }
  b.add(art.bark, new T.BoxGeometry(1.93, 0.93, 0.131).translate(0, 1.169, 2.759), 0xde874e)
  b.add(art.gold, rod(vec(-0.96, 1.639, 2.757), vec(0.96, 1.639, 2.757), 0.057, 0.057), brass)
  for (let j = 0; j < 10; j++)
    b.add(art.gold, jewel(vec(0.193 * j - 0.87, 1.611, 2.829), 0.048, 0.086, 0.041), brass)
  b.add(art.bark, rod(vec(0, 1.042, 3.21), vec(0, 1.564, -0.154), 0.073, 0.057), 0xad773b)
  b.add(art.gold, rod(vec(-1.06, 1.621, 0.026), vec(1.06, 1.621, 0.026), 0.048, 0.052), brass)
  root.add(b.build('Sumantra’s chariot'))
  const horses = [horse(route, art, 'chestnut'), horse(route, art, 'cream')]
  const straps = horses.map(() => {
    const g = patch(5, 32, (u, v) => vec(0.015 * Math.cos(tau * u), 0.015 * Math.sin(tau * u), v * 3.91))
    const strap = new T.Mesh(
      g,
      new T.MeshStandardMaterial({ color: 0x502417, roughness: 0.51, side: T.DoubleSide }),
    )
    strap.frustumCulled = false
    route.scene.add(strap)
    return g.getAttribute('position')
  })
  route.scene.add(root)
  function pose(x: number, s: number, turn: number, speed: number) {
    root.position.copy(route.point(x, s))
    root.rotation.y = turn
    for (const wheel of wheels) wheel.rotation.x = -s / 0.643
    for (const [i, h] of horses.entries()) {
      const sign = i ? 1 : -1
      const center = root.localToWorld(vec(sign * 0.618, 0, 0))
      h.pose(center.x, -center.z, Math.PI / 2 + turn, speed, s)
      const bit = h.bit(sign)
      const points = [
        bit,
        root.localToWorld(vec(sign * 0.998, 1.672, 0.076)),
        root.localToWorld(vec(sign * 0.92, 1.682, 1.42)),
        root.localToWorld(vec(sign * 0.248, 1.849, 3.822)),
      ]
      const curve = new T.CatmullRomCurve3(points)
      const pos = straps[i]
      for (let j = 0; j <= 32; j++) {
        const p = curve.getPoint(j / 32)
        for (let k = 0; k <= 5; k++) {
          const a = (tau * k) / 5
          pos.setXYZ(j * 6 + k, p.x + 0.015 * Math.cos(a), p.y + 0.015 * Math.sin(a), p.z)
        }
      }
      pos.needsUpdate = true
    }
  }
  return pose
}

export async function departure(route: Route, art: Land): Promise<Act> {
  const { host, scene, end, keys } = route
  await Promise.all([ayodhya(route, art), water(route)])
  const pose = carriage(route, art)
  const cart = handcart(art)
  const carts = [-1, 1, -1, 1, 1, -1, 1].map((sign, i) => {
    const s = 16.7 + i * 14.31,
      x = sign * (1.03 + 0.16 * Math.sin(i * 5))
    const wagon = cart.clone()
    wagon.position.copy(route.point(x, s))
    wagon.rotation.y = 0.052 * sign
    const lamp = route.spark(0xff9115, 1.62)
    lamp.position.set(0, 1.78, 1.38)
    const light = new T.Mesh(
      new T.SphereGeometry(0.083, 9, 6),
      new T.MeshBasicMaterial({ color: new T.Color(3.7, 1.12, 0.035) }),
    )
    light.position.copy(lamp.position)
    wagon.add(lamp, light)
    scene.add(wagon)
    return { s, x, hit: false }
  })
  const player = { x: 0, s: 0, speed: 0, vx: 0 }
  let chances = 3,
    flash = 0,
    step = 0,
    drag = false,
    targetX = 0,
    yaw = 0
  const pointer: Act['pointer'] = (phase, u) => {
    if (phase === 'down') drag = true
    if (phase === 'up' || phase === 'cancel') drag = false
    if (drag) targetX = clamp((u - 0.5) * 7.8, -2.98, 2.98)
  }
  function update(dt: number) {
    const p = player
    const side =
      Number(keys.has('ArrowRight') || keys.has('KeyD')) - Number(keys.has('ArrowLeft') || keys.has('KeyA'))
    if (route.started && !route.done) {
      const steer = drag ? clamp((targetX - p.x) * 5.72, -5.96, 5.96) : 5.14 * side
      p.vx = damp(p.vx, steer, 8.67, dt)
      p.x = clamp(p.x + p.vx * dt, -2.98, 2.98)
      p.speed = damp(p.speed, 7.15, 2.07, dt)
      p.s = Math.min(end, p.s + p.speed * dt)
      for (const cart of carts) {
        const d = cart.s - p.s
        if (Math.abs(p.x - cart.x) >= 2.18 || d > 2.83 || d < -4.71) continue
        if (d > 1.74) {
          p.s = cart.s - 2.83
          p.speed = 0
        } else {
          p.x = cart.x + 2.21 * Math.sign(p.x - cart.x || -cart.x)
          p.vx = 0
        }
        if (!cart.hit) {
          cart.hit = true
          flash = 0.49
          host.sound('hurt', 0.68)
          if (!--chances) route.finish(false, 'The road is blocked', 'Leave room for both horses and the wheels.')
          else host.flash(cart.x > 0 ? 'Steer left' : 'Steer right')
        }
      }
      yaw = clamp(damp(yaw, (-0.25 * p.vx) / 5.96, 6.48, dt), (-2.98 - p.x) / 4.1, (2.98 - p.x) / 4.1)
      if (p.s - step > 1.42) {
        step = p.s
        host.sound('step', 0.723 + 0.108 * Math.cos(p.s))
      }
      if (p.s >= end) route.finish(true, 'Beyond Ayodhya', 'Sumantra brings the travellers to the Tamasa.', 1.49)
    }
    if (route.done) {
      p.speed = damp(p.speed, 0, 8, dt)
      yaw = damp(yaw, 0, 6, dt)
    }
    pose(p.x, p.s, yaw, p.speed)
    flash = Math.max(0, flash - dt)
    const bob = route.reduced ? 0 : 0.023 * Math.sin(5 * p.s) + 0.083 * Math.sin(31 * flash) * ease(flash / 0.49)
    const eye = route.point(p.x + 1.368 * yaw, p.s - 4.096, 2.59 + bob + 0.421 * ease((p.s - end + 8) / 8))
    const aim = route.point(0.824 * p.x - 2.75 * yaw, p.s + 3.71, 1.296)
    route.look(eye, aim, 58, 0.564)
    const blocked = carts.find((c) => Math.abs(c.s - p.s - 2.83) < 0.06 && Math.abs(c.x - p.x) < 2.18)
    const hint = blocked
      ? blocked.x > 0
        ? 'Move left around the cart'
        : 'Move right around the cart'
      : p.s < 3
        ? 'Steer past the carts'
        : ''
    host.hud({
      goal: 'Leave Ayodhya',
      detail: Math.ceil(end - p.s) + ' m · ' + chances + ' chances',
      progress: p.s / end,
      hint,
    })
  }
  return {
    key() {},
    pointer,
    update,
    state: () => ({
      player: { ...player },
      end,
      chances,
      heading: yaw,
      carts: carts.filter((c) => c.s - player.s > -6 && c.s - player.s < 33),
    }),
  }
}
