import * as T from 'three'
import { vec as v } from '../../bow/art'
import { Batch, patch, jewel, rod, turn } from '../../bow/shape'
import type { Role } from './guideDress'
import clothTexture from '../../epic/assets/silk.webp'
import relief from '../../bow/assets/relief-normal.webp'
import { texture } from '../../setu/materials'

const gold = 0xffca65
type Cloth = {
  fabric: T.MeshStandardMaterial
  lace: T.MeshStandardMaterial
  metal: T.MeshStandardMaterial
  wood: T.MeshStandardMaterial
}
async function cloth(): Promise<Cloth> {
  const [weave, cut] = await Promise.all([texture(clothTexture), texture(relief)])
  const common = { vertexColors: true, side: T.DoubleSide }
  const fabric = new T.MeshPhysicalMaterial({
    ...common,
    map: weave,
    roughness: 0.856,
    sheen: 0.21,
    sheenColor: 0xe0a44a,
    bumpMap: weave,
    bumpScale: 0.00054,
  })
  fabric.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      vec3 knots=texture2D(map,vMapUv).rgb;
      diffuseColor.rgb*=.724+knots.r*.664;
    `,
    )
  }
  const lace = new T.MeshStandardMaterial({
    ...common,
    normalMap: cut,
    metalness: 0.697,
    roughness: 0.527,
    normalScale: new T.Vector2(0.54, 0.55),
  })
  const metal = new T.MeshStandardMaterial({ ...common, metalness: 0.882, roughness: 0.317 })
  const wood = new T.MeshStandardMaterial({ ...common, roughness: 0.682, bumpMap: weave, bumpScale: 0.0015 })
  return { fabric, lace, metal, wood }
}

// The low point of the fitted mala carries one lotus pendant.
function pendant(b: Batch, a: Cloth, king: boolean) {
  const seat = v(0, king ? 1.303 : 1.317, king ? -0.149 : -0.151)
  const scale = king ? 1 : 0.82
  const at = (x: number, y: number, z: number) => seat.clone().addScaledVector(v(x, y, z), scale)
  const gem = king ? 0x00674d : 0x8d1010
  for (const side of [-1, 1]) {
    const clasp = [at(side * 0.013, 0.01, 0.008), at(side * 0.011, -0.003, -0.003), at(0, -0.011, -0.006)]
    b.wire(a.metal, gold, clasp, 0.0026, 8, 6)
  }
  for (const [r, depth] of [
    [0.039, -0.005],
    [0.032, -0.008],
    [0.019, -0.011],
    [0.016, -0.012],
  ]) {
    b.add(
      a.metal,
      new T.TorusGeometry(r * scale, 0.0024 * scale, 7, 42).translate(...at(0, -0.042, depth).toArray()),
      gold,
    )
  }
  b.add(a.lace, jewel(at(0, -0.042, 0), 0.039 * scale, 0.039 * scale, 0.009 * scale, 18), 0x8b3a14)
  b.add(a.metal, jewel(at(0, -0.042, -0.012), 0.015 * scale, 0.015 * scale, 0.009 * scale, 14), gem)
  for (let i = 0; i < 16; i++) {
    const angle = (2 * Math.PI * i) / 16
    const x = Math.cos(angle),
      y = Math.sin(angle)
    const bud = at(x * 0.026, -0.042 + y * 0.026, -0.009)
    const petal = new T.SphereGeometry(1, 8, 6).scale(0.007 * scale, 0.0036 * scale, 0.0031 * scale)
    b.add(a.metal, petal.rotateZ(angle).translate(...bud.toArray()), i % 2 ? gold : 0xffe09b)
    b.add(a.metal, jewel(at(x * 0.035, -0.042 + y * 0.035, -0.008), 0.0022, 0.0022, 0.0018, 6), gold)
  }
}

function mantle(b: Batch, a: Cloth) {
  const cape = (u: number, t: number) => {
    const x = u * 2 - 1
    const z = (0.181 + 0.21 * t) * Math.cos(x * 1.55) + 0.029 * Math.cos(32 * u + 1.27 * Math.sin(3 * t))
    return v(
      (0.284 + 0.176 * t) * Math.sin(x * 1.73),
      1.484 - 1.371 * t - 0.12 * x * x * (1 - t),
      z + 0.133 * t - 0.046,
    )
  }
  b.add(a.fabric, patch(88, 57, cape), 0x72273d, 4.7, 3.3)
  for (const offset of [0.01, 0.044]) {
    for (const side of [offset, 1 - offset]) {
      const edge = Array.from({ length: 49 }, (_, i) => cape(side, i / 48))
      b.wire(a.metal, gold, edge, 0.0033, 59, 6)
    }
  }
  for (const side of [-1, 1]) {
    const center = v(0.216 * side, 1.411, -0.013)
    const guard = (u: number, t: number) => {
      const angle = (u - 0.5) * Math.PI * 1.23
      const r = 0.117 * Math.cos(t * 1.115) + 0.009 * Math.cos(12 * angle)
      return center
        .clone()
        .add(
          v(
            side * r * Math.cos(angle),
            0.015 + 0.114 * t - 0.054 * Math.cos(angle) * Math.sin(1.8 + t * 0.67),
            r * Math.sin(angle),
          ),
        )
    }
    b.add(a.lace, patch(47, 15, guard), 0x8c4227, 3, 1.021)
    for (const u of [0, 1])
      b.wire(
        a.metal,
        gold,
        Array.from({ length: 14 }, (_, i) => guard(u, i / 13)),
        0.006,
        15,
        6,
      )
    for (const t of [0, 0.16, 0.771, 1])
      b.wire(
        a.metal,
        gold,
        Array.from({ length: 36 }, (_, i) => guard(i / 35, t)),
        0.0046,
        48,
        5,
      )
    for (let j = 0; j < 8; j++) {
      const p = guard((j + 0.53) / 8, 0.374)
      b.add(a.lace, jewel(p, 0.015, 0.025, 0.017, 10), gold)
      b.add(
        a.metal,
        jewel(p.clone().add(v(0.012 * side, 0, 0)), 0.008, 0.014, 0.01, 9),
        j % 2 === 0 ? 0xc21415 : 0x177458,
      )
    }
  }
}

function longbow(b: Batch, a: Cloth) {
  // Both limbs leave the same straight leather grip. Their tips meet one string.
  const p = (t: number, offset = 0) => {
    const u = Math.abs(t)
    const bend = 0.086 * (1 - Math.cos(Math.PI * u)) - 0.029 * Math.sin(2 * Math.PI * u)
    return v(0, 0.756 * t, bend * T.MathUtils.smoothstep(u, 0.092, 0.33) + offset)
  }
  b.add(
    a.wood,
    turn(
      [
        [-0.066, 0.014],
        [-0.055, 0.01915],
        [0.055, 0.01915],
        [0.066, 0.014],
      ],
      32,
    ),
    0x351b10,
  )
  const leather = Array.from({ length: 193 }, (_, i) => {
    const angle = (Math.PI * i) / 8
    return v(0.01865 * Math.sin(angle), 0.104 * (i / 192 - 0.5), 0.01865 * Math.cos(angle))
  })
  b.wire(a.wood, 0x77422c, leather, 0.00079, 216, 5)
  b.wire(
    a.wood,
    0x78341d,
    Array.from({ length: 41 }, (_, j) => p(j / 20 - 1)),
    0.014,
    53,
    9,
  )
  for (const s of [-1, 1]) {
    b.wire(
      a.metal,
      gold,
      Array.from({ length: 15 }, (_, j) => p(j / 7 - 1, s * 0.012)),
      0.0025,
      41,
      6,
    )
    for (const fraction of [0.118, 0.716, 0.81, 0.946, 0.989])
      b.add(a.lace, jewel(p(fraction * s), 0.019, 0.031, 0.019, 8), gold)
    for (const y of [0.055, 0.062, 0.107, 0.115])
      b.add(
        a.metal,
        new T.TorusGeometry(0.0195, 0.0024, 6, 24).rotateX(Math.PI / 2).translate(...p((s * y) / 0.756).toArray()),
        gold,
      )
  }
  b.add(a.fabric, rod(p(-1), p(1), 0.0014, 0.0014, 5), 0xffe6c3)
}

export async function shawl(root: T.Group, role: Role) {
  if (role === 'ayodhya' || role === 'hermitage') return
  const b = new Batch(),
    surface = await cloth()
  if (role === 'dandaka') {
    longbow(b, surface)
    root.children[0].add(b.build('Lakshmana’s bow'))
    return
  }
  pendant(b, surface, role === 'lanka')
  if (role === 'lanka') mantle(b, surface)
  const outfit = b.build('Ceremonial cloth')
  const chest = root.getObjectByName(role === 'kishkindha' ? 'Torso' : 'Chest')!
  const frame = chest.matrixWorld.clone().invert()
  const scale = root.children[0].scale
  outfit.applyMatrix4(frame.multiply(new T.Matrix4().makeScale(scale.x, scale.y, scale.z)))
  chest.add(outfit)
}
