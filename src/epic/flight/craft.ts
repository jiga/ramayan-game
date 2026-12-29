import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { tau, vec } from '../../bow/art'
import { Batch, jewel, patch, rod, turn } from '../../bow/shape'
import { palaceSurfaces, type PalaceSurfaces } from '../../bow/surfaces'
import { texture } from '../../setu/materials'
import silkURL from '../assets/silk.webp'

const gilt = 0xffc565
type Passenger = 'Rama' | 'Sita' | 'Ravana' | 'Lakshmana' | 'Vibhishana' | 'Companion'
type Court = Awaited<ReturnType<typeof regalia>>

export async function regalia() {
  const [s, map] = await Promise.all([palaceSurfaces(), texture(silkURL, true)])
  const brocade = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.636,
    map,
    bumpMap: map,
    bumpScale: 0.013,
    side: T.DoubleSide,
  })
  const silk = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.668, side: T.DoubleSide })
  return { ...s, brocade, silk }
}

// These reduced meshes use the same posed bodies and hand scans as the foreground actors.
// Two bones turn the head while the base of the throat stays on the chest.
const models = import.meta.glob<string>('./passengers/*.glb', { eager: true, import: 'default', query: '?url' })
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)

export async function passenger(role: Passenger, s: Court, aloft = false, homecoming = false) {
  const woman = role === 'Sita'
  const king = role === 'Ravana'
  const asset = woman && aloft ? 'SitaBundle' : woman && homecoming ? 'SitaReturn' : role
  const { scene: root } = await loader.loadAsync(models['./passengers/' + asset + '.glb'])
  root.name = role
  root.traverse((n) => {
    if (n instanceof T.Mesh) n.castShadow = n.receiveShadow = true
  })
  const head = root.getObjectByName('Head')!
  head.rotation.x = woman ? 0.111 : king ? 0.068 : aloft ? -0.54 : -0.063

  // Keep the original acquisition point for the falling ornaments and Ravana’s reach.
  const grip = new T.Object3D()
  grip.name = 'Palm'
  if (woman) grip.position.copy(aloft ? vec(-0.411, 0.893, 0.131) : vec(-0.043848, 1.137, 0.211))
  else if (king) grip.position.set(-0.424, aloft ? 1.024 : 1.215, 0.284)
  else grip.position.copy(aloft ? vec(-0.345, 1.119, 0.418) : vec(-0.256, 1.008, 0.211))
  root.add(grip)
  if (aloft && !woman && !king) {
    const streamer = new Batch()
    const back = patch(20, 29, (u, v) => {
      const end = Math.sin(Math.PI * v)
      return vec(
        (u - 0.5) * (0.244 + 0.263 * v) + 0.158 - 0.096 * v,
        1.213 - v * 1.532 + 0.075 * Math.sin(8 * u) * v,
        -0.117 - 0.256 * v - 0.093 * end + 0.026 * Math.sin(u * 14 + v * 4),
      )
    })
    const royal = role === 'Vibhishana'
    streamer.add(royal ? s.brocade : s.silk, back, royal ? 0xffdfba : 0xee4a2c)
    root.add(streamer.build('Long sash'))
  }
  return root
}

function spokedWheel(s: PalaceSurfaces) {
  const b = new Batch()
  b.add(s.stone, new T.TorusGeometry(0.536, 0.075, 10, 48), 0x643826)
  for (const r of [0.192, 0.479, 0.557, 0.596])
    b.add(s.gold, new T.TorusGeometry(r, 0.019, 8, 48).translate(0, 0, 0.055), gilt)
  for (let i = 0; i < 16; i++) {
    const a = (i * tau) / 16
    const p = vec(Math.sin(a), Math.cos(a), 0)
    b.add(s.gold, rod(p.clone().multiplyScalar(0.103), p.clone().multiplyScalar(0.493), 0.026, 0.021, 7), gilt)
    b.add(s.gold, jewel(p.multiplyScalar(0.531).setZ(0.081), 0.03, 0.03, 0.018, 8), gilt)
  }
  b.add(s.gold, jewel(vec(0, 0, 0.068), 0.145, 0.145, 0.081), gilt)
  b.add(s.gold, jewel(vec(0, 0, 0.146), 0.084, 0.084, 0.043), 0xf15a18)
  return b.build('Bronze wheel')
}

export async function chariot(s: Court, royal = false) {
  const wood = 0x8c4222
  const silk = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.71 })
  const root = new T.Group()
  const b = new Batch()
  for (const [y, thickness, scale, mat, color] of [
    [-0.1, 0.23, 1, s.stone, wood],
    [-0.22, 0.07, 0.97, s.gold, gilt],
    [0.05, 0.08, 1.05, s.gold, gilt],
    [0.195, 0.21, 1, s.frieze, 0xdca577],
    [0.331, 0.075, 1.036, s.gold, gilt],
  ] as const)
    b.add(mat, new T.BoxGeometry(scale * 2.88, thickness, scale * 1.55).translate(0, y, 0), color, 3, 1)
  for (const x of [-1.26, 1.26])
    for (const z of [-0.645, 0.645]) {
      b.add(
        s.gold,
        turn(
          [
            [0.308, 0.087],
            [0.42, 0.115],
            [0.502, 0.073],
            [0.631, 0.056],
            [1.722, 0.048],
            [1.813, 0.073],
            [1.914, 0.123],
          ],
          16,
        ).translate(x, 0, z),
        gilt,
      )
      for (const h of [0.563, 1.57, 1.687]) b.add(s.gold, jewel(vec(x, h, z), 0.074, 0.041, 0.074), gilt)
      const tip = x + Math.sign(x) * 0.245
      b.wire(s.gold, gilt, [vec(0.75 * x, 0.313, z), vec(tip, 0.43, z), vec(tip, 0.694, z), vec(x, 0.68, z)], 0.042)
    }
  for (const z of [-0.733, 0.733]) {
    b.add(s.gold, rod(vec(-1.41, 0.629, z), vec(1.41, 0.629, z), 0.028, 0.028), gilt)
    for (let j = -9; j <= 9; j++) {
      b.add(
        s.gold,
        turn(
          [
            [0.326, 0.041],
            [0.438, 0.018],
            [0.52, 0.049],
            [0.569, 0.028],
            [0.636, 0.032],
          ],
          7,
        ).translate(j * 0.139, 0, z),
        gilt,
      )
    }
    for (let i = -1; i <= 1; i++) {
      const x = i * 0.845
      const drape = (u: number, v: number) =>
        vec(
          x + (u - 0.5) * 0.843,
          1.99 - v * (0.106 + 0.171 * Math.sin(u * Math.PI)),
          z * 1.18 + 0.018 * Math.cos(u * 47),
        )
      b.add(silk, patch(34, 8, drape), royal ? 0xad292b : 0x901931)
      b.wire(
        s.gold,
        gilt,
        Array.from({ length: 13 }, (_, k) => drape(k / 12, 1)),
        0.017,
      )
    }
  }
  const dome = [
    [1.9, 0.927],
    [1.945, 1.049],
    [1.99, 1.096],
    [2.028, 1.012],
    [2.176, 0.869],
    [2.331, 0.656],
    [2.42, 0.33],
    [2.453, 0.078],
  ]
  b.add(royal ? s.gold : s.brocade, turn(dome, 40).scale(1.64, 1, 1), royal ? gilt : 0xffdeab)
  for (let i = 0; i < 26; i++) {
    const a = (i * tau) / 26
    b.wire(
      s.gold,
      gilt,
      dome.map(([y, r]) => vec(1.64 * r * Math.sin(a), y + 0.008, r * Math.cos(a))),
      0.019,
      12,
      5,
    )
  }
  b.add(
    s.gold,
    turn(
      [
        [2.38, 0.136],
        [2.465, 0.203],
        [2.548, 0.094],
        [2.639, 0.081],
        [2.767, 0.002],
      ],
      18,
    ),
    gilt,
  )
  if (royal) {
    b.add(
      s.gold,
      turn(
        [
          [-0.7, 0.01],
          [-0.65, 0.53],
          [-0.53, 0.961],
          [-0.374, 1.055],
          [-0.176, 1.01],
        ],
        32,
      ).scale(1.55, 1, 0.68),
      gilt,
    )
    for (const z of [-1, 1])
      for (let i = 0; i < 13; i++) {
        const x = (i - 6) * 0.19
        const g = patch(10, 11, (u, v) => {
          const q = z * (0.62 + v * (0.53 + 0.67 * Math.cos(x)))
          return vec(
            x - 0.41 * v + (u - 0.5) * 0.33 * Math.sin(Math.PI * Math.sqrt(v)),
            0.029 + 0.2 * v * v + 0.16 * Math.sin(Math.PI * u),
            q,
          )
        })
        b.add(s.gold, g, i % 2 ? 0xe69c37 : 0xffd973)
      }
  }
  root.add(b.build('Canopy and handrails'))
  const wheels: T.Group[] = []
  if (!royal) {
    const model = spokedWheel(s)
    for (const z of [0.791, -0.791])
      for (const x of [-0.94, 0.94]) {
        const wheel = model.clone()
        wheel.position.set(x, -0.225, z)
        wheel.rotation.y = z < 0 ? Math.PI : 0
        root.add(wheel)
        wheels.push(wheel)
      }
  }
  const riders = royal ? (['Sita', 'Rama', 'Lakshmana'] as const) : (['Sita', 'Ravana'] as const)
  const models = await Promise.all(riders.map((name) => passenger(name, s, false, royal)))
  const heads = models.map((model, i) => {
    model.position.set((i - (riders.length - 1) * 0.5) * 0.842, 0.36, royal ? (i - 1) * 0.356 : 0.095)
    model.rotation.y = royal ? 1.57 : i ? 0.41 : -0.327
    model.scale.setScalar(i ? 0.825 : 0.768)
    root.add(model)
    return model.getObjectByName('Head')!
  })
  const look = (t: number) => {
    for (const [i, head] of heads.entries()) {
      head.rotation.y = (royal ? 0 : -0.288) + 0.158 * Math.cos(t * 1.73 + i)
      head.rotation.x = (i === 0 ? 0.132 : -0.05) + 0.07 * Math.sin(3.19 * t + i)
    }
  }
  return { root, wheels, look }
}
