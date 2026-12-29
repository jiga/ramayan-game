import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createHead } from '../../rama/head'
import { skinLighting } from '../../rama/skin'
import { sootField } from '../../bow/fire'
import fit from '../../rama/fit.json'
import standing from './royal.glb?url'
import { palette } from '../../rama/palette'

type Skin = T.SkinnedMesh<T.BufferGeometry, T.MeshStandardMaterial>

// Packing changes the vertex order. Locate and join the original 128 points under the jaw.
function collar(body: Skin, head: Awaited<ReturnType<typeof createHead>>, jaw: number[]) {
  const face = head.skull.getObjectByName('Rama · face and neck') as T.Mesh
  head.skull.updateMatrix()
  const { position, skinWeight, skinIndex } = body.geometry.attributes
  const tips = face.geometry.attributes.position
  const p = new T.Vector3(),
    q = new T.Vector3()
  const neck = body.skeleton.bones.findIndex((b) => b.name === 'Neck')
  return jaw.map((top) => {
    p.fromBufferAttribute(tips, top).applyMatrix4(head.skull.matrix)
    let best = -1,
      nearest = 1e-7
    for (let i = 0; i < position.count; i++) {
      if (Math.abs(position.getY(i) - p.y) > 0.00032) continue
      const d = q.fromBufferAttribute(position, i).distanceToSquared(p)
      if (d < nearest) {
        nearest = d
        best = i
      }
    }
    if (best < 0) throw new Error('Rama’s collar does not match the head.')
    position.setXYZ(best, p.x, p.y, p.z)
    skinIndex.setXYZW(best, neck, 0, 0, 0)
    skinWeight.setXYZW(best, 1, 0, 0, 0)
    return [top, best]
  })
}

export async function createRama() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const [pose, { wardrobe, jaw }, head] = await Promise.all([loader.loadAsync(standing), palette(4), createHead()])
  const model = pose.scene
  let skin!: Skin
  model.traverse((node) => {
    if (!(node instanceof T.Mesh)) return
    node.material = wardrobe.get(node.material.name)!
    node.receiveShadow = node.castShadow = true
    node.frustumCulled = false
    if (node.material.name === 'RamaSkin') skin = node as Skin
  })
  const body = model.getObjectByName('RamaBody')!
  body.userData.collar = collar(skin, head, jaw)
  head.matchSkin(model)
  // Calm air at court lets the longer locks fall down the back.
  const locks = head.skull.getObjectByName('Rama · swept hair and topknot') as T.Mesh
  const hair = locks.geometry.attributes.position
  for (let i = 0; i < hair.count; i++) {
    const z = hair.getZ(i)
    if (z < 0.156) continue
    const length = z - 0.156
    const angle = Math.min(1.16, length / 0.221)
    const tip = length - 0.221 * angle
    const y = hair.getY(i)
    hair.setY(i, y - 0.228 * (1 - Math.cos(angle)) - tip * Math.sin(angle))
    hair.setZ(i, 0.156 + 0.221 * Math.sin(angle) + tip * Math.cos(angle) + 0.13 * y * Math.sin(angle))
  }
  const neck = model.getObjectByName('Neck')!
  const torso = model.getObjectByName('Torso')!
  const pelvisHeight = torso.position.y
  const joint = neck.position.clone().add(torso.position)
  head.root.position.copy(joint).negate()
  neck.add(head.root)
  const root = new T.Group()
  root.name = 'Rama in namaste'
  root.add(model)
  model.rotation.y = Math.PI - fit.turn
  skin.geometry.computeBoundingBox()
  const sole = skin.geometry.boundingBox!.min.y
  model.position.copy(torso.position).setY(sole).applyQuaternion(model.quaternion).negate()
  const grain = sootField()
  const disposeSkin = await skinLighting(root, skin.material.map, grain)
  model.updateMatrixWorld(true)
  function anchor(name: string, parent: T.Object3D, height: number, z: number) {
    const node = new T.Group()
    node.name = name
    node.position.copy(parent.worldToLocal(new T.Vector3(0, height, z)))
    node.rotation.y = -model.rotation.y
    parent.add(node)
    return node
  }
  anchor('CrownAnchor', neck, 1.749, 0.02)
  anchor('GarlandAnchor', torso, 1.487, 0.032)
  // The outer edge of the fingers is 334 mm forward of the root. Allow 48 mm for the jewel.
  const offering = anchor('Offering', torso, 1.402, 0.382)

  const face = head.skull.getObjectByName('Rama · face and neck') as T.Mesh
  const gaze = new T.Vector3()
  let previous = 0
  function animate(time: number, blessing: number) {
    const dt = T.MathUtils.clamp(time - previous, 0, 1 / 30)
    const bow = T.MathUtils.smoothstep(blessing, 0, 1)
    const breath = Math.sin(time * 2.054)
    previous = time
    torso.position.y = pelvisHeight + 0.0036 * breath
    torso.rotation.x = -0.062 * bow + 0.0028 * breath
    neck.rotation.x = -0.224 * bow - 0.009 * Math.cos(time * 1.272)
    head.update(dt, time, 0, 0, gaze.set(0, -0.087 - 0.13 * bow, -1))
    const pose = face.morphTargetInfluences!
    pose[0] = Math.max(pose[0], T.MathUtils.smoothstep(blessing, 0.382, 0.818))
  }
  animate(0, 0)
  return {
    root,
    offering,
    animate,
    dispose() {
      head.dispose()
      disposeSkin()
      grain.dispose()
    },
  }
}
