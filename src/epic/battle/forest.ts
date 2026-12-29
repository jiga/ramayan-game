import * as T from 'three'
import { glow, tau, vec } from '../../bow/art'
import { plume } from '../../bow/fire'
import { deckHeight } from '../../bow/physics'
import { Batch, rod, turn } from '../../bow/shape'
import { seal, weapon } from './armour'
import { grove, meshes } from './land'
import type { Range, Target } from './range'
import { warriors } from './warrior'

const { smoothstep } = T.MathUtils

// Each pair pauses in the attackers' hands before launch. Its path then falls under gravity.
export function missiles(range: Range, kind: 'Stone' | 'Fireball' | 'Spear', pairs: number, finish: () => void) {
  const { scene, host } = range
  const fire = kind === 'Fireball'
  const stone = kind === 'Stone'
  const shots = [-1, 1].map((side, i) => {
    const node = new T.Group()
    const start = vec(
      (stone ? 2.55 : fire ? 2.03 : 3.17) * side + 0.92,
      fire ? 2.44 : stone ? 1.64 : 2.29,
      fire ? -14 : -12.4,
    )
    const end = vec(fire ? 0.63 : 0.65 + side * 0.83, -0.71, fire ? -4.32 : -3.67)
    node.position.copy(start)
    scene.add(node)
    if (stone) {
      const rock = meshes(range.s.boulders)[i].clone()
      rock.geometry = rock.geometry.clone().center()
      rock.geometry.computeBoundingSphere()
      rock.scale.setScalar(0.698 / rock.geometry.boundingSphere!.radius)
      rock.position.set(0, 0, 0)
      rock.castShadow = true
      const ember = glow(range.halo, 0xff630f, 2.37)
      node.add(rock, ember)
      const crust = seal(range, 0.22)
      crust.position.z = 0.457
      node.add(crust)
    } else if (!fire) {
      const spear = weapon(range, 'spear')
      spear.rotation.x = Math.PI / 2
      spear.scale.setScalar(1.6)
      const light = glow(range.halo, 0xff8833, 2.7)
      node.add(spear, light)
      const edge = seal(range, 0.29)
      edge.position.z = 0.94
      node.add(edge)
    }
    const target = range.target(kind + ' ' + (i + 1), node, fire ? 0.56 : 0.49, (shot, point) => {
      target.active = node.visible = false
      range.score++
      range.strike(target, shot, point)
    })
    target.expire = () => {
      node.visible = false
      host.sound('hurt')
      range.lives--
      if (!range.lives)
        range.end(
          false,
          fire ? 'The flame goes out' : 'The line breaks',
          fire ? 'The last fireball reached the altar.' : 'Shoot the weapons before they land.',
        )
      else host.flash(fire ? 'Altar hit' : 'Shield lost')
    }
    return { target, node, start, end }
  })
  let wave = 0,
    next = Infinity
  function launch() {
    for (const [i, { target, node, start }] of shots.entries()) {
      target.age = 0
      target.duration = 2.97 + ((wave + i) % 2) * 1.15
      target.active = node.visible = true
      node.position.copy(start)
      target.previous.copy(start)
      target.position.copy(start)
      target.velocity.set(0, 0, 0)
    }
    wave++
    next = Infinity
  }
  launch()
  return () => {
    if (!shots.some(({ target }) => target.active)) {
      if (wave === pairs) {
        range.volley.balls = []
        finish()
        return
      }
      next = Math.min(next, range.time + 0.51)
      if (range.time >= next) launch()
    }
    const balls: Target[] = []
    for (const { target, node, start, end } of shots) {
      if (!target.active) continue
      const flight = 1.57,
        t = Math.max(0, target.age - target.duration + flight)
      node.position.lerpVectors(start, end, t / flight)
      node.position.y += 4.905 * t * (flight - t)
      if (t === 0)
        node.position.y +=
          0.18 * Math.sin(target.age * 3.14) * smoothstep(target.duration - target.age - flight, 0, 0.45)
      if (fire) balls.push(target)
      if (stone) node.children[0].rotation.set(t * 2.71, target.age * 1.3, t * 4.17)
      if (kind === 'Spear') node.rotation.x = 0.49 * Math.sin(target.age * 3.1) * (1 - t / flight)
    }
    range.volley.balls = balls
    range.hud.detail = (fire ? 'Flame  ' : 'Shields  ') + '◆ '.repeat(range.lives) + '◇ '.repeat(3 - range.lives)
  }
}

export async function tataka(range: Range) {
  await grove(range)
  const { hud, host } = range
  const demon = warriors(range, 'Tataka')(0.86, -13.4, 2.8)
  const amulet = seal(range, 0.15, 0xff131a)
  amulet.position.set(0, 0.241, 0.294)
  demon.joint.Chest.add(amulet)
  const ruby = range.target('Ruby', amulet, 0.454, (shot, point) => {
    if (shot.charge < 0.985) {
      range.chip(shot, point)
      host.flash('Hold for a full draw')
      return
    }
    ruby.active = amulet.visible = false
    demon.hurt(true)
    range.strike(ruby, shot, point)
    range.end(true, 'Tataka falls', 'The path through the forest opens for Vishvamitra.')
  })
  ruby.active = amulet.visible = false
  range.phase = 'stones'
  const defend = missiles(range, 'Stone', 2, () => {
    range.phase = 'ruby'
    ruby.active = amulet.visible = true
    host.sound('chime')
  })
  return () => {
    if (range.phase === 'stones' && !range.result) defend()
    const stones = range.phase === 'stones'
    demon.pose(range.wall, 0, stones ? 0.81 + 0.18 * Math.cos(range.time * 4) : 0.14)
    hud.goal = stones ? 'Tataka’s stones' : 'Break the ruby'
    hud.hint = stones ? 'Shoot both stones before they land.' : 'Hold on the ruby until the ring fills.'
  }
}

function altar(range: Range, x: number, z: number, scale = 1) {
  const { scene, field, s } = range
  const firepit = new Batch()
  for (let j = 0; j < 4; j++) {
    const half = 0.93 - 0.087 * j
    for (let k = 0; k < 4; k++) {
      const brick = new T.BoxGeometry(half * 2, 0.145, 0.15).translate(0.075, j * 0.15 + 0.073, half)
      firepit.add(j === 2 ? s.frieze : s.stone, brick.rotateY((k * Math.PI) / 2), j % 2 ? 0xc28154 : 0xfecc88)
    }
  }
  for (let i = 0; i < 7; i++) {
    const a = (i * tau) / 7
    firepit.add(s.wood, rod(vec(0.47 * Math.sin(a), 0.18, 0.47 * Math.cos(a)), vec(0, 0.83, 0), 0.082, 0.052), 0x481916)
    firepit.add(
      s.gold,
      turn([
        [0, 0.096],
        [0.095, 0.031],
        [0.136, 0.123],
        [0.167, 0.084],
      ]).translate(1.19 * Math.cos(a), 0, 1.19 * Math.sin(a)),
      0xffba72,
    )
  }
  const pit = firepit.build('Sacred fire')
  pit.position.set(x, deckHeight, z)
  pit.scale.setScalar(scale)
  const { group, uniforms } = plume(field, 1, 3.77, 'lamp')
  group.rotation.z = Math.PI / 2
  group.position.y = 0.57
  const light = new T.PointLight(0xff6b1a, 19, 6)
  light.position.y = 0.94
  pit.add(group, light)
  scene.add(pit)
  return (strength: number) => {
    uniforms.t.value = range.wall * 1.26
    group.scale.setScalar(0.43 * strength)
    light.intensity = (17 + 3 * Math.cos(range.wall * 17)) * strength * scale
  }
}

export async function yajna(range: Range) {
  await grove(range)
  const flame = altar(range, 0.63, -4.32, 0.96)
  const left = warriors(range, 'Maricha')(-2.25, -15.05, 1.86)
  const right = warriors(range, 'Subahu')(4.11, -15.05, 1.9)
  range.phase = 'altar'
  const defend = missiles(range, 'Fireball', 3, () => {
    left.hurt(true)
    right.hurt(true)
    range.end(true, 'The flame holds', 'Maricha and Subahu can no longer disturb the rite.')
  })
  return () => {
    if (!range.result) defend()
    flame(range.lives ? 0.43 + range.lives * 0.2 : 0)
    left.pose(range.wall, 0, 0.77 + 0.23 * Math.sin(range.time * 2))
    right.pose(range.wall, 0, 0.77 + 0.23 * Math.cos(range.time * 2))
    range.hud.goal = 'Protect the altar  ' + (range.score + 3 - range.lives) + ' / 6'
    range.hud.hint = 'Shoot the fireballs above Maricha and Subahu.'
  }
}

export async function parashurama(range: Range) {
  await grove(range)
  const sage = warriors(range, 'Parashurama')(0.98, -9.84, 1.6)
  range.target('Parashurama', sage.joint.Chest, 0.58, () => {
    range.end(false, 'Spare the sage', 'Strike the blue discs around Parashurama.')
  })
  const discs = Array.from({ length: 4 }, (_, i) => {
    const disc = seal(range, 0.36, 0x008dff)
    range.scene.add(disc)
    const target = range.target('Blue disc ' + (i + 1), disc, 0.386, (shot, point) => {
      target.active = disc.visible = false
      range.strike(target, shot, point)
      if (++range.score === 4) range.end(true, 'The test is over', 'Parashurama accepts Rama’s mastery of the bow.')
    })
    return disc
  })
  // The sage is a real obstacle. The blue marks are the only safe targets.
  range.phase = 'marks'
  range.hud.hint = 'Hit the blue discs. Spare the sage.'
  return () => {
    sage.pose(range.wall)
    discs.forEach((disc, i) => {
      const a = 0.7 + (i * Math.PI) / 2 + range.time * 0.88
      disc.position.set(1.05 + 2.26 * Math.cos(a), 0.74 + 1.62 * Math.sin(a), -9.61 + Math.sin(2 * a) * 0.44)
      disc.rotation.z = 0.76 * range.wall + i
    })
    range.hud.goal = 'Divine marks  ' + range.score + ' / 4'
  }
}

export async function vali(range: Range) {
  await grove(range)
  const { hud } = range
  const fighters = (['Vali', 'Sugriva'] as const).map((name, i) => {
    const fighter = warriors(range, name)(0, -7.61, 1.75)
    const anchor = new T.Group()
    anchor.position.set(0, 0.222, 0.062)
    fighter.joint.Chest.add(anchor)
    const target = range.target(name, anchor, 0.52, (shot, point) => {
      if (i) {
        range.end(false, 'Sugriva wears the garland', 'Wait until the brothers move apart before you shoot.')
      } else {
        target.active = false
        fighter.hurt(true)
        range.chip(shot, point)
        range.score++
        range.end(true, 'Sugriva prevails', 'Vali falls. Sugriva can return to Kishkindha.')
      }
    })
    return fighter
  })
  range.phase = 'duel'
  hud.goal = 'Find Vali'
  hud.hint = 'Sugriva wears flowers. Spare him.'
  return () => {
    const t = range.time,
      angle = 0.09 + 1.16 * t
    fighters.forEach((f, i) => {
      const side = i ? -1 : 1
      f.root.position.set(1.18 + side * 1.51 * Math.cos(angle), deckHeight, -7.66 - side * Math.sin(angle))
      f.root.rotation.y = -0.72 * side * Math.cos(angle)
      f.pose(range.wall + i, t * 1.31, smoothstep(Math.abs(Math.sin(angle)), 0.36, 1))
    })
    if (t >= 19) range.end(false, 'The duel ends', 'Find the brother without flowers before he overpowers Sugriva.')
    hud.progress = 1 - T.MathUtils.clamp(t / 19, 0, 1)
  }
}

export async function khara(range: Range) {
  await grove(range)
  const { hud } = range
  const make = warriors(range, 'Guard')
  const guards: { enemy: ReturnType<typeof make>; target: Target; z: number; x: number }[] = []
  const commander = warriors(range, 'Khara')(0.83, -22, 1.91)
  const sigil = seal(range, 0.149)
  sigil.position.set(0, 0.187, 0.227)
  commander.joint.Chest.add(sigil)
  const boss = range.target('Khara', sigil, 0.443, (shot, point) => {
    if (shot.charge < 0.985) {
      range.chip(shot, point)
      range.host.flash('Hold for a full draw')
      return
    }
    range.strike(boss, shot, point)
    boss.active = false
    commander.hurt(true)
    range.end(true, 'Khara falls', 'The hermitages of Dandaka are safe again.')
  })
  boss.active = sigil.visible = false
  for (let i = 0; i < 8; i++) {
    const x = 0.91 + ((i % 4) - 1.5) * 1.62,
      z = -13.28 - 5.28 * Math.floor(i / 4) - 0.43 * (i % 2)
    const enemy = make(x, z, 1.39)
    const anchor = new T.Group()
    anchor.position.set(0, 0.18, 0.15)
    enemy.joint.Chest.add(anchor)
    const target = range.target('Guard ' + (i + 1), anchor, 0.469, (shot, point) => {
      target.active = false
      enemy.hurt(true)
      range.score++
      range.strike(target, shot, point)
      if (shot.charge < 0.985) return
      for (const other of guards) {
        if (!other.target.active || other.target.position.distanceTo(point) > 2.32) continue
        other.target.active = false
        other.enemy.hurt(true)
        range.score++
        shot.hits++
        range.strike(other.target, shot, other.target.position.clone(), point)
      }
    })
    guards.push({ enemy, target, x, z })
  }
  range.phase = 'advance'
  return () => {
    const t = range.time
    if (range.score === 8 && !boss.active && !range.result) {
      boss.active = sigil.visible = true
      range.phase = 'Khara'
    }
    for (const { target, enemy, x, z } of guards) {
      const walk = target.active ? t * 1.19 : enemy.root.position.z - z
      enemy.root.position.set(x + 0.084 * Math.sin(t * 3 + x), deckHeight, z + walk)
      enemy.pose(range.wall + x, walk)
      if (target.active && enemy.root.position.z >= -3.9)
        range.end(false, 'The guards break through', 'A full draw can stop several guards together.')
    }
    commander.root.position.z = -22 + t * 1.117
    commander.pose(range.wall, t * 1.117)
    if (commander.root.position.z >= -4.43)
      range.end(false, 'Khara reaches the camp', 'Charge an arrow for his breastplate.')
    hud.goal = boss.active ? 'Stop Khara' : 'Guards  ' + range.score + ' / 8'
    hud.hint = boss.active ? 'Hold on the red seal for a full draw.' : 'Aim at a guard. A full draw strikes a group.'
  }
}
