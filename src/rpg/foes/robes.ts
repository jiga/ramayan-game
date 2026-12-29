import { imageMap } from '../../maps'
import * as T from 'three'
import type { Body } from '../hero/body'
import type { Person } from './likeness'
import atlasURL from './weave.webp?url'

const weave = {
  bark: [0, 0.5],
  hide: [0.5, 0.5],
  cotton: [0, 0],
  silk: [0.5, 0],
}

type Thread = keyof typeof weave
type Bolt = [Thread, number]

const cloth: Record<Person, { drape: Bolt; waist: Bolt; fold: Bolt; border: Bolt }> = {
  hermitage: {
    drape: ['cotton', 0xffe2a6],
    waist: ['bark', 0xbd7149],
    fold: ['cotton', 0xd89860],
    border: ['bark', 0xa25630],
  },
  ayodhya: {
    drape: ['hide', 0xf5e3cf],
    waist: ['bark', 0xe0bc88],
    fold: ['bark', 0xf8e6cd],
    border: ['hide', 0xe5c09b],
  },
  dandaka: {
    drape: ['bark', 0xe1be98],
    waist: ['hide', 0xffe7c4],
    fold: ['bark', 0xd09364],
    border: ['bark', 0x487760],
  },
  lanka: { drape: ['silk', 0xfaffff], waist: ['silk', 0x2a7094], fold: ['silk', 0x285677], border: ['silk', 0xe5a846] },
}

export async function clothMap() {
  const atlas = await imageMap(atlasURL)
  atlas.colorSpace = T.SRGBColorSpace
  atlas.anisotropy = 6
  return atlas
}

// The four materials share one texture. Reflect each tile within its own quadrant.
export function weaveCloth(m: T.MeshStandardMaterial, atlas: T.Texture, [type, colour]: Bolt, repeat: number) {
  const silk = type === 'silk'
  m.map = atlas
  m.color.setHex(colour)
  m.metalnessMap = m.normalMap = m.roughnessMap = null
  m.metalness = silk ? 0.19 : 0.015
  m.roughness = silk ? 0.47 : type === 'hide' ? 0.723 : 0.89
  m.customProgramCacheKey = () => 'arboreal-cloth'
  m.onBeforeCompile = (shader) => {
    shader.uniforms.panel = { value: new T.Vector2(...weave[type]) }
    shader.uniforms.repeats = { value: repeat }
    shader.fragmentShader =
      'uniform vec2 panel;uniform float repeats;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      vec2 clothUV=vec2(vMapUv.y,vMapUv.x*repeats);
      vec2 repeatUV=abs(fract(.5*clothUV)*2.-1.);
      vec2 samplePoint=panel+.019+.462*repeatUV;
      vec3 thread=textureGrad(map,samplePoint,dFdx(clothUV)*.462,dFdy(clothUV)*.462).rgb;
      diffuseColor.rgb*=thread;
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      // A shallow relief follows the grain and fades under a distant camera.
      float weaveHeight=dot(thread,vec3(.24,.54,.22));
      vec3 tx=dFdx(-vViewPosition),ty=dFdy(-vViewPosition);
      vec3 u=cross(ty,normal),v=cross(normal,tx);
      float den=dot(tx,u);
      float width=1.-smoothstep(.001,.005,max(length(tx),length(ty)));
      vec3 warp=(u*dFdx(weaveHeight)+v*dFdy(weaveHeight))*sign(den)/max(abs(den),1.e-14);
      normal=normalize(normal-clamp(warp*.00065,vec3(-.23),vec3(.23))*width);
    `,
        )
  }
}

export function dressGuide({ model, wardrobe }: Body, role: Person, atlas: T.Texture) {
  const king = role === 'lanka'
  const bolts = cloth[role]
  const garment = (name: string, detail: Bolt, repeat: number) => weaveCloth(wardrobe.get(name)!, atlas, detail, repeat)
  garment('ShoulderWrap', bolts.drape, 1.08)
  garment('DuskSilk', bolts.waist, 0.68)
  garment('Kausheya', bolts.fold, 0.54)
  garment('Ochre', bolts.fold, 0.54)
  garment('Brocade', bolts.border, 0.38)
  if (!king) {
    for (const name of ['Engraving', 'ChasedGold', 'Antique']) {
      const mat = wardrobe.get(name)!
      mat.metalness = 0.12
      mat.metalnessMap = null
      mat.roughness = 0.89
      mat.roughnessMap = null
      mat.normalScale.setScalar(0.27)
      mat.color.setHex(name === 'Engraving' ? 0x71462d : 0x9a6238)
    }
  }
  model.traverse((n) => {
    if (!(n instanceof T.Mesh)) return
    if (!king && n.userData.layer === 'Band') n.visible = false
    if (!king && n.userData.layer === 'Cuff' && n.material.name === 'Engraving') {
      n.material = n.material.clone()
      weaveCloth(n.material, atlas, role === 'hermitage' ? ['cotton', 0xb76343] : ['hide', 0xc9a98d], 0.46)
    }
    if (n.userData.layer === 'Mantle' && (role === 'hermitage' || role === 'ayodhya')) {
      n.visible = true
      n.material = n.material.clone()
      n.material.side = T.DoubleSide
      weaveCloth(n.material, atlas, role === 'ayodhya' ? ['bark', 0xf8e1c9] : ['cotton', 0xffedc7], 1.13)
    } else if (king && !n.userData.layer && n.material.name === 'Rudraksha') {
      n.material = wardrobe.get('ChasedGold')!
    }
  })
}
