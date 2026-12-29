import { Vector3 } from 'three'
import type { Landscape, Layout, Solid } from '../contract'
import { field, type fields } from './ground'
import Survey from './survey.worker?worker&inline'
import { groundMesh } from './path'
import { horizon } from './horizon'
import { forest, batches } from './forest'
import { crags } from './crags'
import { meadow } from './green'
import { climate } from './weather'
import { pools } from './water'
import { occlusion } from './occlusion'

// A half-metre grid needs 230,337 height and surface samples. Transfer their buffers once.
async function survey(layout: Layout) {
  let worker: Worker | undefined
  try {
    const task = (worker = new Survey())
    const data = await new Promise<ReturnType<typeof fields>>((resolve, reject) => {
      task.onmessage = (event) => resolve(event.data)
      task.onerror = (event) => {
        event.preventDefault()
        reject(event.error)
      }
      task.onmessageerror = reject
      task.postMessage(layout)
    })
    return field(layout, data)
  } catch {
    // Some offline viewers disable workers.
    return field(layout)
  } finally {
    worker?.terminate()
  }
}

export const createTerrain: Landscape = async (scene, layout, sun, mobile) => {
  const terrain = await survey(layout)
  const shade = new Float32Array(terrain.height.length).fill(1)
  const solids: Solid[] = []
  const clock = { value: 0 },
    player = new Vector3()
  const patches = batches(scene, clock)
  const contact = occlusion()
  const weather = climate(scene, terrain, layout, clock, mobile)
  const [pool] = await Promise.all([
    pools(scene, terrain, clock, player, mobile),
    horizon(scene, terrain, sun, clock, weather),
    crags(scene, terrain, solids, patches.emit, clock),
  ])
  const sunlight = await forest(terrain, shade, solids, patches.emit, mobile, sun)
  await Promise.all([
    groundMesh(scene, terrain, shade, sunlight, pool.wet, contact.uniforms),
    meadow(terrain, solids, patches.emit, mobile, clock, player),
  ])
  return {
    floor: terrain.floor,
    surface: terrain.surface,
    water: terrain.water,
    solids,
    shade: contact.shade,
    update(time, _dt, position, camera) {
      clock.value = time
      weather.update(time)
      player.copy(position)
      contact.update(camera.position)
      patches.update(camera)
      pool.update(camera)
    },
    dispose() {
      pool.dispose()
      terrain.altitudes.dispose()
      weather.noise.dispose()
    },
  }
}
