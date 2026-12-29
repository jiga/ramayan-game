import * as T from 'three'
import { paint, random, vec, tau } from '../../bow/art'
import { Batch, jewel, patch, rod, turn } from '../../bow/shape'
import { cornea, eyeball, fang } from '../creature'

export function scales() {
  const rnd = random(46)
  const map = paint(256, 256, (c) => {
    c.fillStyle = '#484440'
    c.fillRect(0, 0, 256, 256)
    for (let y = -1; y <= 8; y++)
      for (let x = -1; x <= 8; x++) {
        const px = 32 * x + 16 * (y % 2),
          py = 32 * y
        const value = 70 + rnd() * 28
        const g = c.createRadialGradient(px, py + 8, 1, px, py, 26)
        g.addColorStop(0, `hsl(41,32%,${value}%)`)
        g.addColorStop(0.54, '#b3a59c')
        g.addColorStop(0.89, '#79716b')
        g.addColorStop(1, '#584738')
        c.fillStyle = g
        c.beginPath()
        c.moveTo(px - 16, py)
        c.quadraticCurveTo(px - 16, py - 22, px, py - 27)
        c.quadraticCurveTo(px + 16, py - 22, px + 16, py)
        c.quadraticCurveTo(px + 16, py + 9, px, py + 16)
        c.quadraticCurveTo(px - 16, py + 9, px - 16, py)
        c.fill()
      }
  })
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.repeat.set(3, 2)
  map.anisotropy = 4
  return new T.MeshStandardMaterial({
    map,
    roughness: 0.39,
    bumpMap: map,
    bumpScale: 0.046,
    vertexColors: true,
    side: T.DoubleSide,
  })
}

export function serpent(mat: T.Material, gold: T.Material, side: number, back: boolean) {
  const b = new Batch()
  const tint = back ? 0x388074 : 0x89613c
  const line = Array.from({ length: 39 }, (_, j) => {
    const f = j / 38,
      a = f * tau * 1.66 + 0.93
    return vec(0.358 * side * Math.cos(a), 0.176 * Math.sin(a), 0.242 * (f - 0.5))
  })
  line.push(
    vec(0.454 * side, -0.088, 0.223),
    vec(0.64 * side, -0.121, 0.168),
    vec(0.764 * side, 0.145, 0.069),
    vec(0.679 * side, 0.345, 0.05),
  )
  const path = new T.CatmullRomCurve3(line)
  const coils = b.add(mat, new T.TubeGeometry(path, 116, 0.056, 11), tint, 7, 0.9)
  const body = b.build('Coils')
  const rest = coils.attributes.position.clone()
  const points = (body.children[0] as T.Mesh).geometry.attributes.position
  let last = 0
  const p = line[line.length - 1]
  b.add(mat, jewel(vec(p.x, 0.227, 0.051), 0.174, 0.179, 0.069), tint)
  b.add(mat, jewel(p, 0.122, 0.091, 0.133), tint)
  for (const s of [-1, 1]) {
    b.add(gold, jewel(vec(p.x + s * 0.073, p.y + 0.036, p.z + 0.091), 0.039, 0.027, 0.021), 0xffb430)
    b.add(gold, jewel(vec(p.x + s * 0.073, p.y + 0.048, p.z + 0.105), 0.009, 0.018, 0.008), 0x140910)
    b.add(
      gold,
      rod(vec(p.x + s * 0.046, p.y, p.z + 0.121), vec(p.x + s * 0.042, p.y - 0.06, p.z + 0.151), 0.012, 0.001),
      0xffecb7,
    )
    b.wire(gold, 0xf53c1c, [p, vec(p.x, p.y, p.z + 0.23), vec(p.x + 0.045 * s, p.y, p.z + 0.266)], 0.008, 10, 4)
  }
  const root = b.build('Serpent bond')
  root.add(body)
  // The tail slides along the same helical path as the head pulls the neck taut.
  function uncoil(pull: number) {
    if (pull === last) return
    last = pull
    const first = Math.floor(86 * pull)
    const mesh = body.children[0] as T.Mesh
    mesh.geometry.setDrawRange(first * 66, (116 - first) * 66)
    const at = vec(),
      normal = vec()
    for (let j = first; j <= 116; j++) {
      const t = T.MathUtils.smoothstep(j, 83, 116)
      for (let k = 0; k < 12; k++) {
        const i = j * 12 + k
        at.fromBufferAttribute(rest, i)
        normal.set(side * 0.302, 0.326, 0).multiplyScalar((1 - t) * pull)
        points.setXYZ(i, at.x - normal.x, at.y - normal.y, at.z)
      }
    }
    points.needsUpdate = true
    mesh.geometry.computeVertexNormals()
  }
  return { root, head: p, uncoil }
}

// The hinge lies behind both rows of teeth. The throat fills the space behind the moving jaws.
export function leviathan(gold: T.Material, queen: boolean) {
  const root = new T.Group()
  root.name = queen ? 'Surasa' : 'Simhika'
  const b = new Batch()
  const hide = scales()
  hide.map!.repeat.set(6.6, 4.3)
  hide.bumpScale = 0.038
  const tooth = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: T.DoubleSide })
  const shell = queen ? 0x235766 : 0x572e59
  const ridge = queen ? 0x448679 : 0x75507c
  const mouth = 0x4b1525
  const gilt = 0xfcc060
  b.add(hide, jewel(vec(0, -0.13, -0.76), 1.03, 1.42, 1.09, 32), shell)
  // The keel and the ribbed belly turn away under the head.
  const throat = patch(61, 78, (u, t) => {
    const a = tau * u
    const recoil = Math.max(0, t - 0.46) ** 2
    const depth = 0.966 - 0.193 * Math.sin(Math.PI * t) + 0.156 * t
    const ventral = Math.max(0, Math.cos(a)) ** 8
    const plate = ventral * (0.039 + 0.03 * Math.sin(t * tau * 21))
    return vec(
      (depth + plate) * Math.sin(a) + 1.76 * recoil,
      -0.131 - 4.372 * t,
      -0.8 + (depth + plate) * Math.cos(a) - 3.8 * recoil + 0.194 * Math.sin(t * tau),
    )
  })
  b.add(hide, throat)
  const neck = throat.attributes
  const colour = new T.Color(),
    bone = new T.Color(queen ? 0xb99256 : 0x91697c)
  for (let i = 0; i < neck.uv.count; i++) {
    const a = neck.uv.getX(i) * tau,
      t = neck.uv.getY(i)
    const keel = T.MathUtils.smoothstep(Math.cos(a) + 0.014 * Math.sin(t * 120), 0.77, 0.875)
    colour
      .setHex(shell)
      .lerp(bone, keel)
      .multiplyScalar(0.83 + 0.122 * Math.sin(7 * a + t * 13) + keel * 0.156 * Math.sin(t * 21 * tau))
    neck.color.setXYZ(i, colour.r, colour.g, colour.b)
  }
  if (queen) {
    for (const sign of [-1, 1]) {
      const hood = b.add(
        hide,
        patch(52, 75, (u, v) => {
          const f = Math.sin(Math.PI * v) ** 0.57
          return vec(
            sign * (0.312 + 1.587 * f * (1 - u)),
            v * 3.131 - 1.508,
            -0.78 - 0.3 * v + 0.419 * u + 0.039 * Math.sin(v * tau * 12 + u * 0.88),
          )
        }),
        ridge,
      )
      // Pale edging and a dark lateral stripe follow the ribs of the hood.
      const colours = hood.attributes.color
      const dye = new T.Color(),
        teal = new T.Color(shell),
        saffron = new T.Color(0xd4a754)
      for (let k = 0; k < colours.count; k++) {
        const u = hood.attributes.uv.getX(k),
          v = hood.attributes.uv.getY(k)
        const band = 0.18 + 0.12 * Math.sin(v * Math.PI)
        dye.setHex(ridge).lerp(teal, 0.6 + 0.4 * Math.cos(19 * v))
        dye.lerp(saffron, 0.79 * Math.exp(-(((u - band) / 0.054) ** 2)))
        colours.setXYZ(k, dye.r, dye.g, dye.b)
      }
      for (let j = 0; j < 12; j++) {
        const y = (j + 0.34) / 12
        b.add(
          hide,
          patch(5, 21, (u, t) => {
            const v = y + 0.0062 * (u - 0.5) - 0.021 * Math.sin(t * Math.PI)
            const edge = 0.312 + 1.587 * Math.sin(v * Math.PI) ** 0.57
            return vec(
              sign * (edge * (1 - t) + 0.68 * t),
              v * 3.131 - 1.508,
              -0.772 - 0.3 * v + 0.414 * t + 0.036 * Math.sin(12 * tau * v + t * 0.88) + 0.01 * Math.sin(u * Math.PI),
            )
          }),
          0xce994a,
        )
      }
    }
  } else {
    for (let i = 0; i < 30; i++) {
      const a = i * 2.39996,
        dx = Math.sin(a),
        dy = Math.cos(a)
      const origin = vec(dx * 0.783, dy * 0.89, -0.34)
      const end = vec(dx * (1.787 + 0.17 * Math.sin(4 * a)), 1.421 * dy, -0.537)
      b.add(hide, rod(origin, end, 0.159, 0.002, 12), ridge)
    }
  }
  b.add(tooth, jewel(vec(0, 0, 0.209), 0.961, 0.894, 0.457, 34), mouth)
  const hull = b.build(queen ? 'Cobra hood' : 'Sea spines')
  root.add(hull)
  // Both halves pivot at the same hinge. Their inside edges define the gums and palate.
  const hinge = 0.561
  const eyeMat = cornea(true)
  eyeMat.emissiveIntensity = queen ? 0.413 : 0.752
  const jaws = [1, -1].map((sign) => {
    const upper = sign > 0
    const width = upper ? 1.068 : 0.937
    const z = hinge + (upper ? 0.042 : 0)
    const jaw = (a: number, r: number, height: number) => {
      const x = Math.sin(a),
        p = Math.cos(a)
      const brow = upper
        ? 0.163 * Math.exp(-(((Math.abs(x) - 0.72) / 0.286) ** 2)) * T.MathUtils.smoothstep(height, 0.11, 0.51)
        : 0
      const tissue = 0.027 * Math.cos(7 * a) * r + brow
      return vec(
        x * width * r * (1 - 0.197 * p + 0.03 * Math.cos(a * 4)),
        sign * (height + 0.087 * x * x * r - 0.028 * p + tissue),
        z + 1.071 * r * p,
      )
    }
    const gum = (a: number) => jaw(a, 0.867, -0.154)
    function layers(mat: T.Material, rows: number[][]) {
      const mesh = b.add(
        mat,
        patch(126, rows.length - 1, (u, v) => {
          const [r, h] = rows[Math.round(v * (rows.length - 1))]
          const p = jaw(tau * u, r, h)
          const fold = Math.cos(31 * tau * u)
          p.y += sign * (0.007 + 0.004 * Math.sin(48 * u)) * fold * r * r
          return p
        }),
      )
      const { uv, color } = mesh.attributes
      const tone = new T.Color()
      for (let i = 0; i < uv.count; i++) {
        const j = Math.round(uv.getY(i) * (rows.length - 1))
        const a = tau * uv.getX(i)
        const band = Math.pow(0.5 + 0.5 * Math.sin(a * 28 + 0.22 * Math.sin(a * 4)), 6)
        const value = 1 - 0.175 * band + 0.106 * Math.cos(a * 7) + 0.12 * Math.sin(a * 4)
        tone.setHex(rows[j][2]).multiplyScalar(value)
        color.setXYZ(i, tone.r, tone.g, tone.b)
      }
    }
    layers(tooth, [
      [0.001, -0.021, 0x170712],
      [0.267, -0.026, 0x2a0e19],
      [0.404, -0.072, 0x63202a],
      [0.517, -0.061, 0x391220],
      [0.534, -0.092, 0x661e25],
      [0.606, -0.11, 0x882935],
      [0.637, -0.083, 0x481323],
      [0.716, -0.119, 0x792838],
      [0.761, -0.132, 0x9f4544],
      [0.833, -0.182, 0x661920],
      [0.874, -0.209, 0xa74c44],
      [0.904, -0.178, 0x732132],
      [0.943, -0.161, 0x481e25],
      [0.993, -0.139, 0x542425],
    ])
    layers(hide, [
      [0.937, -0.147, 0x5a3537],
      [0.994, -0.159, 0x7e563d],
      [1.023, -0.111, 0x917952],
      [1.041, -0.048, 0x887858],
      [1.038, 0.017, ridge],
      [1.029, 0.137, shell],
      [0.976, 0.253, shell],
      [0.866, 0.371, ridge],
      [0.722, upper ? 0.509 : 0.401, shell],
      [0.58, upper ? 0.633 : 0.44, ridge],
      [0.412, upper ? 0.726 : 0.45, shell],
      [0.14, upper ? 0.737 : 0.44, shell],
      [0.005, upper ? 0.731 : 0.399, shell],
    ])
    for (let i = -11; i <= 11; i++) {
      const a = i * 0.134 + 0.014 * Math.sin(3.11 * i + 0.68)
      const k = Math.abs(i),
        large = k === (upper ? 5 : 7)
      if (upper && (k === 4 || k === 6)) continue
      if (queen && upper && k < 3 && i % 2 === 0) continue
      const root = gum(a)
      const length = large ? (upper ? 0.66 : 0.36) : 0.108 + 0.128 * Math.sin(i * 5.68 + sign * 3.1) ** 2
      const radius = large ? (upper ? 0.134 : 0.081) : 0.034 + 0.021 * Math.cos(i * 0.67) ** 2
      const end = root.clone()
      end.x *= large ? 0.813 : 0.944
      end.y -= length * sign
      end.z -= large ? 0.291 : 0.125
      root.y += sign * 0.055
      fang(b, tooth, root, end, radius, large ? 0.138 : 0.047)
      b.add(
        tooth,
        jewel(root.clone().add(vec(0, -sign * 0.056, 0.004)), 1.33 * radius, 0.867 * radius, radius),
        0x733432,
      )
    }
    // Project a curved row of labial scales above the bite.
    for (let i = -12; i <= 12; i++) {
      const a = (i + 0.118 * Math.sin(i * 4)) * 0.12
      const row = patch(6, 4, (u, t) => {
        const arc = a + 0.064 * (2 * u - 1) * (0.959 - 0.111 * Math.cos(t * tau))
        const rise = 0.051 * t + 0.05 * t * t
        const radius = 1.032 + 0.011 * Math.sin(Math.PI * t) + 0.006 * Math.sin(Math.PI * u)
        return jaw(arc, radius, -0.106 + rise)
      })
      b.add(hide, row, new T.Color(queen ? 0xb8995e : 0xa48772).multiplyScalar(0.76 + 0.214 * Math.cos(i * 4.11)))
    }
    if (upper)
      for (const side of [-1, 1]) {
        const socket = vec(side * 0.59, 0.367, z + 0.434)
        b.add(hide, jewel(socket, 0.297, 0.251, 0.31, 30), ridge)
        const orbit = (x: number, y: number, d: number) => vec(side * (0.623 + x), 0.416 + y, z + d - 0.038)
        b.add(tooth, jewel(orbit(0.015, 0.015, 0.701), 0.171, 0.139, 0.102, 24), 0x311e17)
        for (const upperLid of [1, -1]) {
          const lid = patch(23, 7, (u, v) => {
            const a = (u - 0.5) * 2
            const swell = Math.sqrt(1 - a * a)
            const x = 0.186 * a
            const y = 0.037 * a + upperLid * (0.112 * swell + 0.092 * v) + 0.014
            const d = 0.793 - 0.132 * a * a - 0.191 * v + 0.034 * Math.sin(Math.PI * v) - 0.048 * a
            return orbit(x, y, d)
          })
          b.add(hide, lid, upperLid > 0 ? shell : ridge)
        }
        const nare = jaw(0.276 * side, 0.976, 0.241)
        b.add(hide, jewel(nare, 0.108, 0.071, 0.081, 18), shell)
        b.add(tooth, jewel(nare.clone().add(vec(0.009 * side, 0.036, 0.059)), 0.058, 0.029, 0.018, 16), 0x120d0f)
        b.add(gold, new T.TorusGeometry(0.137, 0.023, 8, 25).translate(side * 1.074, 0.016, z + 0.155), gilt)
      }
    if (upper && queen) {
      b.add(
        gold,
        turn(
          [
            [0.616, 0.74],
            [0.697, 0.823],
            [0.781, 0.671],
            [0.888, 0.61],
            [0.95, 0.527],
            [0.994, 0.581],
            [1.16, 0.298],
            [1.376, 0.089],
            [1.52, 0.001],
          ],
          30,
        ).translate(0, -0.114, z - 0.035),
        gilt,
      )
      for (let i = 0; i < 23; i++) {
        const a = (tau * i) / 23
        b.add(gold, jewel(vec(0.692 * Math.sin(a), 0.67, z - 0.021 + 0.692 * Math.cos(a)), 0.076, 0.125, 0.076), gilt)
      }
      b.add(gold, jewel(vec(0, 0.868, z + 0.611), 0.153, 0.211, 0.091), 0x9f1720)
    }
    const group = b.build(upper ? 'Upper jaw' : 'Lower jaw')
    if (upper)
      for (const side of [-1, 1]) {
        const orb = new T.Mesh(eyeball(0.156, 0.13, 0.103, 0.292), eyeMat)
        orb.position.set(side * 0.628, 0.436, z + 0.695)
        orb.rotation.y = side * 0.194
        group.add(orb)
      }
    root.add(group)
    return group
  })
  // Sundara 5.1.167 gives Surasa a long tongue. It moves with the lower jaw.
  const tongue = queen
    ? new T.Mesh(
        patch(31, 23, (u, t) => {
          const a = tau * u
          const width = (0.211 - 0.159 * t) * Math.sqrt(Math.max(0.0001, 1 - t ** 9))
          const cross = width * Math.sin(a)
          const height =
            width * (0.46 * Math.cos(a) - 0.18 * Math.exp(-(cross * cross) / 0.0011) + 0.009 * Math.sin(a * 12 + t * 4))
          return vec(cross, 0.04 + 0.173 * Math.sin(Math.PI * t) - 0.077 * t ** 5 + height, 1.367 * t)
        }),
        new T.MeshStandardMaterial({ color: 0x75253e, roughness: 0.24, side: T.DoubleSide }),
      )
    : null
  if (tongue) {
    tongue.position.z = 0.63
    tongue.name = 'Surasa · tongue'
    tongue.receiveShadow = true
    for (const side of [-1, 1]) {
      const fork = new T.Mesh(
        patch(9, 12, (u, t) => {
          const w = 0.031 * (1 - 0.97 * t)
          return vec(
            side * (0.011 + 0.113 * t * t) + w * Math.sin(tau * u),
            0.007 - 0.137 * t + 0.027 * Math.sin(4 * t) + w * Math.cos(tau * u),
            1.29 + 0.31 * t,
          )
        }),
        tongue.material,
      )
      tongue.add(fork)
    }
    jaws[1].add(tongue)
  }
  return {
    root,
    open(angle: number) {
      eyeMat.map!.offset.x = 0.026 + 0.037 * Math.cos(angle * 2.17)
      eyeMat.map!.offset.y = 0.106 * angle - 0.029
      jaws[0].rotation.x = -0.43 * angle
      jaws[1].rotation.x = 0.83 * angle
      if (tongue) {
        tongue.scale.z = 0.46 + 0.54 * T.MathUtils.smoothstep(angle, 0.49, 1.4)
        tongue.rotation.y = 0.136 * Math.sin(4.2 * angle)
      }
    },
  }
}
