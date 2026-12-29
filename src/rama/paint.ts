import * as T from 'three'
import pigments from './pigment.bin?url'

// Use the same mesh names in the paint tool and in the game.
export function surfaceName(mesh: T.Mesh) {
  const group = mesh.parent
  if (group?.name === 'RamaBody' && !Array.isArray(mesh.material)) return mesh.material.name
  return mesh.name
}

// The file holds three signed pigment adjustments per vertex. Lights still act on the painted surface.
export async function loadPaint() {
  const data = (await new T.FileLoader().setResponseType('arraybuffer').loadAsync(pigments)) as ArrayBuffer
  const size = new DataView(data).getUint32(0, true)
  const table: Record<string, [number, number]> = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, size)))
  const gain = new Int8Array(data, 4 + size)
  return (actor: T.Group) => {
    actor.traverse((part) => {
      if (!(part instanceof T.Mesh)) return
      const range = table[surfaceName(part)]
      if (!range) return
      const [offset, count] = range
      const base = part.geometry.getAttribute('color')
      if (base.count !== count) throw new Error('Rebuild the vertex colours for ' + surfaceName(part))
      const color = new Float32Array(3 * count)
      for (let i = 0; i < count; i++) {
        for (let c = 0; c < 3; c++) {
          const k = 3 * i + c
          color[k] = base.getComponent(i, c) * 2 ** (gain[offset + k] / 43)
        }
      }
      part.geometry.setAttribute('color', new T.BufferAttribute(color, 3))
    })
  }
}
