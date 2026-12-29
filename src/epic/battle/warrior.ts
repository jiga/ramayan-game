import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { tau, vec } from '../../bow/art'
import { deckHeight } from '../../bow/physics'
import { Batch, jewel, patch, rod, turn } from '../../bow/shape'
import { figures, portraitFor, neckline, type Other } from './portraits'
import { champion, battlePose, isChampion, type Champion } from './cast'
import { expression, frameBody } from '../../rpg/foes/sculpt'
import { bodySkin } from '../../rpg/foes/fighterFace'
import { weaveCloth } from '../../rpg/foes/robes'

import { equip } from './armour'
import type { Range } from './range'

type Kind = Champion | Other
const gold = 0xeaae46,
  bronze = 0xa25423,
  pearl = 0xffedb7
const { smoothstep } = T.MathUtils

// Sample the torso in chest coordinates. The cloth bridges small hollows between adjacent samples.
function chestSurface(body: T.SkinnedMesh) {
  const bone = body.skeleton.bones.findIndex((b) => b.name === 'Chest')
  const intoChest = body.skeleton.boneInverses[bone]
  const a = body.geometry.attributes
  const samples: T.Vector3[] = []
  for (const i of new Set(body.geometry.index!.array)) {
    const p = vec().fromBufferAttribute(a.position, i).applyMatrix4(intoChest)
    if (Math.abs(p.x) < 0.221 && Math.abs(p.z) < 0.209 && p.y > 0.016 && p.y < 0.478) samples.push(p)
  }
  return (x: number, y: number, sign: number) => {
    let z = 0.035
    for (const s of samples) {
      const dx = x - s.x,
        dy = y - s.y
      z = Math.max(z, sign * s.z - 19 * (dx * dx + dy * dy))
    }
    return z
  }
}

function costume(range: Range, kind: Other, body: T.SkinnedMesh) {
  const work = new Batch(),
    { s } = range
  const giant = kind === 'Kumbhakarna'
  const hunter = kind === 'Viradha'
  const sage = kind === 'Parashurama'
  const prince = kind === 'Rama' || kind === 'Lakshmana'
  const skin = prince || sage ? chestSurface(body) : null
  const cloth =
    kind === 'Rama'
      ? 0xeb721b
      : kind === 'Lakshmana'
        ? 0xc99558
        : sage
          ? 0xe17122
          : kind === 'Maricha'
            ? 0x952717
            : 0x581d2f
  if (!prince && !sage) {
    const belly = (u: number, v: number) => {
      const a = tau * u,
        d = Math.sin(Math.PI * v)
      const fold = hunter ? 0.007 * Math.sin(9 * a - 3 * v) + 0.004 * Math.cos(17 * a + v) : 0
      return vec(
        (0.178 + (giant ? 0.034 : 0.011) * d + 0.054 * v + fold) * Math.sin(a),
        -0.021 + v * (0.419 + (hunter ? -0.051 + 0.079 * Math.sin(a) + 0.007 * Math.cos(11 * a) : 0)),
        (0.153 + 0.043 * v + (giant ? 0.111 : hunter ? 0.063 : 0.034) * d + fold) * Math.cos(a),
      )
    }
    let tunic = s.leather
    if (hunter) {
      // Viradha's tiger hide wraps around his belly. The stripes narrow toward the spine.
      tunic = s.leather.clone()
      tunic.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <map_fragment>',
          `
          #include <map_fragment>
          float t=vMapUv.y;
          float angle=6.28318*vMapUv.x;
          float grain=texture2D(map,vMapUv*vec2(3.1,1.4)).r;
          float line=angle*26.+3.*sin(7.*t+2.*angle)+sin(18.*t-5.*angle)+.21*sin(53.*t+4.*angle)+grain*1.5;
          float stripe=smoothstep(.29,.68,cos(line)+.38*sin(11.*angle+4.*t)-.24*t);
          vec3 fur=mix(vec3(.494,.19,.041),vec3(.69,.452,.266),smoothstep(.61,.95,t));
          diffuseColor.rgb=mix(fur,vec3(.014,.008,.004),stripe)*(.62+1.12*grain);
        `,
        )
      }
    }
    work.add(giant ? s.relief : tunic, patch(59, 28, belly), giant ? gold : 0xc47342, giant ? 14 : 1)
    for (const y of hunter ? [0.09, 0.967] : [0.091, 0.72, 0.913]) {
      const hem = Array.from({ length: 39 }, (_, i) => belly(i / 38, y).multiply(vec(1.009, 1, 1.009)))
      work.wire(hunter ? s.thread : s.gold, hunter ? 0x51291b : gold, hem, 0.005, 44, 7)
    }
    if (giant || kind === 'Subahu') {
      for (const side of [-1, 1]) {
        for (let k = 0; k < 3; k++) {
          const shell = turn(
            [
              [0, 0.116],
              [0.014, 0.127],
              [0.025, 0.124],
              [0.058, 0.091],
              [0.072, 0.012],
            ],
            23,
          )
          work.add(
            k === 1 ? s.gold : s.relief,
            shell.rotateZ(-side * 0.365).translate(0.232 * side, 0.311 + 0.028 * k, 0.005),
            giant || k === 1 ? gold : bronze,
            6,
          )
        }
      }
    }
  }
  if (prince || sage || kind === 'Maricha' || kind === 'Lavana') {
    const path = new T.CatmullRomCurve3([
      vec(0.114, -0.027, 0.089),
      vec(0.083, 0.063, 0.19),
      vec(-0.018, 0.176, 0.212),
      vec(-0.111, 0.311, 0.178),
      vec(-0.163, 0.416, 0.112),
      vec(-0.164, 0.451, -0.013),
      vec(-0.147, 0.355, -0.143),
      vec(0.03, 0.19, -0.173),
      vec(0.116, -0.028, -0.076),
    ])
    const drape = (u: number, t: number) => {
      const p = path.getPoint(t)
      const v = path.getTangent(t)
      // Transport the cloth over the shoulder. The width vector must not reverse at the crest.
      const n = vec(-1, v.x * (v.y < 0 ? -1 : 1), 0)
      n.addScaledVector(v, -n.dot(v)).normalize()
      const face = vec().crossVectors(n, v).normalize()
      const h = 0.008 * Math.cos(17 * u + 0.91 * Math.sin(t * 7)) + 0.033
      const tucked = smoothstep(Math.min(t, 1 - t), 0.0, 0.12)
      p.addScaledVector(n, (u - 0.5) * (0.063 + 0.084 * tucked)).addScaledVector(face, -h * tucked)
      if (skin) {
        const side = Math.sign(p.z)
        const target = side * (skin(p.x, p.y, side) + h - 0.017)
        p.z = T.MathUtils.lerp(p.z, target, tucked * (1 - smoothstep(p.y, 0.355, 0.441)))
      }
      return p
    }
    const shawl = s.thread.clone()
    weaveCloth(shawl, portraitFor(range, kind).weave, [prince ? 'bark' : sage ? 'cotton' : 'silk', 0xfff3e4], 0.59)
    work.add(shawl, patch(34, 65, drape), cloth)
    for (const edge of [0.032, 0.92])
      work.add(
        prince || sage ? s.thread : s.relief,
        patch(3, 65, (u, v) => drape(edge + 0.045 * u, v).multiplyScalar(1.007)),
        prince || sage ? 0x8a4918 : gold,
        1,
        16,
      )
  }
  if (sage || prince || giant) {
    for (let j = 0; j < (giant ? 1 : 2); j++) {
      const points = Array.from({ length: 34 }, (_, i) => {
        const a = Math.PI * (i / 33 - 0.5),
          d = Math.cos(a)
        const x = 0.126 * Math.sin(a),
          y = 0.474 - (0.129 + 0.063 * j) * d
        return vec(x, y, skin ? skin(x, y, 1) + 0.01 + 0.021 * smoothstep(-x, 0.026, 0.072) : 0.273 * d + 0.016)
      })
      const path = new T.CatmullRomCurve3(points).getSpacedPoints(31 + 7 * j)
      work.wire(s.thread, giant ? gold : 0x391709, path, 0.004, 39, 5)
      for (const p of path)
        work.add(giant ? s.gold : s.thread, jewel(p, 0.009, 0.011, 0.01, 6), giant ? pearl : 0x632211)
    }
  }
  if (prince) {
    const bow = (t: number) => vec(0.346 * t + 0.061 * (1 - t * t), 0.305 + 0.591 * t, -0.322 + 0.104 * t * t)
    work.wire(
      s.wood,
      0x854522,
      Array.from({ length: 24 }, (_, i) => bow(i / 11.5 - 1)),
      0.017,
      35,
      9,
    )
    work.add(s.thread, rod(bow(-1), bow(1), 0.0019, 0.0019), 0xc9aa72)
    for (const h of [-0.988, -0.542, -0.162, 0.162, 0.542, 0.988])
      work.add(s.gold, jewel(bow(h), 0.019, 0.028, 0.019, 7), gold)
    const quiver = (t: number) => vec(0.119 - 0.306 * t, 0.025 + 0.482 * t, -0.171 - 0.049 * t)
    work.add(s.leather, rod(quiver(0), quiver(1), 0.05, 0.068, 23), 0x732c19)
    for (const t of [0, 0.882, 0.972, 1])
      work.add(s.gold, rod(quiver(t - 0.01), quiver(t + 0.01), 0.055 + 0.016 * t, 0.055 + 0.016 * t, 21), gold)
    for (let i = 0; i < 5; i++) {
      const n = 1.293 + 0.047 * Math.cos(i * 1.58)
      const arrow = (t: number) =>
        quiver(t).add(vec(0.044 * Math.sin((i * tau) / 5), 0, 0.036 * Math.cos((i * tau) / 5)))
      work.add(s.wood, rod(arrow(0.971), arrow(n), 0.005, 0.005, 7), 0xae6841)
      work.add(s.thread, rod(arrow(n - 0.117), arrow(n - 0.009), 0.006, 0.013, 6), i % 2 ? pearl : 0xb65321)
    }
  }
  return work.build(kind + ' · dress')
}

// The old sash had a tail opening. Wrap the lower folds continuously from the ribs to the hips.
function girdle(range: Range, kind: Other, atlas: T.Texture) {
  const b = new Batch(),
    { s } = range
  const cloth = s.thread.clone()
  const prince = kind === 'Rama' || kind === 'Lakshmana' || kind === 'Parashurama'
  weaveCloth(cloth, atlas, [prince ? 'cotton' : 'silk', 0xfff4dd], 2.3)
  const waist = (u: number, v: number) => {
    const a = u * tau,
      f = 0.005 * Math.sin(18 * v + 2.3 * Math.sin(a)) + 0.004 * Math.cos(7 * a - 3.8 * v)
    const span = smoothstep(v, 0.18, 1)
    return vec(
      (0.237 - 0.082 * span + f) * Math.sin(a),
      0.031 + v * 0.153 + 0.006 * Math.cos(2 * a + v) + 0.004 * Math.sin(3 * a - 2 * v),
      (0.179 - 0.084 * span + f) * Math.cos(a) + 0.018,
    )
  }
  b.add(cloth, patch(59, 24, waist), figures[kind][1])
  const band = (u: number, v: number) => {
    const a = tau * u,
      r = 0.241 - 0.022 * v
    return vec(r * Math.sin(a), 0.082 + 0.065 * v + 0.008 * Math.cos(2 * a), r * 0.778 * Math.cos(a) + 0.016)
  }
  b.add(s.relief, patch(59, 7, band), prince ? bronze : gold, 8, 1)
  for (const h of [0, 0.932, 1]) {
    const ring = Array.from({ length: 48 }, (_, j) => band(j / 47, h))
    b.wire(s.gold, gold, ring, 0.0037, 61, 6)
  }
  const seal = band(0, 0.48)
  for (let i = 0; i < 10; i++) {
    const a = (i * tau) / 10
    b.add(
      s.gold,
      jewel(vec(0, 0.035), 0.01, 0.021, 0.009, 6)
        .rotateZ(a)
        .translate(...seal.toArray()),
      gold,
    )
  }
  b.add(s.gold, jewel(seal, 0.037, 0.037, 0.019, 12), gold)
  b.add(s.gem, jewel(seal.add(vec(0, 0, 0.017)), 0.021, 0.021, 0.011, 12), kind === 'Lakshmana' ? 0x265341 : 0x721322)
  return b.build('Waist wrap')
}

// The local vanara rig starts from a human base. Keep the limbs and cloth for the warriors.
function dress(range: Range, kind: Other) {
  const model = clone(range.s.vanara)
  const [colour, cloth] = figures[kind]
  const { root, weave, pores } = portraitFor(range, kind)
  let body!: T.SkinnedMesh
  model.updateMatrixWorld(true)
  model.traverse((node) => {
    if (!(node instanceof T.SkinnedMesh)) return
    node.castShadow = node.receiveShadow = true
    node.frustumCulled = false
    const part = node.material.name
    if (part === 'mane' || part === 'face' || part === 'iris') {
      node.visible = false
      return
    }
    const geometry = node.geometry.clone()
    const bones = geometry.getAttribute('skinIndex')

    const at = vec()
    const point = geometry.attributes.position
    const permitted = node.skeleton.bones.map((b) => !b.name.startsWith('Tail') && b.name !== 'Head')
    const fore = node.skeleton.bones.map((b) => b.name.startsWith('Elbow'))
    const show = new Uint8Array(point.count)
    // Trim the old hand at the wrist. Keep every arm vertex above the cuff.
    for (let i = 0; i < show.length; i++) {
      const bone = bones.getX(i)
      if (!permitted[bone]) continue
      if (part === 'gold' && /^(Hips|Chest|Arm|Elbow)/.test(node.skeleton.bones[bone].name)) continue
      if (part === 'silk') {
        node.getVertexPosition(i, at).applyMatrix4(node.matrixWorld)
        if (at.y > 0.965 || node.skeleton.bones[bone].name.startsWith('Sash')) continue
      }
      if (fore[bone]) {
        node.getVertexPosition(i, at).applyMatrix4(node.matrixWorld)
        if (at.y < 0.88) continue
      }
      show[i] = 1
    }
    const idx = geometry.index!,
      visible: number[] = []
    for (let i = 0; i < idx.count; i += 3) {
      const a = idx.getX(i),
        b = idx.getX(i + 1),
        c = idx.getX(i + 2)
      if (show[a] && show[b] && show[c]) visible.push(a, b, c)
    }
    geometry.setIndex(visible)
    node.geometry = geometry
    node.material = node.material.clone()
    if (part === 'fur') {
      body = node
      const decode = frameBody(node, kind === 'Kumbhakarna' || kind === 'Viradha')
      bodySkin(node.material, decode, pores)
    } else if (part === 'silk') {
      const uv = new T.Float32BufferAttribute(new Float32Array(point.count * 2), 2)
      for (let i = 0; i < point.count; i++) {
        node.getVertexPosition(i, at).applyMatrix4(node.matrixWorld)
        uv.setXY(i, at.x * 1.95 + at.z * 0.61, 1.2 - 0.99 * at.y)
      }
      geometry.setAttribute('uv', uv)
      weaveCloth(
        node.material,
        weave,
        [kind === 'Rama' || kind === 'Lakshmana' || kind === 'Parashurama' ? 'cotton' : 'silk', 0xfff4e3],
        1.42,
      )
    }
    if (part === 'fur' || part === 'silk') {
      const p = geometry.getAttribute('color')
      const tone = new T.Color(part === 'fur' ? colour : cloth)
      for (let i = 0; i < p.count; i++) {
        const shade = T.MathUtils.clamp(p.getX(i) * (part === 'fur' ? 3.9 : 1.3), 0.67, 1.15)
        p.setXYZ(i, shade * tone.r, shade * tone.g, shade * tone.b)
      }
    }
  })
  const chest = model.getObjectByName('Chest')!
  chest.add(costume(range, kind, body))
  model.getObjectByName('Hips')!.add(girdle(range, kind, weave))
  model.getObjectByName('Head')!.add(root)
  neckline(model, colour, pores)
  equip(range, model, body, kind, colour, pores)
  return model
}

// A fixed step length sets the foot speed. Each planted sole moves backwards by the travel of the hips.
function leg(joints: Record<string, T.Bone>, side: number, modern: boolean) {
  const label = side > 0 ? 'L' : 'R'
  const hip = joints[(modern ? 'Hip' : 'KneeBase') + label],
    knee = joints['Knee' + label],
    foot = joints['Foot' + label]
  const a = knee.position.length(),
    b = foot.position.length()
  const thigh = knee.position.clone().normalize(),
    shin = foot.position.clone().normalize()
  const axis = vec(),
    pole = vec(),
    turn = new T.Quaternion()
  return (cycle: number, walk: number, height: number) => {
    const phase = (cycle + (side > 0 ? 0.5 : 0)) % 1
    const lift = Math.max(0, Math.sin((phase - 0.5) * tau))
    const step = phase < 0.5 ? 0.25 - phase : 0.5 * smoothstep(phase, 0.5, 1) - 0.25
    const sign = modern ? -1 : 1
    axis.set(
      sign * side * (modern ? 0.191 : 0.206),
      (modern ? 0.073 : 0.093) + lift * walk * 0.143 - height,
      sign * ((step - 0.043) * walk + side * 0.081 * (1 - walk)),
    )
    axis.sub(hip.position)
    const length = T.MathUtils.clamp(axis.length(), 0.075, a + b - 0.001)
    axis.normalize()
    pole.set(sign * side * 0.201, 0, sign)
    pole.addScaledVector(axis, -pole.dot(axis)).normalize()
    const along = (a * a - b * b + length * length) / (2 * length)
    pole.multiplyScalar(Math.sqrt(Math.max(0, a * a - along * along))).addScaledVector(axis, along)
    axis.multiplyScalar(length).sub(pole)
    hip.quaternion.setFromUnitVectors(thigh, pole.normalize())
    knee.quaternion.setFromUnitVectors(shin, axis.normalize().applyQuaternion(turn.copy(hip.quaternion).invert()))
    foot.quaternion.multiplyQuaternions(hip.quaternion, knee.quaternion).invert()
    foot.rotateX(sign * 0.38 * lift * walk)
  }
}

export function warriors(range: Range, kind: Kind) {
  const detailed = isChampion(kind)
  const template = detailed ? champion(range, kind) : dress(range, kind)
  return (x: number, z: number, scale: number, y = deckHeight) => {
    const root = new T.Group(),
      model = clone(template)
    root.name = kind
    root.position.set(x, y, z)
    root.scale.set(scale * (kind === 'Kumbhakarna' ? 1.38 : 1), scale, scale)
    root.add(model)
    const emote = expression(model)
    const shadow = new T.Mesh(
      new T.PlaneGeometry(1.49, 0.92),
      new T.MeshBasicMaterial({
        map: range.halo,
        transparent: true,
        opacity: 0.91,
        color: 0x120803,
        depthWrite: false,
      }),
    )
    shadow.rotation.x = -Math.PI / 2
    shadow.position.y = 0.003
    if (range.id !== 'kabandha') root.add(shadow)
    range.scene.add(root)
    const joint: Record<string, T.Bone> = {}
    model.traverse((node) => {
      if (node instanceof T.Bone) joint[node.name] = node
    })
    const features = model
      .getObjectsByProperty('name', 'Rama · face and neck')
      .concat(model.getObjectsByProperty('name', 'Rama · brows and lashes')) as T.Mesh[]
    const fingers = model.getObjectsByProperty('name', 'Open hand') as T.Mesh[]
    const eyes = detailed ? [] : [-1, 1].map((s) => model.getObjectByName('Rama · eye ' + s)!)
    const legs = [leg(joint, -1, detailed), leg(joint, 1, detailed)]
    const articulate = detailed ? battlePose(model, kind, joint) : undefined
    const sway = detailed ? undefined : portraitFor(range, kind).update
    let last = 0
    if (detailed) {
      joint.Head = joint.Skull
      joint.KneeBaseL = joint.HipL
      joint.KneeBaseR = joint.HipR
    }
    let hurtAt = -100,
      falls = false
    function pose(t: number, travel = 0, attack = 0) {
      const age = range.wall - hurtAt
      const shock = Math.sin(Math.min(Math.PI, age * 8)) * Math.exp(-age * 2)
      const down = falls ? smoothstep(age, 0.08, 0.86) : 0
      const cycle = travel / scale,
        walk = Number(travel > 0)
      const breath = Math.sin(t * 2.2),
        step = Math.sin(tau * cycle)
      emote(0.07 + 0.033 * breath + 0.17 * walk + 0.57 * attack + 0.79 * shock - 0.28 * down)
      const hips = joint.Hips
      hips.position.y = (detailed ? 0.845 : 0.791) + 0.005 * breath - 0.03 * step ** 2 * walk - down * 0.471
      for (const plant of legs) plant(cycle, walk, hips.position.y)
      joint.Chest.rotation.set(
        0.064 + 0.136 * walk - shock * 0.37 + down * 1.11,
        0.16 * step - attack * 0.26,
        0.08 * breath + down * 0.29,
      )
      joint.Head.rotation.set(
        -0.072 + 0.024 * breath - 0.15 * walk + down * 0.49,
        -0.107 * step + 0.049 * Math.cos(t),
        0,
      )
      for (const mesh of features) {
        const beat = (t + kind.length * 0.236) % 4.9
        mesh.morphTargetInfluences![0] = Math.max(1 - smoothstep(Math.abs(beat - 0.126), 0.018, 0.11), down)
      }
      if (articulate) {
        joint.Head.rotation.x *= -1
        articulate(t, cycle, attack, walk, down, shock)
        return
      }
      sway?.(T.MathUtils.clamp(t - last, 0, 0.033), t, walk, shock)
      last = t
      for (const eye of eyes) {
        const settle = 0.012 * Math.tanh(4.5 * Math.sin(1.53 * t))
        eye.rotation.set(
          -0.28 * joint.Head.rotation.x + 0.009 * breath,
          -0.34 * joint.Head.rotation.y - 0.26 * joint.Chest.rotation.y + settle,
          0,
        )
      }
      for (const hand of fingers) {
        const curl = 0.734 + 0.057 * breath + 0.118 * attack - 0.174 * down - 0.061 * walk * step
        hand.morphTargetInfluences![0] = curl
        hand.morphTargetInfluences![1] = 4 * curl * (1 - curl)
      }
      for (const side of [-1, 1]) {
        const label = side > 0 ? 'L' : 'R'
        joint['Arm' + label].rotation.set(
          -0.15 + side * step * 0.57 + 0.078 * breath - attack * 0.65 + down * 0.45,
          0,
          side * (0.136 + 0.37 * attack + shock * 0.6),
        )
        joint['Elbow' + label].rotation.set(-0.82 - 0.2 * attack + 0.52 * down, -0.25 * side, -0.24 * side)
      }
      for (let i = 0; i < 4; i++)
        joint['Sash' + i].rotation.set(0.12 * Math.sin(t * 4.8 + i), 0.22 + 0.135 * Math.sin(t * 3.62 - i), 0)
      for (let i = 0; i < 6; i++) joint['Tail' + i].rotation.y = 0.16 * Math.sin(t * 3.1 - 0.63 * i)
    }
    pose(0)
    return {
      root,
      joint,
      pose,
      hurt(fatal = false) {
        hurtAt = range.wall
        falls = fatal
      },
    }
  }
}
