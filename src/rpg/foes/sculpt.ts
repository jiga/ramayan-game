import * as T from 'three'
import type { Fighter } from '../contract'
import { random, vec } from '../../bow/art'

export const eyeCenter = vec(0, 1.57376, -0.13221)
const { smoothstep: step } = T.MathUtils

// Project the bridge, cheek, jaw and brow in millimetres. The rest of the skull stays under its fitted headgear.
const planes: Record<Fighter, readonly [number, number, number, number]> = {
  guard: [1.8, 2.5, 1.4, 1.9],
  archer: [-1.6, 1.6, -3.8, 0.3],
  brute: [1.5, 2.7, 3.4, 3.7],
  tataka: [-1.6, 3.6, -1.6, 1.4],
  sentinel: [-1.3, 2.1, 1.5, 3.1],
  khara: [0.6, 2.1, 1.7, 2.3],
  vali: [-2.4, 3.5, 2.3, 1.6],
  tide: [2.6, 1.8, -2.7, 2.4],
  indrajit: [1.8, 2.9, -3.1, 1.1],
  ravana: [2.6, 2.1, 2.3, 2.2],
}
const bell = (x: number, width: number) => Math.exp(-((x / width) ** 2))

// Return surface offsets in metres. Positive depth runs from the spine toward the sternum.
function torso(x: number, y: number, z: number, broad: boolean, change: T.Vector3) {
  change.set(0, 0, 0)
  const a = Math.abs(x)
  if (y < 0.925 || y > 1.411 || a > 0.368) return change
  const front = step(z, 0.016, 0.136),
    center = 1 - step(a, 0.14, 0.21)
  const sternum = bell(a, 0.012) * bell(y - 1.281, 0.098)
  const pec = bell(a - 0.083, 0.062) * bell(y - 1.237, 0.051)
  const clavicle = bell(y - 1.336 - a * 0.16, 0.012) * bell(a - 0.079, 0.069)
  const oblique = bell(a - 0.125, 0.047) * bell(y - 1.033, 0.074)
  const h = 1.177 + 0.027 * bell(a - 0.164, 0.077)
  const seam = bell(y - h, 0.014) * bell(a - 0.091, 0.083)
  const deltoid = bell(a - (broad ? 0.273 : 0.224), 0.061) * bell(y - 1.302, 0.048)
  const scale = broad ? 1.12 : 0.92
  change.x = (0.0049 * deltoid - 0.0034 * oblique) * Math.sign(x) * scale
  change.z =
    scale *
    (front * center * (0.0074 * pec - 0.005 * sternum - 0.0041 * seam + 0.0032 * clavicle) +
      0.004 * deltoid * Math.tanh(z * 14))
  change.y = 0.0034 * deltoid
  return change
}

// The Story torso has a quantised bind space and faces the opposite way from the RPG mesh.
export function frameBody(body: T.SkinnedMesh, broad: boolean) {
  const g = body.geometry,
    p = g.attributes.position
  const decode = body.skeleton.bones[0].matrixWorld.clone().multiply(body.skeleton.boneInverses[0])
  const encode = decode.clone().invert()
  const rest = vec(),
    change = vec()
  const before = smoothNormal(g.index!, p)
  for (let i = 0; i < p.count; i++) {
    rest.fromBufferAttribute(p, i).applyMatrix4(decode)
    torso(rest.x, rest.y, rest.z, broad, change)
    if (change.lengthSq() < 1e-10) continue
    rest.add(change).applyMatrix4(encode)
    p.setXYZ(i, rest.x, rest.y, rest.z)
  }
  const after = smoothNormal(g.index!, p)
  const n = g.attributes.normal
  for (let i = 0; i < p.count; i++) {
    rest
      .fromBufferAttribute(n, i)
      .normalize()
      .add(change.fromBufferAttribute(after, i))
      .sub(change.fromBufferAttribute(before, i))
      .normalize()
    n.setXYZ(i, rest.x, rest.y, rest.z)
  }
  return decode
}
const smoothNormal = (index: T.BufferAttribute, position: T.BufferAttribute | T.InterleavedBufferAttribute) => {
  const surface = new T.BufferGeometry().setIndex(index).setAttribute('position', position)
  surface.computeVertexNormals()
  return surface.attributes.normal
}

// Shape the resting mesh and add a relative pose for the muscles of the mouth, eyes and nose.
// The lid margins, inner ear, scalp and throat border remain at their measured positions.
export function sculpt(mesh: T.Mesh, kind: Fighter, local = false) {
  const g = mesh.geometry
  const { position, normal } = g.attributes
  const center = local ? vec() : eyeCenter
  const anatomy =
    !local &&
    mesh instanceof T.SkinnedMesh &&
    mesh.material.name === 'Skin' &&
    ['vali', 'tataka', 'ravana'].includes(kind)
  const change = vec()
  const [bridge, cheek, masseter, brow] = planes[kind]
  const still = smoothNormal(g.index!, position)
  const effort = new T.Float32BufferAttribute(new Float32Array(position.count * 3), 3)
  effort.name = 'Effort'
  const flex = new T.Float32BufferAttribute(new Float32Array(position.count * 3), 3)
  for (let i = 0; i < position.count; i++) {
    const px = position.getX(i),
      py = position.getY(i),
      pz = position.getZ(i)
    const x = px - center.x,
      a = Math.abs(x),
      y = py - center.y,
      z = pz - center.z
    if (anatomy && py < 1.412 && py > 0.925) {
      torso(px, py, -pz, kind !== 'tataka', change)
      const amount = kind === 'vali' ? 0.58 : 0.47
      change.multiplyScalar(amount)
      const depth =
        (kind === 'vali' ? 0.0013 : 0.0007) *
        step(-pz, 0.031, 0.132) *
        bell(py - 1.25, 0.106) *
        (1 - step(a, 0.156, 0.271))
      position.setXYZ(i, px + change.x, py + change.y, pz - change.z)
      effort.setXYZ(i, 0.21 * change.x, 0.31 * change.y, -depth)
      flex.setXYZ(i, px + 1.21 * change.x, py + 1.31 * change.y, pz - change.z - depth)
      continue
    }
    if (a > 0.079 || y > 0.068 || y < -0.116 || z > 0.048) {
      flex.setXYZ(i, px, py, pz)
      continue
    }
    const side = Math.sign(x)
    const front =
      (1 - step(a, 0.061, 0.079)) * (1 - step(z, 0.014, 0.048)) * step(y, -0.116, -0.093) * (1 - step(y, 0.041, 0.066))
    const socket = bell(a - 0.0324, 0.016) * bell(y - 0.0004, 0.006)
    const soft = front * (1 - step(socket, 0.24, 0.48))
    const browPad = bell(a - 0.029, 0.028) * bell(y - 0.014, 0.008)
    const nose = bell(a, 0.011) * bell(y + 0.027, 0.021)
    const crest = bell(a - 0.047, 0.02) * bell(y + 0.021, 0.016)
    const hollow = bell(a - 0.049, 0.014) * bell(y + 0.045, 0.017)
    const jaw = bell(a - 0.057, 0.023) * bell(y + 0.063, 0.026)
    const chin = bell(a, 0.027) * bell(y + 0.087, 0.012)
    const upperLip = bell(a, 0.019) * bell(y + 0.06, 0.004)
    const lowerLip = bell(a, 0.016) * bell(y + 0.071, 0.004)
    const nasalWing = bell(a - 0.013, 0.005) * bell(y + 0.041, 0.005)
    const scale = 0.001 * soft
    const dx = scale * side * (masseter * jaw + 0.42 * cheek * crest + 0.51 * nasalWing - 1.31 * hollow)
    const dy = scale * (0.83 * side * crest - 0.73 * chin + 0.51 * side * upperLip)
    const dz =
      scale *
      (-bridge * nose -
        cheek * crest -
        brow * browPad -
        1.31 * chin +
        1.63 * hollow -
        0.63 * upperLip -
        0.93 * lowerLip)
    position.setXYZ(i, px + dx, py + dy, pz + dz)
    // Lower the inner brow, tense the jaw, lift the cheek and flare each nostril.
    const corrugator = bell(a - 0.019, 0.013) * bell(y - 0.015, 0.009)
    const corner = bell(a - 0.024, 0.012) * bell(y + 0.064, 0.01)
    const f = kind === 'sentinel' ? 0 : scale
    const ex = f * side * (1.46 * jaw - 1.16 * corrugator + 0.96 * nasalWing + 1.8 * corner)
    const ey =
      f *
      (1.53 * crest -
        2.73 * corrugator +
        0.88 * nasalWing -
        1.47 * corner -
        0.88 * upperLip +
        0.97 * lowerLip +
        0.63 * chin)
    const ez = f * (-1.54 * corrugator - 1.43 * crest - 0.76 * nasalWing + 1.21 * corner - 0.94 * chin)
    effort.setXYZ(i, ex, ey, ez)
    flex.setXYZ(i, px + dx + ex, py + dy + ey, pz + dz + ez)
  }
  // Add only the change in the surface direction. Preserve the scan's smoothed normals at seams.
  const rest = smoothNormal(g.index!, position)
  const active = smoothNormal(g.index!, flex)
  const lift = vec(),
    q = vec(),
    delta = vec()
  const base = new T.Float32BufferAttribute(new Float32Array(position.count * 3), 3)
  const bend = new T.Float32BufferAttribute(new Float32Array(position.count * 3), 3)
  for (let i = 0; i < position.count; i++) {
    q.fromBufferAttribute(rest, i)
    lift.fromBufferAttribute(normal, i).normalize().add(q).sub(delta.fromBufferAttribute(still, i)).normalize()
    base.setXYZ(i, lift.x, lift.y, lift.z)
    delta.fromBufferAttribute(active, i).sub(q)
    bend.setXYZ(i, delta.x, delta.y, delta.z)
  }
  g.setAttribute('normal', base)
  if (kind === 'sentinel') return
  const positions = (g.morphAttributes.position ??= [])
  const normals = (g.morphAttributes.normal ??= [])
  while (normals.length < positions.length)
    normals.push(new T.Int8BufferAttribute(new Int8Array(position.count * 3), 3, true))
  g.morphTargetsRelative = true
  positions.push(effort)
  normals.push(bend)
  mesh.updateMorphTargets()
}

export function expression(root: T.Object3D) {
  const channels: { weights: number[]; slot: number }[] = []
  root.traverse((n) => {
    if (!(n instanceof T.Mesh)) return
    const slot = n.morphTargetDictionary?.Effort
    if (slot !== undefined) channels.push({ weights: n.morphTargetInfluences!, slot })
  })
  return (value: number) => {
    const effort = T.MathUtils.clamp(value, 0, 1)
    for (const { weights, slot } of channels) weights[slot] = effort
  }
}

// Grow short tapered locks from the Vanara's shoulders and cheeks. Each root follows the four
// joints of the underlying skin. Keep the grip, brows, lips and the bare chest free.
export function coat(body: T.SkinnedMesh, material: T.Material) {
  const { position, normal, skinWeight, skinIndex } = body.geometry.attributes
  const positionData: number[] = [],
    directions: number[] = [],
    tint: number[] = [],
    weights: number[] = [],
    bones: number[] = [],
    uv: number[] = []
  const rng = random(10723)
  const root = vec(),
    n = vec(),
    along = vec(),
    across = vec(),
    p = vec()
  const warm = new T.Color(0xb26936),
    dark = new T.Color(0x7c4021),
    tone = new T.Color()
  const ids = body.geometry.index!,
    A = vec(),
    B = vec(),
    C = vec(),
    edge1 = vec(),
    edge2 = vec()
  const vertices = [0, 0, 0],
    bary = [0, 0, 0]
  const sum = new Float32Array(body.skeleton.bones.length)
  const key: number[] = []
  for (let face = 0; face < ids.count; face += 3) {
    const i = (vertices[0] = ids.getX(face)),
      j = (vertices[1] = ids.getX(face + 1)),
      k = (vertices[2] = ids.getX(face + 2))
    A.fromBufferAttribute(position, i)
    if (A.y < 1.111 || A.y > 1.597) continue
    B.fromBufferAttribute(position, j)
    C.fromBufferAttribute(position, k)
    root
      .copy(A)
      .add(B)
      .add(C)
      .multiplyScalar(1 / 3)
    const { x, y, z } = root,
      a = Math.abs(x)
    const cheek =
      step(a, 0.045, 0.065) *
      (1 - step(a, 0.073, 0.084)) *
      step(y, 1.468, 1.509) *
      (1 - step(y, 1.564, 1.586)) *
      (1 - step(z, -0.117, -0.085))
    const shoulder =
      step(a, 0.118, 0.213) * (1 - step(a, 0.336, 0.382)) * step(y, 1.134, 1.229) * (1 - step(y, 1.365, 1.408))
    const coverage = Math.max(cheek, shoulder)
    if (coverage < 0.084) continue
    // Sample surface area. Uniform samples per vertex produce visible tufts around every triangle corner.
    const area = 0.5 * edge1.subVectors(B, A).cross(edge2.subVectors(C, A)).length()
    const count = Math.floor((cheek > 0.08 ? 186000 : 93000) * coverage * area + rng())
    for (let sample = 0; sample < count; sample++) {
      const u = Math.sqrt(rng())
      bary[0] = 1 - u
      bary[1] = u * rng()
      bary[2] = u - bary[1]
      root.copy(A).multiplyScalar(bary[0]).addScaledVector(B, bary[1]).addScaledVector(C, bary[2])
      n.set(0, 0, 0)
      key.length = 0
      for (let c = 0; c < 3; c++) {
        const id = vertices[c]
        n.addScaledVector(p.fromBufferAttribute(normal, id), bary[c])
        for (let t = 0; t < 4; t++) {
          const v = skinWeight.getComponent(id, t) * bary[c]
          if (v === 0) continue
          const bone = skinIndex.getComponent(id, t)
          if (sum[bone] === 0) key.push(bone)
          sum[bone] += v
        }
      }
      if (key.length > 4) key.sort((a, b) => sum[b] - sum[a])
      let total = 0
      for (let h = 0; h < 4 && h < key.length; h++) total += sum[key[h]]
      n.normalize()
      along.set(Math.sign(x) * (0.47 + 0.49 * rng()), -1, 0.08 + 0.21 * rng())
      along
        .addScaledVector(n, -along.dot(n))
        .normalize()
        .addScaledVector(n, 0.21 + 0.28 * rng())
        .normalize()
      across.crossVectors(n, along).normalize()
      const width = (0.00039 + 0.00049 * rng()) * coverage
      const length = (0.52 + 0.68 * rng()) * (cheek > 0.08 ? 0.009 : 0.016) * coverage
      tone.copy(dark).lerp(warm, 0.08 + 0.9 * rng())
      for (const s of [1, -1, 0]) {
        const tip = s === 0
        p.copy(root)
          .addScaledVector(n, -0.00034)
          .addScaledVector(across, s * width)
          .addScaledVector(along, tip ? length : 0)
        positionData.push(p.x, p.y, p.z)
        directions.push(n.x, n.y, n.z)
        const light = tip ? 1.35 : 0.76
        tint.push(tone.r * light, tone.g * light, tone.b * light)
        uv.push(0.5 + 0.5 * s, tip ? 1 : 0)
        for (let h = 0; h < 4; h++) {
          weights.push(h < key.length ? sum[key[h]] / total : 0)
          bones.push(key[h] ?? 0)
        }
      }
      for (const id of key) sum[id] = 0
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positionData, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(directions, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('skinIndex', new T.Uint16BufferAttribute(bones, 4))
  g.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4))
  const coat = new T.SkinnedMesh(g, material)
  coat.name = 'Shoulder and cheek fur'
  coat.bind(body.skeleton, body.bindMatrix)
  coat.frustumCulled = false
  coat.receiveShadow = true
  body.parent!.add(coat)
}
