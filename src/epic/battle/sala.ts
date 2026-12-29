import * as T from 'three'
import { glow, tau, vec } from '../../bow/art'
import { Batch, jewel } from '../../bow/shape'
import { grove } from './land'
import type { Range } from './range'

export async function sala(range: Range) {
  const { scene, s, halo, hud } = range
  const row = Array.from({ length: 7 }, (_, i) => vec(0.05, -0.09, -4.85 - i * 2.52))
  await grove(range, row)
  const mark = new Batch()
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8
    mark.add(s.gold, jewel(vec(0, 0.119, 0), 0.027, 0.087, 0.023).rotateZ(a), 0xffbd5c)
  }
  const fire = new T.MeshBasicMaterial({ color: new T.Color(6, 2.3, 0.15), vertexColors: true })
  mark.add(fire, new T.TorusGeometry(0.132, 0.008, 8, 48))
  mark.add(fire, jewel(vec(), 0.045))
  const notch = mark.build('The mark on the first sal')
  notch.position.copy(row[0]).add(vec(0.107, 0, 0.47))
  notch.rotation.y = 0.25
  notch.add(glow(halo, 0xffbd30, 0.8))
  scene.add(notch)
  const rings = row.map((p, i) => {
    const node = new T.Group()
    node.position.copy(p)
    const light = glow(halo, 0xffa41b, 2.3)
    light.position.set(0.39, 0, 0.346)
    node.add(light)
    scene.add(node)
    const target = range.target('Sal ' + (i + 1), node, 0.395, (shot, point) => {
      if (shot.hits !== i + 1) return
      target.active = false
      range.score = shot.hits
      range.chip(shot, point)
      if (i === 6) range.end(true, 'Seven sal trees', 'One arrow passes through all seven. Sugriva trusts Rama.', 1.47)
      if (shot.hits < Math.floor(1 + 6 * Math.min(1, shot.charge / 0.985))) return 'pierce'
    })
    target.pickable = i === 0
    return { target, light }
  })
  let lastShot = 0
  range.phase = 'pierce'
  return () => {
    if (range.shots !== lastShot) {
      lastShot = range.shots
      range.score = 0
      rings.forEach(({ target }) => {
        target.active = true
      })
    }
    for (const { target, light } of rings) light.visible = !target.active
    const retry = !range.result && lastShot > 0 && !range.volley.arrows.length
    if (retry) rings[0].target.active = true
    notch.visible = !range.score || retry
    hud.goal = 'Sal trees  ' + range.score + ' / 7'
    hud.hint = retry ? 'Try again. Hold until the ring fills.' : 'Aim at the gold notch. Hold for a full draw.'
    if (range.result) hud.hint = ''
  }
}
