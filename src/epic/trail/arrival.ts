import * as T from 'three'
import { loadVanara } from '../../setu/crew'
import { Batch, jewel, rod, turn } from '../../bow/shape'
import { vec } from '../../bow/art'
import { groundedHanuman } from '../../rpg/foes/allies'
import { raptor } from '../flight/raptor'
import type { Land } from './land'
import { ease, type Route } from './route'

// Sugriva and Angada retain their separate Vanara court model.
export async function messenger(art: Pick<Land, 'gold'>) {
  const scene = await loadVanara()
  const joint = (name: string) => scene.getObjectByName(name)!
  const hero = new T.Group()
  hero.add(scene)
  scene.scale.setScalar(1.16)
  scene.traverse((n) => {
    if (n instanceof T.Mesh) n.castShadow = n.receiveShadow = true
  })
  const high = joint('Head'),
    chest = joint('Chest'),
    arms = [joint('ArmL'), joint('ArmR')],
    elbows = [joint('ElbowL'), joint('ElbowR')]
  const b = new Batch()
  b.add(
    art.gold,
    turn(
      [
        [0.215, 0.115],
        [0.24, 0.161],
        [0.262, 0.146],
        [0.277, 0.151],
        [0.325, 0.098],
        [0.355, 0.109],
        [0.391, 0.065],
        [0.422, 0.012],
      ],
      27,
    ),
    0xf4bb3e,
  )
  b.add(art.gold, jewel(vec(0, 0.261, 0.145), 0.023, 0.034, 0.014), 0xde1414)
  high.add(b.build('Diadem'))
  const staff = new Batch()
  staff.add(art.gold, rod(vec(0, 0.021, 0), vec(0, 1.126, 0), 0.023, 0.017), 0xe2ac37)
  staff.add(
    art.gold,
    turn(
      [
        [0, 0.043],
        [0.025, 0.088],
        [0.04, 0.149],
        [0.096, 0.217],
        [0.189, 0.23],
        [0.287, 0.157],
        [0.344, 0.058],
        [0.393, 0.042],
      ],
      16,
    ),
    0xe0b141,
  )
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6
    staff.add(art.gold, jewel(vec(0, 0.169, 0.195), 0.03, 0.107, 0.046).rotateY(a), 0xffdd8c)
  }
  const mace = staff.build('Gada')
  mace.position.set(-0.339, 0.019, 0.215)
  mace.rotation.z = 0.025
  hero.add(mace)
  function animate(t: number, bow: number) {
    high.rotation.set(-0.074 + 0.118 * bow + 0.025 * Math.cos(t * 2.1), 0.132 * Math.sin(t * 1.3), 0)
    chest.rotation.x = 0.046 + 0.083 * bow + 0.013 * Math.sin(t * 2.71)
    arms[0].rotation.set(0.023, 0.104, -0.22)
    elbows[0].rotation.set(-0.58 - 0.69 * bow, 0.107, -0.22)
    arms[1].rotation.set(0.058, 0, 0.211)
    elbows[1].rotation.x = -0.533
  }
  return { root: hero, animate, head: high, mace }
}

export async function envoy(route: Route, _art: Land) {
  // At Pampa the player sees Hanuman after he resumes his Vanara form.
  const hanuman = await groundedHanuman('pampa')
  route.teardown.push(hanuman.dispose)
  hanuman.root.rotation.y = Math.PI
  hanuman.root.position.copy(route.point(0, route.end + 3.73, 0.003))
  route.scene.add(hanuman.root)
  route.animations.push((t) =>
    hanuman.animate(t, ease((4.3 - route.camera.position.z - route.end) / 4.3), route.camera.position),
  )
}

export function vulture(route: Route, art: Land, s: number, cliff = false) {
  const bird = raptor(art.gold)
  bird.root.name = cliff ? 'Sampati' : 'Jatayu'
  bird.root.position.copy(route.point(0, s, cliff ? 0.96 : 0.319))
  bird.root.scale.setScalar(cliff ? 1.19 : 0.87)
  bird.root.rotation.order = 'YXZ'
  bird.root.rotation.y = Math.PI + (cliff ? 0.44 : -0.71)
  route.scene.add(bird.root)
  // In Kishkindha 4.63.8–10 Sampati regains reddish wings as he addresses the scouts.
  if (cliff) {
    const chestnut = new T.Color(0x5a1314)
    const copper = new T.Color(0xef7435)
    const tone = new T.Color()
    for (const { arm } of bird.wings)
      arm.traverse((mesh) => {
        if (!(mesh instanceof T.Mesh)) return
        const colours = mesh.geometry.attributes.color
        for (let i = 0; i < colours.count; i++) {
          tone.lerpColors(chestnut, copper, Math.min(1, colours.getZ(i) * 5.1))
          colours.setXYZ(i, tone.r, tone.g, tone.b)
        }
      })
  }
  let speech = 0
  route.animations.push((t, dt) => {
    if (cliff && route.done && -route.camera.position.z >= route.end) speech += dt
    const spread = ease(speech / 1.1)
    if (cliff) {
      bird.root.rotation.y = Math.PI + 0.44 - 0.49 * spread
      for (const { arm, hand } of bird.wings) {
        arm.scale.setScalar(0.043 + 0.83 * spread)
        hand.scale.setScalar(0.05 + 0.95 * ease((speech - 0.31) / 0.81))
      }
    }
    bird.fly(cliff ? 1.9 * speech - 0.54 : t * 1.31, cliff ? 0.56 * spread : 0.041, cliff ? 0.06 : 0.71)
    bird.root.rotation.x = (cliff ? 0.267 : -0.114) + 0.013 * Math.sin(t * 3.4)
    bird.root.rotation.z = cliff ? 0 : 0.108
  })
}
