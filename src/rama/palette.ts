import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { MeshStandardMaterial } from 'three'
import url from './body/palette.glb?url'

async function read() {
  const file = await new GLTFLoader().loadAsync(url)
  const materials: MeshStandardMaterial[] = await file.parser.getDependencies('material')
  return { materials, jaw: file.userData.jaw as number[] }
}

let pending: ReturnType<typeof read> | undefined

// Actors in the same area share the original image sources. Each keeps its own skin and fabric settings.
export async function palette(anisotropy: number) {
  pending ??= read().finally(() => {
    pending = undefined
  })
  const { materials, jaw } = await pending
  const wardrobe = new Map<string, MeshStandardMaterial>()
  for (const original of materials) {
    const material = original.clone()
    material.vertexColors = true
    if (material.map) {
      material.map = material.map.clone()
      material.map.anisotropy = anisotropy
    }
    wardrobe.set(material.name, material)
  }
  return { wardrobe, jaw }
}
