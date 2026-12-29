import * as T from 'three'
import type { Fighter, Floor, Foe, FoeMotion } from '../contract'
import { arrowLength } from '../../bow/physics'
import { archerArmament } from './bow'
import { vec as v } from '../../bow/art'
import { armLength, buckler, weapon } from './arms'
import { bladeFloor } from './ground'
import { arm, locomotion } from './rig'
import { dressed } from './skin'
import { expression } from './sculpt'

const { smoothstep, lerp } = T.MathUtils
// The authored figures are in metres. Scale the weapons, contact volumes and skeleton together.
const sizes: Record<Fighter, [number, number, number]> = {
  guard: [1.15, 0.43, 1.78],
  archer: [1.12, 0.41, 1.43],
  brute: [1.345, 0.57, 2.32],
  tataka: [2, 0.79, 3.35],
  sentinel: [2.187, 0.9, 3.96],
  khara: [1.831, 0.77, 3.24],
  vali: [1.582, 0.61, 2.68],
  tide: [2.193, 0.85, 3.9],
  indrajit: [1.463, 0.56, 2.12],
  ravana: [2.01, 0.86, 3.66],
}
// Guard with a raised shield, loose hunting stance, haft across the ribs, and the royal salutes.
type ReadyPose = [number, number, number, number, number, number, number]
const readyPose: Record<Fighter, ReadyPose> = {
  guard: [0.343, 0.983, -0.249, 0.248, 0.572, -0.784, -0.256],
  archer: [0.391, 0.818, -0.102, 0.632, 0.418, -0.703, 0.219],
  brute: [0.268, 0.998, -0.321, -0.718, 0.563, -0.415, 0.232],
  tataka: [0.427, 0.861, -0.212, 0.822, 0.352, -0.441, 0.243],
  sentinel: [0.206, 0.992, -0.408, -0.164, 0.973, -0.299, -0.145],
  khara: [0.338, 0.943, -0.202, 0.624, 0.761, 0.093, -0.153],
  vali: [0.426, 1.074, -0.145, 0.063, 0.797, 0.526, 0.242],
  tide: [0.491, 0.977, -0.176, 0.167, 0.891, -0.435, -0.217],
  indrajit: [0.263, 1.044, -0.387, 0.718, 0.107, -0.631, 0.234],
  ravana: [0.461, 1.055, -0.264, 0.374, 0.859, -0.371, -0.277],
}
export async function createFoe(kind: Fighter, floor: Floor): Promise<Foe> {
  const { model, forge, slots, gaze, lids, dispose } = await dressed(kind)
  const emote = expression(model)
  const [size, radius, reach] = sizes[kind]
  const [gx, gy, gz, ax, ay, az, turn] = readyPose[kind]
  const root = new T.Group()
  root.name = kind
  root.add(model)
  model.scale.setScalar(size)
  const joint = (key: string) => model.getObjectByName(key)!
  const hp = joint('Hips'),
    sp = joint('Spine'),
    skull = joint('Skull')
  const hair = joint('Hair'),
    sash = joint('Sash')
  const palm = joint('PalmR'),
    other = joint('PalmL')
  const head = new T.Object3D()
  head.name = 'Head centre'
  skull.add(head)
  head.position.set(0, 0.146, -0.038)
  const blade = weapon(forge, kind)
  palm.add(blade)
  blade.position.z = -0.096
  if (kind === 'khara' || kind === 'brute' || kind === 'tide') blade.rotation.y = 1.336
  const edges: T.MeshStandardMaterial[] = []
  blade.traverse((n) => {
    if (!(n instanceof T.Mesh)) return
    const source = n.material as T.MeshStandardMaterial
    if (source === forge.leather) return
    const edge = source.clone()
    edge.onBeforeCompile = source.onBeforeCompile
    edge.customProgramCacheKey = source.customProgramCacheKey.bind(source)
    edge.emissive.copy(slots.Eyes.emissive)
    n.material = edge
    edges.push(edge)
  })
  const bow = kind === 'archer' ? archerArmament(forge, other) : undefined
  const scabbard = bow ? blade.clone() : undefined
  if (scabbard) {
    hp.add(scabbard)
    scabbard.position.set(0.237, 0.071, 0.038)
    scabbard.rotation.set(2.387, 0, 0.356)
  }
  const crowns = kind === 'ravana' ? Array.from({ length: 9 }, (_, i) => joint('Crown' + i)) : []
  const arms =
    kind === 'ravana' ? Array.from({ length: 18 }, (_, i) => joint('Aux' + (i < 9 ? 'L' : 'R') + (i % 9))) : []
  const tail = kind === 'vali' ? Array.from({ length: 9 }, (_, i) => joint('Tail' + i)) : []
  const drape = [joint('DrapeL'), joint('DrapeR')]
  if (kind === 'guard') {
    const shield = buckler(forge)
    other.add(shield)
    shield.position.set(0, 0, -0.235)
  }
  const base = new T.Object3D(),
    tip = new T.Object3D()
  const stone = kind === 'tataka'
  const chargeMat = stone
    ? new T.MeshStandardMaterial({
        color: 0xb5a08d,
        roughness: 0.82,
        metalness: 0.12,
        map: forge.rock.map,
        normalMap: forge.rock.normalMap,
        emissive: 0x931904,
        emissiveIntensity: 0.157,
      })
    : new T.MeshBasicMaterial({ color: slots.Eyes.emissive.clone().multiplyScalar(3.17) })
  const casting = new T.Mesh(new T.IcosahedronGeometry(stone ? 0.154 : 0.074, 2), chargeMat)
  if (stone) {
    const p = casting.geometry.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      const contact = smoothstep((-0.84 * y + 0.54 * z) / 0.154, 0.52, 0.85)
      const rough = 1 + 0.124 * Math.sin(x * 25 + y * 47 - z * 11) * Math.cos(z * 38 - y * 21)
      const n = lerp(rough, 0.986, contact)
      p.setXYZ(i, x * n, y * n, z * n)
    }
    casting.geometry.computeVertexNormals()
  }
  casting.position.set(0, stone ? 0.176 : 0.061, stone ? -0.228 : -0.178)
  other.add(casting)
  const length = armLength[kind]
  const avoidStone = bladeFloor(root, blade, size, length, floor)
  function socket(shoot: boolean) {
    const owner = shoot ? (bow?.arrow ?? other) : blade
    if (tip.parent === owner) return
    owner.add(base, tip)
    if (shoot) {
      base.position.set(0, 0, -0.052)
      if (bow) {
        base.position.set(0, 0, 0)
        tip.position.set(0, 0, -arrowLength)
      } else tip.position.copy(casting.position)
    } else {
      base.position.set(0, 0.164, 0)
      tip.position.set(0, length, 0)
    }
  }
  const move = locomotion(root, joint, size, floor),
    left = arm(joint, 'L'),
    right = arm(joint, 'R')
  const chest = v(),
    orientation = new T.Quaternion()
  const grip = v(),
    axis = v(),
    free = v(),
    open = v(),
    goal = v(),
    direction = v()
  const onset = (p: number, start: number, top: number, end: number) =>
    smoothstep(p, start, top) * (1 - smoothstep(p, top, end))
  const fluid = kind === 'tataka' || kind === 'tide',
    iron = kind === 'sentinel' || kind === 'brute'
  function animate(m: FoeMotion) {
    const { time: t, action, phase: p } = m
    const ready = action === 'move',
      cast = action === 'cast',
      sweep = action === 'sweep',
      slash = action === 'slash' || sweep
    const crush = action === 'crush' || action === 'leap'
    const active = slash || crush || cast
    const shock = action === 'hurt' ? onset(p, 0, 0.236, 0.949) : 0
    const roar = action === 'roar' ? onset(p, 0, 0.34, 0.991) : 0
    const lost = action === 'stagger' ? onset(p, 0, 0.251, 0.99) : 0
    const down = action === 'down' ? smoothstep(p, 0.091, 0.867) : 0
    const tense = m.enraged ? 1 : 0
    const load = active ? onset(p, 0, 0.36, 0.597) : 0
    const swing = slash ? smoothstep(p, 0.386, 0.752) : crush ? smoothstep(p, 0.467, 0.742) : 0
    const commit = active ? onset(p, 0.336, cast ? 0.583 : 0.645, 0.978) : 0
    const power = active ? smoothstep(p, 0, 0.324) * (1 - smoothstep(p, 0.752, 1)) : 0
    const hot = slash ? onset(p, 0.162, 0.447, 0.588) : crush ? onset(p, 0.214, 0.534, 0.685) : 0
    for (const edge of edges) edge.emissiveIntensity = 0.011 * tense + 0.421 * hot
    const breathe = Math.sin(t * (iron ? 1.53 : 2.47) + size * 4)
    emote(
      0.066 + 0.031 * breathe + 0.16 * tense + 0.52 * load + 0.74 * commit + 0.94 * roar + 0.76 * shock - 0.16 * down,
    )
    const yaw =
      (slash
        ? (sweep ? -1.107 : -0.842) * load + 1.008 * commit
        : crush
          ? -0.447 * load + 0.45 * commit
          : cast
            ? bow
              ? -1.012 * power
              : 0.823 * load - 0.84 * commit
            : 0) +
      0.349 * shock -
      0.116 * lost +
      turn * (1 - power) * (1 - down)
    const depth =
      0.012 + 0.013 * tense + 0.016 * Number(fluid) + 0.083 * load + 0.067 * commit + 0.191 * lost + 0.133 * down
    const { cycle, walk } = move(m, depth, yaw, down)
    const counter = Math.sin(cycle) * walk * (ready ? 1 : 0.28)
    const pitch =
      bow && cast
        ? -0.091 - 0.012 * power
        : -0.098 -
          0.041 * tense -
          0.061 * Number(fluid) +
          0.04 * breathe +
          0.17 * load -
          (crush ? 0.566 : 0.207) * commit +
          0.286 * shock +
          0.219 * roar -
          0.545 * lost
    sp.rotation.set(
      lerp(pitch, 1.432, down),
      yaw - 0.153 * counter,
      bow && cast ? 0 : 0.066 * counter - 0.124 * load + 0.205 * shock,
      bow && cast ? 'XYZ' : 'YXZ',
    )
    skull.rotation.set(
      -pitch * 0.604 + 0.103 - 0.176 * roar - 0.473 * lost - 0.265 * down,
      (bow && cast ? -1.267 : -0.548) * yaw + 0.091 * counter - 0.064 * Math.cos(t * 1.13),
      -0.05 * counter,
      'YXZ',
    )
    sash.rotation.set(
      -0.157 - 0.212 * walk - 0.173 * lost - 0.052 * Math.sin(t * 3.1),
      0.124 * counter,
      0.092 * Math.sin(t * 3.36),
    )
    // The lower locks trail the previous turn and settle after the shoulders recover.
    const lag = Math.sin(cycle - 0.69) * walk
    const release = active ? onset(p, 0.531, 0.782, 1) : 0
    hair.rotation.set(
      -0.046 - 0.096 * walk + 0.139 * commit - 0.132 * release + 0.032 * lag,
      0.042 * Math.sin(t * 2.51) - 0.092 * lag - 0.177 * yaw,
      -0.132 * yaw + 0.092 * release,
    )
    for (const [i, link] of tail.entries())
      link.rotation.set(
        0.086 * Math.sin(3.741 * t - 0.62 * i) + 0.038 * commit,
        0.054 * Math.sin(2.826 * t - 0.485 * i),
        0.067 * walk * Math.cos(cycle - 0.51 * i),
      )
    for (const [i, face] of crowns.entries())
      face.rotation.set(
        0.041 * Math.cos(2.38 * t + 0.98 * i) - 0.113 * roar,
        0.131 * Math.sin(2.06 * t + 0.781 * i),
        0.036 * Math.cos(t + i),
      )
    for (const [i, limb] of arms.entries()) {
      const k = i % 9,
        s = i < 9 ? -1 : 1
      limb.rotation.set(
        -0.086 * Math.sin(2.34 * t + k),
        s * (0.116 * Math.sin(t * 2.17 + k * 0.581) + 0.24 * commit),
        s * (0.045 * Math.cos(t * 2.22 - k) + 0.16 * roar),
      )
    }
    drape[0].rotation.set(-0.079 * walk + 0.051 * Math.cos(t * 2.8), -0.082 * counter, -0.119 * Math.max(0, counter))
    drape[1].rotation.set(-0.079 * walk + 0.057 * Math.sin(t * 2.67), 0.082 * counter, 0.119 * Math.max(0, -counter))
    orientation.multiplyQuaternions(hp.quaternion, sp.quaternion)
    chest.copy(sp.position).applyQuaternion(hp.quaternion).add(hp.position)
    grip.set(gx, gy + 0.024 * breathe + 0.081 * counter, gz - 0.181 * counter)
    axis.set(ax + 0.031 * breathe, ay - 0.073 * counter, az).normalize()
    free.set(-0.323, 0.995 - 0.111 * counter + 0.017 * breathe, -0.284 + 0.166 * counter)
    open.set(0.082, 0.94, -0.049)
    if (kind === 'brute') {
      // Carry the haft across the ribs so the second hand stays within reach on both strides.
      // Release it before the original strike and take it up again in recovery.
      const carry = ready ? 1 : 1 - smoothstep(p, 0, 0.165) * (1 - smoothstep(p, 0.907, 1))
      grip.x -= 0.044 * carry
      grip.z += (0.079 + 0.121 * counter) * carry
      if (carry > 0) axis.set(axis.x - 0.04 * carry, axis.y, axis.z + 0.108 * carry).normalize()
      free.copy(grip).addScaledVector(axis, 0.414)
      open.copy(axis)
    } else if (kind === 'guard') free.y += 0.152
    else if (kind === 'vali' || kind === 'khara') {
      free.x = -0.211
      free.y = 1.156
    } else if (kind === 'tataka' || kind === 'tide') {
      free.y = 1.21 + 0.075 * breathe
      free.z = -0.395
    }
    bow?.pose(p, cast)
    if (scabbard) {
      blade.visible = !cast
      scabbard.visible = cast
      if (!cast) {
        open.set(-0.545, 0.742, 0.234)
        free.x = -0.422
      }
    }
    if (slash) {
      const a = lerp(sweep ? 2.117 : 1.954, sweep ? -2.194 : -1.62, swing)
      const up = 0.68 * load - 0.026 - 0.22 * commit - (size - 1) * 0.196
      direction.set(Math.sin(a), up, -Math.cos(a)).normalize()
      const high = lerp(1.367, 0.893, swing)
      goal.set(0.131 + 0.497 * Math.sin(a), high + 0.042 * load - 0.068 * commit, -0.119 - 0.652 * Math.cos(a))
      grip.lerp(goal, power)
      axis.lerp(direction, power)
      free.lerp(goal.set(-0.438 - 0.21 * load, 1.143, -0.43 * load + 0.141 * commit), power)
    } else if (crush) {
      const a = lerp(-0.796, 2.576, swing)
      direction.set(0.137 * load - 0.123 * commit, Math.cos(a), -Math.sin(a))
      goal.set(
        0.214 + 0.112 * load - 0.185 * commit,
        1.263 + 0.482 * Math.cos(a) - 0.16 * commit,
        -0.136 - 0.591 * Math.sin(a),
      )
      grip.lerp(goal, power)
      axis.lerp(direction, power)
      free.lerp(goal.set(-0.405, 1.322 + 0.213 * load - 0.448 * commit, -0.337 + 0.52 * commit), power)
    } else if (cast && bow) {
      const raise = smoothstep(p, 0, 0.2) * (1 - smoothstep(p, 0.71, 0.963))
      free.lerp(goal.set(0.129, 1.271, -0.479 - 0.23 * smoothstep(p, 0.19, 0.453)), raise)
      open.set(0, 1, 0.056)
      bow.hook(free, open, goal)
      if (p > 0.571) {
        const release = smoothstep(p, 0.571, 0.672)
        goal.set(0.097 + 0.036 * release, 1.337 + 0.028 * release, -0.113 + 0.136 * release)
      }
      grip.lerp(goal, raise)
      axis.lerp(direction.set(0.083, 1, 0.077), raise)
    } else if (cast) {
      const send = smoothstep(p, 0.344, 0.576)
      free.lerp(goal.set(-0.28 + 0.196 * send, 1.34 + 0.246 * load, -0.049 - 0.652 * send), power)
      grip.lerp(goal.set(0.54, 0.991, 0.137), power)
      axis.lerp(direction.set(0.56, -0.256, 0.842), power)
    } else if (roar > 0) {
      grip.lerp(goal.set(0.53, 1.583, -0.161), roar)
      axis.lerp(direction.set(0.331, 0.899, 0.137), roar)
      free.lerp(goal.set(-0.617, 1.316, 0.173), roar)
    }
    grip.x += shock * 0.084
    grip.y -= shock * 0.11
    free.x -= shock * 0.146
    const slump = Math.max(down, lost)
    if (slump > 0) {
      grip.lerp(goal.set(0.445, 0.518, -0.423), slump)
      axis.lerp(direction.set(0.938, -0.21, -0.258), slump)
      free.lerp(goal.set(-0.419, 0.582, -0.374), slump)
      if (down > 0) {
        grip.lerp(goal.set(0.367, 0.156, 0.137), down)
        free.lerp(goal.set(-0.396, 0.178, 0.109), down)
      }
    }
    if (down > 0) {
      open.lerp(direction.set(0, 0.102, 1), down)
      axis.lerp(direction.set(0.964, 0.096, -0.187), down)
    }
    const station = left(chest, orientation, free, open, power)
    if (bow && cast && p >= 0.2 && p <= 0.571) bow.hook(station, open, grip)
    let center = right(chest, orientation, grip, axis, power)
    if (axis.y < 0 && (crush || slump > 0 || cast)) {
      for (let j = 0; j < 5 && avoidStone(center, axis); j++) center = right(chest, orientation, grip, axis, power)
    }
    socket(cast)
    casting.visible = !bow && cast && p < 0.598
    if (casting.visible)
      casting.scale.setScalar(smoothstep(p, 0.04, 0.457) * (stone ? 1 : 1 + 0.138 * Math.cos(t * 11)))
    // Keep the attack cue in view. A defeated opponent closes both lids.
    if (lids) {
      const beat = (t + size * 1.311) % 4.929
      const blink = 1 - smoothstep(Math.abs(beat - 0.104), 0.022, 0.104)
      lids[0] = Math.max(blink * (1 - power), shock, smoothstep(down, 0.39, 0.77))
      gaze.set(-0.113 * yaw + 0.037 * Math.tanh(5 * Math.sin(t * 1.173)), -0.047 * (size - 1) - 0.027 * commit)
    }
    slots.Eyes.emissiveIntensity = 1.874 + load * 3.121 + tense * 1.926 + 0.342 * Math.sin(t * 3.72)
  }
  animate({
    action: 'move',
    age: 0,
    phase: 0,
    time: 0,
    dt: 0,
    forward: 0,
    side: 0,
    vertical: 0,
    grounded: true,
    enraged: false,
  })
  const height = size * (kind === 'ravana' ? 2.152 : kind === 'sentinel' ? 2.031 : kind === 'archer' ? 1.729 : 1.807)
  const stance = { pelvis: hp, ankles: [joint('FootL'), joint('FootR')] } satisfies Foe['stance']
  return { root, stance, head, base, tip, reach, height, radius, animate, dispose }
}
