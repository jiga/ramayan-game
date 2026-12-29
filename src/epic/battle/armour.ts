import * as T from 'three'
import { glow, tau, vec } from '../../bow/art'
import { Batch, jewel, patch, rod, turn } from '../../bow/shape'
import { palmPose } from '../../rpg/hero/fingers'
import { bodySkin } from '../../rpg/foes/fighterFace'
import type { Range } from './range'
import type { Other } from './portraits'

const brass = 0xc67928,
  gold = 0xffcc68,
  pale = 0xffeb9a
export type Weapon = 'axe' | 'spear' | 'club' | 'sword'

// The same stone catches light at the centre of a breastplate or in a chariot hub.
export function seal(range: Range, radius: number, color = 0xff531c) {
  const { s, halo } = range
  const work = new Batch()
  const ember = new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color(color).multiplyScalar(4.6) })
  for (let i = 0; i < 12; i++) {
    const a = (tau * i) / 12
    work.add(s.gold, jewel(vec(0, 0.72), 0.148, 0.36, 0.12, 8).rotateZ(a), i % 2 ? brass : gold)
    work.add(ember, jewel(vec(0, 0.86, 0.138), 0.053, 0.091, 0.038, 6).rotateZ(a))
  }
  work.add(
    s.relief,
    turn(
      [
        [-0.13, 0.001],
        [-0.08, 0.77],
        [0.093, 0.73],
        [0.23, 0.43],
        [0.26, 0.001],
      ],
      28,
    ).rotateX(Math.PI / 2),
    gold,
    7,
  )
  for (const r of [0.44, 0.7]) work.add(s.gold, new T.TorusGeometry(r, 0.046, 6, 28).translate(0, 0, 0.22), pale)
  work.add(ember, jewel(vec(0, 0, 0.19), 0.407, 0.407, 0.18, 11))
  const node = work.build('Lotus seal', false)
  node.scale.setScalar(radius)
  const aura = glow(halo, color, 5.7)
  aura.position.z = 0.37
  node.add(aura)
  return node
}

export function weapon(range: Range, kind: Weapon) {
  const { s } = range
  const work = new Batch()
  const low = kind === 'spear' ? -0.86 : -0.24
  const high = kind === 'spear' ? 0.92 : kind === 'sword' ? 0.11 : 0.61
  work.add(s.wood, rod(vec(0, low), vec(0, high), 0.018, 0.017), 0x953b18)
  // The narrowest gap under a finger is 19.57 mm from the shaft axis.
  work.add(s.leather, rod(vec(0, -0.089), vec(0, 0.067), 0.01915, 0.01915, 24), 0x66321e)
  for (const y of [low, -0.11, high]) work.add(s.gold, jewel(vec(0, y), 0.032, 0.041, 0.032, 8), gold)
  if (kind === 'club') {
    work.add(
      s.relief,
      turn([
        [0.48, 0.029],
        [0.54, 0.108],
        [0.68, 0.159],
        [0.75, 0.144],
        [0.81, 0.062],
        [0.93, 0.001],
      ]),
      gold,
      9,
    )
    for (let j = 0; j < 12; j++) {
      work.add(s.gold, jewel(vec(0.119, 0.68), 0.054, 0.14, 0.026, 7).rotateY((j * tau) / 12), brass)
    }
    work.add(s.gold, new T.TorusGeometry(0.163, 0.015, 7, 30).rotateX(Math.PI / 2).translate(0, 0.69, 0), pale)
  } else {
    const blade = new T.Shape()
    if (kind === 'axe') {
      blade.moveTo(0, 0.56)
      blade.quadraticCurveTo(-0.16, 0.58, -0.26, 0.81)
      blade.bezierCurveTo(-0.42, 0.68, -0.38, 0.422, -0.21, 0.316)
      blade.quadraticCurveTo(-0.12, 0.512, 0.093, 0.493)
      blade.lineTo(0.104, 0.637)
      blade.lineTo(0, 0.63)
    } else if (kind === 'spear') {
      blade.moveTo(0, 0.874)
      blade.lineTo(-0.055, 0.964)
      blade.lineTo(0, 1.216)
      blade.lineTo(0.055, 0.964)
    } else {
      blade.moveTo(-0.031, 0.105)
      blade.quadraticCurveTo(-0.039, 0.65, 0.114, 0.94)
      blade.quadraticCurveTo(0.067, 0.71, 0.096, 0.61)
      blade.lineTo(0.047, 0.105)
      work.add(s.gold, rod(vec(-0.115, 0.09), vec(0.115, 0.09), 0.026, 0.026), gold)
    }
    blade.closePath()
    const bladeGeo = new T.ExtrudeGeometry(blade, {
      depth: 0.016,
      bevelSize: 0.003,
      bevelThickness: 0.005,
      bevelSegments: 2,
    })
    work.add(s.gold, bladeGeo.translate(0, 0, -0.008), 0xd8dcec)
    work.add(s.relief, rod(vec(0, high - 0.025), vec(0, high + 0.054), 0.042, 0.034), gold)
  }
  return work.build(kind)
}

// Parashurama carries his axe on the right and his bow on the left in Bala 1.74.
function bow(range: Range) {
  const b = new Batch(),
    { s } = range
  b.add(s.leather, rod(vec(0, -0.081), vec(0, 0.081), 0.01915, 0.01915, 24), 0x442717)
  for (const sign of [-1, 1]) {
    const limb = (v: number) => vec(0.06 * Math.sin(1.58 * Math.PI * v) - 0.128 * v * v, sign * (0.079 + 0.681 * v), 0)
    for (let i = 0; i < 27; i++) {
      const a = i / 27,
        c = (i + 1) / 27
      b.add(s.wood, rod(limb(a), limb(c), 0.021 - 0.011 * a, 0.021 - 0.011 * c, 10), 0x974227)
    }
    for (const f of [0, 0.12, 0.33, 0.77, 1]) {
      const w = 0.026 - 0.012 * f
      b.add(s.gold, jewel(limb(f), w, w * 1.21, w, 8), gold)
    }
  }
  b.add(s.thread, rod(vec(-0.186, -0.76), vec(-0.186, 0.76), 0.0016, 0.0016, 6), pale)
  return b.build('Bow')
}

const hands = new WeakMap<Range, T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>>()
export async function prepareHands(range: Range) {
  // Reuse the loaded scan. Each scene needs independent morph data for the open hand and the archer's hook.
  const source = range.archer.getObjectByName('hook') as T.Mesh
  const skin = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 })
  const group = new T.Group()
  const hand = new T.Mesh(source.geometry.clone(), skin)
  hand.name = 'hook'
  group.add(hand)
  skin.onBeforeCompile = (shader) => {
    const fields = 'varying float fingertip,exposure;\n'
    shader.vertexShader =
      fields +
      'attribute float _nail;attribute vec2 _contact;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n fingertip=_nail;exposure=_contact.x;',
      )
    shader.fragmentShader =
      fields +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
    #include <color_fragment>
    diffuseColor.rgb*=.55+.45*exposure;
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.76+vec3(.088,.047,.042),smoothstep(.38,.88,fingertip));
   `,
      )
  }
  await palmPose({ group, skin }, 'gesture')
  hands.set(range, hand)
}

// Fit a band around the actual biceps. The old circular rings left the arm at the back and cut into it at the front.
function armlet(range: Range, body: T.SkinnedMesh, elbow: T.Object3D) {
  const arm = elbow.parent!
  const slot = body.skeleton.bones.indexOf(arm as T.Bone)
  const axis = elbow.position.clone().normalize()
  const front = vec(0, 0, 1).addScaledVector(axis, -axis.z).normalize()
  const across = vec().crossVectors(axis, front)
  const transform = arm.matrixWorld.clone().invert().multiply(body.matrixWorld)
  const { position, skinIndex } = body.geometry.attributes
  const p = vec(),
    length = elbow.position.length()
  const samples: number[][] = []
  for (let i = 0; i < position.count; i++) {
    if (skinIndex.getX(i) !== slot) continue
    body.getVertexPosition(i, p).applyMatrix4(transform)
    const t = p.dot(axis) / length
    if (t < 0.265 || t > 0.732) continue
    const x = p.dot(across),
      z = p.dot(front)
    samples.push([t, Math.atan2(x, z), Math.hypot(x, z)])
  }
  const surface = (u: number, v: number, raise = 0) => {
    const angle = u * tau
    const t = 0.403 + 0.207 * v
    let r = 0.045
    for (const [h, a, width] of samples) {
      r = Math.max(r, width - 0.74 * (h - t) ** 2 - 0.095 * (1 - Math.cos(a - angle)))
    }
    return front
      .clone()
      .multiplyScalar(Math.cos(angle))
      .addScaledVector(across, Math.sin(angle))
      .multiplyScalar(r + 0.008 + raise)
      .addScaledVector(axis, t * length)
  }
  const work = new Batch(),
    { s } = range
  work.add(s.relief, patch(35, 6, surface), brass, 5.1, 1)
  for (const edge of [0, 0.14, 0.86, 1]) {
    const curve = Array.from({ length: 31 }, (_, j) => surface(j / 30, edge, 0.001))
    work.wire(s.gold, gold, curve, edge === 0 || edge === 1 ? 0.0042 : 0.002, 39, 6)
  }
  const origin = surface(0, 0.5, 0.001)
  work.add(s.gold, jewel(origin, 0.023, 0.022, 0.016, 12), gold)
  work.add(s.gem, jewel(origin.addScaledVector(front, 0.013), 0.011, 0.013, 0.008, 11), 0x821d13)
  arm.add(work.build('Armlet'))
}

// Align the scanned palm to the hilt. The sword's original transform also drives the Kabandha hit test.
export function equip(
  range: Range,
  model: T.Object3D,
  body: T.SkinnedMesh,
  kind: Other,
  colour: number,
  pores: T.Texture,
) {
  const weapons: Partial<Record<Other, Weapon>> = {
    Lakshmana: 'sword',
    Rama: 'sword',
    Parashurama: 'axe',
    Viradha: 'spear',
    Kumbhakarna: 'spear',
    Maricha: 'club',
  }
  const hand = hands.get(range)!
  const skin = hand.material.clone()
  bodySkin(skin, new T.Matrix4(), pores)
  const surface = skin.onBeforeCompile
  skin.onBeforeCompile = (shader, renderer) => {
    surface(shader, renderer)
    hand.material.onBeforeCompile(shader, renderer)
  }
  skin.color.setHex(colour)
  for (const sign of [-1, 1]) {
    const armed =
      kind === 'Parashurama' && sign === 1 ? 'bow' : sign === (kind === 'Viradha' ? 1 : -1) ? weapons[kind] : undefined
    const elbow = model.getObjectByName(sign < 0 ? 'ElbowR' : 'ElbowL')!
    armlet(range, body, elbow)
    const sleeve = new Batch()
    const near = vec(sign * 0.027, -0.086, 0.049)
    const wrist = vec(sign * 0.053, -0.198, 0.094)
    sleeve.add(range.s.leather, rod(near, wrist, 0.048, 0.039, 21), 0x64351d)
    for (const [f, r] of [
      [0.08, 0.049],
      [0.21, 0.048],
      [0.86, 0.042],
      [0.95, 0.041],
    ]) {
      const a = near.clone().lerp(wrist, f - 0.034)
      const b = near.clone().lerp(wrist, f + 0.035)
      sleeve.add(range.s.gold, rod(a, b, r, r, 20), gold)
    }
    elbow.add(sleeve.build('Wrist guard'))
    const source = armed ? (range.archer.getObjectByName('grip') as T.Mesh) : hand
    const palm = new T.Mesh(source.geometry, skin)
    palm.frustumCulled = false
    palm.castShadow = palm.receiveShadow = true
    if (armed) {
      const tool = armed === 'bow' ? bow(range) : weapon(range, armed)
      tool.position.set(sign * 0.052, -0.246, 0.135)
      tool.rotation.set(1.18, 0, -sign * 0.27)
      elbow.add(tool)
      palm.name = 'Grip'
      palm.scale.set(sign, 1, 1)
      palm.rotation.y = sign * (Math.PI + 0.418)
      tool.add(palm)
    } else {
      palm.name = 'Open hand'
      palm.scale.set(-sign, 1, 1)
      palm.rotation.set(-2.056, sign * 0.214, 0.024, 'YXZ')
      palm.morphTargetInfluences![0] = 0.75
      palm.morphTargetInfluences![1] = 0.75
      palm.position.copy(wrist).sub(vec(-sign * 0.035, -0.026, 0.133).applyQuaternion(palm.quaternion))
      elbow.add(palm)
    }
  }
}
