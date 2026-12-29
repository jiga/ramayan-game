import { clothMap, dressGuide } from './robes'
import * as T from 'three'
import { createRama } from '../../epic/flight/royal'
import { createSita } from '../../epic/trail/sita'
import { body, detail } from '../hero/body'
import { decorate } from './guideDress'
import type { Region } from '../contract'
import { shawl } from './shawl'
import { envoy } from './envoy'
import { coat, coatMap, guardHairs } from '../../leap/hero/coat'
import { strength } from '../../leap/hero/strength'
import { linen } from '../../leap/hero/mission'
import { chapters } from '../campaign'
import { features, complexionOf, likeness, type Person } from './likeness'
import { posture } from './posture'
import { palmPose } from '../hero/fingers'
import { groom } from './beard'

const dress: Record<Person, { height: number; build: number }> = {
  hermitage: { height: 0.958, build: 0.865 },
  ayodhya: { height: 0.99, build: 0.908 },
  dandaka: { height: 0.988, build: 0.938 },
  lanka: { height: 1.026, build: 1.06 },
}

function silk(material: T.MeshStandardMaterial, hex: number) {
  const tint = new T.Color(hex)
  material.customProgramCacheKey = () => 'cloth-of-the-companions'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.dye = { value: tint }
    shader.fragmentShader =
      'uniform vec3 dye;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float value=dot(diffuseColor.rgb,vec3(.423,.416,.161));
      diffuseColor.rgb=dye*clamp(value/.412,.096,1.47);
    `,
      )
  }
}

export async function groundedHanuman(role: 'kishkindha' | 'shore' | 'grove' | 'pampa', root = new T.Group()) {
  root.name = 'Hanuman'
  const court = role === 'kishkindha'
  const cloth = role === 'pampa' ? 0xcd793e : 0xf1e9d6
  const [pose, optimize, fur] = await Promise.all([createRama(), detail(), coatMap()])
  strength(pose.root)
  const detailLevel = optimize(pose.root)
  const host = pose.root
  host.rotation.y = Math.PI
  host.scale.set(1.096, 1.006, 1.092)
  root.add(host)
  root.updateMatrixWorld(true)
  const scalp = host.getObjectByName('Rama · face and neck')!.parent!
  let chest!: T.SkinnedMesh<T.BufferGeometry, T.MeshStandardMaterial>
  const neck = host.getObjectByName('Neck')!
  if (court) {
    decorate('kishkindha', root, scalp)
    await shawl(root, 'kishkindha')
  }
  const seen = new Set<T.Material>()
  host.traverse((n) => {
    if (!(n instanceof T.Mesh) || seen.has(n.material)) return
    const mat = n.material as T.MeshStandardMaterial
    seen.add(mat)
    if (mat.name === 'RamaSkin') {
      complexionOf(mat, 'kishkindha')
      chest = n as T.SkinnedMesh<T.BufferGeometry, T.MeshStandardMaterial>
    }
    if (court) {
      if (mat.name === 'ShoulderWrap' || mat.name === 'DuskSilk') silk(mat, 0xd1211b)
      if (mat.name === 'Kausheya' || mat.name === 'Ochre') silk(mat, 0xc22618)
    } else {
      if (['ShoulderWrap', 'DuskSilk', 'Kausheya', 'Ochre'].includes(mat.name)) linen(mat, cloth)
      if (['ChasedGold', 'Antique', 'Engraving', 'Hide'].includes(mat.name)) {
        mat.metalness = 0.128
        mat.roughness = 0.894
        mat.map = null
        mat.normalScale.setScalar(0.39)
        mat.color.setHex(mat.name === 'Antique' ? 0x976437 : 0x7f4626)
      }
    }
  })
  const speak = await envoy(scalp, court)
  coat(chest.material, fur)
  guardHairs(chest)
  function animate(time: number, talk: number, listener?: T.Vector3) {
    const t = time + 3.96
    detailLevel(talk > 0.25 || role === 'grove')
    const quiet = role === 'grove' || role === 'pampa'
    pose.animate(t, quiet ? 0.125 + 0.623 * talk : 0.07 + 0.21 * talk + 0.12 * talk * Math.sin(4.3 * t))
    neck.rotation.y = 0.087 * Math.cos(t * 1.04) * (1 - 0.56 * talk)
    neck.rotation.z = 0.033 * Math.sin(t * 0.94)
    speak(t, quiet ? 0.13 * talk : talk, listener)
  }
  animate(0, 0)
  return {
    root,
    animate,
    dispose: pose.dispose,
    offering: pose.offering,
    eyeHeight: 1.706,
    headroom: court ? 0.355 : 0.177,
  }
}

export async function ally(region: Region, exileCloth?: Promise<T.Texture>) {
  const root = new T.Group()
  root.name = chapters[region].guide
  if (region === 'sarayu') {
    const sita = await createSita('standing', 'hermitage')
    sita.root.rotation.y = Math.PI
    root.add(sita.root)
    return {
      root,
      eyeHeight: 1.506,
      headroom: 0.133,
      animate(t: number, talk: number, listener?: T.Vector3) {
        sita.animate(t, 0.158 + 0.173 * talk * (0.5 + 0.5 * Math.sin(4.13 * t)), listener, talk)
        sita.root.rotation.y = Math.PI + 0.029 * Math.sin(1.819 * t)
      },
      dispose() {},
    }
  }
  if (region === 'shore' || region === 'kishkindha') return groundedHanuman(region, root)
  const role = region
  const design = dress[role]
  const [actor, optimize, textiles] = await Promise.all([
    body(features(role), role === 'dandaka'),
    detail(),
    exileCloth ?? clothMap(),
  ])
  const { model, head, face, skin, hands, palms } = actor
  const skull = head.skull
  model.scale.set(design.build, design.height, (design.height + design.build) * 0.5)
  root.add(model)
  root.updateMatrixWorld(true)
  const { speakAt, skinAt } = likeness(skull, role)
  const whiskers = groom(skull, role, skinAt)
  for (const mat of [skin.material, palms.material, hands.skin, face.material]) complexionOf(mat, role)
  dressGuide(actor, role, textiles)
  const detailLevel = optimize(model)
  decorate(role, model, skull)
  await Promise.all([shawl(root, role), role !== 'ayodhya' && palmPose(hands, 'gesture')])
  const stance = posture(actor, root, role)
  const animate = (t: number, talk: number, listener?: T.Vector3) => {
    detailLevel(talk > 0.25)
    const weight = stance(t, talk, listener)
    speakAt(weight, t, talk)
    whiskers(weight)
  }
  animate(0, 0)
  const eyeHeight = skull.getWorldPosition(new T.Vector3()).y
  return { root, animate, eyeHeight, headroom: role === 'lanka' ? 0.27 : 0.218, dispose: actor.dispose }
}
