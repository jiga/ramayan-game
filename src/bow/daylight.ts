import * as T from 'three'
import { unpack } from '../reflections'
import baked from './daylight.bin?url'
import { deckHeight } from './physics'

// The bake uses these same gains. Reduce the double stain from multiplying two dark stone colours.
export const response = { colorPower: 0.78, sun: 1.75, sky: 2.8 }
export const grid = {
  origin: [-3, deckHeight + 0.025, -7],
  size: [25, 11, 37],
  pitch: 0.25,
}

// The exporter and renderer use the same traversal order. Each instance gets its own samples.
export function solids(scene: T.Scene) {
  const meshes: T.Mesh[] = []
  scene.traverse((mesh) => {
    if (mesh instanceof T.Mesh && mesh.castShadow && !Array.isArray(mesh.material)) meshes.push(mesh)
  })
  return meshes
}

// Two texture regions hold indirect light and the direct glow of visible windows.
// RGB uses square-root encoding. The first alpha channel stores how much sky is visible.
const staticVertex = `
  uniform highp sampler2D dayMap;
  uniform int dayStart, dayStride;
  vec4 daylightAtVertex(){
    int index = dayStart + gl_VertexID;
    #ifdef USE_INSTANCING
      index += gl_InstanceID * dayStride;
    #endif
    ivec2 size = textureSize(dayMap,0);
    ivec2 uv = ivec2(index%size.x,index/size.x);
    vec4 indirect = texelFetch(dayMap,uv,0);
    vec3 glow = texelFetch(dayMap,uv+ivec2(0,size.y/2),0).rgb;
    return vec4(8.*(glow*glow+dayBounce*indirect.rgb*indirect.rgb),indirect.a);
  }
`

// Six filtered directions cover the bridge. Sample each skinned vertex after its joints move.
const actorVertex = `
  uniform highp sampler3D dayGrid;
  uniform vec3 gridOrigin, gridSize;
  uniform float gridPitch;
  vec3 fromSide(vec3 uv, float side){
    vec3 light = texture(dayGrid,vec3(uv.xy,(uv.z+side)/6.)).rgb;
    return 8.*light*light;
  }
  vec4 onActor(vec3 p, vec3 n){
    vec3 local = (p-gridOrigin)/gridPitch;
    vec3 cell = clamp(local, vec3(0.), gridSize-1.);
    // A free arrow leaves the probe volume within the first part of its flight.
    float influence = 1. - smoothstep(0.,4.,length(cell-local));
    vec3 uv = (cell+.5)/gridSize;
    vec3 weight = n*n;
    vec3 light = weight.x * fromSide(uv,n.x<0.?3.:0.)
               + weight.y * fromSide(uv,n.y<0.?4.:1.)
               + weight.z * fromSide(uv,n.z<0.?5.:2.);
    return vec4(light*(dayBounce*influence),1.);
  }
`

// The sun comes first. Keep the two portrait lights off the city and preserve the live point lights.
const sunlight = T.ShaderChunk.lights_fragment_begin.replace('i < NUM_DIR_LIGHTS', 'i < 1').replace(
  'getDirectionalLightInfo( directionalLight, directLight );',
  `
    getDirectionalLightInfo( directionalLight, directLight );
    directLight.color *= ${response.sun};
  `,
)

function materialHook(material: T.MeshStandardMaterial, uniforms: Record<string, T.IUniform>, actor: boolean) {
  const earlier = material.onBeforeCompile.bind(material)
  const key = material.customProgramCacheKey() + (actor ? '-probe' : '-daylight')
  material.customProgramCacheKey = () => key
  material.onBeforeCompile = (shader, renderer) => {
    earlier(shader, renderer)
    Object.assign(shader.uniforms, uniforms)
    const vertex = actor
      ? `vec4 dayPoint = vec4(transformed,1.);
         #ifdef USE_INSTANCING
           dayPoint = instanceMatrix * dayPoint;
         #endif
         dayLight = onActor((modelMatrix * dayPoint).xyz, normalize(transformedNormal * mat3(viewMatrix)));`
      : 'dayLight = daylightAtVertex();'
    shader.vertexShader =
      'varying vec4 dayLight;uniform float dayBounce;\n' +
      (actor ? actorVertex : staticVertex) +
      shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n' + vertex)

    if (!actor) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <lights_physical_fragment>',
          `
          vec3 stone = pow(max(diffuseColor.rgb,vec3(0.)),vec3(${response.colorPower}));
          diffuseColor.rgb = mix(stone,diffuseColor.rgb,metalnessFactor);
          #include <lights_physical_fragment>
        `,
        )
        .replace('#include <lights_fragment_begin>', sunlight)
        .replace(
          '#include <lights_fragment_maps>',
          `
          #include <lights_fragment_maps>
          // Edge samples can extrapolate past the triangle under multisampling.
          float skyOpen = mix(.23,1.,sqrt(clamp(dayLight.a,0.,1.)));
          irradiance *= ${response.sky}*skyOpen;
          iblIrradiance *= ${response.sky}*skyOpen;
          radiance *= ${response.sky}*mix(.5,1.,skyOpen);
        `,
        )
    }
    shader.fragmentShader =
      'varying vec4 dayLight;\n' +
      shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        'irradiance += clamp(dayLight.rgb,0.,8.);\n#include <lights_fragment_end>',
      )
  }
}

export async function loadDaylight() {
  const file = await fetch(baked)
  if (!file.ok) throw new Error('The light map for the archery scene did not load.')
  if (!baked.endsWith('.gzip')) return new Uint8Array(await file.arrayBuffer())
  return unpack(file)
}

function textures(count: number, binary: Uint8Array) {
  const [w, h, d] = grid.size
  const probeBytes = w * h * d * 6 * 4
  if (binary.length !== count * 7 + probeBytes) throw new Error('Rebuild the light for the archery scene.')

  const width = 1024,
    rows = Math.ceil(count / width)
  const data = new Uint8Array(width * rows * 8)
  data.set(binary.subarray(0, count * 4))
  const volume = binary.slice(count * 4, count * 4 + probeBytes)
  // The second region stores RGB on disk. Leave the spare alpha byte empty on the GPU.
  for (let read = count * 4 + probeBytes, write = width * rows * 4; read < binary.length; read += 3, write += 4) {
    data[write] = binary[read]
    data[write + 1] = binary[read + 1]
    data[write + 2] = binary[read + 2]
  }
  const map = new T.DataTexture(data, width, 2 * rows)
  const probes = new T.Data3DTexture(volume, w, h, d * 6)
  probes.minFilter = probes.magFilter = T.LinearFilter
  map.needsUpdate = probes.needsUpdate = true
  return { map, probes }
}

export function daylight(scene: T.Scene, binary: Uint8Array) {
  const meshes = solids(scene)
  const bounce = { value: 1 }
  scene.userData.bounce = bounce
  const samples = (mesh: T.Mesh) =>
    mesh.geometry.getAttribute('position').count * (mesh instanceof T.InstancedMesh ? mesh.count : 1)
  const { map, probes } = textures(
    meshes.reduce((n, mesh) => n + samples(mesh), 0),
    binary,
  )
  // The bow shares source materials with towers and banners. Give each world draw its own light binding.
  const lit = new Set<T.MeshStandardMaterial>()
  scene.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh) || !(mesh.material instanceof T.MeshStandardMaterial)) return
    const original = mesh.material
    const material = original.clone()
    material.onBeforeCompile = original.onBeforeCompile
    const key = original.customProgramCacheKey()
    material.customProgramCacheKey = () => key
    mesh.material = material
    lit.add(material)
  })
  let start = 0
  for (const mesh of meshes) {
    if (mesh.material instanceof T.MeshStandardMaterial) {
      materialHook(
        mesh.material,
        {
          dayMap: { value: map },
          dayStart: { value: start },
          dayStride: { value: mesh.geometry.getAttribute('position').count },
          dayBounce: bounce,
        },
        false,
      )
    }
    start += samples(mesh)
  }

  const actorUniforms = {
    dayGrid: { value: probes },
    dayBounce: bounce,
    gridOrigin: { value: new T.Vector3(...grid.origin) },
    gridSize: { value: new T.Vector3(...grid.size) },
    gridPitch: { value: grid.pitch },
  }
  return {
    illuminate(root: T.Object3D) {
      root.traverse((node) => {
        if (!(node instanceof T.Mesh)) return
        for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
          if (!(material instanceof T.MeshStandardMaterial) || lit.has(material)) continue
          lit.add(material)
          materialHook(material, actorUniforms, true)
        }
      })
    },
    dispose() {
      map.dispose()
      probes.dispose()
    },
  }
}
