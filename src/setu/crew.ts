import { imageMap } from '../maps'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import rig from './assets/vanara.glb?url'
import { coat, coatMap } from '../leap/hero/coat'
import faces from '../rpg/foes/fighters.webp?url'

export async function loadVanara() {
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(rig)
  return groomTroop(scene)
}

// The bridge, forest and gate troops share one lightweight rig. Keep the palms and soles bare.
export async function groomTroop(root: T.Group) {
  const [hair, atlas] = await Promise.all([coatMap(), imageMap(faces)])
  atlas.colorSpace = T.SRGBColorSpace
  atlas.anisotropy = 4
  root.updateMatrixWorld(true)
  root.traverse((part) => {
    if (!(part instanceof T.SkinnedMesh)) return
    const m = part.material as T.MeshStandardMaterial
    if (m.name === 'iris') {
      m.roughness = 0.371
      m.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <lights_physical_fragment>',
          `
          float pigment=dot(diffuseColor.rgb,vec3(.32,.55,.13));
          diffuseColor.rgb*=vec3(.65,.68,.71);
          #include <lights_physical_fragment>
          material.specularColor=vec3(.009+.009*smoothstep(.04,.27,pigment));
        `,
        )
      }
    }
    if (m.name !== 'fur' && m.name !== 'face') return
    const p = part.geometry.attributes.position
    const transform = part.skeleton.bones[0].matrixWorld.clone().multiply(part.skeleton.boneInverses[0])
    const rest = new T.BufferAttribute(new Float32Array(4 * p.count), 4)
    const point = new T.Vector3()
    for (let i = 0; i < p.count; i++) {
      const { x, y, z } = point.fromBufferAttribute(p, i).applyMatrix4(transform)
      const sleeve = 1 - T.MathUtils.smoothstep(Math.abs(x), 0.31, 0.393)
      const ankle = T.MathUtils.smoothstep(y, 0.109, 0.215)
      rest.setXYZW(i, x, y - 1.574, -z, ankle * sleeve * (1 - T.MathUtils.smoothstep(y, 1.425, 1.492)))
    }
    part.geometry.setAttribute('anatomy', rest)
    if (m.name === 'fur') {
      coat(m, hair)
      return
    }
    m.map = atlas
    m.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
        vec3 scout=pelage.xyz;
        float x=abs(scout.x);
        float y=scout.y;
        float eyes=(1.-smoothstep(.013,.022,abs(x-.032)))*(1.-smoothstep(.004,.011,abs(y)));
        float front=(1.-smoothstep(-.114,-.058,scout.z))*(1.-smoothstep(.059,.085,x));
        front*=smoothstep(-.117,-.087,y)*(1.-smoothstep(.036,.057,y));
        float nose=smoothstep(.00,.042,-y);
        float mouth=smoothstep(.042,.065,-y);
        float row=187.-y*2860.+20.*nose+68.*mouth;
        vec2 uv=vec2(326.+scout.x*(2898.-260.*mouth),1254.-row)/1254.;
        vec3 source=texture2D(map,uv).rgb;
        vec3 mean=texture2D(map,uv,2.7).rgb;
        vec3 detail=clamp((source+.012)/(mean+.012),.22,1.74);
        diffuseColor.rgb*=mix(vec3(1.),detail*(.61+.37*clamp(mean/vec3(.46,.21,.096),.28,1.58)),front*(1.-eyes));
        diffuseColor.rgb*=1.-.28*eyes*front;
      `,
      )
    }
    coat(m, hair)
  })
  return root
}
