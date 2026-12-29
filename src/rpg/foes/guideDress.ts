import * as T from 'three'
import { Batch, turn, jewel, patch } from '../../bow/shape'
import { tau, vec as v } from '../../bow/art'
import type { Region } from '../contract'
export type Role = Exclude<Region, 'shore' | 'sarayu'>

const gold = 0xe5a440,
  pale = 0xffdb8e,
  jade = 0x1d8867,
  ruby = 0xb50c13
const tauHalf = Math.PI
const channel = (r: number, w: number, y: number, sides = 36) =>
  new T.TorusGeometry(r, w, 6, sides).rotateX(tauHalf / 2).translate(0, y, 0)
type Paint = {
  gold: T.MeshStandardMaterial
  silk: T.MeshStandardMaterial
  matte: T.MeshStandardMaterial
}

function crown(scalp: T.Object3D, a: Paint) {
  const work = new Batch()
  const scale = 0.887
  const cloth = 0x124942
  const profile = [
    [0, 0.105],
    [0.004, 0.114],
    [0.018, 0.117],
    [0.026, 0.115],
    [0.032, 0.111],
    [0.042, 0.114],
    [0.045, 0.099],
    [0.051, 0.1],
    [0.093, 0.095],
    [0.134, 0.068],
    [0.171, 0.04],
    [0.19, 0.009],
    [0.21, 0.001],
  ]
  work.add(a.silk, turn(profile, 48), cloth)
  for (const [radius, y, r] of [
    [0.109, 0, 0.0037],
    [0.115, 0.007, 0.003],
    [0.116, 0.029, 0.0032],
    [0.111, 0.04, 0.003],
    [0.099, 0.049, 0.004],
    [0.066, 0.136, 0.005],
    [0.043, 0.174, 0.005],
    [0.022, 0.188, 0.0036],
  ])
    work.add(a.gold, channel(radius, r, y), y > 0.03 ? gold : pale)
  work.add(
    a.gold,
    turn(
      [
        [0.138, 0.061],
        [0.145, 0.062],
        [0.153, 0.047],
        [0.163, 0.036],
        [0.173, 0.039],
        [0.182, 0.024],
        [0.192, 0.016],
        [0.214, 0.005],
        [0.219, 0.001],
      ],
      32,
    ),
    gold,
  )
  for (let i = 0; i < 20; i++) {
    const t = (tau * i) / 20
    const p = (r: number, y: number, turn = 0) => v(r * Math.sin(t + turn), y, -r * Math.cos(t + turn))
    for (const s of [-1, 1])
      work.wire(
        a.gold,
        gold,
        [p(0.104, 0.051), p(0.101, 0.074, s * 0.118), p(0.089, 0.104, s * 0.119), p(0.065, 0.135)],
        0.0033,
        15,
        5,
      )
    const raised = patch(7, 11, (s, u) => {
      const angle = (s - 0.5) * 0.217 * (0.45 + 0.55 * Math.sin(tauHalf * u))
      return p(0.105 - 0.039 * u ** 1.92 + 0.0045 * Math.sin(s * Math.PI), 0.05 + 0.085 * u, angle)
    })
    work.add(a.gold, raised, 0xc27b1b)
    work.add(a.gold, jewel(p(0.116, 0.017), 0.009, 0.011, 0.009, 8), pale)
    work.add(a.gold, jewel(p(0.123, 0.017), 0.005, 0.007, 0.006, 9), i % 2 === 0 ? ruby : jade)
    work.add(a.gold, jewel(p(0.103, 0.073), 0.007, 0.014, 0.007, 8), pale)
  }
  const c = work.build('Gilded lotus crown')
  c.position.set(0, 0.044, 0.064)
  c.scale.setScalar(scale)
  scalp.add(c)
}

function staff(a: Paint) {
  const b = new Batch()
  // The leather spans the fingers. Keep all brass collars outside the closed hand.
  const wood = 0x582514
  const brass = 0xb97831
  a.matte.onBeforeCompile = (shader) => {
    const vary = 'varying vec3 staffPosition;\n'
    shader.vertexShader =
      vary + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n staffPosition=position;')
    shader.fragmentShader =
      vary +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec3 at=staffPosition;
      float arc=atan(at.z,at.x);
      float fibre=sin(arc*31.+sin(37.*at.y)+1.77*sin(64.*at.y+5.*arc));
      float ring=sin(35.*arc-81.*at.y+5.*fibre);
      diffuseColor.rgb*=.89+.103*fibre+.13*ring;
    `,
      )
  }
  b.add(
    a.matte,
    turn(
      [
        [0, 0.014],
        [0.052, 0.017],
        [0.19, 0.013],
        [0.82, 0.016],
        [1.141, 0.016],
        [1.149, 0.0191],
        [1.296, 0.0191],
        [1.313, 0.015],
        [1.506, 0.014],
        [1.554, 0.021],
        [1.612, 0.014],
        [1.631, 0.01],
      ],
      24,
    ),
    wood,
  )
  for (const h of [0.022, 0.048, 1.138, 1.155, 1.304, 1.319, 1.524, 1.539, 1.571, 1.612]) {
    b.add(a.gold, channel(h < 1 ? 0.015 : h < 1.37 ? 0.018 : 0.017, 0.0033, h, 24), brass)
  }
  const wrap = Array.from({ length: 197 }, (_, i) => {
    const angle = (tau * 16 * i) / 196
    return v(0.0182 * Math.cos(angle), 1.159 + (0.14 * i) / 196, 0.0182 * Math.sin(angle))
  })
  b.wire(a.matte, 0x2b1208, wrap, 0.0014, 224, 5)
  const fork = [v(-0.092, 1.712, 0), v(-0.068, 1.674, 0), v(0, 1.629, 0), v(0.065, 1.676, 0), v(0.094, 1.718, 0)]
  b.wire(a.matte, wood, fork, 0.0136, 32, 12)
  for (const end of [fork[0], fork[4]]) {
    b.add(a.gold, jewel(end, 0.0148, 0.0158, 0.0151, 13), brass)
    b.add(a.matte, jewel(end.clone().add(v(0, 0.007, 0)), 0.011, 0.014, 0.011, 11), wood)
  }
  b.add(a.gold, jewel(v(0, 1.63, 0), 0.0195, 0.023, 0.019, 16), brass)
  b.add(a.matte, jewel(v(0, 1.63, -0.015), 0.0094, 0.012, 0.008, 11), 0x712913)
  const thread = Array.from({ length: 39 }, (_, j) => {
    const angle = (j * tau) / 38
    return v(0.033 * Math.sin(angle), 1.47 - 0.118 * Math.cos(angle), -0.019 - 0.024 * Math.cos(angle))
  })
  b.wire(a.matte, 0x3b1d0b, thread, 0.0024, 45, 5)
  for (const p of thread.slice(1)) b.add(a.matte, jewel(p, 0.009, 0.009, 0.009, 8), 0x56250e)
  b.add(a.gold, channel(0.015, 0.003, 0.017, 18), gold)
  return b.build('Sage’s staff')
}

function mace(a: Paint, carried = false) {
  const b = new Batch()
  const shaft = carried
    ? [
        [0.944, 0.023],
        [1.103, 0.019],
        [1.286, 0.019],
        [1.364, 0.024],
        [1.416, 0.043],
        [1.457, 0.009],
      ]
    : [
        [1.169, 0.024],
        [1.252, 0.019],
        [1.29, 0.043],
        [1.336, 0.011],
      ]
  b.add(
    a.gold,
    turn(
      [
        [0, 0.031],
        [0.032, 0.09],
        [0.069, 0.169],
        [0.131, 0.211],
        [0.23, 0.249],
        [0.315, 0.224],
        [0.392, 0.158],
        [0.46, 0.072],
        [0.493, 0.052],
        [0.519, 0.069],
        [0.543, 0.052],
        [0.556, 0.036],
        ...shaft,
      ],
      44,
    ),
    carried ? 0x774521 : gold,
  )
  for (let j = 0; j < 24; j++) {
    const t = (tau * j) / 24
    const p = (r: number, y: number) => v(r * Math.cos(t), y, r * Math.sin(t))
    b.wire(
      a.gold,
      j % 2 ? gold : pale,
      [p(0.104, 0.039), p(0.181, 0.087), p(0.25, 0.231), p(0.213, 0.34), p(0.091, 0.444)],
      0.0176,
      18,
      7,
    )
    b.add(a.gold, jewel(p(0.261, 0.231), 0.012, 0.015, 0.012, 9), carried ? jade : ruby)
  }
  for (const [r, h] of [
    [0.139, 0.054],
    [0.261, 0.227],
    [0.201, 0.378],
    [0.067, 0.5],
    [0.039, 0.608],
    [carried ? 0.023 : 0.036, carried ? 1.105 : 1.061],
    [carried ? 0.022 : 0.033, carried ? 1.296 : 1.177],
  ])
    b.add(a.gold, channel(r, 0.008, h), pale)
  if (carried) {
    b.add(a.gold, jewel(v(0, 1.461, 0), 0.016, 0.029, 0.016, 18), jade)
    b.add(
      a.matte,
      turn(
        [
          [1.117, 0.0192],
          [1.269, 0.0192],
        ],
        32,
      ),
      0x331612,
    )
    for (const y of [1.321, 1.338, 1.352, 1.393]) b.add(a.gold, channel(y > 1.38 ? 0.034 : 0.024, 0.003, y), pale)
    return b.build('Vibhishana’s gada')
  }
  const tool = b.build('Hanuman’s gada')
  tool.position.set(0.509, 0, 0.113)
  tool.rotation.z = 0.173
  tool.position.y = -new T.Box3().setFromObject(tool, true).min.y
  return tool
}

function tie(scalp: T.Object3D, paint: Paint, forest: boolean) {
  const b = new Batch()
  for (let i = 0; i < 4; i++) {
    const thread = Array.from({ length: 61 }, (_, j) => {
      const a = (tau * j) / 60,
        depth = Math.sin(a)
      const radius = (forest ? 0.067 : 0.057) - i * 0.001 + 0.002 * Math.sin(7 * a + i * 0.67)
      return v(
        (forest ? -0.006 : 0.004) + radius * Math.cos(a),
        (forest ? 0.096 : 0.106) + 0.0045 * i - 0.014 * depth + 0.003 * Math.sin(3 * a + i * 0.9),
        0.112 + 0.072 * depth,
      )
    })
    b.wire(paint.matte, i === 1 ? 0xc49a62 : forest ? 0x61341d : 0x88552d, thread, 0.00258, 63, 5)
  }
  scalp.add(b.build('Twisted bark cord'))
}

export function decorate(role: Role, root: T.Group, scalp: T.Object3D) {
  const material = (metalness: number, roughness: number) =>
    new T.MeshStandardMaterial({ vertexColors: true, metalness, roughness, side: T.DoubleSide })
  const a: Paint = {
    matte: material(0.03, 0.666),
    gold: material(0.921, 0.319),
    silk: material(0.02, 0.749),
  }
  const monkey = role === 'kishkindha'
  const elder = role === 'hermitage'
  if (role === 'lanka') {
    crown(scalp, a)
    root.add(mace(a, true))
  }
  if (role === 'ayodhya' || role === 'dandaka') tie(scalp, a, role === 'dandaka')
  if (elder) root.add(staff(a))
  if (monkey) root.add(mace(a))
}
