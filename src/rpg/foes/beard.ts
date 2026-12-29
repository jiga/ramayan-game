import { skinDepth } from '../hero/profile'
import * as T from 'three'
import { random, vec as v, tau } from '../../bow/art'
import type { Person } from './likeness'

const { smoothstep: smooth, lerp } = T.MathUtils
const bell = (v: number, center: number, width: number) => Math.exp(-(((v - center) / width) ** 2))

export function groom(
  scalp: T.Object3D,
  role: Person,
  zAt = skinDepth((scalp.getObjectByName('Rama · face and neck') as T.Mesh).geometry),
) {
  const sage = role === 'hermitage',
    king = role === 'lanka'
  const locks = scalp.getObjectByName('Rama · swept hair and topknot') as T.Mesh<
    T.BufferGeometry,
    T.MeshStandardMaterial
  >
  // Grey at the temples blends with warmer, darker locks underneath.
  if (sage) locks.material.color.setHex(0xb6aea1)
  const prince = role === 'ayodhya'
  const forest = role === 'dandaka'
  // The two brothers tie their locks without court earrings or gold spacers.
  for (const item of scalp.children) {
    if (!king && item instanceof T.Group && Math.abs(item.position.x) > 0.065) item.visible = false
    if (!sage && item instanceof T.InstancedMesh) item.visible = false
  }
  const hair = locks.geometry.attributes.position
  for (let i = 0; i < hair.count; i++) {
    const h = hair.getY(i),
      d = hair.getZ(i)
    const t = king ? smooth(h, 0.029, 0.104) : 0
    const fall = smooth(-h, 0.01, 0.179) * smooth(d, 0.151, 0.282)
    const z = lerp(d, 0.188 + (d - 0.188) * 0.51, fall)
    const knot = smooth(h, 0.075, 0.126) * (1 - smooth(d, 0.186, 0.263))
    const width = prince ? 0.82 : forest ? 1.065 : 1
    const rise = prince ? 0.016 : forest ? -0.013 * smooth(h, 0.116, 0.17) : 0
    const shift = prince ? 0.006 : forest ? -0.008 : 0
    const along = prince ? -0.109 : forest ? -0.053 : -0.071
    hair.setXYZ(
      i,
      hair.getX(i) * (1 - 0.46 * t) * lerp(1, width, knot) + shift * knot,
      h * (1 - 0.55 * t) + along * fall + rise * knot,
      lerp(z, 0.068, t * 0.54),
    )
  }
  if (role === 'dandaka') return () => {}
  const rng = random(sage ? 573 : king ? 947 : 788)
  const xyz: number[] = [],
    ink: number[] = [],
    uv: number[] = [],
    indices: number[] = [],
    speech: number[] = []
  const tint = new T.Color()
  const steps = sage ? 17 : 11
  // Taper each lock about its own tangent. A finer layer breaks up the silhouette.
  function lock(path: (u: number) => T.Vector3, width: number, pale: number, lift: number, turn: number) {
    const start = xyz.length / 3
    const hue = rng()
    const tone = sage
      ? hue < 0.19
        ? 0x706256
        : hue < 0.47
          ? 0xaca496
          : 0xddd8ce
      : king && hue > 0.936
        ? 0x85796b
        : 0x37251e
    tint.setHex(tone).multiplyScalar(pale * (0.56 + 0.72 * rng()))
    const phase = tau * rng()
    const wave = rng() * 8 + 11
    const kink = rng() * 4 + 24
    const twist = Math.min(0.0019, width * 3.4)
    const point = v(),
      before = v(),
      along = v(),
      side = v(),
      out = v()
    const pathPoints = Array.from({ length: steps + 1 }, (_, i) => path(i / steps))
    const direction = v(Math.sin(turn), 0, -Math.cos(turn))
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      point.copy(pathPoints[i])
      before.copy(pathPoints[Math.max(0, i - 1)])
      along.subVectors(pathPoints[Math.min(i + 1, steps)], before).normalize()
      side.crossVectors(along, direction).normalize()
      out.crossVectors(side, along).normalize()
      const w = width * (0.11 + 0.89 * smooth(t, 0, 0.19)) * (1 - 0.984 * t ** 2.4)
      const curl = Math.sin(phase + wave * t + 1.3 * Math.sin(kink * t + phase * 1.31))
      point.addScaledVector(side, twist * t * curl)
      point.addScaledVector(out, twist * 0.59 * t * Math.cos(wave * t + phase))
      const luminance = (0.26 + 0.57 * smooth(t, 0, 0.37) + 0.17 * t) * (0.93 + 0.07 * Math.sin(14 * t + phase))
      for (let j = 0; j < 2; j++) {
        const pt = before
          .copy(point)
          .addScaledVector(side, (2 * j - 1) * w)
          .addScaledVector(out, (2 * j - 1) * w * 0.22 * curl)
        xyz.push(pt.x, pt.y, pt.z)
        ink.push(tint.r * luminance, tint.g * luminance, tint.b * luminance)
        uv.push(j + hue * 2, t)
        const follow = lift * (1 - 0.61 * t)
        speech.push(0, -0.0057 * follow, 0.0018 * follow)
        if (i && j) {
          const n = start + i * 2 + j
          indices.push(n - 3, n - 2, n, n - 3, n, n - 1)
        }
      }
    }
  }
  const count = sage ? 2050 : 1164
  for (let i = 0; i < count; i++) {
    const u = (2 * (i + rng())) / count - 1
    const x0 = 0.068 * Math.sin(u * 1.44)
    const s = Math.abs(x0)
    const long = sage ? 0.146 : king ? 0.044 : 0.015
    const cheek = smooth(s, 0.019, 0.035)
    const start = -0.077 + 0.014 * cheek + 0.041 * smooth(s, 0.03, 0.065)
    const y0 = start + (sage ? 0.024 : 0.017) * (rng() - 0.48) - 0.006 * bell(s, 0.017, 0.008)
    const z0 = zAt(x0, y0)
    if (z0 > 0.063) continue
    const fiber = i % 7 !== 0
    const phase = 31 * u + 1.3 * Math.sin(13 * u) + 0.58 * (rng() - 0.5)
    const stray = rng() - 0.5
    const thickness = rng()
    const finish =
      -0.111 +
      0.029 * u * u -
      long * (0.44 + 0.56 * Math.cos(0.96 * u)) * (0.68 + 0.29 * rng() + 0.15 * Math.cos(18 * u))
    const drift = long * (0.096 * stray + 0.032 * Math.sin(phase))
    const depth = sage ? 0.058 : king ? 0.029 : 0.012
    const targetZ =
      -(sage ? 0.022 : king ? 0.004 : 0.007) - depth * (0.11 + 0.86 * thickness) + (sage ? 0.034 : 0.06) * u * u
    const average = sage ? 0.64 : king ? 0.62 : 0.59
    lock(
      (t) => {
        const y = lerp(y0, finish, t)
        const taper = 1 - smooth(y, sage ? -0.246 : -0.133, -0.065)
        const wave =
          (sage ? 0.0048 : 0.0024) *
          (Math.sin(phase + 17.4 * t + 2.8 * stray) + 0.37 * Math.sin(5.1 * phase + 24 * t)) *
          Math.sqrt(t)
        const x = x0 * (1 - (sage ? 0.66 : 0.31) * taper) + drift * t + wave
        const growth = smooth(t, 0, sage ? 0.094 : 0.19)
        const overChin = Math.min(z0, zAt(x, Math.max(-0.103, y)))
        const z = lerp(
          z0 + 0.0006,
          Math.min(overChin - 0.001 - 0.011 * thickness, lerp(z0 - 0.004, targetZ, Math.sin(t * 1.392))),
          growth,
        )
        return v(x, y, z + 0.0031 * Math.cos(phase + 12 * t) * t - 0.012 * smooth(-y, 0.116, 0.178))
      },
      (fiber ? 0.000173 : 0.00081) * (0.69 + 0.85 * rng()),
      average * (0.48 + thickness * 0.7),
      1 - smooth(s, 0.024, 0.065),
      u * 1.09,
    )
  }
  // Part the moustache at the philtrum. The roots stay above the moving lip.
  for (const side of [-1, 1])
    for (let i = 0; i < 306; i++) {
      const row = rng()
      const x0 = 0.00006 + row * 0.019
      const x1 = (king ? 0.052 : 0.036) * (0.46 + 0.45 * row + 0.26 * rng())
      const start = -0.0482 - 0.011 * rng() - 0.005 * row
      const long = smooth(rng() + 0.48 * row, 0.3, 1.27)
      const length = (sage ? 0.006 + 0.043 * long : 0.002 + 0.028 * long) + rng() * 0.0053
      const depth = rng() * 0.005 + 0.0018
      const kink = 6.28 * rng()
      lock(
        (t) => {
          const x = lerp(x0, x1, t * (1.53 - 0.53 * t)) + 0.0016 * Math.sin(t * 8 + row * 8 + kink) * t
          const y =
            start -
            0.0091 * t -
            length * t * t +
            0.0014 * Math.sin(t * 8 + row * 5 + kink) * t +
            (king ? length + 0.005 : 0) * t ** 3
          const z = zAt(side * x, y)
          const arch = lerp(-0.017, king ? -0.013 : -0.019, t) - Math.sin(t * Math.PI) * 0.004
          return v(side * x, y, lerp(z + 0.0003, Math.min(z - depth, arch - depth), smooth(t, 0, 0.42)))
        },
        i % 6 ? 0.000155 : 0.00047,
        0.64 + 0.27 * rng(),
        0.04,
        0.58 * side,
      )
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(ink, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  g.morphTargetsRelative = true
  g.morphAttributes.position = [new T.Float32BufferAttribute(speech, 3)]
  const material = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.61 })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 fibre;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n fibre=uv;')
    shader.fragmentShader =
      'varying vec2 fibre;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      float groove=30.4*fibre.x+sin(6.7*fibre.y+1.9*fibre.x);
      float band=.91+.25*sin(groove)*(1.-smoothstep(.9,5.,fwidth(groove)));
      float fine=sin(2.3*groove+5.2*fibre.y)*(1.-smoothstep(.65,2.2,2.3*fwidth(groove)));
      diffuseColor.rgb*=band+.13*fine;
    `,
        )
        .replace(
          '#include <lights_physical_fragment>',
          `
        // Diffuse light crosses the cylindrical fibres even when their ribbon faces away.
        vec2 du=vec2(dFdx(fibre.x),dFdy(fibre.x));
        vec3 hairAxis=dFdy(vViewPosition)*du.x-dFdx(vViewPosition)*du.y;
        hairAxis/=max(length(hairAxis),1.e-10);
        vec3 brush=normalize(vec3(vViewPosition.xy*0.,1.)-hairAxis*hairAxis.z);
        normal=normalize(.58*brush+.42*normal);
        #include <lights_physical_fragment>
        material.specularColor=vec3(.012);
      `,
        )
  }
  const beard = new T.Mesh(g, material)
  beard.name = 'Beard'
  beard.castShadow = beard.receiveShadow = true
  scalp.add(beard)
  return (weight: number) => {
    beard.morphTargetInfluences![0] = weight
  }
}
