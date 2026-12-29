import * as T from 'three'
import { createHero } from '../rpg/hero'
import { createFoe } from '../rpg/foes'
import { ally, groundedHanuman } from '../rpg/foes/allies'
import { clothMap } from '../rpg/foes/robes'
import { createSita } from '../epic/trail/sita'
import { artwork, place, signet } from '../epic/court/art'
import { release } from '../release'
import type { Entry } from './notes'

export type Figure = {
  root: T.Group
  step: (time: number, step: number) => void
  dispose: () => void
  top: number
}
const standing = { age: 3, phase: 0, grounded: true, vertical: 0, forward: 0, side: 0 }
const floor = () => 0
export async function model(entry: Entry, index: number): Promise<Figure> {
  const { id } = entry
  const { look } = entry.views[index]
  if (id === 'sita') {
    const seated = look === 'grove' || look === 'oath'
    const sita = await createSita(seated ? 'seated' : 'standing', look as Parameters<typeof createSita>[1])
    sita.root.rotation.y = Math.PI
    if (look === 'grove') {
      const ring = place(sita.palm, signet(await artwork(), 'ring'), -0.02944, 0.03548, 0.00127, 0.01741)
      ring.rotation.set(0.48175, 0, -0.19076, 'ZXY')
    }
    return {
      root: sita.root,
      top: seated ? 1.049 : 1.639,
      step(t) {
        sita.animate(t, look === 'oath' ? 0.64 : 0.079)
      },
      dispose() {},
    }
  }
  if (id === 'rama') {
    const hero = await createHero(floor, look === 'exile' ? clothMap() : undefined)
    hero.closeUp(true)
    const draw = look === 'draw'
    const step = (time: number, dt: number) =>
      hero.animate({
        ...standing,
        time,
        dt,
        weapon: 'bow',
        action: draw ? 'draw' : 'move',
        pitch: 0,
        draw: draw ? 1 : 0,
      })
    // Settle the bow into its actual carry or anchor position before the first frame.
    for (let i = 0; i < 96; i++) step(i / 120, 1 / 120)
    return { root: hero.root, top: 1.94, step, dispose: hero.dispose }
  }
  if (id === 'hanuman' || id === 'hermitage' || id === 'ayodhya' || id === 'dandaka' || id === 'lanka') {
    const guide =
      id === 'hanuman' ? await groundedHanuman(look === 'courtVanara' ? 'kishkindha' : 'shore') : await ally(id)
    return {
      root: guide.root,
      top: guide.eyeHeight + guide.headroom,
      step(t) {
        guide.animate(t, 0.54)
      },
      dispose: guide.dispose,
    }
  }
  const foe = await createFoe(id, floor)
  const step = (time: number, dt: number) => foe.animate({ ...standing, time, dt, action: 'move', enraged: false })
  step(0.6, 1 / 60)
  foe.root.updateMatrixWorld(true)
  const top = new T.Box3().setFromObject(foe.root, true).max.y
  return { root: foe.root, top, step, dispose: foe.dispose }
}

export function remove(item: Figure) {
  item.root.removeFromParent()
  item.dispose()
  release(item.root)
}
