import * as T from 'three'
import { tau } from '../../bow/art'
import { loadWeaponSurfaces, type WeaponSurfaces } from '../../bow/surfaces'
import { body, detail } from './body'
import { feet } from './feet'
import { arms } from './arms'
import { sash } from './silk'
import { rolling } from './roll'
import { weaveCloth } from '../foes/robes'
import type { Floor, Hero, HeroMotion } from '../contract'

const { smoothstep: smooth } = T.MathUtils

export async function createHero(
  surface: Floor | Promise<Floor>,
  exileCloth?: Promise<T.Texture>,
): Promise<Hero & { materials: WeaponSurfaces; closeUp: (active: boolean) => void }> {
  const [actor, optimize, materials, fabric, floor] = await Promise.all([
    body(),
    detail(),
    loadWeaponSurfaces(),
    exileCloth,
    surface,
  ])
  if (fabric) {
    // Keep the bow and the archer's wrist protection. The brothers meet Hanuman with bare upper arms.
    const dress = actor.wardrobe
    weaveCloth(dress.get('ShoulderWrap')!, fabric, ['bark', 0xffad65], 1.08)
    weaveCloth(dress.get('DuskSilk')!, fabric, ['bark', 0xee8647], 0.68)
    weaveCloth(dress.get('Kausheya')!, fabric, ['bark', 0xfc9650], 0.54)
    weaveCloth(dress.get('Ochre')!, fabric, ['bark', 0xfc9650], 0.54)
    actor.model.traverse((n) => {
      if (n.userData.layer === 'Band') n.visible = false
    })
  }
  const root = new T.Group()
  root.name = 'Rama'
  root.add(actor.model)
  const legs = feet(actor, floor)
  const gear = arms(actor, materials)
  const cloth = sash(actor, legs, floor)
  const closeUp = optimize(root)
  const hips = new T.Euler(),
    spine = new T.Euler(),
    chest = new T.Euler()
  const look = new T.Quaternion(),
    angle = new T.Euler()
  const support = rolling(actor, floor, gear.tip)
  let carry = 0,
    started = false
  function animate(m: HeroMotion) {
    const { time, action, dt } = m
    const { bob, phase, weight, run, roll, settled, down } = legs.place(root, m)
    const wave = Math.cos(phase * tau)
    const turn = wave * weight
    const breath = Math.cos(time * 1.63 + 0.13 * Math.sin(time * 0.73))
    const relaxed = m.weapon === 'bow' && action === 'move' ? 1 - weight : 0
    carry = started ? T.MathUtils.damp(carry, relaxed, 10, dt) : relaxed
    if (dt > 0) started = true
    const air = !m.grounded ? smooth(m.age, 0, 0.173) : 0
    const arch = action === 'draw' ? smooth(m.age, 0, 0.14) : action === 'release' ? 1 - smooth(m.phase, 0.33, 1) : 0
    const strike = action === 'cut' || action === 'reverse' || action === 'heavy'
    const effort = strike ? Math.sin(Math.PI * m.phase) : 0
    const counter = action === 'guard' || action === 'parry' ? smooth(m.age, 0, 0.128) : 0
    const stumble = action === 'hurt' ? Math.sin(m.phase * Math.PI) : 0
    const bladeTurn =
      action === 'heavy'
        ? -0.181 * effort
        : effort * Math.sin((m.phase - 0.458) * Math.PI * 2.15) * (action === 'reverse' ? -1 : 1)
    const twist = (-1.368 - 0.171 * m.draw) * arch + 0.731 * bladeTurn - 0.171 * turn + 0.146 * counter
    const lean =
      -0.137 * weight - 0.108 * run - 0.19 * effort + 0.27 * stumble - 0.08 * counter - 0.151 * air - 0.121 * settled
    const bowHead = down * smooth(m.phase, 0.36, 0.917)
    const drink = action === 'heal' ? smooth(m.phase, 0.22, 0.509) * (1 - smooth(m.phase, 0.61, 0.893)) : 0
    const bend = lean - 1.302 * roll - 0.196 * down - 0.611 * bowHead
    hips.set(bend * 0.167, twist * 0.25 + 0.126 * turn, 0.049 * turn, 'YXZ')
    spine.set(0.378 * bend + 0.006 * breath, twist * 0.35, -0.041 * turn, 'YXZ')
    chest.set(0.455 * bend + 0.007 * breath, twist * 0.4, -0.027 * turn + 0.106 * stumble, 'YXZ')
    look.setFromEuler(
      angle.set(
        -0.038 +
          0.011 * breath +
          0.051 * carry -
          0.129 * weight -
          1.343 * roll -
          0.27 * settled +
          0.1 * stumble -
          1.279 * bowHead,
        0.016 * Math.sin(0.72 * time) + 0.201 * carry + 0.293 * bladeTurn,
        0.021 * turn - 0.018 * carry,
        'YXZ',
      ),
    )
    if (arch) look.slerp(aim.setFromEuler(angle.set(m.pitch, 0.068, 0, 'XYZ')), arch)
    look.multiply(aim.setFromAxisAngle(nod, 0.246 * drink - 0.214 * settled))
    actor.pose(0.031 * turn, bob, 0.071 * run, hips, spine, chest, look, m.pitch * arch)
    legs.solve()
    gear.pose(m, phase, weight, bob, roll, settled, down, arch)
    actor.eyes(dt, time, arch * m.draw, stumble, Math.max(settled, drink * 0.87, bowHead))
    support(action === 'roll' ? m.phase : 0, roll, m.grounded)
    cloth(m, roll, down)
  }
  const aim = new T.Quaternion()
  const nod = new T.Vector3(1, 0, 0)
  animate({
    time: 0,
    dt: 0,
    forward: 0,
    side: 0,
    vertical: 0,
    grounded: true,
    age: 0,
    phase: 0,
    action: 'move',
    weapon: 'sword',
    pitch: 0,
    draw: 0,
  })
  return {
    root,
    closeUp,
    materials,
    stance: {
      pelvis: actor.pelvis,
      ankles: [actor.bone('AnkleL'), actor.bone('AnkleR')],
      toes: [actor.bone('ToeL'), actor.bone('ToeR')],
    },
    animate,
    base: gear.base,
    tip: gear.tip,
    nock: gear.nock,
    point: gear.point,
    head: actor.head.skull,
    footfall: legs.footfall,
    dispose() {
      actor.dispose()
      gear.dispose()
    },
  }
}
