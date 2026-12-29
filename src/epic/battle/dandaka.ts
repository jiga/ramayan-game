import * as T from 'three'
import { createSita } from '../trail/sita'
import { glow, random, vec } from '../../bow/art'
import { towerKit } from '../../bow/citadel'
import { deckHeight } from '../../bow/physics'
import { Batch, jewel, rod, turn } from '../../bow/shape'
import { broadleaf } from '../../leap/forest'
import { seal } from './armour'
import { grove } from './land'
import type { Range } from './range'
import { warriors } from './warrior'

const { smoothstep } = T.MathUtils

function trap(range: Range, centre: T.Vector3, bark: T.Material) {
  const { s, scene } = range
  const cover = new T.Group()
  const wood = new Batch()
  for (let i = -8; i <= 8; i++) {
    const x = i * 0.238,
      half = Math.sqrt(2.21 ** 2 - x * x)
    wood.add(bark, rod(vec(x, 0, half), vec(x, 0, -half), 0.12, 0.11), 0xb49669, 0.5, 2.5)
  }
  for (const z of [-1.04, 0.97]) {
    wood.add(s.leather, rod(vec(-2, 0.11, z), vec(2, 0.11, z), 0.047, 0.047), 0xa35326)
  }
  cover.position.copy(centre)
  cover.add(wood.build('Timber cover'))
  const latch = seal(range, 0.319, 0xffac12)
  latch.position.set(0, 0.31, 1.44)
  latch.rotation.x = -0.42
  cover.add(latch)
  scene.add(cover)
  return { cover, latch }
}

export async function viradha(range: Range) {
  const centre = vec(0.91, deckHeight, -8.57)
  const bark = await grove(range, [], centre)
  const { cover, latch } = trap(range, centre, bark)
  const giant = warriors(range, 'Viradha')(0.91, -15.27, 3.03)
  const sita = await createSita('standing', 'forest')
  range.scene.add(sita.root)
  const brother = warriors(range, 'Lakshmana')(4.48, -12.66, 1.16)
  const { hud, host } = range
  const wrist = new T.Group()
  wrist.position.set(-0.05, -0.244, 0.093)
  giant.joint.ElbowR.add(wrist)
  const caught = vec()
  let released = Infinity,
    approach = Infinity,
    dropped = Infinity
  range.phase = 'grasp'
  const wards = ['R', 'L'].map((side, i) => {
    const mark = seal(range, 0.143, 0xff9319)
    mark.position.set(i ? 0.018 : -0.018, -0.086, 0.106)
    mark.rotation.x = 0.92
    giant.joint['Elbow' + side].add(mark)
    const target = range.target(i ? 'Left grip' : 'Right grip', mark, 0.49, (shot, point) => {
      target.active = mark.visible = false
      range.chip(shot, point)
      giant.hurt()
      range.score++
      if (!i) {
        caught.copy(sita.root.position)
        released = range.time
      }
      if (range.score === 2) {
        approach = range.time + 0.56
        range.phase = 'lure'
        host.sound('rumble')
      }
    })
    return target
  })
  const body = range.target('Viradha', giant.joint.Chest, 0.956, (shot, point) => {
    range.chip(shot, point)
    host.flash('Arrows cannot defeat him')
  })
  body.pickable = false
  const lock = range.target('Pit cover', latch, 0.39, (shot, p) => {
    lock.active = latch.visible = false
    dropped = range.time
    range.chip(shot, p)
    range.end(true, 'Viradha is free', 'The earth releases Viradha from the curse.', 2.04)
  })
  latch.visible = lock.active = false
  return () => {
    const t = range.time
    const walk = T.MathUtils.clamp(t - approach, 0, 5.41) * 1.51
    const fall = Math.max(0, t - dropped)
    giant.root.position.set(centre.x, deckHeight - 4.905 * fall ** 2, -15.27 + walk)
    giant.pose(range.wall, walk, 0.51 * (1 - smoothstep(t - released, 0, 0.44)))
    cover.position.y = deckHeight - 5.19 * fall ** 2
    cover.rotation.z = 0.37 * fall
    const free = smoothstep(t - released, 0, 1.23)
    if (t < released) {
      wrist.getWorldPosition(caught)
      caught.add(vec(-0.11, -0.88, 0.11))
    }
    sita.root.position.lerpVectors(caught, vec(-3.98, deckHeight, -10.31), free)
    sita.root.rotation.y = -0.26 + 0.94 * free
    sita.animate(range.wall, 0.41 - 0.29 * free)
    const move = smoothstep(t, 0.05, 1.25)
    brother.root.position.x = 4.48 - move * 1.57 + 1.86 * smoothstep(t - approach, 0, 1.64)
    brother.root.rotation.y = -0.88
    brother.pose(range.wall, move * 1.57, wards[1].active ? move : 0)
    if (range.phase === 'grasp') {
      hud.goal = 'Free Sita'
      hud.hint = 'Hit both gold cuffs. Arrows cannot defeat Viradha.'
    } else {
      const close = Math.abs(giant.root.position.z - centre.z) < 1.26
      if (!range.result) {
        lock.active = latch.visible = close
        range.phase = close ? 'pit' : 'lure'
      }
      hud.goal = 'Lead Viradha to the pit'
      hud.hint = close ? 'Shoot the gold knot now.' : 'Wait until his feet reach the cover.'
      hud.progress = Math.max(0, 1 - walk / 8.16)
      if (walk >= 8.11) range.end(false, 'Viradha escapes', 'Shoot the knot while he stands over the pit.')
    }
  }
}

function stronghold(range: Range) {
  const { scene, s } = range
  const wall = new Batch()
  const gold = 0xffd475
  for (const side of [-1, 1]) {
    const x = 4.37 + 2.11 * side
    wall.add(s.stone, new T.BoxGeometry(8.1, 5.1, 2.3).translate(x + 4.1 * side, 0.66, -21.36), 0xc68254, 2, 1.3)
    wall.add(s.frieze, new T.BoxGeometry(8.3, 0.59, 2.56).translate(x + 4.1 * side, 3.27, -21.36), gold, 4)
    wall.add(
      s.stone,
      turn(
        [
          [0, 0.812],
          [0.48, 0.74],
          [0.7, 0.57],
          [4.68, 0.48],
          [5.11, 0.83],
          [5.49, 0.784],
        ],
        9,
      ).translate(x, deckHeight, -19.86),
      0xfab27e,
      1.21,
      2,
    )
  }
  wall.add(s.frieze, new T.BoxGeometry(6.34, 1.21, 2.41).translate(4.37, 4.16, -20.31), gold, 4)
  wall.add(s.wood, new T.BoxGeometry(4.53, 5.32, 0.23).translate(4.37, 0.82, -21.02), 0x55291a)
  const trident = new Batch()
  trident.add(s.gold, rod(vec(0, 0), vec(0, 3.7), 0.083, 0.043), gold)
  trident.add(s.relief, jewel(vec(0, 2.51), 0.21, 0.19, 0.19), gold)
  for (const side of [-1, 1]) {
    trident.wire(
      s.gold,
      gold,
      [vec(0, 2.53), vec(side * 0.46, 2.76), vec(side * 0.53, 3.164), vec(side * 0.47, 3.49)],
      0.068,
    )
    trident.add(s.gold, rod(vec(side * 0.47, 3.48), vec(side * 0.52, 3.94), 0.115, 0.001), gold)
  }
  trident.add(s.gold, rod(vec(0, 3.51), vec(0, 4.26), 0.156, 0.001), gold)
  const spear = trident.build('Shiva’s trident')
  spear.position.set(4.37, deckHeight, -17.72)
  const glowTip = glow(range.halo, 0xff8624, 3.67)
  glowTip.position.y = 3.42
  spear.add(glowTip)
  scene.add(spear, wall.build('Gate of Madhu'))
}

function trunk(range: Range, side: number, bark: T.Material) {
  const { s } = range
  const cut = new Batch()
  const rng = random(28)
  cut.add(bark, rod(vec(-1.96, 0), vec(1.74, 0), 0.235, 0.129), 0xbc7043, 1, 4)
  for (let j = 0; j < 6; j++) {
    const x = 2.13 * rng() - 0.83
    cut.add(bark, rod(vec(x, 0), vec(x + 0.81, j % 2 ? 0.48 : -0.55, rng() - 0.5), 0.093, 0.037), 0xa75c2d)
  }
  const tree = cut.build('Uprooted sal')
  const leaves = broadleaf(s.leaves)
  leaves.position.set(1.52, -0.72, 0)
  leaves.scale.setScalar(1.75)
  const star = seal(range, 0.203)
  star.position.z = 0.22
  tree.add(leaves, star)
  tree.rotation.z = 0.21 * side
  range.scene.add(tree)
  return tree
}

export async function lavana(range: Range) {
  const bark = await grove(range)
  const tower = await towerKit(range.s)
  const dome = tower('tower')
  dome.position.set(4.37, 4.69, -20.32)
  dome.scale.setScalar(2.07)
  range.scene.add(dome)
  stronghold(range)
  const demon = warriors(range, 'Lavana')(-0.51, -13.8, 2.09)
  const { hud, host } = range
  const heart = seal(range, 0.146, 0xffc634)
  heart.position.set(0, 0.172, 0.233)
  demon.joint.Chest.add(heart)
  const target = range.target('Lavana', heart, 0.484, (shot, p) => {
    if (shot.charge < 0.985) {
      host.flash('Draw fully for Vishnu’s arrow')
      range.chip(shot, p)
      return
    }
    heart.visible = target.active = false
    range.strike(target, shot, p)
    demon.hurt(true)
    range.end(true, 'Shatrughna prevails', 'Vishnu’s arrow reaches Lavana before he can take the trident.')
  })
  target.active = heart.visible = false
  const trees = [-1, 1].map((side, i) => {
    const tree = trunk(range, side, bark)
    const mark = range.target('Tree ' + (i + 1), tree, 0.455, (shot, p) => {
      mark.active = tree.visible = false
      range.chip(shot, p)
      if (++range.score === 2) {
        range.phase = 'trident'
        target.active = heart.visible = true
        host.sound('chime')
      }
    })
    mark.duration = 3.45 + i * 1.3
    mark.expire = () => range.end(false, 'The tree strikes', 'Split both trees before you turn to Lavana.')
    return () => {
      const t = Math.max(0, mark.age - mark.duration + 1.62)
      tree.position.set(
        0.96 + side * 2.176 * (1 - t / 1.62),
        2.34 - 1.89 * t + 4.905 * t * (1.62 - t),
        -12.64 + 5.6 * t,
      )
      tree.rotation.z = side * (0.27 + t * 2.8)
    }
  })
  range.phase = 'trees'
  return () => {
    trees.forEach((f) => f())
    const travel = Math.min(1, range.time / 9.86)
    demon.root.position.set(-0.51 + 4.76 * travel, deckHeight, -13.8 - 3.89 * travel)
    demon.pose(range.wall, travel * 6.15, range.phase === 'trees' ? 0.69 : 0.19)
    if (travel === 1) range.end(false, 'Lavana reaches his trident', 'Use a full draw before he returns to the gate.')
    hud.goal = range.phase === 'trees' ? 'Split the trees  ' + range.score + ' / 2' : 'Stop Lavana'
    hud.hint =
      range.phase === 'trees'
        ? 'Shoot the trunks he throws.'
        : 'Draw fully. Aim at his chest before he reaches the trident.'
    hud.progress = 1 - travel
  }
}
