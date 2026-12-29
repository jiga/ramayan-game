import * as T from 'three'
import { paint, random, tau, vec } from '../../bow/art'
import { Batch, jewel, patch, rod, turn } from '../../bow/shape'
import { Strands, cornea, eyeball } from '../creature'

// The shafts form the centre lines of separate curved vanes. Fine barbs follow the shaft.
function plumage(garuda: boolean) {
  const rnd = random(19)
  const map = paint(128, 256, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 256)
    g.addColorStop(0, garuda ? '#fff3b4' : '#bacadd')
    g.addColorStop(0.056, '#8c888e')
    g.addColorStop(0.109, '#d1cfd5')
    g.addColorStop(0.358, '#fffdfa')
    g.addColorStop(0.96, '#938e92')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 256)
    for (let i = -50; i < 520; i++) {
      c.strokeStyle = rnd() < 0.6 ? 'rgba(25,15,18,.27)' : 'rgba(249,243,236,.39)'
      c.lineWidth = 0.35 + rnd() * 0.79
      c.beginPath()
      const y = i * 0.64
      c.moveTo(0, y - 46)
      c.quadraticCurveTo(41, y - 26, 64, y)
      c.quadraticCurveTo(85, y - 26, 128, y - 46)
      c.stroke()
    }
    c.fillStyle = garuda ? '#f3bb64' : '#b1b1b5'
    c.beginPath()
    c.moveTo(61, 256)
    c.lineTo(63.8, 0)
    c.lineTo(65, 0)
    c.lineTo(67, 256)
    c.fill()
  })
  map.anisotropy = 4
  return new T.MeshStandardMaterial({
    vertexColors: true,
    map,
    bumpMap: map,
    bumpScale: 0.0058,
    roughness: 0.614,
    side: T.DoubleSide,
  })
}

export function raptor(gold: T.Material, garuda = false) {
  const root = new T.Group()
  root.name = garuda ? 'Garuda' : 'Jatayu'
  const feather = plumage(garuda)
  const skin = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.56, side: T.DoubleSide })
  const eye = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.17 })
  const rnd = random(213)
  // Aranya 3.51.45 contrasts Jatayu's dark mantle with his pale breast.
  const dark = garuda ? 0x621c0f : 0x151f36
  const tawny = garuda ? 0xe56d1b : 0x465778
  const pale = garuda ? 0xffdf89 : 0xfff5e3
  const gilt = 0xffc456
  if (garuda) {
    feather.emissive.setHex(0xf76119)
    feather.emissiveMap = feather.map
    feather.emissiveIntensity = 0.3
  }
  const b = new Batch()
  const vane = (p: T.Vector3, tip: T.Vector3, width: number, tint: number, droop = 0.12) => {
    const axis = vec().subVectors(tip, p)
    const across = vec(-axis.z, 0, axis.x).setLength(width)
    const shift = rnd() * tau
    const quill = patch(8, 20, (u, v) => {
      const t = 2 * u - 1
      const at = p.clone().lerp(tip, v)
      const f = Math.sin(Math.PI * Math.pow(v, 0.97)) ** 0.48
      const gap = 1 - 0.29 * Math.pow(Math.max(0, Math.cos(v * 52 + shift)), 9) * Math.abs(t) ** 4
      at.addScaledVector(across, f * t * gap * (1 - 0.257 * t))
      at.y += 0.12 * width * f * (1 - t * t) + droop * Math.sin(Math.PI * v)
      at.z += v * (1 - v) * 0.23 * axis.x * Math.sign(tip.x)
      return at
    })
    b.add(feather, quill, new T.Color(tint).multiplyScalar(0.761 + 0.313 * rnd()))
    if (garuda) {
      // Each rotating primary catches a brighter rim at the tip.
      const paint = quill.attributes.color
      const amber = new T.Color(0xffcd47),
        dye = new T.Color(tint)
      for (let i = 0; i < paint.count; i++) {
        const level = T.MathUtils.smoothstep(quill.attributes.uv.getY(i), 0.58, 0.97)
        dye.setHex(tint).lerp(amber, level)
        paint.setXYZ(i, dye.r, dye.g, dye.b)
      }
    }
  }
  const wings = [-1, 1].map((sign) => {
    // The short, shingled coverts fold over the wing's leading edge on both faces.
    b.add(skin, jewel(vec(0.417 * sign, 0.067, -0.026), 0.637, 0.117, 0.289, 26), dark)
    for (let row = 0; row < 7; row++)
      for (let i = 0; i < 15; i++) {
        const base = -1.62 + row * 0.461
        const shift = rnd() * tau
        const f = (i + (row % 2) * 0.46 + 0.116 * rnd()) / 15
        const x = 0.021 + 0.948 * f
        const covert = patch(5, 8, (u, t) => {
          const a = base + t * (0.873 + 0.059 * Math.cos(shift))
          const edge = Math.sin(t * Math.PI) ** 0.57
          const along = x + 0.119 * t + (0.129 * u - 0.064) * edge
          const r = Math.sqrt(Math.max(0.003, 1 - ((along - 0.41) / 0.708) ** 2))
          const relief = 0.011 * edge * (1.22 - (2 * u - 1) ** 2)
          return vec(
            sign * along,
            0.058 + (0.154 * r + 0.018 + relief) * Math.sin(a),
            -0.03 - (0.327 * r + 0.045 + relief) * Math.cos(a),
          )
        })
        const tint = new T.Color(tawny).lerp(new T.Color(dark), 0.23 + 0.42 * rnd())
        b.add(feather, covert, tint)
      }
    for (let row = 0; row < 3; row++)
      for (let i = 0; i < 12; i++) {
        const a = i / 11
        const x = (0.037 + 0.966 * a) * sign
        const spread = 1 - 0.26 * row
        const z = 0.23 * a
        vane(
          vec(0.91 * x, 0.052 + 0.067 * row, -0.282 + z * 0.43),
          vec(x + sign * 0.22 * a, -0.072 + 0.122 * row, (0.66 + 0.07 * rnd()) * spread + z * 0.4),
          0.121,
          row === 0 ? dark : row === 1 ? tawny : garuda ? (i % 2 ? 0xfdb539 : 0xc3621e) : i % 2 ? 0x4b556a : 0x3b465d,
          0.052,
        )
      }
    const arm = b.build('Secondaries')
    arm.position.set(0.135 * sign, 0.047, -0.156)
    b.add(skin, jewel(vec(0.196 * sign, 0.063, 0.064), 0.369, 0.091, 0.204), dark)
    for (let i = 0; i < 13; i++) {
      const a = i / 12
      const length = 1.239 + 0.221 * Math.sin(4.54 * a) + 0.061 * rnd()
      const tip = vec(sign * (length - 0.987 * a ** 1.64), -0.109 - 0.173 * a, -0.361 + 1.448 * a)
      const joint = vec(sign * (0.107 - 0.082 * a), 0.047, -0.145 + 0.231 * a)
      vane(joint, tip, 0.111 + 0.033 * a, i % 3 ? dark : garuda ? 0xd34415 : 0x293046, 0.17)
      vane(
        joint.clone().setY(0.094),
        joint.clone().lerp(tip, 0.566).setY(0.078),
        0.128,
        i % 3 ? tawny : garuda ? 0xebae42 : 0x58677b,
        0.067,
      )
    }
    const hand = b.build('Primaries')
    // The distal flight feathers lag behind the wrist on a downstroke.
    const blades = hand.children.find((n) => n instanceof T.Mesh && n.material === feather) as T.Mesh
    const shape = blades.geometry as T.BufferGeometry
    const flex = shape.getAttribute('position').clone()
    for (let i = 0; i < flex.count; i++) {
      const x = flex.getX(i),
        z = flex.getZ(i)
      const distance = T.MathUtils.smoothstep(Math.hypot(x, z), 0.165, 1.327)
      flex.setY(i, flex.getY(i) + 0.298 * distance * distance)
      flex.setZ(i, z + 0.177 * distance * (0.786 + z))
    }
    const bent = new T.BufferGeometry().setAttribute('position', flex).setIndex(shape.index)
    bent.computeVertexNormals()
    shape.morphAttributes.position = [flex]
    shape.morphAttributes.normal = [bent.attributes.normal]
    blades.updateMorphTargets()
    hand.position.set(sign * 0.951, 0, -0.085)
    arm.add(hand)
    root.add(arm)
    return { sign, arm, hand, blades }
  })
  const breast = b.add(skin, new T.SphereGeometry(1, 46, 36).scale(0.349, 0.316, 0.641).translate(0, 0, -0.038))
  const cream = new T.Color(pale),
    mantle = new T.Color()
  const { position, color } = breast.attributes
  for (let i = 0; i < position.count; i++) {
    const z = position.getZ(i),
      y = position.getY(i)
    const light = T.MathUtils.smoothstep(-y - 0.61 * z, -0.037, 0.34)
    mantle.setHex(dark).lerp(cream, 0.9 * light)
    color.setXYZ(i, mantle.r, mantle.g, mantle.b)
  }
  b.add(skin, jewel(vec(0, 0.019, 0.301), 0.276, 0.227, 0.397), tawny)
  // Contour feathers wrap the breast and taper to the root of the tail.
  for (let j = 0; j < 10; j++)
    for (let i = 0; i < 23; i++) {
      const z = -0.648 + j * 0.097 + 0.036 * rnd()
      const angle = (tau * (i + 0.453 * j)) / 23
      const span = 0.155 + 0.093 * rnd()
      const p = patch(6, 7, (u, v) => {
        const length = z + span * v
        const r = Math.sqrt(Math.max(0.014, 1 - ((length + 0.042) / 0.696) ** 2)) + 0.071 * Math.sin(Math.PI * v)
        const a = angle + 0.487 * (u - 0.5) * Math.sin(Math.PI * v) ** 0.59
        return vec(0.357 * Math.cos(a) * r, 0.324 * Math.sin(a) * r, length)
      })
      const tone = new T.Color(tawny).lerp(new T.Color(dark), 0.48 * rnd() + 0.224)
      if (!garuda)
        tone.lerp(new T.Color(pale), T.MathUtils.smoothstep(-0.57 * Math.sin(angle) - 1.23 * z, -0.09, 0.672))
      b.add(feather, p, tone)
    }
  for (let i = -7; i <= 7; i++) {
    const x = i / 7
    vane(vec(0.109 * x, 0.037, 0.322), vec(0.489 * x, -0.114, 1.23 - 0.22 * x * x), 0.098, i % 2 ? dark : tawny, 0.086)
  }
  b.add(skin, rod(vec(0, 0.062, -0.4), vec(0, 0.234, -0.813), 0.253, 0.161), pale)
  // The upper rows overlap the lower ruff. Short vanes fan behind the ear.
  for (let row = 0; row < 6; row++)
    for (let i = 0; i < 28; i++) {
      const a = (tau * (i + 0.47 * row)) / 28
      const length = 0.119 + rnd() * 0.119
      const ruff = patch(5, 8, (u, t) => {
        const f = (row + 0.56) / 6 - t * 0.28
        const angle = a + 0.198 * (u * 2 - 1) * Math.sin(t * Math.PI) ** 0.61
        const r = 0.245 - 0.102 * f + t * (0.058 + 0.039 * Math.cos(angle) ** 2) + 0.008 * Math.sin(t * Math.PI)
        return vec(Math.cos(angle) * r, 0.095 + f * 0.149 + Math.sin(angle) * r, -0.464 - 0.078 * row + t * length)
      })
      const tone = new T.Color(pale).lerp(new T.Color(garuda ? 0xea8522 : 0x9da2ad), 0.35 * rnd())
      b.add(feather, ruff, tone)
    }
  b.add(skin, jewel(vec(0, 0.284, -0.826), 0.189, 0.192, 0.249, 30), garuda ? pale : 0xc6aa89)
  if (!garuda) {
    // A short silvery down follows the curve of the skull and overlaps the ruff.
    for (let j = 0; j < 85; j++) {
      const a = j * 2.39996
      const z = -1.008 + (0.201 * j) / 85
      const plume = patch(4, 6, (u, t) => {
        const angle = a + 0.231 * (2 * u - 1) * Math.sin(Math.PI * t) ** 0.55
        const along = z + 0.143 * t
        const r = 0.194 * Math.sqrt(Math.max(0.01, 1 - ((along + 0.826) / 0.25) ** 2)) + 0.024 * t * t
        return vec(Math.sin(angle) * r, 0.284 + Math.cos(angle) * r, along)
      })
      if (z > -0.892 || Math.cos(a) > 0.53)
        b.add(feather, plume, new T.Color(pale).lerp(new T.Color(0x927d72), 0.59 * rnd()))
    }
  }
  // A slightly curved cere leads to the hooked tip used for the chariot strike.
  const bill = b.add(
    skin,
    patch(34, 33, (u, t) => {
      const a = tau * u,
        r = (1 - t) ** 0.673
      const crest = 0.023 * Math.sin(t * Math.PI)
      return vec(
        0.113 * r * Math.sin(a) * (1 + 0.15 * Math.sin(5 * t)),
        0.289 + 0.103 * r * Math.cos(a) + crest - 0.093 * t ** 1.67 - 0.099 * t ** 6,
        -0.973 - 0.329 * t + 0.045 * t ** 12,
      )
    }),
  )
  const colour = new T.Color(),
    horn = new T.Color(garuda ? 0xe88c22 : 0x493835)
  for (let i = 0; i < bill.attributes.uv.count; i++) {
    const t = bill.attributes.uv.getY(i),
      a = tau * bill.attributes.uv.getX(i)
    colour.setHex(garuda ? 0xe79b2d : 0xb48455).lerp(horn, T.MathUtils.smoothstep(t, 0.423, 0.936))
    colour.multiplyScalar(0.89 + 0.23 * Math.cos(a) + 0.044 * Math.cos(a * 13 + t * 9.71))
    bill.attributes.color.setXYZ(i, colour.r, colour.g, colour.b)
  }
  const jaw = new Batch()
  jaw.add(
    skin,
    patch(21, 17, (u, t) => {
      const a = tau * u
      const r = Math.sqrt(Math.max(0.0001, 1 - t * t))
      return vec(0.077 * r * Math.sin(a), -0.034 + 0.036 * r * Math.cos(a) + 0.013 * t, -0.262 * t)
    }),
    garuda ? 0xd48522 : 0x856452,
  )
  jaw.add(skin, jewel(vec(0, -0.008, -0.096), 0.077, 0.011, 0.144), 0x4a2020)
  const mandible = jaw.build('Mandible')
  mandible.position.set(0, 0.231, -0.96)
  root.add(mandible)
  const orbit = cornea(false)
  orbit.emissiveIntensity = garuda ? 0.188 : 0.087
  const down = new Strands()
  const plume = garuda ? [0xd6ab64, 0xf0c482, 0xffeec9] : [0xad9e89, 0xc8bfaf, 0xf3eadb]
  for (let i = 0; i < 784; i++) {
    const a = rnd() * tau,
      t = rnd()
    const z = -0.934 + 0.556 * t
    const x = (0.156 + 0.061 * t) * Math.cos(a),
      y = (0.176 + 0.123 * t) * Math.sin(a)
    const base = vec(x, 0.276 - 0.213 * t + y, z)
    const control = vec(x * 1.258, 0.283 - 0.219 * t + y * 1.276, z + 0.052)
    const end = vec(x * 1.226, 0.235 - 0.214 * t + y * 1.177, z + 0.054 + 0.113 * rnd())
    const width = vec(-Math.sin(a), Math.cos(a), 0).setLength(0.0021 + 0.0054 * rnd())
    down.add(base, control, end, width, plume[Math.floor(rnd() * 3)], 4)
  }
  for (let i = 0; i < 911; i++) {
    const a = tau * rnd(),
      z = -0.604 + 0.932 * rnd()
    const t = Math.sqrt(Math.max(0.001, 1 - ((z + 0.038) / 0.66) ** 2))
    const x = 0.36 * Math.cos(a) * t,
      y = 0.331 * Math.sin(a) * t
    const length = 0.063 + 0.108 * rnd()
    const light = T.MathUtils.smoothstep(-0.68 * Math.sin(a) - 1.39 * z, -0.23, 0.51)
    mantle
      .setHex(tawny)
      .lerp(cream, light)
      .multiplyScalar(0.672 + 0.367 * rnd())
    down.add(
      vec(x, y, z),
      vec(1.139 * x, y * 1.123, z + 0.058),
      vec(1.127 * x, y * 1.17, z + length),
      vec(-Math.sin(a) * 0.005, Math.cos(a) * 0.006, 0.001),
      mantle,
      4,
    )
  }
  down.build(b, skin)
  for (const side of [-1, 1]) {
    const x = 0.155 * side
    const eyeCentre = vec(x, 0.313, -0.945)
    b.add(skin, jewel(eyeCentre, 0.032, 0.043, 0.063, 22), garuda ? 0x6b401e : 0x4f3026)
    const lens = new T.Mesh(eyeball(0.029, 0.029, 0.024, 0.069), orbit)
    lens.position.set(side * 0.171, 0.313, -0.951)
    lens.rotation.y = side * 1.947
    root.add(lens)
    // The eyelid sits above the iris. The end vanishes into the temple feathers.
    const brow = patch(19, 9, (u, t) => {
      const curve = Math.sin(Math.PI * u) ** 0.68
      return vec(
        side * (0.128 + 0.07 * curve - (t - 0.39) ** 2 * 0.099),
        0.321 + 0.032 * u + 0.008 * curve + 0.054 * t,
        -1.041 + 0.214 * u + 0.035 * t,
      )
    })
    b.add(feather, brow, garuda ? pale : 0xb99e81)
    b.add(skin, jewel(vec(0.079 * side, 0.305, -1.076), 0.014, 0.011, 0.025), ink)
    b.wire(
      skin,
      0x48221b,
      [
        vec(0.119 * side, 0.239, -0.969),
        vec(0.092 * side, 0.219, -1.033),
        vec(0.065 * side, 0.223, -1.134),
        vec(0.019 * side, 0.193, -1.217),
      ],
      0.0056,
      12,
      5,
    )
    const leg = vec(side * 0.161, -0.216, 0.266)
    const ankle = vec(side * 0.147, -0.292, 0.559)
    b.add(skin, rod(leg, ankle, 0.069, 0.043), 0xc97824)
    for (let i = -1; i <= 1; i++) {
      const x = ankle.x + i * 0.059
      b.wire(skin, 0xd79545, [ankle, vec(x, -0.353, 0.557), vec(x, -0.362, 0.412)], 0.019, 7, 6)
      const claw = patch(7, 9, (u, t) => {
        const a = tau * u
        const r = 0.016 * (1 - t * t)
        return vec(
          x + r * Math.cos(a),
          -0.351 + 0.073 * t + 0.031 * t * t + r * Math.sin(a),
          0.428 - 0.057 * Math.sin(Math.PI * t) + 0.022 * t,
        )
      })
      b.add(eye, claw, ink)
    }
    b.wire(
      skin,
      0xbd7128,
      [ankle, vec(ankle.x - side * 0.062, -0.319, 0.633), vec(ankle.x - side * 0.087, -0.352, 0.616)],
      0.023,
      7,
      6,
    )
    b.wire(
      eye,
      ink,
      [
        vec(ankle.x - side * 0.087, -0.352, 0.616),
        vec(ankle.x - side * 0.083, -0.389, 0.571),
        vec(ankle.x - side * 0.078, -0.376, 0.538),
      ],
      0.011,
      9,
      5,
    )
  }
  if (garuda) {
    b.add(
      gold,
      turn(
        [
          [0.369, 0.164],
          [0.394, 0.211],
          [0.445, 0.192],
          [0.48, 0.135],
          [0.6, 0.086],
          [0.651, 0.107],
          [0.759, 0.001],
        ],
        24,
      ).translate(0, 0, -0.78),
      gilt,
    )
    for (let i = 0; i < 14; i++) {
      const a = (i * tau) / 14
      b.add(gold, jewel(vec(0.17 * Math.cos(a), 0.48, -0.78 + 0.17 * Math.sin(a)), 0.03, 0.056, 0.03), gilt)
    }
    b.add(gold, jewel(vec(0, 0.435, -0.986), 0.051, 0.066, 0.036), 0xff4422)
    b.add(gold, new T.TorusGeometry(0.292, 0.026, 8, 48).rotateX(0.243).translate(0, 0.077, -0.357), gilt)
  }
  const body = b.build('Head, mantle and talons')
  root.add(body)
  return {
    root,
    wings,
    beak: vec(0, 0.097, -1.257),
    fly(phase: number, effort: number, bank: number) {
      mandible.rotation.x = -0.041 - 0.101 * effort * (0.5 + 0.5 * Math.sin(0.563 * phase))
      orbit.map!.offset.x = 0.031 * Math.sin(phase * 0.36)
      for (const { sign, arm, hand, blades } of wings) {
        blades.morphTargetInfluences![0] = effort * (0.57 - 0.41 * Math.cos(phase - 0.67))
        arm.rotation.z = sign * (0.234 + 0.74 * effort * Math.sin(phase) - bank * sign * 0.242)
        arm.rotation.y = sign * 0.095 * Math.cos(phase)
        hand.rotation.z = sign * (-0.207 + 0.508 * effort * Math.sin(phase - 0.91))
        hand.rotation.x = 0.26 * effort * Math.sin(phase - 1.32)
        hand.rotation.y = 0.27 * sign * effort * Math.cos(phase - 0.68)
      }
    },
  }
}

const ink = 0x211418
