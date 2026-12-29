import * as T from 'three'
import { skinBend } from '../../rama/skin'
import type { createHands } from '../../rama/hands'
import palm from '../foes/palm.bin?url'

// All hands share one scan. The archer can lower his hand between shots. Guides use only the gesture poses.
export async function palmPose(
  hands: Pick<Awaited<ReturnType<typeof createHands>>, 'group' | 'skin'>,
  use: 'archery' | 'gesture',
) {
  const hand = hands.group.getObjectByName('hook') as T.Mesh
  const g = hand.geometry
  const vertices = g.attributes.position.count
  const count = vertices * 3
  const bytes = await (await fetch(palm)).arrayBuffer()
  if (bytes.byteLength !== 29 * vertices) throw Error('Rebuild the gesture for the current hand')
  for (const name of ['position', 'normal'] as const) {
    const attribute = (index: number) => {
      const start = index * count * 3
      const values =
        name === 'position' ? new Int16Array(bytes, start, count) : new Int8Array(bytes, start + count * 2, count)
      const scale = name === 'position' ? 0.00001 : 1 / 127
      return new T.BufferAttribute(
        Float32Array.from(values, (v) => v * scale),
        3,
      )
    }
    const bend = attribute(1)
    if (use === 'archery') {
      const rest = g.attributes[name]
      for (let i = 0; i < count; i++) bend.array[i] -= rest.getComponent(Math.floor(i / 3), i % 3)
      g.morphAttributes[name]!.push(bend)
      continue
    }
    const open = attribute(0)
    const arc = attribute(2)
    // The halfway pose follows a curved path so the fingertips do not shorten as they curl.
    for (let i = 0; i < count; i++) {
      arc.array[i] -= 0.5 * (open.array[i] + bend.array[i])
      bend.array[i] -= open.array[i]
    }
    g.setAttribute(name, open)
    g.morphAttributes[name] = [bend, arc]
  }
  const exposure = new Uint8Array(bytes, 9 * count)
  if (use === 'archery') {
    // Keep the same weight array the string solver already drives.
    hand.morphTargetInfluences!.push(0)
    g.setAttribute(
      '_restLight',
      new T.Uint8BufferAttribute(
        exposure.filter((_, i) => i % 2 === 1),
        1,
        true,
      ),
    )
  } else {
    g.setAttribute('_contact', new T.Uint8BufferAttribute(exposure, 2, true))
    hand.updateMorphTargets()
    skinBend(g)
  }
  const material = hands.skin
  const compile = material.onBeforeCompile.bind(material)
  const label = material.customProgramCacheKey()
  material.customProgramCacheKey = () => label + '-' + use
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer)
    const mix =
      use === 'archery'
        ? 'mix(exposure,_restLight,morphTargetInfluences[6])'
        : 'mix(_contact.x,_contact.y,morphTargetInfluences[0])'
    const attribute = use === 'archery' ? 'attribute float _restLight;\n' : ''
    shader.vertexShader =
      attribute +
      shader.vertexShader.replace(
        '#include <morphtarget_vertex>',
        `#include <morphtarget_vertex>
      #ifdef USE_MORPHTARGETS
        exposure=${mix};
      #endif
    `,
      )
  }
}
