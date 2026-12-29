import * as T from 'three'
import { paint, random, tau, vec } from '../../bow/art'
import { Batch, patch, rod, turn } from '../../bow/shape'
import { broadleaf } from '../../leap/forest'
import { home } from './hut'
import { instances, transform, type Land } from './land'
import { clamp, damp, ease, mix, type Act, type Route } from './route'

function fruit(art: Land, ripe: boolean) {
  const rng = random(301)
  const skin = paint(384, 192, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 192)
    g.addColorStop(0, ripe ? '#b1050a' : '#366900')
    g.addColorStop(0.56, ripe ? '#ff2b0d' : '#75ef31')
    g.addColorStop(1, ripe ? '#e27c14' : '#bded3e')
    c.fillStyle = g
    c.fillRect(0, 0, 384, 192)
    for (let i = 0; i < 1740; i++) {
      c.fillStyle = rng() < 0.5 ? '#fee67973' : '#25030128'
      c.fillRect(384 * rng(), 192 * rng(), 0.41 + rng(), 0.4 + rng())
    }
  })
  const flesh = new T.MeshPhysicalMaterial({
    map: skin,
    roughness: 0.29,
    clearcoat: 0.29,
    bumpMap: skin,
    bumpScale: 0.001,
    emissive: ripe ? 0xba1006 : 0x3a9b04,
    emissiveIntensity: 0.39,
  })
  const form = turn(
    [
      [-0.14, 0],
      [-0.135, 0.048],
      [-0.106, 0.101],
      [-0.061, 0.132],
      [0, 0.143],
      [0.053, 0.139],
      [0.108, 0.11],
      [0.141, 0.072],
      [0.139, 0.036],
      [0.118, 0.015],
      [0.114, 0],
    ],
    28,
  )
  const sphere = new T.Mesh(form, flesh)
  const b = new Batch()
  b.add(art.bark, rod(vec(0, 0.11, 0), vec(0.024, 0.214, 0), 0.011, 0.007), 0x7d5224)
  b.add(
    art.silk,
    patch(4, 10, (u, v) =>
      vec(
        0.018 + 0.144 * v,
        0.194 + 0.044 * Math.sin(v * 4.1) - Math.abs(u - 0.5) * 0.021,
        0.096 * (u - 0.5) * Math.sin(v * Math.PI),
      ),
    ),
    0x568319,
  )
  sphere.add(...b.build('Stem').children.slice())
  sphere.castShadow = sphere.receiveShadow = true
  return sphere
}

function basket(art: Land) {
  const b = new Batch()
  const size = (f: number) => 0.261 + 0.197 * Math.sin(f * 1.34)
  for (let j = 0; j < 19; j++) {
    const strip = patch(110, 2, (u, v) => {
      const a = u * tau,
        f = (j + v * 1.3) / 19
      const r = size(f) + 0.0088 * (j % 2 ? 1 : -1) * Math.cos(14 * a)
      return vec(r * Math.cos(a), f * 0.346, r * Math.sin(a))
    })
    b.add(art.silk, strip, j % 3 ? 0xd3933c : 0x9e571a)
  }
  for (let i = 0; i < 28; i++) {
    const a = (i * tau) / 28
    const p = [0, 0.42, 0.76, 1].map((f) => vec(size(f) * Math.cos(a), f * 0.346, size(f) * Math.sin(a)))
    b.wire(art.silk, 0xffcb76, p, 0.009, 8, 5)
  }
  for (const [height, r] of [
    [0, 0.264],
    [0.318, 0.449],
    [0.348, 0.46],
  ])
    b.add(
      art.silk,
      new T.TorusGeometry(r, 0.019, 7, 66).rotateX(Math.PI / 2).translate(0, height, 0),
      height === 0.318 ? 0x9d4519 : 0xfdb346,
    )
  b.add(
    art.bark,
    turn(
      [
        [0, 0.263],
        [0.017, 0.263],
        [0.017, 0.002],
      ],
      34,
    ),
    0xbf813b,
  )
  for (const s of [-1, 1])
    b.wire(
      art.silk,
      0xc6822f,
      [vec(0.412 * s, 0.322, -0.122), vec(0.52 * s, 0.423, 0), vec(0.412 * s, 0.322, 0.122)],
      0.018,
    )
  return b.build('Shabari’s basket')
}

function orchard(route: Route, art: Land) {
  const { scene } = route,
    rng = random(81)
  const b = new Batch(),
    crowns = []
  home(route, art, 9.63, -0.65)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const p = vec(side * (1.25 + i * 0.419), 0.34, 2.93)
      b.add(art.bark, rod(vec(p.x, -0.14, -p.z), vec(p.x, 0.37, -p.z), 0.066, 0.06), 0xa76a35)
    }
    for (let i = 0; i < 8; i++) {
      const x = side * (0.093 + rng() * 3.5)
      const p = vec(x, 3.2 + 0.21 * rng(), -2.93 - rng() * 0.67)
      const start = vec(side * 3.83, 0.18, -3.57)
      const end = p.clone().add(vec(side * -0.65, 0.21, 0.12))
      b.wire(
        art.bark,
        0xb88244,
        [start, vec(side * 3.48, 2.38, -3.42), vec(side * 2.6, 3.18, -3.36), p, end],
        0.029 + 0.052 * rng(),
        18,
        9,
      )
      crowns.push(transform(p.clone().add(vec(0, -0.67, -0.68)), tau * rng(), 2.4, 1.86, 2.4))
    }
  }
  instances(scene, broadleaf(art.leaves!), crowns)
  for (let j = 0; j < 7; j++) {
    b.add(
      art.bark,
      rod(vec(-2.87, 0.317, -2.52 - j * 0.134), vec(2.87, 0.317, -2.52 - j * 0.134), 0.073, 0.072, 9),
      0xca975f,
    )
  }
  b.add(art.bark, new T.BoxGeometry(5.84, 0.036, 0.97).translate(0, 0.381, -2.93), 0xe2b273, 4, 1)
  scene.add(b.build('Fruit stand'))
}

export function gathering(route: Route, art: Land): Act {
  const { scene, host, keys } = route
  orchard(route, art)
  const holder = basket(art)
  scene.add(holder)
  const ripe = fruit(art, true),
    green = fruit(art, false)
  const fruitSpot = new T.PointLight(0xffce82, 0.49, 4)
  const glow = route.spark(0xffde8b, 1.32)
  scene.add(ripe, green, glow, fruitSpot)
  const limb = new Batch()
  limb.wire(
    art.bark,
    0xbc7931,
    [vec(0.021, 0.185, 0), vec(-0.029, 0.33, 0.017), vec(0.072, 0.68, -0.06), vec(0.126, 1.06, -0.13)],
    0.013,
    11,
    7,
  )
  for (const side of [-1, 1]) {
    limb.add(
      art.silk,
      patch(6, 9, (u, v) =>
        vec(
          side * 0.41 * v,
          0.414 + 0.14 * Math.sin(3.1 * v) - 0.159 * v + (u - 0.5) * 0.206 * Math.sin(Math.PI * v),
          -0.05 - 0.053 * u,
        ),
      ),
      0x62852b,
    )
  }
  const twig = limb.build('Jujube branch')
  scene.add(twig)
  const sequence = [
    [-0.92, 1],
    [1.22, 1],
    [1.03, 0],
    [1.14, 1],
    [0.11, 1],
    [0.21, 0],
    [-1.07, 1],
    [0.91, 1],
    [1.06, 0],
    [0.13, 1],
    [-0.91, 1],
    [0.73, 1],
    [-0.48, 1],
  ]
  const goal = 7,
    z = -2.93,
    catchY = 0.76
  const start = vec(),
    v = vec()
  let spot = 0,
    collected = 0,
    lives = 3,
    holding = false,
    target = 0,
    speed = 0,
    x = 0
  let delay = 0,
    phase: 'hanging' | 'falling' | 'caught' | 'missed' = 'hanging',
    elapsed = 0,
    dropX = 0
  let item = ripe
  const shadow = new T.Mesh(
    new T.PlaneGeometry(1.42, 1.11).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      map: route.halo,
      color: 0x150702,
      transparent: true,
      opacity: 0.91,
      depthWrite: false,
    }),
  )
  scene.add(shadow)
  function present() {
    const [next, red] = sequence[spot % sequence.length]
    dropX = next
    item = red ? ripe : green
    ripe.visible = !!red
    green.visible = !red
    start.set(next, 2.55 + 0.045 * Math.sin(spot), z)
    item.position.copy(start)
    v.set(0, 0, 0)
    item.rotation.set(0, 0, 0)
    phase = 'hanging'
    delay = Math.max(0.46, 0.99 - 0.057 * spot)
    elapsed = 0
  }
  function settle(ok: boolean) {
    const good = item === ripe
    if (ok && good) {
      host.sound('gate', 0.78 + 0.059 * collected)
      phase = 'caught'
      collected++
    } else {
      phase = 'missed'
      if (ok || good) {
        lives--
        host.sound('hurt')
        if (lives) host.flash(good ? 'Missed' : 'Still green')
      } else host.sound('step', 1.57)
      const ricochet = ok || Math.abs(item.position.x - x) < 0.56
      v.x = (item.position.x >= x ? 1 : -1) * (ricochet ? 2.71 : 0.49)
      if (ricochet) v.y = 1.43
    }
    elapsed = 0
    start.copy(item.position)
  }
  function update(dt: number) {
    route.look(vec(0, 1.59, 0), vec(0, 1.6, z), 64, 0.677)
    if (!route.done) {
      const axis =
        Number(keys.has('ArrowRight') || keys.has('KeyD')) - Number(keys.has('ArrowLeft') || keys.has('KeyA'))
      const aim = holding ? clamp((target - x) * 13, -5.91, 5.91) : axis * 4.37
      speed = damp(speed, aim, 24, dt)
      x = clamp(x + speed * dt, -1.43, 1.43)
    }
    holder.position.set(x, 0.403, z)
    shadow.position.set(x, 0.407, z)
    const p = item.position
    twig.visible = phase === 'hanging'
    twig.position.copy(p)
    if (phase === 'hanging') {
      const wind = 0.074 * Math.sin(3.17 * route.time + spot * 6.13)
      p.x = dropX + wind
      item.rotation.z = wind * 2.35
      if (route.started) {
        delay -= dt
        if (delay <= 0) {
          phase = 'falling'
          host.sound('draw', 1.49)
          v.x = clamp((dropX - p.x) * 1.56, -0.17, 0.17)
        }
      }
    } else if (phase === 'falling' || phase === 'missed') {
      elapsed += dt
      p.addScaledVector(v, dt)
      p.y -= 4.905 * dt * dt
      v.y -= 9.81 * dt
      item.rotation.z += dt * (spot % 2 ? 1.56 : -1.37)
      if (phase === 'falling' && p.y <= catchY) {
        settle(Math.abs(p.x - x) <= 0.391)
      }
      if (phase === 'missed') {
        if (p.y < 0.54 && v.y < 0) {
          v.y *= -0.31
          p.y = 0.54
        }
        if (elapsed > 0.53) {
          if (lives <= 0)
            route.finish(false, 'The basket tips', 'Catch red fruit. Let green fruit fall beside the basket.')
          else {
            spot++
            present()
          }
        }
      }
    } else if (!route.done) {
      elapsed += dt
      const f = ease(elapsed / 0.27),
        a = collected * 2.4,
        d = collected === 1 ? 0 : 0.246
      p.x = mix(start.x, x + d * Math.sin(a), f)
      p.y = mix(start.y, 0.583 + 0.036 * collected, f) + 0.043 * Math.sin(f * Math.PI)
      p.z = mix(z, z + d * Math.cos(a), f)
      if (f >= 1) {
        const copy = ripe.clone()
        copy.position.sub(holder.position)
        holder.add(copy)
        if (collected >= goal) {
          item.visible = false
          route.finish(true, 'Shabari’s welcome', 'The ripe fruit is ready for Rama and Lakshmana.', 1.35)
        } else {
          spot++
          present()
        }
      }
    }
    glow.position.copy(p)
    glow.material.opacity = phase === 'hanging' ? 0.34 + 0.089 * Math.sin(route.time * 7) : 0.098
    glow.material.color.set(item === ripe ? 0xff6912 : 0x76ff54)
    glow.visible = !route.done
    fruitSpot.position.copy(p).add(vec(0.16, 0.11, 0.53))
    host.hud({
      goal: 'Ripe fruit · ' + collected + ' / ' + goal,
      detail: lives + ' chances',
      progress: collected / goal,
      hint: spot < 2 ? 'Catch red fruit · Avoid green' : '',
    })
  }
  present()
  const pointer: Act['pointer'] = (phase, u) => {
    if (phase === 'down') holding = true
    if (phase === 'up' || phase === 'cancel') holding = false
    if (holding)
      target = clamp((u - 0.5) * -2 * z * Math.tan((route.camera.fov * Math.PI) / 360) * route.aspect, -1.43, 1.43)
  }
  return {
    pointer,
    key() {},
    update,
    state: () => ({
      lives,
      collected,
      goal,
      spot,
      basket: { x, speed, screen: route.screen(holder.position) },
      fruit: {
        phase,
        red: item === ripe,
        x: item.position.x,
        y: item.position.y,
        vy: v.y,
        dropX,
        delay: Math.max(0, delay),
        screen: route.screen(item.position),
      },
    }),
  }
}
