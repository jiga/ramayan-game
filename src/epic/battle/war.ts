import * as T from 'three'
import { glow, paint, random, tau, vec } from '../../bow/art'
import { seaFort } from '../../bow/citadel'
import { plume, siege } from '../../bow/fire'
import { deckHeight } from '../../bow/physics'
import { Batch, jewel, patch, rod, turn } from '../../bow/shape'
import { seal } from './armour'
import { missiles } from './forest'
import { instances, meshes } from './land'
import type { Range } from './range'
import { warriors } from './warrior'

const { smoothstep } = T.MathUtils
const gold = 0xffcf78,
  brass = 0xbb6120

function battlefield(range: Range) {
  const { scene, s, field } = range
  const towers = seaFort(scene, s)
  const smoke = siege(scene, field)
  const rng = random(408)
  const cloth = s.thread.clone()
  cloth.map = paint(352, 160, (c) => {
    c.fillStyle = '#951327'
    c.fillRect(0, 0, 352, 160)
    c.strokeStyle = c.fillStyle = '#efad41'
    for (const inset of [5, 12]) {
      c.lineWidth = inset === 5 ? 3.5 : 1.6
      c.strokeRect(inset, inset, 352 - 2 * inset, 160 - 2 * inset)
    }
    c.translate(155, 80)
    for (let j = 0; j < 16; j++) {
      c.rotate(tau / 16)
      c.beginPath()
      c.moveTo(0, 18)
      c.bezierCurveTo(11, 28, 4, 43, 0, 57)
      c.bezierCurveTo(-4, 43, -11, 28, 0, 18)
      c.fill()
    }
    c.beginPath()
    c.arc(0, 0, 14, 0, tau)
    c.fill()
  })
  const wind = { value: 0 }
  cloth.onBeforeCompile = (shader) => {
    shader.uniforms.bannerTime = wind
    shader.vertexShader =
      'uniform float bannerTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      float roll=position.z+8.*uv.x-3.32*bannerTime;
      transformed.z+=uv.x*(.158*sin(roll)+.054*cos(2.*roll+uv.y));
      transformed.y+=uv.x*uv.x*.118*cos(roll+uv.y);`,
      )
  }
  const fieldwork = new Batch()
  fieldwork.add(
    s.basalt,
    new T.PlaneGeometry(151, 96).rotateX(-Math.PI / 2).translate(0, deckHeight - 0.052, -41),
    0x916251,
    18,
    13,
  )
  for (let i = -4; i <= 4; i++)
    for (let j = 0; j < 21; j++) {
      const x = (i + 0.5 * (j % 2)) * 2.71,
        z = 2.13 - 2.12 * j
      const tone = 0.34 + 0.11 * rng()
      fieldwork.add(
        s.stone,
        new T.BoxGeometry(2.694, 0.24, 2.108).translate(x, deckHeight - 0.12, z),
        new T.Color(tone, tone * 0.75, tone * 0.55),
      )
    }
  const sites: number[][] = []
  for (const side of [-1, 1]) {
    for (let i = 0; i < 86; i++) {
      const size = 0.45 + rng() * 2.49
      sites.push([side * (6.76 + rng() * 22), deckHeight - 0.22, -rng() * 54, size, 0.69 * size, size, tau * rng()])
    }
    for (let j = 0; j < 7; j++) {
      const x = 6.86 * side,
        z = -6 - j * 6.42
      const h = 5.7 + 1.39 * rng()
      const base = deckHeight
      fieldwork.add(
        s.frieze,
        turn(
          [
            [0, 0.66],
            [0.4, 0.58],
            [0.55, 0.51],
            [0.73, 0.31],
            [1.21, 0.227],
          ],
          12,
        ).translate(x, base, z),
        0xd18750,
        3,
      )
      fieldwork.add(s.wood, rod(vec(x, base, z), vec(x, base + h, z), 0.123, 0.05), 0xa86c42)
      fieldwork.add(s.gold, jewel(vec(x, base + h, z), 0.11, 0.23, 0.11), gold)
      for (const row of [0, 1])
        fieldwork.add(
          cloth,
          patch(22, 8, (u, v) => {
            const low = 1 - 0.23 * u + 0.21 * Math.sin(4 * u)
            return vec(
              x - (2.52 + row * 0.32) * u,
              base + h - 0.18 - 1.34 * row - low * v - 0.23 * u,
              z + u * (0.29 * Math.sin(9 * u + v + j) + 0.11 * Math.cos(31 * u + row)),
            )
          }),
          row ? 0xe6b6a4 : 0xfff4db,
        )
    }
  }
  scene.add(fieldwork.build('Approach to Lanka'))
  meshes(s.boulders).forEach((m, i, all) =>
    instances(
      scene,
      m,
      sites.filter((_, k) => k % all.length === i),
    ),
  )
  const lamps = [-1, 1].map((side, j) => {
    const fire = plume(field, j * 6, 4.9, 'lamp')
    fire.group.rotation.z = 1.91
    fire.group.scale.setScalar(0.86)
    fire.group.position.set(side * 6.7, deckHeight + 0.7, -12.67 - 3 * j)
    const light = new T.PointLight(0xff650d, 89, 16)
    light.position.copy(fire.group.position)
    scene.add(fire.group, light)
    return fire
  })
  return () => {
    wind.value = range.wall
    towers(range.wall)
    smoke(range.wall)
    lamps.forEach((f, i) => {
      f.uniforms.t.value = range.wall * 0.81 + i * 4
    })
  }
}

export async function kumbhakarna(range: Range) {
  const update = battlefield(range)
  const giant = warriors(range, 'Kumbhakarna')(1.12, -23.5, 4.08)
  const { hud, host } = range
  range.phase = 'armour'
  const plate = seal(range, 0.134, 0xff3619)
  plate.position.set(0, 0.246, 0.315)
  giant.joint.Chest.add(plate)
  const heart = range.target('Breastplate', plate, 0.63, (shot, p) => {
    if (shot.charge < 0.985) {
      host.flash('Hold for a full draw')
      range.chip(shot, p)
      return
    }
    plate.visible = heart.active = false
    giant.hurt(true)
    range.strike(heart, shot, p)
    range.end(true, 'The giant falls', 'The vanara line holds against Kumbhakarna.', 1.58)
  })
  heart.active = plate.visible = false
  for (const side of ['R', 'L'])
    for (const bone of ['Knee', 'Elbow']) {
      const arm = bone === 'Elbow'
      const sign = side === 'L' ? 1 : -1
      const guard = seal(range, 0.109, 0xffb30c)
      guard.position.set(sign * 0.022, arm ? -0.068 : 0.024, arm ? 0.139 : 0.091)
      guard.rotation.x = arm ? 1.11 : -0.33
      giant.joint[bone + side].add(guard)
      const target = range.target((arm ? 'Arm ' : 'Knee ') + side, guard, 0.59, (shot, point) => {
        target.active = guard.visible = false
        range.strike(target, shot, point)
        giant.hurt()
        if (++range.score === 4) {
          plate.visible = heart.active = true
          range.phase = 'breastplate'
          host.sound('rumble')
        }
      })
    }
  let lastStep = 0
  return () => {
    update()
    const travel = Math.min(11.31, range.time * 0.744)
    giant.root.position.z = -23.5 + travel
    giant.pose(range.wall, travel, 0.26)
    const step = Math.floor((travel * 2) / 4.08)
    if (step > lastStep) host.sound('step', 0.54)
    lastStep = step
    if (travel >= 11.31)
      range.end(false, 'Kumbhakarna breaks through', 'Break all four gold guards, then draw fully on his chest.')
    hud.goal = range.phase === 'armour' ? 'Gold guards  ' + range.score + ' / 4' : 'Stop Kumbhakarna'
    hud.progress = 1 - travel / 11.31
    hud.hint =
      range.phase === 'armour' ? 'Shoot the gold guards on his arms and knees.' : 'Hold for a full draw on his chest.'
  }
}

// Lakshmana shares the articulated bow rig. Give him a warm complexion and blue silk.
export function brother(archer: T.Group, shatrughna: boolean) {
  archer.name = shatrughna ? 'Shatrughna' : 'Lakshmana'
  const changed = new Set<T.Material>()
  archer.traverse((part) => {
    if (!(part instanceof T.Mesh) || !(part.material instanceof T.MeshStandardMaterial)) return
    const mat = part.material
    if (changed.has(mat)) return
    changed.add(mat)
    if (['RamaSkin', 'Rama face', 'Rama hands', 'ShoulderWrap', 'Kausheya', 'Ochre', 'DuskSilk'].includes(mat.name)) {
      const body = mat.name.startsWith('Rama')
      const apply = mat.onBeforeCompile.bind(mat)
      const key = mat.customProgramCacheKey() + '+Lakshmana'
      mat.customProgramCacheKey = () => key
      mat.onBeforeCompile = (shader, renderer) => {
        apply(shader, renderer)
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <color_fragment>',
          '#include <color_fragment>\n diffuseColor.rgb = diffuseColor.bgr * ' +
            (body ? 'vec3(1.08,.79,.67);' : shatrughna ? 'vec3(.66,2.86,.22);' : 'vec3(.67,1.36,1.09);'),
        )
      }
    }
  })
}

export async function indrajit(range: Range) {
  const update = battlefield(range)
  const make = warriors(range, 'Indrajit')
  const { hud, host } = range
  const sequence = [1, 0, 2]
  let round = 0,
    next = Infinity
  range.phase = 'illusions'
  const actors = [-1, 0, 1].map((side, i) => {
    const enemy = make(0.88 + side * 2.45, -11.73, 1.8)
    const mark = new T.Group()
    mark.position.set(0, 0.223, 0.195)
    enemy.joint.Chest.add(mark)
    const flame = plume(range.field, i, 3.19, 'lamp')
    flame.group.rotation.z = Math.PI / 2
    flame.group.scale.setScalar(0.16)
    const light = glow(range.halo, 0xff760e, 0.95)
    mark.add(flame.group, light)
    const target = range.target('Illusion', mark, 0.594, (shot, point) => {
      if (i !== sequence[round]) {
        target.active = enemy.root.visible = false
        range.chip(shot, point)
        host.sound('hurt')
        if (--range.lives <= 0) range.end(false, 'The illusions prevail', 'Only the real Indrajit carries a flame.')
        else host.flash('An illusion')
        return
      }
      range.strike(target, shot, point)
      range.score++
      if (range.score === sequence.length) {
        enemy.hurt(true)
        actors.forEach((a) => {
          a.target.active = false
          a.enemy.root.visible = a.enemy === enemy
        })
        range.end(true, 'Lakshmana prevails', 'The last illusion fades with Indrajit.')
      } else {
        next = range.time + 0.66
        actors.forEach((a) => {
          a.target.active = a.enemy.root.visible = false
        })
      }
    })
    return { side, enemy, mark, flame, target }
  })
  return () => {
    update()
    if (range.time >= next) {
      next = Infinity
      round++
      actors.forEach((a) => {
        a.target.active = a.enemy.root.visible = true
      })
      host.sound('whoosh')
    }
    actors.forEach(({ side, enemy, mark, flame, target }, i) => {
      const real = sequence[round] === i
      target.label = real ? 'Indrajit' : 'Illusion'
      mark.visible = real
      flame.uniforms.t.value = range.wall * 1.05
      enemy.root.position.z = -11.52 + Math.sin(range.time + side * 2) * 0.88
      enemy.root.position.x = 0.88 + 2.45 * side + 0.56 * Math.sin(range.time * 1.29 + i)
      enemy.pose(range.wall + i, 0, 0.35 * Math.sin(range.time))
    })
    hud.goal = 'Find Indrajit  ' + range.score + ' / 3'
    hud.detail = 'Shields  ' + '◆ '.repeat(range.lives) + '◇ '.repeat(3 - range.lives)
    hud.hint = 'Shoot the warrior who carries a flame.'
  }
}

export function chariot(range: Range) {
  const work = new Batch(),
    { s } = range
  const root = new T.Group()
  const carriage = new T.Group()
  root.position.set(0.86, deckHeight, -15.7)
  root.add(carriage)
  range.scene.add(root)
  for (const [j, y] of [0.67, 0.85, 0.98].entries()) {
    work.add(
      j === 0 ? s.wood : s.relief,
      new T.BoxGeometry(5.9 - 0.41 * j, 0.19, 2.4 - 0.12 * j).translate(0, y, 0),
      j ? gold : 0x994216,
      8,
    )
  }
  for (const side of [-1, 1]) {
    work.add(s.wood, rod(vec(side * 1.96, 0.779, -1.4), vec(side * 1.96, 0.779, 1.4), 0.155, 0.155), 0x9e6728)
    work.add(
      s.relief,
      turn(
        [
          [0, 0.17],
          [0.43, 0.09],
          [0.84, 0.117],
          [1.08, 0.041],
          [1.2, 0.004],
        ],
        16,
      ).translate(side * 2.3, 1.02, 0.72),
      gold,
      4,
    )
    work.wire(s.gold, gold, [vec(side * 2.31, 1.9, 0.8), vec(side * 1.41, 1.57, 1.04), vec(0, 1.23, 1.26)], 0.067)
    work.add(
      s.thread,
      patch(12, 4, (u, v) =>
        vec(side * 2.3 * u, 1.04 + v * (0.19 + 0.64 * u ** 1.3), 1.26 - 0.39 * u ** 2 + 0.033 * Math.sin(54 * u)),
      ),
      0x9a0f14,
    )
    for (let j = 0; j < 14; j++) {
      const f = j / 14
      work.add(
        s.gold,
        jewel(vec(side * 2.3 * f, 1.23 + 0.62 * f ** 1.2, 1.32 - 0.4 * f ** 2), 0.03, 0.067, 0.026, 8),
        gold,
      )
    }
  }
  carriage.add(work.build('The king’s chariot'))
  const hub = new Batch()
  for (let i = 0; i < 16; i++) {
    hub.add(s.gold, rod(vec(0, 0.088), vec(0, 0.772), 0.061, 0.028, 9).rotateZ((i * tau) / 16), gold)
  }
  for (const [r, thickness, tint] of [
    [0.73, 0.079, brass],
    [0.669, 0.042, gold],
    [0.27, 0.073, gold],
  ]) {
    hub.add(s.relief, new T.TorusGeometry(r, thickness, 8, 48), tint, 6)
  }
  const wheel = hub.build('Sun wheel')
  const wheels = [-1, 1].map((side) => {
    const rim = wheel.clone()
    rim.position.set(side * 1.97, 0.798, 1.31)
    const jewel = seal(range, 0.329)
    jewel.position.z = 0.09
    rim.add(jewel)
    root.add(rim)
    let broken = Infinity
    return {
      label: 'Wheel ' + (side < 0 ? 'L' : 'R'),
      jewel,
      break() {
        broken = range.time
        jewel.visible = false
        range.score++
      },
      roll(x: number) {
        const t = smoothstep(range.time - broken, 0, 0.65)
        rim.rotation.z = -x / 0.798
        rim.rotation.x = t * 1.51
        const fall = Math.max(0, range.time - broken)
        rim.position.y =
          range.id === 'grove'
            ? Math.max((deckHeight - root.position.y + 0.086) / root.scale.y, 0.798 - 4.905 * fall ** 2)
            : 0.798 - t * 0.697
        rim.position.z = 1.31 + t * 1.39
        return t
      },
    }
  })
  let halted: number | undefined
  return {
    root,
    carriage,
    wheels,
    update() {
      if (range.score > 0) halted ??= root.position.x
      root.position.x = halted ?? 0.86 + 1.12 * Math.sin(range.time * 0.68)
      const [a, b] = wheels.map((wheel) => wheel.roll(root.position.x))
      carriage.position.y = -(a + b) * 0.28
      carriage.rotation.z = (a - b) * 0.12
    },
  }
}

export async function ravana(range: Range) {
  const update = battlefield(range)
  const { hud, host } = range
  range.phase = 'wheels'
  const cart = chariot(range)
  for (const wheel of cart.wheels) {
    const target = range.target(wheel.label, wheel.jewel, 0.788, (shot, point) => {
      target.active = false
      wheel.break()
      range.strike(target, shot, point)
    })
  }
  const king = warriors(range, 'Ravana')(0, 0, 2.84, 1.086)
  cart.carriage.add(king.root)
  const heart = seal(range, 0.133, 0xffc724)
  heart.position.set(0, 0.19, 0.243)
  king.joint.Chest.add(heart)
  const target = range.target('Ravana', heart, 0.495, (shot, point) => {
    if (shot.charge < 0.985) {
      host.flash('Hold for the Brahmastra')
      range.chip(shot, point)
      return
    }
    target.active = heart.visible = false
    king.hurt(true)
    range.strike(target, shot, point)
    range.end(true, 'Ravana falls', 'The Brahmastra ends the battle for Lanka.', 1.9)
  })
  target.active = heart.visible = false
  let volley: (() => void) | undefined
  return () => {
    update()
    cart.update()
    king.pose(range.wall, 0, range.phase === 'weapons' ? 0.81 : 0.27)
    if (range.score === 2 && range.phase === 'wheels') {
      range.phase = 'weapons'
      volley = missiles(range, 'Spear', 2, () => {
        range.phase = 'Brahmastra'
        target.active = heart.visible = true
        host.sound('rumble')
      })
    }
    switch (range.phase) {
      case 'wheels':
        hud.goal = 'Break the wheels  ' + range.score + ' / 2'
        hud.hint = 'Aim at the hubs on Ravana’s chariot.'
        break
      case 'weapons':
        if (!range.result) volley!()
        hud.goal = 'Repel the spears'
        hud.hint = 'Shoot the red spearheads before they reach you.'
        break
      case 'Brahmastra':
        hud.goal = 'Brahmastra'
        hud.detail = ''
        hud.hint = 'Draw fully. Release at the gold mark on his chest.'
        break
    }
  }
}
