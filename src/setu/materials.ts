import { imageMap } from '../maps'
import { loadVanara } from './crew'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import carvings from '../landscape/sandstone.webp'
import sky from '../landscape/flight-sky.webp'
import brush from '../landscape/brush.glb?url'
import fern from '../landscape/fern.glb?url'
import leaves from '../landscape/canopy.webp'
import canopy from './assets/aerial_grass_rock-color.webp'
import rocks from '../landscape/rocks.glb?url'

export const PITCH = 1.55
export const DECK = 0.27
export const PI = Math.PI
export const TAU = PI * 2
export const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
export const smooth = T.MathUtils.smoothstep
export const lerp = T.MathUtils.lerp

export function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

const local = import.meta.glob<string>('./assets/*.{webp,glb}', {
  query: '?url',
  import: 'default',
  eager: true,
})
const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)

export async function texture(url: string, color = false, flip = true) {
  const map = await imageMap(url, flip)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 4
  if (color) map.colorSpace = T.SRGBColorSpace
  return map
}

async function scan(name: string) {
  const [map, normalMap, orm] = await Promise.all(
    ['color', 'normal', 'orm'].map((channel) =>
      texture(local['./assets/' + name + '-' + channel + '.webp'], channel === 'color'),
    ),
  )
  return { map, normalMap, aoMap: orm, roughnessMap: orm }
}

async function model(url: string) {
  const { scene } = await gltf.loadAsync(url)
  scene.updateMatrixWorld(true)
  scene.traverse((node) => {
    if (node instanceof T.Mesh) {
      node.castShadow = node.receiveShadow = true
      if (node.material.map) node.material.map.anisotropy = 4
    }
  })
  return scene
}

export async function materials() {
  const [
    basalt,
    sandstone,
    sand,
    bark,
    frieze,
    skyline,
    coast,
    boulder,
    wall,
    bush,
    ferns,
    stones,
    forest,
    trees,
    vanara,
  ] = await Promise.all([
    scan('dark_rock_02'),
    scan('old_sandstone_02'),
    scan('coast_sand_02'),
    scan('palm_bark'),
    texture(carvings, true),
    texture(sky, true),
    model(local['./assets/coast_rocks_03.glb']),
    model(local['./assets/coast_rocks_05.glb']),
    model(local['./assets/coastal_cliff_02.glb']),
    model(brush),
    model(fern),
    model(rocks),
    texture(canopy, true),
    texture(leaves, true),
    loadVanara(),
  ])
  return {
    basalt,
    sandstone,
    sand,
    bark,
    frieze,
    skyline,
    coast,
    boulder,
    wall,
    bush,
    ferns,
    stones,
    forest,
    trees,
    vanara,
  }
}
export type Materials = Awaited<ReturnType<typeof materials>>

const rng = seeded(8674)
const values = Array.from({ length: 1024 }, () => rng() - 0.5)
export function noise(x: number, z: number) {
  const i = Math.floor(x),
    j = Math.floor(z),
    u = smooth(x - i, 0, 1),
    w = smooth(z - j, 0, 1)
  const k = i * 13 + j * 47
  return lerp(
    lerp(values[k & 1023], values[(k + 13) & 1023], u),
    lerp(values[(k + 47) & 1023], values[(k + 60) & 1023], u),
    w,
  )
}

// Contact darkening stays visible where the gold inset emits more light than it reflects.
export function contactShadows(material: T.Material, positions: T.Vector3[]) {
  const compile = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.customProgramCacheKey = () => key + '-contact'
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer)
    shader.uniforms.walkers = { value: positions }
    shader.vertexShader =
      'varying vec3 footWorld;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
      vec4 ground=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        ground=instanceMatrix*ground;
      #endif
      footWorld=(modelMatrix*ground).xyz;
      #include <project_vertex>
    `,
      )
    shader.fragmentShader =
      'uniform vec3 walkers[6]; varying vec3 footWorld;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      for(int i=0;i<6;i++){
        vec2 delta=footWorld.xz-walkers[i].xz;
        float heel=1.-smoothstep(.01,.18,abs(footWorld.y-walkers[i].y));
        float core=exp(-dot(delta,delta)*179.)*heel;
        vec2 streak=vec2(dot(delta,vec2(.494,.87)),dot(delta,vec2(-.87,.494)));
        float falloff=1.-smoothstep(-.043,.68,streak.y);
        float occlusion=exp(-streak.x*streak.x*119.)*falloff*smoothstep(-.12,.051,streak.y);
        outgoingLight*=1.-max(core*.78,occlusion*(.155+.18*heel));
      }
      #include <opaque_fragment>
    `,
      )
  }
}
