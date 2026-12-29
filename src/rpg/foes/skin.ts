import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { texture } from '../../setu/materials'
import textile from '../../epic/assets/silk.webp'
import leather from '../../bow/assets/brown_leather-nor_gl.webp'
import relief from '../../bow/assets/relief-normal.webp'
import steel from '../../bow/assets/Metal048C-NormalGL.webp'
import pitted from '../../landscape/basalt-nor_gl.webp'
import stoneColor from '../../landscape/basalt-Diffuse.webp'
import stoneRough from '../../landscape/basalt-arm.webp'
import bronzePigment from '../../bow/assets/Metal048C-Color.webp'
import bronzeRough from '../../bow/assets/Metal048C-Roughness.webp'
import carved from '../../bow/assets/relief.webp'
import grain from '../../rama/relief.webp'
import eyePigment from '../../rama/head/iris.webp'
import atlas from './fighters.webp?url'
import { complexion, cornea } from './fighterFace'
import { coat, sculpt } from './sculpt'
import type { Fighter } from '../contract'
import type { Forge } from './arms'

const modelURL = import.meta.glob<string>('./assets/*.glb', { eager: true, import: 'default', query: '?url' })
const templates = new Map<Fighter, Promise<T.Group>>()
const users = new Map<Fighter, number>()
const parser = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
async function surfaceMaps() {
  const [cloth, split, inlay, polish, rock, pores, basalt, rough, alloy, wear, pattern, iris, faces] =
    await Promise.all(
      [
        textile,
        leather,
        relief,
        steel,
        pitted,
        grain,
        stoneColor,
        stoneRough,
        bronzePigment,
        bronzeRough,
        carved,
        eyePigment,
        atlas,
      ].map((url) => texture(url, url === eyePigment || url === atlas)),
    )
  return { cloth, split, inlay, polish, rock, pores, basalt, rough, alloy, wear, pattern, iris, faces }
}
let textures: ReturnType<typeof surfaceMaps> | undefined
const eyes: Record<Fighter, number> = {
  guard: 0xff9d19,
  archer: 0xff892a,
  brute: 0xff4426,
  tataka: 0xff3c06,
  sentinel: 0xffd431,
  khara: 0xff3e03,
  vali: 0xffc868,
  tide: 0x38ffed,
  indrajit: 0xcb49ff,
  ravana: 0xff6b19,
}

export async function dressed(kind: Fighter) {
  const url = modelURL['./assets/' + kind + '.glb']
  if (!url) throw Error('Missing fighter model ' + kind)
  users.set(kind, (users.get(kind) ?? 0) + 1)
  let template = templates.get(kind)
  if (!template) {
    template = parser.loadAsync(url).then(({ scene }) => {
      // Shape each shared rest mesh once. Clones retain their own expression weights.
      let skin: T.SkinnedMesh | undefined, locks: T.Material | undefined
      scene.traverse((n) => {
        if (!(n instanceof T.SkinnedMesh)) return
        const part = n.material.name
        if (part === 'Skin') skin = n
        if (part === 'Locks') locks = n.material
        if (part === 'Skin' || part === 'Locks' || (part === 'Rock' && kind === 'sentinel')) sculpt(n, kind)
      })
      if (kind === 'vali' && skin && locks) coat(skin, locks)
      return scene
    })
    templates.set(kind, template)
  }
  let released = false
  function dispose() {
    if (released) return
    released = true
    const remaining = (users.get(kind) ?? 1) - 1
    if (remaining > 0) users.set(kind, remaining)
    else {
      users.delete(kind)
      templates.delete(kind)
      if (users.size === 0) textures = undefined
    }
  }
  const [origin, maps] = await Promise.all([template, (textures ??= surfaceMaps())]).catch((error) => {
    dispose()
    throw error
  })
  const model = clone(origin)
  const gaze = new T.Vector2()
  let lids: number[] | undefined
  const slots: Record<string, T.MeshStandardMaterial> = {}
  model.traverse((node) => {
    if (!(node instanceof T.SkinnedMesh)) return
    node.castShadow = node.receiveShadow = true
    node.frustumCulled = false
    const m = node.material.clone() as T.MeshStandardMaterial
    const normals = (normal: T.Texture, scale: number) => {
      m.normalMap = normal
      m.normalScale.setScalar(scale)
    }
    switch (m.name) {
      case 'Gilt':
        normals(maps.polish, 1.19)
        m.map = maps.alloy
        m.roughnessMap = maps.wear
        m.envMapIntensity = 1.04
        m.roughness = 1.36
        break
      case 'Chased':
        normals(maps.inlay, 1.116)
        m.map = maps.pattern
        m.roughnessMap = maps.wear
        m.envMapIntensity = 0.98
        m.roughness = 1.56
        m.onBeforeCompile = (shader) => {
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <map_fragment>',
            `
            float patina = smoothstep(.12,.94,texture2D(map,vMapUv).r);
            diffuseColor.rgb *= .465 + .821 * patina;
          `,
          )
        }
        break
      case 'Silk':
        m.bumpMap = maps.cloth
        m.bumpScale = 0.00135
        m.color.multiplyScalar(0.94)
        m.map = maps.cloth
        m.onBeforeCompile = (shader) => {
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <map_fragment>',
            `
            vec3 weave = texture2D(map,vMapUv).rgb;
            float thread = smoothstep(.21,.714,weave.g);
            diffuseColor.rgb *= .581 + .927 * weave.r;
            diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.48,.241,.056),thread * .89);
          `,
          )
        }
        break
      case 'Skin':
        complexion(m, kind, maps.faces, maps.pores)
        lids = node.morphTargetInfluences
        break
      case 'Eyes':
        m.emissive.setHex(eyes[kind])
        m.emissiveIntensity = 2.09
        cornea(m, maps.iris, gaze, kind)
        break
      case 'Leather':
        normals(maps.split, 1.16)
        m.map = maps.pores
        m.color.multiplyScalar(1.37)
        break
      case 'Rock':
        normals(maps.rock, 1.21)
        m.roughnessMap = maps.rough
        m.map = maps.basalt
        m.color.multiplyScalar(2.71)
        break
      case 'Locks':
        m.map = maps.pores
        m.roughness = 0.81
        m.side = T.DoubleSide
        m.onBeforeCompile = (shader) => {
          // The first coordinate runs across each lock. The second follows the hair from root to tip.
          shader.fragmentShader = shader.fragmentShader
            .replace(
              '#include <map_fragment>',
              `
            vec2 strand = vMapUv;
            strand.x += .008*sin(15.*strand.y+21.*strand.x);
            float coarse = texture2D(map, strand*vec2(.105,.004)).r - .544;
            float fine = texture2D(map, strand*vec2(.357,.014)).r - .544;
            float fibre = 6.1*coarse + 4.7*fine;
            diffuseColor.rgb *= clamp(.81+fibre,.22,2.23);
            diffuseColor.rgb += vec3(.014,.007,.003)*max(.0,fibre);
          `,
            )
            .replace(
              '#include <roughnessmap_fragment>',
              `
            #include <roughnessmap_fragment>
            roughnessFactor=clamp(roughnessFactor-.16*fibre,.57,.88);
          `,
            )
            .replace(
              '#include <opaque_fragment>',
              `
              // Follow the strand in view space. A second broad, warm highlight comes from inside the hair.
              #if NUM_DIR_LIGHTS > 0
                vec3 along = dFdy(vViewPosition)*dFdx(vMapUv.x)-dFdx(vViewPosition)*dFdy(vMapUv.x);
                vec3 tangent = along * inversesqrt(max(dot(along,along),1.e-19));
                vec3 view = normalize(vViewPosition);
                vec3 halfAngle = normalize(view + directionalLights[0].direction);
                float tilt = dot(halfAngle,tangent)+.055*fibre;
                float gleam=exp(-112.*(tilt-.058)*(tilt-.058));
                float scatter=exp(-32.*(tilt+.198)*(tilt+.198));
                float grazing=sqrt(max(0.,1.-pow2(dot(view,tangent))));
                vec3 light=directionalLights[0].color;
                float energy=dot(totalDiffuse,vec3(.28,.61,.11));
                float trans=clamp(energy/(.012+dot(diffuseColor.rgb,vec3(.28,.61,.11))),0.,1.);
                outgoingLight+=light*grazing*trans*(vec3(.014,.012,.011)*gleam + .088*sqrt(max(vec3(.0),diffuseColor.rgb))*scatter);
              #endif
              #include <opaque_fragment>
            `,
            )
        }
        break
    }
    slots[m.name] = m
    node.material = m
  })
  const full = (normalMap: T.Texture, roughness: number, metalness: number) => {
    const m = new T.MeshStandardMaterial({
      vertexColors: true,
      normalMap,
      metalness,
      roughness,
      side: T.DoubleSide,
      envMapIntensity: 1.47,
    })
    m.normalScale.setScalar(0.56)
    return m
  }
  const forge: Forge = {
    bronze: slots.Gilt,
    plate: slots.Chased ?? slots.Rock,
    leather: slots.Leather,
    rock: slots.Rock ?? full(maps.rock, 0.87, 0.03),
    steel: full(maps.polish, 0.272, 0.912),
  }
  return { model, forge, slots, gaze, lids, dispose }
}
