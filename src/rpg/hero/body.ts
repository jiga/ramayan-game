import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createHead } from '../../rama/head'
import { createHands } from '../../rama/hands'
import { skinLighting } from '../../rama/skin'
import { sootField } from '../../bow/fire'
import { vec as v } from '../../bow/art'
import fit from '../../rama/fit.json'
import frame from './body.glb?url'
import { palette } from '../../rama/palette'
import travel from './travel.bin?url'
import { portrait } from './portrait'
import { fitBrows } from './profile'
import { palmPose } from './fingers'

type Skin = T.SkinnedMesh<T.BufferGeometry, T.MeshStandardMaterial>
const up = v(0, 1, 0)
const transverse = v(1, 0, 0)
const q = () => new T.Quaternion()

// The third-person camera resolves fewer triangles on strands, filigree and beads.
// Preserve the original vertices, UVs, weights and morph targets.
let detailData: Promise<ArrayBuffer> | undefined
export async function detail() {
  detailData ??= fetch(travel)
    .then((res) => res.arrayBuffer())
    .finally(() => {
      detailData = undefined
    })
  const data = await detailData
  const size = new DataView(data).getUint32(0, true)
  const table: Record<number, number[]> = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, size)))
  await MeshoptDecoder.ready
  const cache = new Map<number, T.BufferAttribute>()
  return (root: T.Group) => {
    const levels: [T.BufferGeometry, number, number][] = []
    root.traverse((n) => {
      if (!(n instanceof T.Mesh)) return
      const geometry = n.geometry
      const count = geometry.attributes.position.count
      const record = table[count]
      if (!record || geometry.index?.count !== record[3]) return
      const [offset, length, indices] = record
      let index = cache.get(count)
      if (!index) {
        const reduced = count > 65535 ? new Uint32Array(indices) : new Uint16Array(indices)
        MeshoptDecoder.decodeIndexBuffer(
          new Uint8Array(reduced.buffer),
          indices,
          reduced.BYTES_PER_ELEMENT,
          new Uint8Array(data, 4 + size + offset, length),
        )
        index = new T.BufferAttribute(reduced, 1)
        cache.set(count, index)
      }
      // The tiny repeated seed beads keep their simplified geometry even in a portrait.
      if (n instanceof T.InstancedMesh) {
        geometry.setIndex(index)
        return
      }
      // Keep both ranges in one GPU buffer. Three only frees the index attached at disposal.
      const full = geometry.index.count
      const triangles = count > 65535 ? new Uint32Array(full + indices) : new Uint16Array(full + indices)
      triangles.set(geometry.index.array)
      triangles.set(index.array, full)
      geometry.setIndex(new T.BufferAttribute(triangles, 1))
      geometry.setDrawRange(full, indices)
      levels.push([geometry, full, indices])
    })
    let close = false
    return (portrait: boolean) => {
      if (portrait === close) return
      close = portrait
      for (const [geometry, full, travel] of levels) geometry.setDrawRange(close ? 0 : full, close ? full : travel)
    }
  }
}

// Locate the original 128-point jaw loop again after vertex cache optimisation.
function join(model: T.Group, skin: Skin, head: Awaited<ReturnType<typeof createHead>>, neck: T.Object3D) {
  const mesh = model.getObjectByName('RamaBody')!
  const eye = v().fromArray(mesh.userData.eyes)
  const face = head.skull.getObjectByName('Rama · face and neck') as T.Mesh
  const normal = face.geometry.attributes.normal
  const vertices = face.geometry.attributes.position
  const { position, skinIndex, skinWeight } = skin.geometry.attributes
  const slot = skin.skeleton.bones.indexOf(neck as T.Bone)
  const p = v(),
    d = v()
  const links: [number, number][] = mesh.userData.jaw.map((i: number) => {
    p.fromBufferAttribute(vertices, i).multiplyScalar(fit.scale).add(eye)
    let best = -1,
      dist = 1e-7
    for (let k = 0; k < position.count; k++) {
      if (Math.abs(position.getY(k) - p.y) > 0.00032) continue
      const r = d.fromBufferAttribute(position, k).distanceToSquared(p)
      if (r < dist) {
        best = k
        dist = r
      }
    }
    if (best < 0) throw Error('The travel rig and the neck use different landmarks.')
    position.setXYZ(best, p.x, p.y, p.z)
    skinIndex.setXYZW(best, slot, 0, 0, 0)
    skinWeight.setXYZW(best, 1, 0, 0, 0)
    return [i, best]
  })
  mesh.userData.collar = links
  head.matchSkin(model)
  // The travel frame faces forward. Both rest normals use the same coordinates.
  for (const [i, k] of links) {
    p.fromBufferAttribute(skin.geometry.attributes.normal, k)
    normal.setXYZ(i, p.x, p.y, p.z)
  }
  model.updateMatrixWorld(true)
  head.root.rotation.y = -fit.turn
  head.root.position.copy(neck.worldToLocal(eye)).sub(d.copy(head.skull.position).applyQuaternion(head.root.quaternion))
  neck.add(head.root)
  return links
}

export async function body(features = portrait, quiver = true) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const [{ scene: model }, { wardrobe }, head, hands] = await Promise.all([
    loader.loadAsync(frame),
    palette(8),
    createHead(features),
    createHands(),
  ])
  const palmsMaterial = wardrobe.get('RamaSkin')!.clone()
  palmsMaterial.name = 'Palms'
  wardrobe.set('Palms', palmsMaterial)
  let skin!: Skin
  let palms!: Skin
  model.traverse((n) => {
    if (!(n instanceof T.Mesh)) return
    const pieces = n.material.name.split('_')
    const m = wardrobe.get(pieces.pop()!)!
    n.userData.layer = pieces[0]
    if (n.userData.layer === 'Quiver') n.visible = quiver
    if (n.userData.layer === 'Mantle') n.visible = false
    n.material = m
    if (m.name === 'RamaSkin') skin = n as Skin
    if (m.name === 'Palms') {
      palms = n as Skin
      palms.visible = false
    }
    n.castShadow = n.receiveShadow = true
    n.frustumCulled = false
  })
  const bone = (name: string) => model.getObjectByName(name) as T.Bone
  const pelvis = bone('Pelvis'),
    spine = bone('Spine'),
    chest = bone('Chest'),
    neck = bone('Neck'),
    cervical = bone('Cervical')
  skin.material.roughness = 1.15
  // The packed directions occupy part of the 16-bit range. The muscle deltas use unit normals.
  skin.geometry.normalizeNormals()
  const collar = join(model, skin, head, neck)
  head.drapeOver(quiver ? bone('Quiver') : undefined)
  hands.matchSkin(model)
  if (features === portrait) await palmPose(hands, 'archery')
  model.add(hands.group)
  const noise = sootField()
  const eyes = v().fromArray(model.getObjectByName('RamaBody')!.userData.eyes)
  const disposeSkin = await skinLighting(model, skin.material.map, noise, eyes)
  const face = head.skull.getObjectByName('Rama · face and neck') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  if (features === portrait)
    fitBrows(
      face,
      head.skull.getObjectByName('Rama · brows and lashes') as T.Mesh<T.BufferGeometry, T.MeshLambertMaterial>,
      'rama',
    )
  // Each half of the neck sees different neighbours. Share one curvature across the joint.
  const throat = face.geometry.attributes.skinBend
  const shoulders = skin.geometry.attributes.skinBend
  for (const [i, k] of collar) {
    const bend = (throat.getX(i) + shoulders.getX(k)) / 2
    throat.setX(i, bend)
    shoulders.setX(k, bend)
  }
  const tilt = q()
  const gaze = v(),
    axis = v()
  const pivot = pelvis.position.clone()
  function pose(
    x: number,
    y: number,
    z: number,
    hips: T.Euler,
    lean: T.Euler,
    body: T.Euler,
    look: T.Quaternion,
    pitch: number,
  ) {
    pelvis.position.set(x, y + pivot.y, z)
    pelvis.rotation.copy(hips)
    spine.rotation.copy(lean)
    chest.rotation.copy(body)
    // Tilt the shoulder line in the aiming plane, independent of torso yaw.
    if (pitch !== 0) {
      axis.copy(transverse).applyQuaternion(tilt.copy(pelvis.quaternion).invert())
      pelvis.quaternion.premultiply(tilt.setFromAxisAngle(transverse, 0.126 * pitch))
      spine.quaternion.premultiply(tilt.setFromAxisAngle(axis, 0.672 * pitch))
    }
    neck.quaternion
      .copy(tilt.copy(pelvis.quaternion).multiply(spine.quaternion).multiply(chest.quaternion))
      .invert()
      .multiply(look)
    // Split the twist across the throat to preserve its cross section in a full draw.
    cervical.quaternion.identity().slerp(neck.quaternion, 0.5)
  }
  return {
    model,
    head,
    face,
    neck,
    chest,
    pelvis,
    spine,
    skin,
    hands,
    bone,
    pose,
    wardrobe,
    palms,
    eyes(dt: number, time: number, draw: number, kick: number, closed: number) {
      // A small change in fixation precedes the slower turn of the head.
      const scan = 0.024 * Math.tanh(Math.sin(time * 1.54) * 5)
      gaze.set(scan * (1 - draw), -0.024 - 0.011 * draw, -1).applyAxisAngle(up, fit.turn)
      head.update(dt, time, draw, kick, gaze)
      if (closed > 0) {
        const pose = face.morphTargetInfluences!
        pose[0] = Math.max(closed, pose[0])
      }
    },
    dispose() {
      head.dispose()
      disposeSkin()
      noise.dispose()
    },
  }
}
export type Body = Awaited<ReturnType<typeof body>>

// Local joint transforms avoid a scene traversal at every IK iteration.
export function locate(node: T.Object3D, model: T.Object3D, p: T.Vector3, r?: T.Quaternion) {
  r?.identity()
  for (let n: T.Object3D | null = node; n && n !== model; n = n.parent) {
    p.applyQuaternion(n.quaternion).add(n.position)
    r?.premultiply(n.quaternion)
  }
  return p
}

// The wrist and heel each determine a circle of solutions for the middle joint.
// A pole selects the anatomical side. Preserve the elbow plane as the forearm rolls.
export function chain(model: T.Group, a: T.Bone, b: T.Bone, c: T.Bone, arm: boolean) {
  const u = b.position.clone().normalize(),
    w = c.position.clone().normalize()
  const across = v().crossVectors(u, w).normalize()
  const upper = b.position.length(),
    lower = c.position.length()
  const upperAxis = v(),
    foreAxis = v(),
    axis = v(),
    reach = v(),
    hinge = v(),
    spin = q(),
    world = q(),
    base = q(),
    joint = q()
  const pivot = v(),
    bend = v(),
    end = v(),
    temp = v(),
    socket = a.position.clone(),
    tug = v()
  const baseDirection = v()
  function orient(rotation: T.Quaternion, from: T.Vector3, to: T.Vector3, influence: number) {
    // Swing from the rotated shoulder or hip. A world-axis swing twists a raised deltoid inside out.
    rotation.setFromUnitVectors(baseDirection.copy(from).applyQuaternion(world), to).multiply(world)
    temp.copy(across).applyQuaternion(rotation)
    const turn = Math.atan2(to.dot(hinge.crossVectors(temp, axis)), temp.dot(axis))
    rotation.premultiply(spin.setFromAxisAngle(to, turn * influence))
  }
  function solve(target: T.Vector3, pole: T.Vector3, last?: T.Quaternion) {
    a.position.copy(socket)
    locate(a.parent!, model, pivot.copy(socket), world)
    reach.subVectors(target, pivot)
    const distance = reach.length()
    const extension = upper + lower - 0.0011
    if (arm && distance > extension) {
      tug.copy(reach).multiplyScalar((distance - extension) / distance)
      pivot.add(tug)
      a.position.add(tug.applyQuaternion(base.copy(world).invert()))
    }
    const d = T.MathUtils.clamp(distance, Math.abs(upper - lower) + 0.001, extension)
    reach.normalize()
    const projection = (upper ** 2 - lower ** 2 + d * d) / (2 * d)
    const height = Math.sqrt(Math.max(0, upper ** 2 - projection ** 2))
    temp.copy(pole).addScaledVector(reach, -reach.dot(pole)).normalize()
    bend.copy(pivot).addScaledVector(reach, projection).addScaledVector(temp, height)
    end.copy(pivot).addScaledVector(reach, d)
    upperAxis.subVectors(bend, pivot).normalize()
    foreAxis.subVectors(end, bend).normalize()
    axis.crossVectors(upperAxis, foreAxis).normalize()
    orient(base, u, upperAxis, arm ? 0.46 : 0.55)
    orient(joint, w, foreAxis, arm ? 0.76 : 0.72)
    a.quaternion.copy(world).invert().multiply(base)
    b.quaternion.copy(base).invert().multiply(joint)
    if (last) c.quaternion.copy(joint).invert().multiply(last)
    else c.quaternion.identity()
  }
  return { solve, pivot, bend, end, upper, lower, axis: foreAxis }
}
