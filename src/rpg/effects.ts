import * as T from 'three'
import { random, glow, tau } from '../bow/art'
import { Batch, rod } from '../bow/shape'
import { arrowLength } from '../bow/physics'
import type { Combat, Strike } from './combat'
import type { Ruins } from './temples'
import { clamp, dist, v, smoothstep } from './physics'

function arrow(build: Ruins) {
  const a = build.a,
    w = new Batch()
  w.add(a.terrain, rod(v(0, -arrowLength), v(0, -0.052), 0.0064, 0.006, 8), 0x654032)
  w.add(a.gold, new T.ConeGeometry(0.025, 0.102, 5).translate(0, -0.051, 0), 0xffdd8d)
  for (let i = 0; i < 3; i++) {
    w.add(
      a.terrain,
      new T.BoxGeometry(0.003, 0.157, 0.029).translate(0, -arrowLength + 0.104, 0.013).rotateY((i * tau) / 3),
      0xffe6b7,
    )
  }
  const root = w.build('Arrow in flight', false)
  const trace = new T.Mesh(
    new T.ConeGeometry(0.014, 1.383, 8).rotateX(Math.PI).translate(0, -0.694, 0),
    new T.MeshBasicMaterial({
      color: new T.Color(3.48, 1.281, 0.139),
      transparent: true,
      opacity: 0.714,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  root.add(trace)
  return root
}

// A narrow strip follows the blade in world space. Its two edges are the actual edge and spine sockets.
function cutTrail(scene: T.Scene) {
  const count = 12
  const vertices = new T.BufferAttribute(new Float32Array(count * 6), 3)
  const colors = new T.BufferAttribute(new Float32Array(count * 8), 4)
  const buffer = new T.BufferGeometry()
  buffer.setAttribute('position', vertices)
  buffer.setAttribute('color', colors)
  const indices = []
  for (let j = 2; j < count * 2; j += 2) indices.push(j - 2, j - 1, j + 1, j - 2, j + 1, j)
  buffer.setIndex(indices)
  const object = new T.Mesh(
    buffer,
    new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      depthWrite: false,
      forceSinglePass: true,
    }),
  )
  object.frustumCulled = false
  object.visible = false
  scene.add(object)
  const a = v(),
    b = v()
  let fill = 0
  return (game: Combat) => {
    const active =
      game.action === 'heavy'
        ? game.phase > 0.414 && game.phase < 0.819
        : (game.action === 'cut' || game.action === 'reverse') && game.phase > 0.218 && game.phase < 0.757
    if (!active && fill === 0) {
      object.visible = false
      return
    }
    if (active) {
      game.hero.base.getWorldPosition(a)
      game.hero.tip.getWorldPosition(b)
      a.lerp(b, 0.308)
      vertices.array.copyWithin(6, 0)
      vertices.setXYZ(0, a.x, a.y, a.z)
      vertices.setXYZ(1, b.x, b.y, b.z)
      vertices.needsUpdate = true
    }
    fill = clamp(fill + (active ? 1 : -2), 0, count)
    buffer.setDrawRange(0, Math.max(0, (fill - 1) * 6))
    object.visible = fill > 1
    for (let j = 0; j < fill; j++) {
      colors.setXYZW(j * 2, 1, 0.58, 0.167, 0)
      colors.setXYZW(j * 2 + 1, 2.763, 0.97, 0.184, (0.43 * (fill - j)) / count)
    }
    colors.needsUpdate = true
  }
}
export function effects(scene: T.Scene, build: Ruins) {
  const rnd = random(5297),
    a = build.a
  const capacity = 411
  const geometry = new T.BufferGeometry()
  const point = new T.BufferAttribute(new Float32Array(capacity * 3), 3)
  const colour = new T.BufferAttribute(new Float32Array(capacity * 4), 4)
  geometry.setAttribute('position', point)
  geometry.setAttribute('color', colour)
  const sparks = new T.Points(
    geometry,
    new T.PointsMaterial({
      map: build.halo,
      size: 0.128,
      transparent: true,
      vertexColors: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  sparks.frustumCulled = false
  scene.add(sparks)
  const motes = Array.from({ length: capacity }, () => ({
    at: -100,
    p: v(),
    velocity: v(),
    life: 0,
    color: new T.Color(),
    gravity: 0,
  }))
  let cursor = 0,
    time = 0
  const light = new T.PointLight(0xffa629, 0, 6)
  scene.add(light)
  let flash = -10,
    power = 0
  const current: Strike = (name, where, amount = 1) => {
    if (name === 'swing' || name === 'draw' || name === 'heavy' || name === 'dodge') return
    const step = name === 'step' || name === 'land'
    const bright = name === 'spark' || name === 'pass' || name === 'heal' || name === 'roar'
    const holy = name === 'heal' || name === 'parry'
    const n = step ? (name === 'step' ? 6 : 23) : bright ? 82 : name === 'strike' || name === 'parry' ? 53 : 24
    if (!step) {
      light.position.copy(where)
      flash = time
      light.color.setHex(holy ? 0x63dfcd : name === 'wound' ? 0xf53410 : 0xff9e22)
      power = bright ? 24 : name === 'parry' ? 39 : 12.1
    }
    for (let i = 0; i < n; i++) {
      const m = motes[cursor++ % capacity],
        theta = tau * rnd(),
        speed = (step ? 0.541 : bright ? 1.733 : 4.46) * Math.sqrt(rnd())
      m.at = time
      m.p.copy(where)
      m.life = (0.31 + 0.676 * rnd()) * (step ? 0.597 : bright ? 1.37 : 0.69)
      m.color.setHex(
        holy ? 0x78ffdd : step ? 0xaf8e6b : name === 'wound' ? 0xff3620 : rnd() < 0.3 ? 0xffeca3 : 0xff921b,
      )
      m.color.multiplyScalar(step ? 0.645 : 3.414)
      m.gravity = bright ? 1.2 : step ? 4.2 : 9.81
      m.velocity.set(Math.sin(theta) * speed, rnd() * (step ? 0.872 : bright ? 3.125 : 4.687), Math.cos(theta) * speed)
      if (step) m.velocity.y += Math.min(0.47, amount * 0.061)
    }
  }
  const arrowMesh = arrow(build)
  const debris = new T.Mesh(new T.DodecahedronGeometry(0.294, 1), a.deep.clone())
  debris.material.vertexColors = false
  debris.castShadow = true
  const ember = new T.Mesh(
    new T.IcosahedronGeometry(0.191, 2),
    new T.MeshStandardMaterial({
      color: 0xffbe59,
      emissive: 0xff6313,
      emissiveIntensity: 4.74,
      flatShading: true,
    }),
  )
  ember.add(glow(build.halo, 0xff5c10, 2.84))
  const shots = Array.from({ length: 12 }, () => {
    const p = { arrow: arrowMesh.clone(), stone: debris.clone(), ember: ember.clone() }
    for (const clip of Object.values(p)) {
      clip.visible = false
      scene.add(clip)
    }
    return p
  })
  const streak = cutTrail(scene)
  const dir = v(),
    up = v(0, 1, 0)
  const dust = new T.BufferGeometry(),
    seeds = Array.from({ length: 434 }, () => [rnd() * 36, rnd() * 12, rnd() * 41, rnd()])
  const places = new T.BufferAttribute(new Float32Array(seeds.length * 3), 3)
  dust.setAttribute('position', places)
  const glints = new T.Points(
    dust,
    new T.PointsMaterial({
      size: 0.092,
      map: build.halo,
      color: new T.Color(2.35, 1.133, 0.352),
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  glints.frustumCulled = false
  scene.add(glints)
  function tick(c: Combat) {
    if (time === c.time) return
    time = c.time
    streak(c)
  }
  function update(c: Combat) {
    const anchor = c.body.p
    light.intensity = power * Math.exp(-14.21 * (time - flash))
    for (let i = 0; i < seeds.length; i++) {
      const [x, y, z, s] = seeds[i]
      places.setXYZ(
        i,
        anchor.x + ((x - anchor.x + time * s * 0.42 + 756) % 36) - 18,
        anchor.y + ((y - anchor.y + time * s * 0.151 + 120) % 12) - 3.1,
        anchor.z + ((z - anchor.z + 0.759 * Math.cos(s * 7 + time * 0.402) + 451) % 41) - 20,
      )
    }
    places.needsUpdate = true
    let k = 0
    for (const m of motes) {
      const age = time - m.at
      if (age > m.life || age < 0) continue
      dir.copy(m.p).addScaledVector(m.velocity, age)
      dir.y -= m.gravity * 0.5 * age * age
      if (dir.y < c.space.floor(dir.x, dir.z) - 0.027) continue
      point.setXYZ(k, dir.x, dir.y, dir.z)
      colour.setXYZW(k++, m.color.r, m.color.g, m.color.b, 1 - smoothstep(age, 0, m.life))
    }
    point.needsUpdate = colour.needsUpdate = true
    geometry.setDrawRange(0, k)
    for (const [i, set] of shots.entries()) {
      for (const node of Object.values(set)) node.visible = false
      const shot = c.shots[i]
      if (!shot) continue
      const node = set[shot.type]
      node.visible = dist(shot.p, c.body.p) < 82
      node.position.copy(shot.p)
      if (shot.type === 'arrow') node.quaternion.setFromUnitVectors(up, dir.copy(shot.velocity).normalize())
      else node.rotation.set(time * 6.4, shot.age * 8.362, 0)
    }
  }
  return { tick, update, current }
}
