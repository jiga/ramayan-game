import { hair } from '../../rama/head/groom'
import { groom } from '../../rpg/foes/beard'
import { detail } from '../../rpg/hero/body'
import * as T from 'three'
import { tau, vec } from '../../bow/art'
import { Batch, jewel, rod, turn } from '../../bow/shape'
import { face } from '../../rama/head/face'
import { portrait } from '../../rpg/hero/portrait'
import { complexion, bodySkin } from '../../rpg/foes/fighterFace'
import { clothMap } from '../../rpg/foes/robes'
import { sculpt } from '../../rpg/foes/sculpt'
import complexionURL from '../../rpg/foes/complexions.webp?url'
import poreURL from '../../rama/relief.webp?url'
import type { Range } from './range'
import type { BattleId } from './missions'
import { texture } from '../../setu/materials'
import { prepareHands } from './armour'

export const figures = {
  Rama: [0x476fba, 0xd9752d, 'archer'],
  Lakshmana: [0xbc7349, 0xbb7b42, 'archer'],
  Parashurama: [0x9f5832, 0xb75213, 'guard'],
  Kumbhakarna: [0x58332f, 0x8c1d20, 'khara'],
  Viradha: [0x6d4534, 0x915221, 'brute'],
  Maricha: [0x363449, 0x944912, 'indrajit'],
  Subahu: [0x633d42, 0x542d32, 'khara'],
  Lavana: [0x494355, 0x5d2344, 'indrajit'],
} as const
export type Other = keyof typeof figures
const guests: Partial<Record<BattleId, Other[]>> = {
  viradha: ['Viradha', 'Lakshmana'],
  kabandha: ['Rama', 'Lakshmana'],
  yajna: ['Maricha', 'Subahu'],
  parashurama: ['Parashurama'],
  kumbhakarna: ['Kumbhakarna'],
  lavana: ['Lavana'],
}
type Head = { root: T.Group; update: Awaited<ReturnType<typeof hair>>['update']; weave: T.Texture; pores: T.Texture }
const heads = new WeakMap<Range, Map<Other, Head>>()
const gold = 0xf6bf60,
  ivory = 0xffe3b0

// These characters only appear in Story mode. Keep the same facial topology, iris and skin response as the journey.
export async function preparePortraits(range: Range) {
  const list = guests[range.id]
  if (!list) return
  const portraits = new Map<Other, Head>()
  heads.set(range, portraits)
  const [pores, reduce, weave] = await Promise.all([texture(poreURL), detail(), clothMap(), prepareHands(range)])
  await Promise.all(
    list.map(async (kind) => {
      const [colour, , profile] = figures[kind]
      const hero = kind === 'Rama' || kind === 'Lakshmana',
        sage = kind === 'Parashurama'
      const broad = kind === 'Kumbhakarna' || kind === 'Viradha'
      const head = new T.Group()
      const skull = new T.Group()
      head.name = kind + ' · face'
      // The giant's wide stance scales his entire root. Restore a natural head width inside that frame.
      head.scale.x = kind === 'Kumbhakarna' ? 0.787 : broad ? 0.935 : 1
      head.add(skull)
      skull.rotation.y = Math.PI
      skull.position.set(0, 0.174, 0.129)
      skull.scale.set(broad ? 1.413 : 1.18, broad ? 1.35 : 1.21, 1.273)
      const [actor, locks] = await Promise.all([
        face(skull, {
          ...portrait,
          complexion: complexionURL,
          skin(atlas) {
            atlas.colorSpace = T.SRGBColorSpace
            atlas.anisotropy = 4
            const m = new T.MeshStandardMaterial({ color: colour, vertexColors: true })
            complexion(m, profile, atlas, pores, vec())
            return m
          },
        }),
        hair(skull, skull, portrait.locks),
      ])
      const skin = skull.getObjectByName('Rama · face and neck') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
      // The material samples the skin before each facial expression.
      const p = skin.geometry.attributes.position
      const shade = skin.geometry.attributes.cavity
      const tone = new T.BufferAttribute(new Float32Array(p.count * 3), 3)
      const { smoothstep: step } = T.MathUtils
      const bell = (x: number, r: number) => Math.exp(-((x / r) ** 2))
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          u = Math.abs(x),
          y = p.getY(i),
          z = p.getZ(i)
        const front = 1 - step(z, 0.022, 0.061)
        const brow = bell(y - 0.015, 0.009) * bell(u - 0.028, 0.026) * front
        const mouth = bell(y + 0.065, 0.015) * (1 - step(u, 0.017, 0.029)) * front
        const lips = bell(y + 0.065, 0.007) * (1 - step(u, 0.015, 0.026)) * front
        const jaw = step(-y, 0.026, 0.071) * (1 - step(-y, 0.093, 0.116)) * front
        const ear = step(u, 0.062, 0.073) * step(z, 0.028, 0.056)
        let width = 1 + (broad ? 0.26 : sage ? 0.068 : 0) * jaw + (kind === 'Viradha' ? 0.22 : 0.02) * mouth
        if (kind === 'Kumbhakarna') width += 0.248 * ear
        let depth = -(hero ? 0.0008 : sage ? 0.0013 : 0.006) * brow
        if (kind === 'Viradha') depth -= 0.004 * jaw + 0.003 * mouth
        p.setXYZ(i, x * width, y, z + depth)
        const pale = 0.44 + 0.56 * shade.getX(i)
        const browShade = (1 - 0.22 * brow) * pale
        tone.setXYZ(i, browShade * (1 + 0.29 * lips), browShade * (1 - 0.38 * lips), browShade * (1 - 0.24 * lips))
      }
      skin.geometry.setAttribute('color', tone)
      skin.geometry.computeVertexNormals()
      sculpt(skin, profile, true)
      sculpt(skull.getObjectByName('Rama · brows and lashes') as T.Mesh, profile, true)
      skin.material.addEventListener('dispose', actor.dispose)
      skin.material.addEventListener('dispose', locks.dispose)
      locks.drapeOver()
      locks.update(0, 0, 0, 0)
      groom(
        skull,
        hero ? 'dandaka' : sage ? 'hermitage' : kind === 'Viradha' || kind === 'Lavana' ? 'ayodhya' : 'lanka',
      )
      reduce(head)
      head.position.y = 0.034
      hairAndJewels(range, head, kind)
      head.traverse((n) => {
        if (n instanceof T.Mesh) n.castShadow = n.receiveShadow = true
      })
      portraits.set(kind, { root: head, update: locks.update, weave, pores })
    }),
  )
}

export function portraitFor(range: Range, kind: Other) {
  const head = heads.get(range)?.get(kind)
  if (!head) throw Error('Missing face for ' + kind)
  return head
}

function hairAndJewels(range: Range, head: T.Group, kind: Other) {
  const sage = kind === 'Parashurama',
    prince = kind === 'Rama' || kind === 'Lakshmana'
  const giant = kind === 'Kumbhakarna' || kind === 'Viradha'
  const loose = kind === 'Viradha' || kind === 'Lavana'
  const knot = prince || sage || loose
  const b = new Batch(),
    { s } = range
  const m = new T.MeshStandardMaterial({ roughness: 0.711, vertexColors: true, side: T.DoubleSide })
  const width = giant ? 0.119 : 0.102
  if (knot) {
    for (const r of [0.067, 0.065, 0.062]) {
      b.add(
        m,
        new T.TorusGeometry(r, 0.005, 6, 31)
          .rotateX(Math.PI / 2)
          .scale(1.07, 1, 1.23)
          .translate(0, 0.312 + (0.067 - r) * 3, -0.009),
        0x7a3d1e,
      )
    }
  } else {
    const r = width + 0.016
    b.add(
      s.relief,
      turn(
        [
          [0, r],
          [0.016, r + 0.014],
          [0.031, r],
          [0.094, r - 0.02],
          [0.155, 0.047],
          [0.194, 0.016],
          [0.214, 0.001],
        ],
        32,
      )
        .scale(1, 1, 1.1)
        .translate(0, 0.245, 0),
      gold,
      11,
      2,
    )
    for (const [y, a] of [
      [0.257, r + 0.011],
      [0.278, r],
      [0.342, r - 0.021],
      [0.401, 0.054],
    ]) {
      b.add(
        s.gold,
        new T.TorusGeometry(a, 0.005, 6, 30)
          .rotateX(Math.PI / 2)
          .scale(1, 1, 1.1)
          .translate(0, y, 0),
        gold,
      )
    }
    for (let i = 0; i < 13; i++) {
      const a = (i * tau) / 13
      b.add(
        s.gold,
        jewel(vec(0, 0.303, r - 0.006), 0.014, 0.034, 0.009, 7)
          .rotateY(a)
          .scale(1, 1, 1.1),
        gold,
      )
      b.add(
        s.gem,
        jewel(vec(0, 0.302, r + 0.002), 0.008, 0.017, 0.006, 7)
          .rotateY(a)
          .scale(1, 1, 1.1),
        i % 3 ? 0x9d1220 : 0x146659,
      )
    }
  }
  if (prince) {
    for (const sgn of [-1, 1]) {
      b.wire(
        m,
        ivory,
        [vec(sgn * 0.012, 0.238, 0.145), vec(sgn * 0.009, 0.208, 0.151), vec(0, 0.19, 0.156)],
        0.0022,
        8,
        6,
      )
    }
    b.wire(m, 0xb5250c, [vec(0, 0.239, 0.147), vec(0, 0.213, 0.152), vec(0, 0.198, 0.155)], 0.0037, 8, 5)
  } else if (sage) {
    for (const y of [0.209, 0.217, 0.225])
      b.wire(m, ivory, [vec(-0.028, y, 0.142), vec(0, y - 0.002, 0.155), vec(0.028, y, 0.142)], 0.0024, 9, 5)
    b.add(m, jewel(vec(0, 0.216, 0.157), 0.005, 0.012, 0.002, 7), 0xb5380b)
  }
  for (const sgn of [-1, 1]) {
    if (!prince && !sage) {
      const x = sgn * (giant ? 0.119 : 0.093)
      b.add(s.gold, new T.TorusGeometry(0.022, 0.0047, 7, 20).translate(x, 0.1, 0.043), gold)
      b.add(s.gem, jewel(vec(x, 0.074, 0.047), 0.008, 0.012, 0.008, 7), kind === 'Maricha' ? 0xca1023 : ivory)
      if (giant || kind === 'Lavana') {
        b.add(m, rod(vec(0.027 * sgn, 0.081, 0.144), vec(0.037 * sgn, 0.126, 0.162), 0.0067, 0.0006, 9), ivory)
      }
    }
  }
  head.add(b.build('Hair and ornaments'))
}

// Stitch the torso's open rim to the 128 vertices of the new throat. Both sides retain their own joint weights.
export function neckline(model: T.Object3D, colour: number, pores: T.Texture) {
  let body!: T.SkinnedMesh
  model.updateMatrixWorld(true)
  model.traverse((n) => {
    if (n instanceof T.SkinnedMesh && n.material.name === 'fur') body = n
  })
  const bone = model.getObjectByName('Head') as T.Bone
  const head = model.getObjectByName('Rama · face and neck') as T.Mesh
  const a = body.geometry.attributes,
    index = body.geometry.index!
  const border = new Set<number>(),
    count = a.position.count
  for (let j = 0; j < index.count; j += 3)
    for (let k = 0; k < 3; k++) {
      const u = index.getX(j + k),
        v = index.getX(j + ((k + 1) % 3))
      const edge = Math.min(u, v) * count + Math.max(u, v)
      if (border.has(edge)) border.delete(edge)
      else border.add(edge)
    }
  const ids = new Set<number>()
  for (const edge of border) {
    ids.add(Math.floor(edge / count))
    ids.add(edge % count)
  }
  const center = bone.getWorldPosition(vec())
  const positions: number[] = [],
    weights: number[] = [],
    bones: number[] = [],
    triangles: number[] = []
  const normals: number[] = [],
    tones: number[] = []
  const low: number[] = [],
    high: number[] = [],
    angle: number[] = []
  const add = (target: number[], point: T.Vector3) => {
    const i = angle.length
    angle.push(Math.atan2(point.z - center.z, point.x - center.x))
    target.push(i)
    positions.push(...point.toArray())
  }
  for (const i of ids) {
    const p = body.getVertexPosition(i, vec()).applyMatrix4(body.matrixWorld)
    if (p.y < center.y - 0.072) continue
    add(low, p)
    normals.push(...vec().fromBufferAttribute(a.normal, i).normalize().toArray())
    tones.push(...vec().fromBufferAttribute(a.color, i).toArray())
    for (let k = 0; k < 4; k++) {
      bones.push(a.skinIndex.getComponent(i, k))
      weights.push(a.skinWeight.getComponent(i, k))
    }
  }
  const slot = body.skeleton.bones.indexOf(bone)
  const p = head.geometry.attributes.position
  const rotation = new T.Matrix3().getNormalMatrix(head.matrixWorld)
  const tint = new T.Color(colour)
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) > -0.12599) continue
    add(high, head.localToWorld(vec().fromBufferAttribute(p, i)))
    normals.push(...vec().fromBufferAttribute(head.geometry.attributes.normal, i).applyNormalMatrix(rotation).toArray())
    tones.push(...tint.clone().multiply(new T.Color().fromBufferAttribute(head.geometry.attributes.color, i)).toArray())
    bones.push(slot, 0, 0, 0)
    weights.push(1, 0, 0, 0)
  }
  if (!low.length || !high.length || slot < 0) throw Error('Recheck the supporting actor’s neckline.')
  for (const ring of [low, high]) ring.sort((a, b) => angle[a] - angle[b])
  const next = (a: number[], i: number) =>
    i >= a.length ? Infinity : angle[a[(i + 1) % a.length]] + (i === a.length - 1 ? tau : 0)
  for (let i = 0, j = 0; i < low.length || j < high.length; ) {
    const a = low[i % low.length],
      b = high[j % high.length]
    if (next(low, i) < next(high, j)) triangles.push(a, b, low[++i % low.length])
    else triangles.push(a, b, high[++j % high.length])
  }
  const g = new T.BufferGeometry().setIndex(triangles)
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('skinIndex', new T.Uint16BufferAttribute(bones, 4))
  g.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4))
  // The torso stores positions in quantized units. Its inverse binds decode those units in the vertex shader.
  const decode = new T.Matrix4().multiplyMatrices(bone.matrixWorld, body.skeleton.boneInverses[slot])
  g.applyMatrix4(decode.clone().invert())
  // Copy the surface normals and colour of both edges so the light stays continuous across the seam.
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(tones, 3))
  const neck = new T.SkinnedMesh(
    g,
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.63, side: T.DoubleSide }),
  )
  neck.name = 'Throat'
  bodySkin(neck.material, decode, pores)
  neck.frustumCulled = false
  neck.receiveShadow = neck.castShadow = true
  neck.bind(body.skeleton, new T.Matrix4())
  model.add(neck)
}
