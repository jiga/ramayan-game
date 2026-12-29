import * as T from 'three'
import { gardenLevels } from './garden'
import { vec as v, random, tau, haloMap, glow } from '../../bow/art'
import { Batch, turn, patch } from '../../bow/shape'
import { fire, ring, cuts, lotus, place, polar, gold, lightGold, oldGold, type Art } from './art'
import type { CourtId } from './levels'
import type { Game, Host, Hud } from '../../game'

type Action = Pick<Game, 'key' | 'pointer' | 'state' | 'update'>
export type Finale = { root: T.Group; animate(time: number, age: number, aspect: number): void }
export const smooth = T.MathUtils.smoothstep
export const plus = (c: string) => c === 'Space' || c === 'Enter'
export const direction = (c: string) =>
  ['ArrowLeft', 'ArrowUp', 'KeyA', 'KeyW'].includes(c)
    ? -1
    : ['ArrowDown', 'ArrowRight', 'KeyS', 'KeyD'].includes(c)
      ? 1
      : 0
export const rounded = (x: number) => Math.round(x * 1e4) / 1e4
export const activeColor = 0xffcd54

// A hundred separate flames share one shape and one material.
function votives(scene: T.Scene, halo: T.Texture, metal: Art) {
  const seeds: number[][] = []
  const b = new Batch()
  for (const z of [-6.1, -8.9, -11.7, -15.2]) {
    for (let j = -10; j <= 10; j++) seeds.push([j * 1.18, -0.54 + (-z - 5) * 0.2, z, 0.76])
  }
  for (const sign of [-1, 1]) {
    for (let j = 0; j < 15; j++) seeds.push([sign * 4.12, 0.28, 5 - j * 0.66, 0.77])
  }
  for (const [x, y, z] of seeds) {
    b.add(
      metal.gold,
      turn(
        [
          [-0.21, 0.14],
          [-0.174, 0.17],
          [-0.15, 0.08],
          [-0.08, 0.06],
          [-0.042, 0.13],
          [0.0, 0.187],
        ],
        14,
      ).translate(x, y, z),
      gold,
    )
    b.add(metal.gold, ring(0.185, 0.014, 0, 16).translate(x, y, z), lightGold)
  }
  scene.add(b.build('Offering bowls', false))
  const m = new T.MeshBasicMaterial({ color: new T.Color(8.2, 2.32, 0.23) })
  const wicks = new T.InstancedMesh(new T.SphereGeometry(1, 7, 5), m, seeds.length)
  const pos = new Float32Array(seeds.length * 3)
  seeds.forEach(([x, y, z], i) => pos.set([x, y + 0.091, z], i * 3))
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(pos, 3))
  const auras = new T.Points(
    g,
    new T.PointsMaterial({
      map: halo,
      color: 0xff760f,
      transparent: true,
      blending: T.AdditiveBlending,
      size: 1.92,
      depthWrite: false,
    }),
  )
  scene.add(auras, wicks)
  const k = new T.Object3D()
  return (time: number) => {
    for (const [i, [x, y, z, s]] of seeds.entries()) {
      const u = 1 + 0.117 * Math.sin(time * 9 + i * 13) + 0.086 * Math.cos(i * 5 + 13 * time)
      k.position.set(x, y + 0.078 * u, z)
      k.scale.set(0.051 * s, 0.129 * u, 0.051 * s)
      k.rotation.z = 0.19 * Math.sin(6 * time + i)
      k.updateMatrix()
      wicks.setMatrixAt(i, k.matrix)
    }
    wicks.instanceMatrix.needsUpdate = true
  }
}

function court(scene: T.Scene, a: Art, halo: T.Texture) {
  const col = new Batch()
  const t = turn(
    [
      [-1.3, 0.46],
      [-0.8, 0.72],
      [-0.729, 0.74],
      [-0.612, 0.554],
      [-0.468, 0.561],
      [-0.42, 0.56],
      [-0.339, 0.595],
      [-0.201, 0.51],
      [-0.1, 0.445],
      [-0.0, 0.435],
      [0.24, 0.382],
      [4.4, 0.308],
      [4.8, 0.392],
      [4.93, 0.39],
      [5.12, 0.63],
      [5.27, 0.65],
      [5.5, 0.55],
    ],
    36,
  )
  col.add(a.stone, t, 0xd39765, 3, 5)
  for (const [r, h] of [
    [0.69, -0.69],
    [0.568, -0.403],
    [0.44, -0.09],
    [0.369, 0.39],
    [0.37, 0.61],
    [0.332, 3.72],
    [0.388, 4.83],
  ])
    col.add(a.gold, ring(r, 0.036, h, 42), gold)
  for (const [r, h] of [
    [0.448, 0.0],
    [0.389, 0.61],
    [0.377, 1.956],
    [0.355, 3.32],
  ]) {
    col.add(
      a.frieze,
      turn(
        [
          [h, r],
          [h + 0.25, r - 0.014],
        ],
        30,
      ),
      0xe4ba82,
      1.2,
      1,
    )
    col.add(a.gold, ring(r, 0.022, h + 0.244), gold)
    cuts(col, a, r, h + 0.017, 22, 0.026, lightGold)
  }
  for (let j = 0; j < 20; j++) {
    const angle = (j * tau) / 20
    col.add(
      a.stone,
      turn(
        [
          [0.85, 0.038],
          [1.05, 0.061],
          [3.09, 0.052],
          [3.3, 0.022],
        ],
        9,
      )
        .translate(0, 0, 0.356)
        .rotateY(angle),
      0xd2a177,
    )
  }
  const pillar = col.build('Chiselled pillar')
  const b = new Batch()
  for (const side of [-1, 1]) {
    for (let j = 0; j < 6; j++) {
      const x = (5.46 + 0.69 * (j % 2)) * side,
        z = 3.0 - 3.02 * j
      place(scene, pillar.clone(), x, 0, z)
      const cloth = patch(28, 30, (u, q) => {
        const along = q * 4.84
        return v(
          x + side * ((u - 0.5) * 2.8 - 0.22 + 0.14 * Math.sin(q * 7)),
          4.82 - along,
          z + 0.232 * Math.cos(u * 29 + q * 3) + 1.014 - 0.2 * Math.sin(q * Math.PI),
        )
      })
      b.add(a.brocade, cloth, j % 2 ? 0x8d3940 : 0xffceaa, 1, 1.77)
    }
    for (const z of [-10, -14.6, -18]) {
      for (const x of [1.82, 4.74, 7.66, 10.58])
        place(scene, pillar.clone(), x * side, 1 + (Math.abs(z) - 9) * 0.2, z, 0.96)
    }
    b.add(a.stone, new T.BoxGeometry(0.668, 1.23, 10).translate(4.115 * side, -0.564, 0), 0xc96d41, 1, 6)
    b.add(a.frieze, new T.BoxGeometry(0.709, 0.357, 10).translate(4.115 * side, -0.19, 0), 0xffd69d, 1, 6)
    b.add(a.gold, new T.BoxGeometry(0.75, 0.033, 10).translate(4.115 * side, 0.04, 0), gold)
  }
  for (let j = 0; j < 10; j++) {
    b.add(a.stone, new T.BoxGeometry(32, 0.32, 18).translate(0, -1.15 + 0.226 * j, -13 - j * 1.14), 0xc88857, 12, 8)
    b.add(a.frieze, new T.BoxGeometry(32, 0.124, 0.1).translate(0, -1.1 + 0.226 * j, -4.02 - j * 1.14), 0xffddb4, 13, 1)
  }
  b.add(a.wood, new T.BoxGeometry(49, 0.5, 50).translate(0, -1.53, 1), 0xf6b872, 13, 13)
  b.add(a.brocade, new T.BoxGeometry(7.9, 0.045, 10).translate(0, -1.249, 0), 0xd5876f, 2.5, 3)
  b.add(a.brocade, new T.BoxGeometry(3.1, 0.041, 16).rotateX(0.197).translate(0, 0.036, -9), 0xffd687, 1, 5)
  for (const z of [-11.27, -17.3]) {
    for (let i = -4; i <= 4; i++) {
      const x = i * 3.47
      b.add(a.frieze, new T.BoxGeometry(1.72, 1.42, 0.82).translate(x, 2.1, z), 0xe5945e)
      for (let j = 0; j < 3; j++)
        b.add(
          a.gold,
          turn(
            [
              [0, 0.94 - j * 0.17],
              [0.094, 0.98 - j * 0.17],
              [0.137, 0.76 - j * 0.17],
            ],
            24,
          ).translate(x, 2.82 + j * 0.24, z),
          oldGold,
        )
      b.add(
        a.carving,
        turn(
          [
            [0, 0.58],
            [0.23, 0.5],
            [0.418, 0.281],
            [0.799, 0.014],
          ],
          28,
        ).translate(x, 3.43, z),
        gold,
      )
    }
  }
  scene.add(b.build('Palace of the solar dynasty'))
  return votives(scene, halo, a)
}

function platform(scene: T.Scene, a: Art, id: CourtId) {
  const b = new Batch()
  const stone = new T.Mesh(new T.CircleGeometry(3.1, 168).rotateX(-Math.PI / 2), a.jade)
  stone.receiveShadow = true
  scene.add(stone)
  b.add(
    a.basalt,
    turn(
      [
        [-1.3, 0.01],
        [-1.29, 3.34],
        [-1.233, 3.43],
        [-1.1, 3.4],
        [-0.971, 3.11],
        [-0.88, 3.08],
        [-0.84, 3.19],
        [-0.77, 3.19],
        [-0.661, 3.09],
        [-0.461, 3.09],
        [-0.27, 3.15],
        [-0.176, 3.15],
        [-0.1, 3.22],
        [-0.024, 3.195],
        [0.007, 3.111],
      ],
      136,
    ),
    0x9f8d76,
    13,
    1,
  )
  b.add(
    a.frieze,
    turn(
      [
        [-0.719, 3.173],
        [-0.304, 3.173],
      ],
      126,
    ),
    0xe8b879,
    12,
  )
  for (const [y, r, rho] of [
    [-0.89, 3.2, 0.036],
    [-0.722, 3.18, 0.048],
    [-0.282, 3.195, 0.04],
    [-0.061, 3.198, 0.038],
    [0.014, 3.108, 0.027],
    [0.021, 3.048, 0.012],
    [0.002, 2.325, 0.007],
  ]) {
    b.add(a.gold, ring(r, rho, y, 132), gold)
  }
  cuts(b, a, 3.088, 0.041, 128, 0.022, lightGold)
  const rng = random(id.length * 203)
  // Scattered petals lie on the stone. Keep the inner playing surface clear.
  for (let j = 0; j < 166; j++) {
    const angle = rng() * tau
    const center = polar(2.62 + 0.395 * rng(), angle, 0.012 + rng() * 0.016)
    b.add(
      a.silk,
      patch(3, 4, (s, t) =>
        v((s - 0.5) * 0.115 * Math.sin(t * Math.PI) ** 0.5, 0.063 * (s - 0.5) ** 2 + 0.031 * t * t, 0.155 * t),
      )
        .rotateY(rng() * tau)
        .translate(center.x, center.y, center.z),
      [0xf18d0e, 0xf9cb37, 0xdf3553, 0xfb785b, 0xf6690a][j % 5],
    )
  }
  scene.add(b.build('Lotus stone'))
  const flower = lotus(a, 0xb00d33, 0xff9223)
  for (const n of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]) {
    const p = polar(2.889, ((n + 0.5) * tau) / 12)
    const f = place(scene, flower.clone(), p.x, 0.006, p.z, 0.169 + 0.069 * rng())
    f.rotation.y = rng() * tau
  }
}

export class Hall {
  readonly scene = new T.Scene()
  readonly camera = new T.PerspectiveCamera(40, 1, 0.04, 120)
  readonly halo = haloMap()
  readonly cleanup: (() => void)[] = []
  readonly motion: ((t: number, dt: number) => void)[] = []
  readonly random = random(892)
  time = 0
  clock = 0
  started = false
  finished = false
  aspect = 1
  private end = Infinity
  private reveal?: { scene: Finale; first: number }
  private cut = Infinity
  private result: [boolean, string, string] = [true, '', '']
  private readonly ray = new T.Raycaster()
  private readonly plane = new T.Plane(v(0, 1, 0), 0)
  private readonly lookPoint = v()
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)').matches
  private lastHud = ''
  constructor(
    readonly host: Host,
    readonly id: CourtId,
    readonly art: Art,
  ) {
    const { scene } = this
    const dawn = ['ahalya', 'wedding', 'wind', 'sun', 'crown', 'earth', 'sarayu', 'shiva'].includes(id)
    const red = ['agni', 'grove', 'angada', 'surpanakha', 'gate'].includes(id)
    const sky = dawn ? 0xf4bf7d : red ? 0x842725 : 0x112b4a
    scene.background = new T.Color(sky)
    scene.fog = new T.FogExp2(sky, dawn ? 0.014 : 0.031)
    scene.environmentIntensity = dawn ? 0.49 : 0.32
    const sun = new T.DirectionalLight(dawn ? 0xffdd98 : 0xc1dcff, dawn ? 3.23 : 1.26)
    sun.position.set(-5, 6.42, -4.33)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 0.3, far: 22 })
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.bias = -0.000113
    sun.shadow.normalBias = 0.0043
    const rim = new T.DirectionalLight(0xff963b, dawn ? 1 : 1.27)
    rim.position.set(5.2, 1.9, -2.42)
    const ambient = new T.HemisphereLight(dawn ? 0xffead5 : 0x89b6ff, 0xfb8854, dawn ? 1.02 : 0.71)
    scene.add(ambient, sun, rim)
    const key = new T.PointLight(0xff8c27, 49, 13, 1.95)
    key.position.set(-2, 2.78, -3.09)
    const fill = new T.PointLight(0xffb345, 36, 14, 2)
    fill.position.set(3.27, 2.21, 2)
    scene.add(key, fill)
    this.motion.push((t) => {
      const energy = id === 'shiva' || id === 'wedding' ? 0.37 : gardenLevels.has(id) ? 0.55 : 1
      key.intensity = (47 + Math.cos(t * 8) * 1.8 + Math.sin(6 * t)) * energy
      fill.intensity = (34 + 2.6 * Math.sin(t * 4.9)) * energy
    })
    if (!gardenLevels.has(id)) this.motion.push(court(scene, art, this.halo))
    else {
      sun.intensity = dawn ? 3.54 : id === 'ring' ? 1.15 : 2.74
      ambient.intensity = 0.88
      scene.fog = new T.FogExp2(dawn ? 0xc89a75 : 0x305066, 0.022)
    }
    platform(scene, art, id)
    // Blossom dust and glowing incense drift in the same draft.
    const dust = new T.BufferGeometry(),
      n = 238
    const positions = new Float32Array(n * 3)
    const coords = new T.BufferAttribute(positions, 3)
    dust.setAttribute('position', coords)
    const specks = new T.Points(
      dust,
      new T.PointsMaterial({
        size: 0.074,
        map: this.halo,
        color: new T.Color(2.94, 1.13, 0.33),
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    )
    specks.frustumCulled = false
    scene.add(specks)
    const drift = Array.from({ length: n }, () => [
      13 * this.random() - 6.5,
      8 * this.random(),
      9 * this.random() - 6,
      0.18 + 0.15 * this.random(),
    ])
    this.motion.push((t) => {
      for (let j = 0; j < n; j++) {
        const [x, y, z, s] = drift[j]
        coords.setXYZ(
          j,
          x + 0.406 * Math.cos(s * t + x + y),
          ((y + t * s) % 8) - 1.15,
          z + 0.42 * Math.sin(t * 0.43 + y),
        )
      }
      coords.needsUpdate = true
    })
  }
  get short() {
    return this.aspect > 1.35
  }
  compose(dt: number) {
    const wide = this.aspect
    const rise = this.still ? 1 : smooth(this.time, 0, 1.65)
    const pitch = 0.859 + 0.12 * (1 - smooth(wide, 0.57, 1.39)) - 0.082 * (1 - rise)
    const distance = 11.1
    const h = Math.max(6.73, 6.95 / wide)
    const c = this.camera
    const shift = this.still ? 0 : Math.sin(this.time * 0.22) * 0.093
    this.lookPoint.set(0, 0.0, 0.235)
    c.position.set(shift, distance * Math.sin(pitch), distance * Math.cos(pitch) + 0.235)
    c.lookAt(this.lookPoint)
    c.updateMatrixWorld()
    if (!dt || c.aspect !== wide) {
      c.fov = (2 * Math.atan(h / (2 * distance)) * 180) / Math.PI
      c.aspect = wide
      c.updateProjectionMatrix()
    }
    this.scene.userData.focalDistance = distance
    this.scene.userData.aperture = 1.38
  }
  project(p: T.Vector3) {
    const k = p.clone().project(this.camera)
    return { x: rounded(0.5 + k.x * 0.5), y: rounded(0.5 - k.y * 0.5) }
  }
  at(x: number, y: number, h = 0.1) {
    this.ray.setFromCamera(new T.Vector2(x * 2 - 1, 1 - 2 * y), this.camera)
    this.plane.constant = -h
    return this.ray.ray.intersectPlane(this.plane, v())
  }
  hud(goal: string, detail: string, hint: string, progress?: number) {
    const now = goal + detail + hint + progress
    if (this.lastHud === now) return
    this.lastHud = now
    const payload: Hud = { goal, detail, hint, progress }
    this.host.hud(payload)
  }
  flame(p: T.Object3D, x: number, y: number, z: number, scale: number) {
    const f = fire(p, this.halo, this.random() * 10, scale)
    f.root.position.set(x, y, z)
    this.motion.push((t) => f.update(t))
    return f.root
  }
  focus(radius: number) {
    const disc = new T.Mesh(
      ring(radius, 0.02, 0.002),
      new T.MeshBasicMaterial({ color: new T.Color(3.36, 1.58, 0.196) }),
    )
    this.scene.add(disc)
    return disc
  }
  flashAt(pt: T.Vector3, c = 0xffcc56) {
    const light = glow(this.halo, c, 1)
    light.position.copy(pt)
    this.scene.add(light)
    const at = this.time
    const update = (time: number) => {
      const age = time - at
      light.scale.setScalar(1.52 + age * 3.32)
      light.material.opacity = 1 - smooth(age, 0, 0.79)
      if (age > 0.8) {
        light.removeFromParent()
        light.material.dispose()
        this.motion.splice(this.motion.indexOf(update), 1)
      }
    }
    this.motion.push(update)
  }
  // Keep the hall and light rig in place. Only the pieces on the dais change after a win.
  onVictory(scene: Finale) {
    scene.root.visible = false
    this.reveal = { scene, first: this.scene.children.length }
  }
  finish(won: boolean, title: string, note: string, delay = 1.32) {
    if (this.finished) return
    this.finished = true
    this.result = [won, title, note]
    if (won && this.reveal) {
      this.cut = this.time + 1.04
      this.end = this.cut + 3.15
    } else this.end = this.time + delay
  }
  play(act: Action): Game {
    const { scene, camera } = this
    const board = new T.Group()
    if (this.reveal) {
      board.add(...scene.children.slice(this.reveal.first))
      scene.add(board)
    }
    const update = (dt: number) => {
      this.time += dt
      if (this.started && !this.finished) this.clock += dt
      this.compose(dt)
      if (this.reveal && this.time >= this.cut) {
        const turn = this.reveal.scene
        if (!turn.root.visible) {
          board.visible = false
          turn.root.visible = true
          this.hud('', '', '')
        }
        turn.animate(this.time, this.time - this.cut, this.aspect)
      } else act.update(dt)
      for (let i = this.motion.length - 1; i >= 0; i--) this.motion[i](this.time, dt)
      if (this.time >= this.end) {
        this.end = Infinity
        this.host.finish(...this.result)
      }
    }
    return {
      scene,
      camera,
      playing: () => this.started,
      update,
      resize: (w, h) => {
        this.aspect = w / h
        update(0)
      },
      pointer: (phase, x, y) => {
        if (this.finished) return
        if (phase === 'down') this.started = true
        act.pointer(phase, x, y)
      },
      key: (code, down) => {
        if (this.finished) return
        if (down && (direction(code) || plus(code))) this.started = true
        act.key(code, down)
      },
      state: () => ({
        event: this.id,
        time: rounded(this.time),
        started: this.started,
        finished: this.finished,
        finale: this.cut !== Infinity,
        ...act.state(),
      }),
      dispose: () => {
        this.halo.dispose()
        this.cleanup.forEach((dispose) => dispose())
      },
    }
  }
}
