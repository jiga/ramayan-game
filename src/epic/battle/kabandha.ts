import * as T from 'three'
import type { Game } from '../../game'
import { arc } from '../../bow/arc'
import { glow, paint, random, tau, vec } from '../../bow/art'
import { ash } from '../../bow/effects'
import { Batch, jewel, patch } from '../../bow/shape'
import { Strands, cornea, eyeball, fang } from '../creature'
import { project } from '../../bow/sight'
import { seal } from './armour'
import { grove } from './land'
import type { Range } from './range'
import { warriors } from './warrior'

const { smoothstep } = T.MathUtils

// A single continuous torso carries the shoulders, the orbital rim and the jaws.
function torso(range: Range) {
  const work = new Batch(),
    hair = new Strands()
  const rng = random(448)
  const leather = paint(384, 384, (c) => {
    const image = c.createImageData(384, 384)
    for (let i = 0; i < image.data.length; i += 4) {
      const x = (i / 4) % 384,
        y = Math.floor(i / 1536)
      const v =
        206 +
        12 * Math.sin((tau * (x + 2 * y)) / 48 + Math.cos((y * tau) / 96) * 1.5) +
        15 * Math.sin((tau * y) / 128 + 0.51 * Math.sin((x * tau) / 32)) +
        42 * rng()
      image.data[i] = v
      image.data[i + 1] = v
      image.data[i + 2] = v
      image.data[i + 3] = 255
    }
    c.putImageData(image, 0, 0)
  })
  leather.wrapS = leather.wrapT = T.RepeatWrapping
  const skin = new T.MeshStandardMaterial({
    map: leather,
    vertexColors: true,
    bumpMap: leather,
    bumpScale: 0.019,
    roughness: 0.61,
    side: T.DoubleSide,
  })
  const ink = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.59, side: T.DoubleSide })
  const wet = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, side: T.DoubleSide })
  const ridge = (k: number, w: number) => Math.exp(-((k / w) ** 2))
  const envelope = (u: number, v: number) => {
    const a = tau * u,
      b = (v - 0.5) * Math.PI
    const y = 2.23 * Math.sin(b)
    const shoulder = ridge(y - 0.94, 0.67)
    const r = Math.cos(b) * (1.13 + 0.24 * shoulder + 0.063 * Math.sin(4 * b) + 0.013 * Math.cos(7 * a + 2 * v))
    const x = 1.66 * r * Math.sin(a) * (1 + 0.19 * shoulder * Math.sin(a) ** 2)
    const flank = Math.abs(x)
    const orbit = (y - 1.05 + 0.052 * Math.cos(x * 3.6)) ** 2 + (0.54 * x) ** 2
    let z = 1.12 * r * Math.cos(a)
    if (z > 0) {
      const sinew =
        0.13 * ridge(flank - 0.51, 0.34) * ridge(y - 1.53, 0.29) +
        0.106 * ridge(flank - 1.23, 0.31) * ridge(y - 0.61, 0.45)
      const folds =
        0.029 * Math.sin(34 * y + 6 * flank + Math.sin(8 * x)) * ridge(y - 0.59, 0.23) +
        0.031 * Math.cos(23 * flank + 7 * y + 1.2 * Math.cos(4 * y)) * ridge(flank - 1.21, 0.32)
      const socket = 0.423 * ridge(orbit, 0.225)
      const mouth = Math.hypot(x / 1.127, (y + 0.437) / 0.779)
      const jowl = 0.112 * ridge(mouth - 1.17, 0.213) - 0.66 * ridge(mouth, 0.821)
      z += smoothstep(z, 0.01, 0.576) * (sinew + folds - socket + jowl)
    }
    return vec(x, y, z)
  }
  const trunk = work.add(skin, patch(154, 102, envelope), 0x4d5573, 3, 1.8)
  const { position, color } = trunk.attributes
  const c = new T.Color(),
    flesh = new T.Color(0x683239)
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i)
    const mouth = Math.hypot(x / 1.14, (y + 0.427) / 0.797)
    const rim = ridge(mouth - 0.97, 0.252) * smoothstep(z, 0.07, 0.62)
    c.setHex(0x4c526c)
      .lerp(flesh, 0.6 * rim)
      .multiplyScalar(0.61 + 0.36 * ridge(x, 1.41) + 0.048 * Math.sin(21 * x + 17 * y))
    color.setXYZ(i, c.r, c.g, c.b)
  }
  const headHair = [0x211a24, 0x39232b, 0x1a1721, 0x462e2a, 0x69504a]
  for (let i = 0; i < 6180; i++) {
    const start = envelope(rng(), 0.067 + 0.915 * rng())
    const x = Math.abs(start.x),
      y = start.y
    if (start.z > 0.05 && x < 1.192 + 0.129 * rng() && y < 1.54 && y > -1.273) continue
    const normal = vec(start.x * 0.42, y * 0.31, start.z).normalize()
    const length = 0.178 + 0.319 * rng() + (y > 1.47 ? 0.224 : 0)
    const dir = vec(normal.x, 0.1 * normal.y, normal.z)
    const bend = start.clone().addScaledVector(normal, 0.072 + 0.112 * rng())
    const end = start.clone().addScaledVector(dir, 0.07 + length * 0.32)
    bend.y += length * (y > 1.42 ? 0.52 : 0.037)
    end.y += length * ((y > 1.66 ? 0.08 : -0.68) + 0.14 * (rng() - 0.5))
    end.x += length * (rng() - 0.47) * 0.69
    end.z += length * (rng() - 0.48) * 0.56
    const across = vec(normal.z, 0.13 * (rng() - 0.5), -normal.x).setLength(0.004 + 0.017 * rng())
    const tone = headHair[Math.floor(4.15 * rng())]
    hair.add(start.clone().addScaledVector(normal, -0.039), bend, end, across, tone)
  }
  // Longer guard hairs break up the contour where the brow meets the chest.
  for (const sign of [-1, 1])
    for (let j = 0; j < 540; j++) {
      const x = rng() ** 0.79,
        y = 1.435 + 0.357 * rng() - 0.123 * x
      const root = vec(sign * x, y, 0.866 + 0.129 * rng() - 0.144 * x * x)
      const length = 0.13 + 0.361 * rng()
      const bend = vec(sign * (x + 0.14), y + 0.27, 1.152 - 0.187 * x * x)
      const end = vec(sign * (x + length), y + 0.196 - 0.228 * x + 0.25 * rng(), 1.001 - 0.247 * x * x)
      hair.add(root, bend, end, vec(0.007, 0.004 + 0.005 * rng(), 0.002), headHair[Math.floor(4.115 * rng())], 4)
    }
  hair.build(work, ink)
  const model = work.build('Kabandha')
  model.position.set(0, 0.37, -8.86)
  range.scene.add(model)

  // The eyelids follow the globe through a blink. The pupil follows the active brother.
  const eyeMat = cornea(false)
  const eye = new T.Mesh(eyeball(0.779, 0.483, 0.48, 0.72), eyeMat)
  eye.position.set(0, 1.05, 1.052)
  model.add(eye)
  const lids = [-1, 1].map((sign) => {
    const surface = (closed: boolean) =>
      patch(52, 15, (u, t) => {
        const k = 2 * u - 1
        const x = k * (0.783 + 0.143 * t)
        const opening = (closed ? 0 : sign > 0 ? 0.279 : 0.232) * (1 - k * k)
        const y = 0.071 * k * k - 0.031 + 0.017 * k + sign * (opening * (1 - t) + 0.687 * Math.sqrt(1 - k * k) * t)
        const globe = 1 - (x / 0.779) ** 2 - (y / 0.483) ** 2
        const z = 1.053 + 0.48 * Math.sqrt(Math.max(0, globe)) + 0.034 + 0.041 * Math.cos(12 * t) * ridge(t, 0.48)
        const outer = 1.194 - 0.22 * k * k + 0.085 * Math.sin(4 * x) ** 2
        const rim = Math.max(z, outer) + 0.061 * ridge(t - 0.58, 0.22) + 0.037 * ridge(t - 0.239, 0.064)
        const blend = smoothstep(-globe, 0.071, 0.78)
        return vec(x, 1.05 + y, rim - 0.752 * blend)
      })
    const g = surface(false),
      closed = surface(true)
    g.morphAttributes.position = [closed.attributes.position]
    g.morphAttributes.normal = [closed.attributes.normal]
    const colour = new T.BufferAttribute(new Float32Array(3 * g.attributes.uv.count), 3),
      upperSkin = new T.Color(0x4c536e)
    for (let i = 0; i < colour.count; i++) {
      const t = g.attributes.uv.getY(i)
      c.setHex(0x8e4643).lerp(upperSkin, smoothstep(t, 0.021, 0.38))
      c.multiplyScalar(0.59 + 0.41 * smoothstep(t, 0.047, 0.27) - 0.33 * ridge(t - 0.37, 0.075))
      colour.setXYZ(i, c.r, c.g, c.b)
    }
    g.setAttribute('color', colour)
    const lid = new T.Mesh(g, skin)
    lid.castShadow = lid.receiveShadow = true
    model.add(lid)
    return lid
  })
  const glare = glow(range.halo, 0xff7118, 1.29)
  glare.position.set(0, 1.053, 1.578)
  model.add(glare)

  // A single gum line anchors the teeth, lip and inner palate.
  const lip = (a: number) => {
    const x = Math.cos(a),
      y = Math.sin(a)
    return vec(
      1.017 * x * (1 + 0.069 * y),
      y * (0.665 + 0.141 * x * x) - 0.104 * x * x - 0.053 * ridge(x, 0.23) + 0.022 * Math.sin(a * 5) - 0.021 * x,
      1.509 - 0.351 * x * x + 0.021 * Math.cos(a * 3),
    )
  }
  const rings = [
    [0.001, 1.13, 0x030305],
    [0.49, 1.194, 0x100710],
    [0.668, 1.325, 0x57151d],
    [0.776, 1.371, 0x6a2424],
    [0.919, 1.463, 0x55181b],
    [1, 1.527, 0x964c43],
    [1.093, 1.544, 0x90453e],
    [1.16, 1.59, 0x673539],
    [1.258, 1.419, 0x392334],
    [1.375, 1.213, 0x4b4051],
    [1.62, 0.629, 0x444962],
  ]
  const rim = work.add(
    ink,
    patch(113, rings.length - 1, (u, t) => {
      const a = tau * u
      const [radius, depth] = rings[Math.round(t * (rings.length - 1))]
      const point = lip(a)
      point.x *= radius
      point.y *= radius
      point.z =
        depth +
        (point.z - 1.509) * Math.min(1, radius ** 2) +
        (0.017 * Math.sin(27 * a + t) + 0.009 * Math.cos(9 * a)) * t
      return point
    }),
  )
  for (let i = 0; i < rim.attributes.uv.count; i++) {
    const t = rim.attributes.uv.getY(i)
    const a = rim.attributes.uv.getX(i) * tau
    c.setHex(rings[Math.round(t * (rings.length - 1))][2]).multiplyScalar(
      0.88 + 0.125 * Math.cos(27 * a) + 0.06 * Math.sin(13 * a),
    )
    rim.attributes.color.setXYZ(i, c.r, c.g, c.b)
  }
  for (const row of [-1, 1]) {
    for (let i = -6; i <= 6; i++) {
      const a = row * Math.PI * 0.5 + i * 0.21 + (rng() - 0.5) * 0.049
      const base = lip(a)
      const tusk = Math.abs(i) === (row > 0 ? 4 : 5)
      const width = tusk ? 0.136 : 0.104 - 0.032 * rng()
      const length = tusk ? 0.507 + 0.054 * rng() : 0.191 + 0.165 * rng()
      base.y += 0.081 * row
      base.z -= 0.049
      const tip = vec(
        base.x * (1 - (tusk ? 0.248 : 0.103)) + 0.058 * (rng() - 0.5),
        base.y - row * length,
        base.z + 0.096 - 0.087 * rng(),
      )
      fang(work, wet, base, tip, width, tusk ? 0.169 : 0.11)
      work.add(wet, jewel(base.clone().add(vec(0, -0.071 * row, 0.032)), width * 1.33, 0.112, 0.103), 0x82403a)
    }
  }
  const jaw = work.build('Lower face')
  jaw.position.y = -0.427
  model.add(jaw)
  const tongue = work.add(
    wet,
    patch(35, 34, (u, t) => {
      const a = tau * u
      const width = (0.422 - 0.173 * t) * Math.sqrt(Math.max(0.0001, 1 - t ** 7))
      const x = width * Math.sin(a)
      const h = (0.103 + 0.05 * Math.sin(t * Math.PI)) * (1 - t ** 7)
      const y = -0.279 + 0.089 * Math.sin(t * Math.PI) + h * Math.cos(a) - 0.039 * ridge(x, 0.036) - 0.197 * t ** 3
      return vec(x, y, t * 0.787)
    }),
    0x9b3746,
  )
  for (let i = 0; i < tongue.attributes.color.count; i++) {
    const t = tongue.attributes.uv.getY(i)
    c.setHex(0x962f43).multiplyScalar(0.35 + 0.64 * t + 0.12 * Math.sin(63 * t))
    tongue.attributes.color.setXYZ(i, c.r, c.g, c.b)
  }
  const tip = work.build('Tongue')
  tip.position.set(0, -0.038, 1.15)
  jaw.add(tip)
  return {
    model,
    skin,
    express(t: number, dt: number, side: number) {
      const shut = ridge(((t + 0.48) % 3.93) - 0.75, 0.067)
      for (const lid of lids) lid.morphTargetInfluences![0] = shut
      glare.material.opacity = (1 - shut) * 0.164
      eyeMat.map!.offset.x = T.MathUtils.damp(eyeMat.map!.offset.x, -side * 0.137 + 0.016 * Math.sin(4.1 * t), 9, dt)
      eyeMat.map!.offset.y = 0.056 + 0.014 * Math.sin(t * 2.6)
      jaw.scale.y = 0.889 + 0.121 * Math.sin(t * 2.57) + 0.035 * Math.cos(t * 4.83)
      tip.rotation.y = 0.156 * Math.sin(t * 2.2)
      tip.scale.z = 0.83 + 0.187 * Math.sin(t * 3.1)
    },
  }
}

// Rebuild the bent arm from the shoulder to the hand as the captive moves.
function arm(range: Range, side: number, hide: T.MeshStandardMaterial) {
  const { scene } = range
  const sides = 24,
    rows = 38
  const geometry = patch(sides, rows, () => vec())
  const pos = geometry.getAttribute('position')
  const skin = hide.clone()
  skin.vertexColors = false
  skin.side = T.DoubleSide
  skin.color.setHex(0x4a506a)
  const limb = new T.Mesh(geometry, skin)
  limb.castShadow = limb.receiveShadow = true
  limb.frustumCulled = false
  // Keep the five scanned digits. Open the hand around the captive's rib cage.
  const original = range.archer.getObjectByName('grip') as T.Mesh
  const digits = original.geometry.clone()
  const { position, normal, color, _nail } = digits.attributes
  const size = 6.02
  const centre = vec(),
    n = vec(),
    tangent = vec()
  for (let i = 0; i < position.count; i++) {
    centre.fromBufferAttribute(position, i)
    const radius = Math.hypot(centre.x, centre.z)
    const widen = 1 + 0.109 / (size * Math.max(0.001, radius))
    position.setXYZ(i, centre.x * widen * size, centre.y * size, centre.z * widen * size)
    tangent.set(-centre.z, 0, centre.x).normalize()
    n.fromBufferAttribute(normal, i)
    n.addScaledVector(tangent, n.dot(tangent) * (1 / widen - 1)).normalize()
    normal.setXYZ(i, n.x, n.y, n.z)
    const shade = 0.94 - 0.61 * _nail.getX(i)
    color.setXYZ(i, shade, shade, shade)
  }
  const cuticle = skin.clone()
  cuticle.vertexColors = true
  const grip = new T.Mesh(digits, cuticle)
  grip.name = 'Grasp'
  grip.scale.x = side
  grip.castShadow = grip.receiveShadow = true
  const wrist = vec(-0.044, -0.008, 0.099)
  const widen = size + 0.109 / Math.hypot(wrist.x, wrist.z)
  wrist.multiply(vec(widen, size, widen))
  const end = vec()
  scene.add(limb, grip)
  const p = vec(),
    q = vec(),
    r = vec(),
    axis = vec(),
    a = vec(),
    b = vec(),
    forward = vec(0, 0, 1)
  return (from: T.Vector3, to: T.Vector3, retreat: number) => {
    grip.position.copy(to)
    grip.position.x += side * retreat * 1.7
    grip.position.y -= retreat * 2.81
    grip.visible = limb.visible = retreat < 1
    if (!grip.visible) return
    const elbow = q.set(side * 5.27, 0.34 + 0.57 * Math.cos(range.wall * 2.41), -7.92)
    grip.rotation.y =
      Math.atan2(elbow.x - grip.position.x, elbow.z - grip.position.z) - Math.atan2(wrist.x * side, wrist.z)
    end.copy(wrist).multiply(grip.scale).applyQuaternion(grip.quaternion).add(grip.position)
    for (let j = 0; j <= rows; j++) {
      const v = j / rows
      p.lerpVectors(from, elbow, v)
      p.z -= 0.49 * (1 - v)
      p.x -= side * 0.37 * (1 - v)
      r.lerpVectors(elbow, end, v)
      axis.subVectors(r, p).normalize()
      p.lerp(r, v)
      a.crossVectors(axis, forward).normalize()
      b.crossVectors(axis, a)
      const belly = Math.sin(2 * Math.PI * v) ** 2
      const radius = 0.179 + 0.343 * (1 - v) ** 2 + 0.174 * belly + 0.058 * Math.exp(-(((v - 0.48) / 0.063) ** 2))
      for (let i = 0; i <= sides; i++) {
        const angle = (i * tau) / sides
        const tendon =
          1 +
          0.038 * Math.cos(angle * 5 + 3 * v) +
          0.023 * Math.cos(3 * angle - 9 * v) +
          0.082 * belly * Math.sin(angle * 2 + v * 5)
        r.copy(p)
          .addScaledVector(a, radius * tendon * Math.sin(angle))
          .addScaledVector(b, radius * tendon * 1.105 * Math.cos(angle))
        pos.setXYZ(j * (sides + 1) + i, r.x, r.y, r.z)
      }
    }
    pos.needsUpdate = true
    geometry.computeVertexNormals()
  }
}

export async function kabandha(range: Range, disposeActor: () => void): Promise<Game> {
  await grove(range)
  const { scene, host } = range
  const camera = new T.PerspectiveCamera(48, 1, 0.064, 300)
  camera.position.set(0, 0.36, 2.23)
  camera.lookAt(0, 0.22, -8.45)
  const { model: monster, skin, express } = torso(range)
  const dust = ash(scene),
    stroke = arc(scene)
  let started = false,
    chosen = 0,
    held: 'pointer' | 'keyboard' | undefined
  const contacts: number[] = []
  const fighters = (['Rama', 'Lakshmana'] as const).map((name, i) => {
    const side = i ? 1 : -1
    const fighter = warriors(range, name)(0, -6, 1.12)
    const sword = fighter.root.getObjectByName('sword')!
    const shoulder = seal(range, 0.304, 0xffb314)
    shoulder.position.set(1.452 * side, 0.82, 0.874)
    monster.add(shoulder)
    const point = vec(),
      hilt = vec()
    const limb = arm(range, side, skin)
    const grip = vec()
    return { name, side, fighter, sword, shoulder, point, hilt, limb, grip, pull: 0, cut: Infinity }
  })

  function raise(source: typeof held) {
    if (held || range.result || Number.isFinite(fighters[chosen].cut)) return
    started = true
    held = source
    host.sound('draw')
  }
  function lower(source: typeof held) {
    if (held !== source || range.result) return
    const hero = fighters[chosen]
    held = undefined
    if (hero.pull < 0.93) {
      host.flash('Wait for the gold mark')
      return
    }
    hero.cut = range.wall
    host.sound('whoosh')
    chosen = 1 - chosen
  }
  function update(dt: number) {
    range.wall += dt
    if (started && !range.result) range.time += dt
    const fall = range.result?.won ? smoothstep(range.wall - range.result.at, -1.36, -0.36) : 0
    monster.position.y = 0.37 + 0.046 * Math.sin(range.wall * 2.57) - 1.45 * fall
    monster.rotation.x = 0.54 * fall
    express(range.wall, dt, fighters[chosen].side)
    fighters.forEach((h, i) => {
      const { fighter, side, point, hilt, sword } = h
      const age = range.wall - h.cut
      const pulling = chosen === i && held
      h.pull = T.MathUtils.clamp(h.pull + dt * (pulling ? 1.056 : age < 0 ? -1.61 : 0), 0, 1)
      const f = smoothstep(h.pull, 0, 1)
      const back = smoothstep(age, 0.21, 0.91)
      h.shoulder.getWorldPosition(point)
      h.shoulder.visible = h.pull >= 0.93 && age < 0.19
      fighter.root.position.set(
        side * (2.97 - 0.94 * f + 1.57 * back),
        -1.13 + f * 1.06 - 1.64 * back,
        -5.51 - 2.1 * f + back,
      )
      fighter.root.rotation.y = -side * 1.67
      fighter.pose(range.wall, 0, 0.245 + f * 0.41)
      h.grip.copy(fighter.root.position).add(vec(0, 0.97, 0))
      h.limb(point, h.grip, back)
      sword.getWorldPosition(hilt)
      if (age < 0) sword.rotation.set(0.98 + f * 0.29, 0, 0.21)
      else {
        const direction = point.clone().sub(hilt)
        const rotation = sword.parent!.getWorldQuaternion(new T.Quaternion()).invert()
        sword.quaternion.setFromUnitVectors(vec(0, 1), direction.normalize().applyQuaternion(rotation))
        sword.rotateZ(side * (0.99 - 2.3 * smoothstep(age, 0, 0.39)))
      }
      if (age >= 0.19 && age - dt < 0.19) {
        const blade = new T.Line3(hilt, sword.localToWorld(vec(0.093, 0.93, 0)))
        const touch = blade.closestPointToPoint(point, true, vec())
        const distance = touch.distanceTo(point)
        if (distance > 0.304) {
          h.cut = Infinity
          h.pull = 0
          chosen = i
          host.flash('Move closer')
          return
        }
        contacts.push(distance)
        stroke.fire(hilt, touch, 441 + i)
        host.sound('hit')
        if (contacts.length === 2)
          range.end(true, 'The brothers are free', 'Kabandha can tell them how to find Sugriva.', 1.43)
      }
    })
    if (range.time > 12.5)
      range.end(false, 'Kabandha pulls them in', 'Hold each side until its gold mark appears, then release.')
    dust(range.wall)
    stroke.update(dt)
    range.advance(0)
    if (range.result && range.wall >= range.result.at) {
      host.finish(range.result.won, range.result.title, range.result.description)
    }
    const name = fighters[chosen].name
    host.hud({
      goal: 'Free the brothers  ' + contacts.length + ' / 2',
      progress: Math.max(0, 1 - range.time / 12.5),
      hint: range.result
        ? ''
        : held
          ? fighters[chosen].pull >= 0.93
            ? 'Release the sword.'
            : 'Hold until the gold mark appears.'
          : 'Hold ' + name + ' or Space. Release at the gold mark.',
    })
  }
  return {
    scene,
    camera,
    playing: () => started,
    update,
    resize(width, height) {
      camera.aspect = width / height
      camera.fov = T.MathUtils.radToDeg(2 * Math.atan(Math.max(0.31, 0.48 / camera.aspect)))
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      update(0)
    },
    pointer(phase, x) {
      if (phase === 'cancel') held = undefined
      if (phase === 'down' && !held) {
        chosen = Number(x > 0.5)
        if (Number.isFinite(fighters[chosen].cut)) chosen = 1 - chosen
        raise('pointer')
      }
      if (phase === 'up') lower('pointer')
    },
    key(code, down) {
      if (code === 'Space') {
        if (down) raise('keyboard')
        else lower('keyboard')
      }
      if (down && !held && (code === 'ArrowRight' || code === 'ArrowLeft')) chosen = Number(code === 'ArrowRight')
    },
    state: () => ({
      battle: 'kabandha',
      phase: 'swords',
      started,
      held: !!held,
      time: range.time,
      score: contacts.length,
      contacts,
      charge: fighters[chosen].pull,
      selected: fighters[chosen].name,
      ready: !range.result,
      result: range.result,
      coordinates: 'x and y from top left, 0 to 1. Hold one side until the gold mark appears.',
      targets: fighters
        .filter((h) => !Number.isFinite(h.cut))
        .map((h) => ({
          label: h.name,
          ...project(h.grip, camera),
          gold: h.shoulder.visible,
          reach: h.point.distanceTo(h.hilt),
        })),
    }),
    dispose() {
      disposeActor()
      range.field.dispose()
    },
  }
}
