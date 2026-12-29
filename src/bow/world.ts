import * as T from 'three'
import { yieldToBrowser } from '../scheduling'
import { daylight } from './daylight'
import { siege } from './fire'
import { bridge } from './bridge'
import { islands, seaMist } from './islands'
import { coast } from './coast'
import { loadFort, seaFort } from './citadel'
import { atmosphere, moonDirection } from './ocean'
import { waterField } from './hydro'
import { surfaces } from './contacts'
import type { Surfaces } from './surfaces'

function light(scene: T.Scene) {
  scene.fog = new T.FogExp2(0x9b6953, 0.00356)
  scene.environmentIntensity = 0.241
  const sun = new T.DirectionalLight(0xffc181, 2.75)
  sun.target.position.set(0, 4, -95)
  sun.position.set(58, 28.124, -258)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.bias = -0.00024
  sun.shadow.normalBias = 0.024
  sun.shadow.camera.left = sun.shadow.camera.bottom = -63
  sun.shadow.camera.right = sun.shadow.camera.top = 63
  sun.shadow.camera.near = 2
  sun.shadow.camera.far = 299
  sun.shadow.camera.updateProjectionMatrix()
  const fill = new T.DirectionalLight(0xd0ddf9, 2.25)
  fill.position.set(0.91, 1.24, -1.65)
  fill.target.position.set(0, -0.64, -0.14)
  fill.castShadow = true
  fill.shadow.mapSize.set(2048, 2048)
  fill.shadow.bias = -0.00013
  fill.shadow.normalBias = 0.00089
  Object.assign(fill.shadow.camera, { left: -1.18, right: 1.18, top: 1.46, bottom: -1.46, near: 0.1, far: 5.8 })
  fill.shadow.camera.updateProjectionMatrix()
  const rim = new T.DirectionalLight(0xffd287, 6.48)
  rim.target.position.set(0, -0.59, -0.14)
  // Light from the upper cloud bank grazes the shoulders above the moon.
  rim.position
    .copy(moonDirection)
    .add(new T.Vector3(0.245, 0.566, 0.012))
    .setLength(3.1)
    .add(rim.target.position)
  rim.castShadow = true
  rim.shadow.mapSize.set(1536, 1536)
  rim.shadow.bias = -0.00012
  rim.shadow.normalBias = 0.00092
  Object.assign(rim.shadow.camera, { left: -1.25, right: 1.25, top: 1.46, bottom: -1.46, near: 0.1, far: 5.8 })
  rim.shadow.camera.updateProjectionMatrix()
  scene.add(sun, sun.target, fill, fill.target, rim, rim.target, new T.HemisphereLight(0xacc8ff, 0x763c24, 0.354))
}

function shoreline(scene: T.Scene, s: Surfaces, density: T.Data3DTexture) {
  light(scene)
  const water = waterField()
  const ocean = atmosphere(scene, s, water, density)
  const foliage = coast(scene, s)
  const mist = islands(scene, s, density)
  const spray = seaMist(scene, density)
  return { water, ocean, foliage, mist, spray }
}

// The light map exporter needs the same scene order in a synchronous build.
export function buildWorld(
  scene: T.Scene,
  s: Surfaces,
  density: T.Data3DTexture,
  { water, ocean, foliage, mist, spray } = shoreline(scene, s, density),
  flags = seaFort(scene, s),
) {
  const lamps = bridge(scene, s, density)
  const haze = siege(scene, density)
  let now = 0
  return {
    water,
    restoreGraphics: ocean.restoreGraphics,
    trace: surfaces(scene, water, () => now),
    update(time: number) {
      now = time
    },
    // Water contacts use the clock on every step. The scenery only needs the final pose.
    beforeRender() {
      ocean.update(now)
      flags(now)
      haze(now)
      lamps(now)
      foliage(now)
      mist(now)
      spray(now)
    },
    dispose: ocean.dispose,
  }
}

export async function createWorld(scene: T.Scene, surfaces: Surfaces, density: T.Data3DTexture, lightMap: Uint8Array) {
  const coast = shoreline(scene, surfaces, density)
  await yieldToBrowser()
  const flags = await loadFort(scene, surfaces)
  await yieldToBrowser()
  const world = buildWorld(scene, surfaces, density, coast, flags)
  const lighting = daylight(scene, lightMap)
  return {
    ...world,
    illuminate: lighting.illuminate,
    dispose() {
      lighting.dispose()
      world.dispose()
    },
  }
}
