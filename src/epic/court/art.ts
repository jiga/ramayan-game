import { imageMap } from '../../maps'
import * as T from 'three'
import { Batch, jewel, patch, turn } from '../../bow/shape'
import { vec as v, tau, glow } from '../../bow/art'
import { fortSurfaces } from '../../bow/surfaces'
import mosaic from '../assets/lotus-stone.webp'
import brocade from '../assets/silk.webp'
import scrolls from '../../bow/assets/relief.webp'
import emboss from '../../bow/assets/relief-normal.webp'

export const gold = 0xffcb78,
  oldGold = 0xb16c2c,
  lightGold = 0xffe2a1
export const ring = (radius: number, thickness: number, y: number, segments = 64) =>
  new T.TorusGeometry(radius, thickness, 7, segments).rotateX(Math.PI / 2).translate(0, y, 0)
export const polar = (r: number, a: number, h = 0) => v(r * Math.sin(a), h, -r * Math.cos(a))
export async function artwork() {
  const load = async (url: string, linear = false) => {
    const map = await imageMap(url)
    map.anisotropy = 8
    map.wrapS = map.wrapT = T.RepeatWrapping
    if (!linear) map.colorSpace = T.SRGBColorSpace
    return map
  }
  const [base, pattern, fabric, relief, normals] = await Promise.all([
    fortSurfaces(),
    load(mosaic),
    load(brocade),
    load(scrolls),
    load(emboss, true),
  ])
  base.gold.roughness = 0.73
  base.gold.metalness = 0.81
  const brocadeMat = new T.MeshStandardMaterial({
    map: fabric,
    roughness: 0.82,
    vertexColors: true,
    side: T.DoubleSide,
    bumpMap: fabric,
    bumpScale: 0.006,
  })
  const carving = new T.MeshStandardMaterial({
    map: relief,
    normalMap: normals,
    vertexColors: true,
    metalness: 0.77,
    roughness: 0.39,
    normalScale: new T.Vector2(0.8, 0.8),
  })
  const enamel = new T.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.19,
    metalness: 0.16,
    clearcoat: 1,
    clearcoatRoughness: 0.14,
  })
  const silk = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.63, side: T.DoubleSide })
  const jade = new T.MeshPhysicalMaterial({
    map: pattern,
    roughness: 0.48,
    metalness: 0.19,
    bumpMap: pattern,
    bumpScale: 0.014,
    clearcoat: 0.36,
    clearcoatRoughness: 0.45,
  })
  return { ...base, carving, brocade: brocadeMat, enamel, silk, jade }
}
export type Art = Awaited<ReturnType<typeof artwork>>
type Goldwork = Pick<Art, 'gold' | 'enamel'>

export function place<P extends T.Object3D>(parent: T.Object3D, part: P, x: number, y: number, z: number, scale = 1) {
  parent.add(part)
  part.position.set(x, y, z)
  part.scale.setScalar(scale)
  return part
}
export function cuts(
  b: Batch,
  a: Goldwork,
  r: number,
  y: number,
  count: number,
  size: number,
  tint: number,
  gem = false,
) {
  for (let i = 0; i < count; i++) {
    const p = polar(r, (i * tau) / count, y)
    b.add(gem ? a.enamel : a.gold, jewel(p, size, 0.74 * size, size, 9), tint)
  }
}
export function lotus(a: Goldwork & Pick<Art, 'silk'>, tint = 0xe44e6d, inner = 0xffba9d) {
  const b = new Batch()
  for (let j = 0; j < 3; j++) {
    const n = 12 - 3 * j
    for (let i = 0; i < n; i++) {
      const petal = patch(7, 10, (s, t) => {
        const u = 2 * s - 1,
          round = Math.sin(t * Math.PI) ** 0.62
        return v(
          0.26 * round * u * (1 - 0.09 * j),
          0.04 + 0.11 * j + (0.28 + 0.23 * j) * t * t + (0.15 * u * u + 0.11) * round,
          0.08 + (0.92 - 0.246 * j) * t + 0.04 * round,
        )
      })
      petal.rotateY((i * tau) / n + j * 0.47)
      b.add(a.silk, petal, new T.Color(tint).lerp(new T.Color(inner), 0.32 * j + 0.08 * (i % 2)))
    }
  }
  b.add(a.silk, jewel(v(0, 0.37, 0), 0.223, 0.14, 0.223, 18), 0xf8a628)
  cuts(b, a, 0.16, 0.484, 14, 0.037, lightGold)
  return b.build('Lotus')
}

// A scalloped bowl with oil and a cotton wick. The lip turns toward the player.
export function lamp(a: Art) {
  const b = new Batch()
  b.add(
    a.gold,
    turn(
      [
        [-0.012, 0],
        [-0.009, 0.31],
        [0.014, 0.33],
        [0.048, 0.26],
        [0.065, 0.27],
        [0.095, 0.22],
        [0.122, 0.295],
        [0.176, 0.374],
        [0.238, 0.434],
        [0.266, 0.446],
        [0.28, 0.416],
        [0.22, 0.34],
        [0.14, 0.238],
        [0.146, 0.001],
      ],
      44,
    ),
    gold,
  )
  b.add(
    a.carving,
    turn([
      [0.116, 0.29],
      [0.18, 0.393],
      [0.236, 0.442],
    ]),
    0xeeca7f,
    4,
    1,
  )
  for (const [r, y] of [
    [0.32, 0.022],
    [0.255, 0.082],
    [0.446, 0.25],
  ])
    b.add(a.gold, ring(r, 0.018, y), oldGold)
  cuts(b, a, 0.452, 0.252, 30, 0.018, lightGold)
  b.add(a.enamel, new T.CylinderGeometry(0.371, 0.356, 0.012, 48).translate(0, 0.218, 0), 0x913813)
  b.add(a.gold, jewel(v(0, 0.241, 0.324), 0.105, 0.061, 0.194), gold)
  b.wire(a.silk, 0x321917, [v(0, 0.242, 0.12), v(0, 0.277, 0.22), v(0, 0.303, 0.34), v(0, 0.344, 0.4)], 0.023)
  return b.build('Oil lamp')
}

export function fire(parent: T.Object3D, halo: T.Texture, seed: number, size = 1) {
  const root = new T.Group()
  const geo = turn(
    [
      [0, 0.001],
      [0.038, 0.046],
      [0.12, 0.093],
      [0.19, 0.089],
      [0.255, 0.066],
      [0.36, 0.037],
      [0.48, 0.013],
      [0.6, 0.0001],
    ],
    18,
  )
  const uniforms = { phase: { value: seed } }
  const mat = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
    uniform float phase;
    varying vec2 flame;
    varying vec3 across,eye;
    void main(){
      vec3 p=position;
      float u=p.y/.6;
      flame=vec2(uv.x,u);
      float k=phase*7.-4.*u;
      p.x+=u*u*(.066*sin(k)+.069*sin(k*1.73)+.023);
      p.z+=u*u*.052*cos(k*.73);
      p.y*=.958+.057*sin(phase*14.+u*4.)+.07*cos(k);
      across=normalMatrix*normal;
      vec4 vp=modelViewMatrix*vec4(p,1.);
      eye=-vp.xyz;
      gl_Position=projectionMatrix*vp;
    }`,
    fragmentShader: `
    varying vec2 flame;
    varying vec3 across,eye;
    void main(){
      float view=clamp(dot(normalize(across),normalize(eye)),0.,1.);
      float k=flame.y;
      vec3 color=mix(vec3(7.5,3.4,.56),vec3(2.1,.204,.01),smoothstep(.21,.95,k));
      color=mix(vec3(.4,.48,1.7),color,smoothstep(.0,.14,k));
      gl_FragColor=vec4(color,(.38+view*.79)*(1.-smoothstep(.68,1.,k)));
    }`,
  })
  const jet = new T.Mesh(geo, mat)
  jet.frustumCulled = false
  root.add(jet)
  const aura = glow(halo, 0xff7108, 1.42)
  aura.position.y = 0.2
  root.add(aura)
  const core = glow(halo, 0xffda56, 0.6)
  core.material.opacity = 0.7
  core.position.y = 0.13
  root.add(core)
  parent.add(root)
  root.scale.setScalar(size)
  function update(time: number, fade = 1) {
    root.visible = fade > 0.001
    if (!root.visible) return
    const t = time + seed
    uniforms.phase.value = t
    root.scale.setScalar(size * fade)
    aura.material.opacity = 0.57 + 0.13 * Math.sin(t * 5.1) + 0.076 * Math.cos(t * 11.47)
  }
  return { root, update }
}

export function gem(b: Batch, a: Goldwork, p: T.Vector3, r: number, c = 0xb71513) {
  b.add(a.gold, ring(r, 0.135 * r, p.y, 26).translate(p.x, 0, p.z), lightGold)
  b.add(a.enamel, jewel(p, 0.97 * r, r * 0.59, 0.97 * r), c)
}

export function signet(a: Goldwork & Pick<Art, 'carving'>, id: 'ring' | 'anklet' | 'token' | 'seal') {
  const b = new Batch()
  b.add(a.gold, ring(1, 0.102, 0, 88), gold)
  for (const r of [0.9, 1.1]) b.add(a.gold, ring(r, 0.024, 0.025, 88), lightGold)
  cuts(b, a, 0.849, 0.018, 48, 0.043, gold)
  for (let i = 0; i < 12; i++) {
    const t = (tau * i) / 12
    gem(b, a, polar(1, t, 0.08), 0.086, i % 2 ? 0x00a288 : 0x9f0e0d)
    if (id === 'anklet') {
      const pos = polar(1.265, t, 0.04)
      b.add(a.gold, jewel(pos, 0.162, 0.147, 0.162), gold)
      b.add(a.gold, ring(0.156, 0.017, 0.03, 24).translate(pos.x, 0, pos.z), oldGold)
    }
  }
  if (id !== 'anklet') {
    const r = id === 'ring' ? 0.66 : 0.71
    b.add(a.carving, new T.CylinderGeometry(r, r * 0.92, 0.32, 48).translate(0, 0.16, 0.748), gold, 3)
    b.add(a.gold, ring(r, 0.05, 0.323).translate(0, 0, 0.748), gold)
    cuts(b, a, 0.73, 0.098, 24, 0.029, lightGold)
    if (id === 'ring' || id === 'seal') {
      b.add(a.enamel, new T.CylinderGeometry(0.612, 0.629, 0.044, 48).translate(0, 0.316, 0.748), 0x950b05)
    } else {
      gem(b, a, v(0, 0.35, 0.748), 0.573, 0xf41211)
      for (let k = 0; k < 8; k++) gem(b, a, polar(0.581, (k * tau) / 8, 0.422).add(v(0, 0, 0.748)), 0.081, 0xf4e8bd)
    }
  }
  const g = b.build('Royal jewel')
  if (id === 'ring' || id === 'seal') {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 384
    const c = canvas.getContext('2d')!
    c.font = '700 172px "Noto Serif Devanagari"'
    c.fillStyle = '#ffdb81'
    c.textAlign = 'center'
    c.fillText(id === 'ring' ? 'राम' : 'श्री', 192, 244)
    const ink = new T.CanvasTexture(canvas)
    ink.colorSpace = T.SRGBColorSpace
    ink.anisotropy = 8
    const stamp = new T.Mesh(
      new T.PlaneGeometry(1.08, 1.08),
      new T.MeshStandardMaterial({
        map: ink,
        transparent: true,
        depthWrite: false,
        emissive: 0xffad37,
        emissiveIntensity: 0.55,
      }),
    )
    stamp.rotation.x = -Math.PI / 2
    place(g, stamp, 0, 0.342, 0.75)
  }
  return g
}

export function crown(a: Art, red = true) {
  const b = new Batch()
  b.add(
    a.brocade,
    turn(
      [
        [0, 0.68],
        [0.2, 0.74],
        [0.42, 0.676],
        [0.67, 0.587],
        [0.81, 0.325],
        [0.87, 0.01],
      ],
      48,
    ),
    red ? 0xe7bca5 : 0xf6dcac,
    2,
    1,
  )
  b.add(
    a.carving,
    turn(
      [
        [0.0, 0.76],
        [0.13, 0.802],
        [0.27, 0.797],
        [0.36, 0.736],
      ],
      56,
    ),
    gold,
    4,
    1,
  )
  for (const [r, h] of [
    [0.78, 0.05],
    [0.805, 0.29],
    [0.58, 0.63],
    [0.33, 0.83],
  ])
    b.add(a.gold, ring(r, 0.035, h), lightGold)
  for (let i = 0; i < 12; i++) {
    const t = (i * tau) / 12
    const part = patch(10, 10, (s, u) => {
      const w = (s - 0.5) * 0.396 * (1 - u ** 1.8)
      return v(w, 0.264 + 0.581 * u + 0.07 * (i % 2), 0.752 - 0.232 * u * u + 0.083 * Math.sin(Math.PI * u) - w * w)
    }).rotateY(t)
    b.add(a.carving, part, gold)
    const cap = v(0, 0.53, 0.79).applyAxisAngle(v(0, 1, 0), t)
    b.add(a.enamel, jewel(cap, 0.063, 0.084, 0.061), i % 2 ? 0xbc0012 : 0x028578)
    b.add(a.gold, jewel(v(0, 0.85 + 0.065 * (i % 2), 0.521).applyAxisAngle(v(0, 1, 0), t), 0.047), lightGold)
  }
  b.add(
    a.gold,
    turn(
      [
        [0.74, 0.33],
        [0.84, 0.36],
        [0.89, 0.283],
        [1.036, 0.157],
        [1.096, 0.15],
        [1.19, 0.067],
        [1.28, 0.018],
      ],
      36,
    ),
    gold,
  )
  b.add(a.enamel, jewel(v(0, 1.27, 0), 0.101, 0.159, 0.101), 0xe12608)
  cuts(b, a, 0.805, 0.135, 41, 0.038, 0xffb85a)
  return b.build('Crown')
}

export function sandals(a: Goldwork & Pick<Art, 'wood'>) {
  const b = new Batch()
  for (const side of [-1, 1]) {
    const shape = new T.Shape()
    shape.moveTo(0, -0.87)
    shape.bezierCurveTo(0.4, -0.87, 0.3, -0.28, 0.256, -0.12)
    shape.bezierCurveTo(0.24, 0.19, 0.574, 0.679, 0.103, 0.93)
    shape.bezierCurveTo(-0.29, 1, -0.405, 0.614, -0.285, 0.077)
    shape.bezierCurveTo(-0.238, -0.192, -0.46, -0.84, 0, -0.87)
    const dx = side * 0.403
    const sole = new T.ExtrudeGeometry(shape, {
      steps: 1,
      depth: 0.128,
      bevelThickness: 0.028,
      bevelSize: 0.024,
      bevelSegments: 4,
    })
    sole.rotateX(-Math.PI / 2).translate(dx, 0.047, 0)
    b.add(a.wood, sole, 0xec9c56)
    const path = shape.getPoints(48).map((p) => v(dx + p.x, 0.202, -p.y))
    b.wire(a.gold, gold, path, 0.021, 88)
    b.add(
      a.gold,
      turn([
        [0.194, 0.135],
        [0.244, 0.088],
        [0.326, 0.068],
        [0.38, 0.127],
        [0.417, 0.101],
        [0.43, 0.001],
      ]).translate(dx, 0, -0.48),
      gold,
    )
    gem(b, a, v(dx, 0.42, -0.48), 0.078)
    for (const z of [-0.51, 0.52]) b.add(a.wood, new T.BoxGeometry(0.387, 0.09, 0.162).translate(dx, 0, z), 0xe39554)
  }
  return b.build('Padukas')
}
