import { preparePortraits } from './portraits'
import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { vec, tau } from '../../bow/art'
import { Batch, jewel } from '../../bow/shape'
import { arm } from '../../rpg/foes/rig'
import { dressed } from '../../rpg/foes/skin'
import { cornea } from '../../rpg/foes/fighterFace'
import { weapon } from '../../rpg/foes/arms'
import type { Fighter } from '../../rpg/contract'
import type { BattleId } from './missions'
import type { Range } from './range'
const { smoothstep } = T.MathUtils

const models = {
  Tataka: 'tataka',
  Guard: 'guard',
  Khara: 'khara',
  Indrajit: 'indrajit',
  Aksha: 'indrajit',
  Ravana: 'ravana',
  Vali: 'vali',
  Sugriva: 'vali',
  Angada: 'vali',
} as const
export type Champion = keyof typeof models
type Figure = Awaited<ReturnType<typeof dressed>>
const chapters: Partial<Record<BattleId, Fighter[]>> = {
  tataka: ['tataka'],
  khara: ['guard', 'khara'],
  indrajit: ['indrajit'],
  grove: ['indrajit'],
  ravana: ['ravana'],
  vali: ['vali'],
  angada: ['ravana', 'vali', 'guard'],
}
const wardrobe = new WeakMap<Range, Map<Fighter, Figure>>()

// Each encounter keeps its own instances. The scene disposes their materials and geometry on exit.
export async function prepareBattleCast(range: Range) {
  const roster = chapters[range.id]
  if (!roster) return preparePortraits(range)
  const items = new Map<Fighter, Figure>()
  wardrobe.set(range, items)
  await Promise.all(
    roster.map(async (kind) => {
      const actor = await dressed(kind)
      items.set(kind, actor)
      // Release the loader's cache reference. The wardrobe now owns the figure.
      actor.dispose()
    }),
  )
}
export function isChampion(name: string): name is Champion {
  return name in models
}

function garland(range: Range, model: T.Object3D) {
  let body!: T.Mesh
  model.traverse((n) => {
    if (n instanceof T.SkinnedMesh && n.material.name === 'Skin') body = new T.Mesh(n.geometry, n.material)
  })
  const ray = new T.Raycaster()
  const direction = vec(0, 0, 1)
  const flowers = new Batch()
  // The flowering gaja creeper identifies Sugriva in the second duel.
  const vine: T.Vector3[] = []
  for (let i = 0; i <= 34; i++) {
    const f = (i - 17) / 17
    const x = 0.159 * f,
      y = 1.117 + 0.274 * f * f
    ray.set(vec(x, y, -0.46), direction)
    const hit = ray.intersectObject(body, false)[0]
    const p = vec(-x, y - 0.879, -(hit?.point.z ?? -0.14) + 0.033)
    vine.push(p)
    if (i % 2 === 0) {
      const leaf = jewel(vec(0.024, 0, 0), 0.037, 0.013, 0.007, 6)
      flowers.add(range.s.thread, leaf.rotateZ(i * 2.935).translate(...p.toArray()), i % 4 ? 0x699339 : 0x346523)
    }
    const bud = p.clone().add(vec(0, 0, 0.018))
    for (let j = 0; j < 5; j++) {
      const petal = jewel(vec(0, 0.016, 0), 0.012, 0.021, 0.008, 6)
      flowers.add(
        range.s.thread,
        petal.rotateZ((tau * j) / 5 + i).translate(...bud.toArray()),
        i % 5 < 2 ? 0xff5906 : 0xfff4ce,
      )
    }
    flowers.add(range.s.thread, jewel(bud.add(vec(0, 0, 0.009)), 0.011, 0.011, 0.008, 6), 0xffb300)
  }
  flowers.wire(range.s.thread, 0x476419, vine, 0.005, 42, 5)
  return flowers.build('Flowering gaja creeper')
}

export function champion(range: Range, kind: Champion) {
  const id = models[kind]
  const source = wardrobe.get(range)?.get(id)
  if (!source) throw Error('Missing battle figure ' + kind)
  const model = clone(source.model)
  model.rotation.y = Math.PI
  const named = (key: string) => model.getObjectByName(key) as T.Bone
  const hips = named('Hips'),
    spine = named('Spine')
  // The old battle camera looks down -Z. The travel rig faces -Z. Turn the costume, keeping every
  // target on the original +Z chest pivot, 88 mm above the hips of the stage skeleton.
  const support = new T.Group(),
    chest = new T.Bone()
  support.position.set(0, 0.034, 0.019)
  support.rotation.y = Math.PI
  hips.add(support)
  support.add(chest)
  chest.name = 'Chest'
  chest.add(spine)
  spine.position.set(0, 0.087, 0.013)
  spine.rotation.y = Math.PI
  if (id === 'vali') {
    const grip = named('PalmR').getWorldPosition(vec()).applyMatrix4(model.matrixWorld.clone().invert())
    model.traverse((n) => {
      if (!(n instanceof T.SkinnedMesh)) return
      const g = n.geometry
      const spineSlot = n.skeleton.bones.indexOf(spine)
      const { skinIndex: ids } = g.attributes
      if (n.material.name === 'Skin') {
        const geo = g.clone()
        const { position: p, color } = geo.attributes
        const punch = n.skeleton.bones.indexOf(named('PalmR'))
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i),
            y = p.getY(i),
            z = p.getZ(i)
          if (ids.getX(i) === punch) {
            // Curl the pads into a striking fist. Leave the wrist and the outside of the knuckles intact.
            const dx = x - grip.x,
              dz = z - grip.z + 0.096
            const f = 0.84 * (1 - smoothstep(Math.hypot(dx, dz), 0.021, 0.054))
            p.setXYZ(i, x - f * dx, y, z - f * dz)
          } else if (kind !== 'Vali' && y > 1.013 && y < 1.408 && z < -0.051 && Math.abs(x) < 0.169) {
            // Restore the chest colour beneath the pendant's baked shadow.
            const r = 0.376 - 0.17 * smoothstep(Math.abs(x), 0.052, 0.159) - 0.087 * smoothstep(y, 1.29, 1.408)
            if (color.getX(i) < r) color.setXYZ(i, r, 0.364 * r, 0.075 * r)
          }
        }
        n.geometry = geo
        return
      }
      // Only Vali wears Indra's chain. Keep the collar and remove both rows of jewels and the pendant.
      if (kind === 'Vali' || !['Gilt', 'Chased'].includes(n.material.name)) return
      const p = g.attributes.position
      const index = g.index!,
        keep = []
      for (let i = 0; i < index.count; i += 3) {
        const a = index.getX(i),
          b = index.getX(i + 1),
          c = index.getX(i + 2)
        if (
          ids.getX(a) === spineSlot &&
          p.getY(a) < 1.412 &&
          (p.getY(a) < 1.38 || (Math.abs(p.getX(a)) > 0.117 && p.getZ(a) < -0.043))
        )
          continue
        keep.push(a, b, c)
      }
      n.geometry = g.clone().setIndex(keep)
      if (!keep.length) n.visible = false
    })
    if (kind === 'Sugriva') chest.add(garland(range, model))
  }
  if (kind === 'Angada' || kind === 'Aksha' || kind === 'Sugriva') {
    const tint = kind === 'Angada' ? 0x25799c : kind === 'Aksha' ? 0xfd5724 : 0x4d863e
    model.traverse((n) => {
      if (!(n instanceof T.SkinnedMesh)) return
      // The younger prince has the lustre of the rising sun in Sundara 5.47.26.
      if (kind === 'Aksha' && n.material.name === 'Locks') {
        const p = n.geometry.attributes.position,
          idx = n.geometry.index!,
          keep = []
        for (let i = 0; i < idx.count; i += 3) {
          const a = idx.getX(i)
          if (p.getY(a) < 1.542 && p.getZ(a) < -0.057 && Math.abs(p.getX(a)) < 0.081) continue
          keep.push(a, idx.getX(i + 1), idx.getX(i + 2))
        }
        n.geometry = n.geometry.clone().setIndex(keep)
      }
      const copper = kind === 'Aksha' && n.material.name === 'Chased'
      if (n.material.name !== 'Silk' && !copper) return
      const geo = n.geometry.clone()
      const dye = geo.attributes.color
      const colour = new T.Color(copper ? 0xca6431 : tint)
      for (let i = 0; i < dye.count; i++) {
        const value = copper ? 1 : Math.max(dye.getX(i), dye.getY(i), dye.getZ(i))
        dye.setXYZ(i, value * colour.r, value * colour.g, value * colour.b)
      }
      n.geometry = geo
    })
  }
  if (id !== 'vali') {
    const tool = weapon(source.forge, id)
    tool.position.z = -0.096
    if (id === 'khara') tool.rotation.y = 1.336
    named('PalmR').add(tool)
  }
  return model
}

export function battlePose(model: T.Object3D, kind: Champion, joint: Record<string, T.Bone>) {
  const named = (name: string) => joint[name]
  const left = arm(named, 'L'),
    right = arm(named, 'R')
  const shoulders = vec(),
    target = vec(),
    axis = vec()
  const q = new T.Quaternion()
  const lids: number[][] = []
  const gaze = new T.Vector2()
  model.traverse((n) => {
    if (n instanceof T.SkinnedMesh && n.material.name === 'Skin' && n.morphTargetInfluences)
      lids.push(n.morphTargetInfluences)
    if (n instanceof T.SkinnedMesh && n.material.name === 'Eyes') {
      const eye = n.material.clone() as T.MeshStandardMaterial
      cornea(eye, eye.map!, gaze, models[kind])
      n.material = eye
    }
  })
  const crowns = Object.values(joint).filter((n) => n.name.startsWith('Crown'))
  const fan = Object.values(joint).filter((n) => n.name.startsWith('Aux'))
  const tail = Object.values(joint).filter((n) => n.name.startsWith('Tail'))
  const fist = kind === 'Sugriva' || kind === 'Vali' || kind === 'Angada'
  const mace = kind === 'Khara' || kind === 'Tataka'
  function animate(t: number, cycle: number, attack: number, walk: number, down: number, shock: number) {
    const sp = joint.Chest
    // Each actor keeps a separate gaze while their eyes compensate for a turn of the head.
    gaze.set(
      -0.28 * sp.rotation.y - 0.46 * joint.Head.rotation.y + 0.018 * Math.tanh(4 * Math.sin(t * 1.43)),
      0.047 * walk - 0.068 * attack + 0.11 * down,
    )
    q.copy(sp.quaternion)
    q.x *= -1
    q.z *= -1
    shoulders.copy(joint.Spine.position).applyQuaternion(sp.quaternion)
    shoulders.set(-shoulders.x, shoulders.y + joint.Hips.position.y + 0.034, -shoulders.z + 0.013)
    const breathe = 0.021 * Math.sin(2.41 * t)
    const swing = Math.sin(cycle * tau) * walk
    const swingUp = 0.5 + 0.5 * Math.sin(t * 2.1)
    const extend = attack * swingUp
    target.set(
      fist ? 0.337 : 0.41,
      1.002 + 0.288 * attack + 0.077 * swing + breathe,
      -0.277 - 0.219 * extend - 0.128 * swing,
    )
    axis.set(mace ? 0.517 : 0.209, 0.905 - 0.18 * attack, -0.236 - 0.591 * extend)
    right(shoulders, q, target, axis, attack)
    target.set(-0.366, 1.064 + 0.124 * attack - 0.103 * swing + breathe, -0.28 - 0.179 * attack + 0.118 * swing)
    left(shoulders, q, target, axis.set(-0.23, 0.932, -0.177), attack)
    joint.Hair.rotation.x = -0.08 - 0.089 * walk + 0.08 * breathe
    joint.Sash.rotation.set(-0.17 - 0.13 * walk, 0.112 * swing, 0.09 * Math.sin(t * 3.2))
    joint.DrapeL.rotation.x = -0.072 * walk + 0.051 * Math.cos(t * 2.71)
    joint.DrapeR.rotation.x = -0.072 * walk + 0.051 * Math.cos(t * 2.71 + 0.7)
    for (const [i, n] of tail.entries())
      n.rotation.set(0.086 * Math.sin(t * 3.74 - 0.61 * i), 0.078 * Math.cos(t * 2.83 - 0.428 * i), 0.078 * swing)
    for (const [i, n] of crowns.entries())
      n.rotation.set(0.046 * Math.cos(2 * t + i), 0.137 * Math.sin(t * 2.06 + i * 0.78), 0.034 * Math.sin(t + i))
    for (const [i, n] of fan.entries()) {
      const side = i < 9 ? -1 : 1
      n.rotation.set(
        0.079 * Math.sin(t * 2.3 + i),
        0.158 * side * Math.sin(t * 2.31 + i * 0.6),
        side * (0.053 * Math.cos(t - i) + 0.091 * attack - 0.36 * down),
      )
    }
    const beat = (t + 0.237 * kind.length) % 4.86
    for (const values of lids)
      values[0] = Math.max(1 - T.MathUtils.smoothstep(Math.abs(beat - 0.11), 0.027, 0.109), down, Math.max(0, shock))
  }
  return animate
}
