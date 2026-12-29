import { imageMap } from '../maps'
import * as T from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import vanaraUrl from '../setu/assets/vanara.glb?url'
import roughStone from '../landscape/basalt-Diffuse.webp'
import roughDetail from '../landscape/basalt-nor_gl.webp'
import roughness from '../landscape/basalt-arm.webp'
import cirrus from '../landscape/indigo.webp'
import moon from '../landscape/lunar.webp'
import sky from '../landscape/bow-sky.webp'
import cloudMap from '../landscape/twilight.webp'
import frieze from '../landscape/sandstone.webp'
import canopy from '../landscape/canopy.webp'
import shore from '../landscape/shore.glb?url'
import cape from '../landscape/cape.glb?url'
import reef from '../landscape/reef.glb?url'
import rocks from '../landscape/rocks.glb?url'
import brushUrl from '../landscape/brush.glb?url'
import spectrum from '../landscape/swell.bin?url'

// Keep every surface local. The build also runs without an HTTP server.
const files = import.meta.glob<string>('./assets/*.webp', { eager: true, import: 'default' })

async function image(name: string, src = files['./assets/' + name + '.webp']) {
  const map = await imageMap(src)
  if (/Color|Diffuse|relief$|sky|frieze|canopy/.test(name)) map.colorSpace = T.SRGBColorSpace
  if (name !== 'sky') {
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.anisotropy = 4
  }
  return map
}

async function scanned(name: string, strength: number, roughness: number) {
  const [map, arm, normalMap] = await Promise.all(
    ['Diffuse', 'arm', 'nor_gl'].map((channel) => image(name + '-' + channel)),
  )
  return new T.MeshStandardMaterial({
    vertexColors: true,
    map,
    roughnessMap: arm,
    aoMap: arm,
    normalMap,
    normalScale: new T.Vector2(strength, strength),
    roughness,
  })
}

const metalMaps = () => [image('Metal048C-Color'), image('Metal048C-Roughness'), image('Metal048C-NormalGL')] as const
const rosewood = () => scanned('rosewood_veneer_02', 0.48, 0.73)
const thread = () => new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.77, side: T.DoubleSide })

function gold(map: T.Texture, roughnessMap: T.Texture, normalMap: T.Texture) {
  return new T.MeshStandardMaterial({
    vertexColors: true,
    map,
    metalness: 0.91,
    roughness: 0.97,
    roughnessMap,
    normalMap,
    normalScale: new T.Vector2(1.3, 1.3),
  })
}

const fittings = () => [scanned('brown_leather', 0.59, 0.89), image('relief'), image('relief-normal')] as const

function relief(map: T.Texture, normalMap: T.Texture, metal: T.MeshStandardMaterial) {
  return new T.MeshStandardMaterial({
    vertexColors: true,
    map,
    metalness: 0.76,
    roughness: 1.45,
    roughnessMap: metal.roughnessMap,
    normalMap,
    normalScale: new T.Vector2(0.72, 0.72),
  })
}

// A traveller carries the same weapon through every region. Load only its material maps.
export async function loadWeaponSurfaces() {
  const [color, rough, normal, wood, leather, pattern, detail] = await Promise.all([
    ...metalMaps(),
    rosewood(),
    ...fittings(),
  ])
  const metal = gold(color, rough, normal)
  return { gold: metal, wood, leather, thread: thread(), relief: relief(pattern, detail, metal) }
}
export type WeaponSurfaces = Awaited<ReturnType<typeof loadWeaponSurfaces>>

export async function palaceSurfaces() {
  const [stone, sculpture, map, roughnessMap, normalMap] = await Promise.all([
    scanned('red_sandstone_wall', 0.76, 0.98),
    image('frieze', frieze),
    ...metalMaps(),
  ])
  return {
    stone,
    frieze: new T.MeshStandardMaterial({
      vertexColors: true,
      map: sculpture,
      roughness: 0.79,
      bumpMap: sculpture,
      bumpScale: 0.055,
    }),
    gold: gold(map, roughnessMap, normalMap),
  }
}
export type PalaceSurfaces = Awaited<ReturnType<typeof palaceSurfaces>>

// Both approaches to Lanka use the same quay, masonry and flag materials.
export async function fortSurfaces() {
  const models = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const [palace, boulders, rock, detail, age, wood] = await Promise.all([
    palaceSurfaces(),
    models.loadAsync(rocks),
    image('basalt-Diffuse', roughStone),
    image('basalt-nor_gl', roughDetail),
    image('basalt-arm', roughness),
    rosewood(),
  ])
  return {
    ...palace,
    boulders: boulders.scene,
    basalt: new T.MeshStandardMaterial({
      vertexColors: true,
      map: rock,
      normalMap: detail,
      aoMap: age,
      roughnessMap: age,
      roughness: 0.69,
    }),
    wood,
    thread: thread(),
  }
}
export type FortSurfaces = Awaited<ReturnType<typeof fortSurfaces>>

export async function loadSurfaces() {
  const models = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const [
    [wall, headland, ledge, brush, vanara],
    slopes,
    horizon,
    moonlight,
    streaks,
    clouds,
    leaves,
    palace,
    leather,
    map,
    normalMap,
  ] = await Promise.all([
    Promise.all([shore, cape, reef, brushUrl, vanaraUrl].map(async (src) => (await models.loadAsync(src)).scene)),
    fetch(spectrum).then((response) => response.arrayBuffer()),
    image('sky', sky),
    image('sky', moon),
    image('sky', cirrus),
    image('sky', cloudMap),
    image('canopy', canopy),
    fortSurfaces(),
    ...fittings(),
  ])
  return {
    ...palace,
    moon: moonlight,
    streaks,
    clouds,
    vanara,
    wall,
    headland,
    ledge,
    brush,
    slopes,
    sky: horizon,
    leaves,
    leather,
    relief: relief(map, normalMap, palace.gold),
    gem: new T.MeshPhysicalMaterial({
      vertexColors: true,
      metalness: 0.26,
      roughness: 0.15,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
    }),
  }
}
export type Surfaces = Awaited<ReturnType<typeof loadSurfaces>>
