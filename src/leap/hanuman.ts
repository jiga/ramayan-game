import * as T from 'three'
import { yieldToBrowser } from '../scheduling'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import characterUrl from './hero/hanuman.glb?url'
import { cheekHair, coat, coatMap, flightCoat } from './hero/coat'
import { characterPigment, pigment } from './hero/portrait'
import { fitMuscles, shade } from './hero/surface'
import { bodyMotion } from './hero/pose'
import { silk } from './hero/silk'
import { crest, linen, withoutCrown } from './hero/mission'
import { eyeMap, expression, flightTilt, gaze } from './hero/expression'

let source: T.Group
let hair: T.Texture
let atlas: T.Texture
let iris: T.Texture
let ready: Promise<void> | undefined

export function preloadHanuman() {
  return (ready ??= Promise.all([new GLTFLoader().loadAsync(characterUrl), eyeMap(), characterPigment(), coatMap()])
    .then(async ([asset, map, fur, hue]) => {
      hair = hue
      atlas = fur
      iris = map
      source = asset.scene
      const bodies: T.SkinnedMesh[] = []
      source.traverse((node) => {
        if (node instanceof T.SkinnedMesh && node.material.name === 'Skin') bodies.push(node)
      })
      for (const node of bodies) {
        await yieldToBrowser()
        flightCoat(node)
        fitMuscles(node)
        await yieldToBrowser()
        const head = source.getObjectByName('Head')!.getWorldPosition(new T.Vector3())
        const align = new T.Matrix4()
          .makeRotationX(-flightTilt)
          .multiply(new T.Matrix4().makeTranslation(-head.x, -head.y, -head.z))
        expression(node.geometry, align)
        cheekHair(source.getObjectByName('Head')!, node.geometry, align)
        node.updateMorphTargets()
      }
    })
    .catch((error) => {
      // The player can open the flight again after a failed network request.
      ready = undefined
      throw error
    }))
}

export function makeHanuman(plain = false) {
  const hero = new T.Group()
  const model = clone(source)
  model.scale.setScalar(1.97)
  hero.add(model)
  let textile!: T.MeshStandardMaterial, mane!: T.MeshStandardMaterial
  let muscles!: number[]
  model.traverse((node) => {
    if (node instanceof T.Mesh) {
      // The host adds scene-specific fog. Keep that shader change out of the source model.
      if (plain && node instanceof T.SkinnedMesh) withoutCrown(node)
      node.material = shade(node.material)
      if (node.material.name === 'Mane') mane = node.material
      if (plain && (node.material.name === 'Vermilion' || node.material.name === 'Saffron')) linen(node.material)
      node.castShadow = node.receiveShadow = true
      if (node.material.name === 'Skin') {
        coat(node.material, hair)
        pigment(node.material, atlas)
        muscles = node.morphTargetInfluences!
      }
      if (node.material.name === 'Vermilion') {
        textile = node.material.clone()
        textile.onBeforeCompile = node.material.onBeforeCompile
        textile.vertexColors = false
        if (!plain) textile.color.setRGB(1.61, 1.21, 1.13)
        else textile.customProgramCacheKey = node.material.customProgramCacheKey
      }
    }
  })
  if (plain) crest(model.getObjectByName('Head')!, mane, true)
  const look = gaze(model.getObjectByName('Head')!, iris, muscles, true)
  const pose = bodyMotion(hero, model, muscles)
  const scarves = [-1, 1].map((side) => silk(side, textile, model))
  model.add(...scarves.map((s) => s.mesh))
  // Settle the cloth in the coastal breeze before the first visible frame.
  let tick = -32
  function animate(t: number, bank: number, pitch: number, boost: number, airSpeed = 25, impact = 0, clearance = 8) {
    look(t, 0, impact)
    const now = Math.round(t * 120)
    if (tick > now || now - tick > 120) tick = now - 1
    while (tick < now) {
      const time = ++tick / 120
      const wake = pose(time, bank, pitch, boost, airSpeed, impact, clearance)
      for (const cloth of scarves) cloth.update(wake)
    }
  }
  animate(0, 0, 0, 0, 0)
  return { hero, animate }
}
