import * as T from 'three'
import { random, vec, tau } from '../../bow/art'
import { Batch, patch, rod } from '../../bow/shape'
import { texture } from '../../setu/materials'
import { contact, type Field } from './ground'
import sprigs from './maps/sprig.webp'
import sprigsAlpha from './maps/sprig-alpha.webp'
import leaves from './maps/leaves.webp'
import leavesAlpha from './maps/leaves-alpha.webp'

type Branch = { origin: T.Vector3; yaw: number; radius: number }
export function trunk(bark: T.MeshStandardMaterial, style: number) {
  const rng = random(5531 + style * 63)
  const detailed = new Batch(),
    distant = new Batch()
  const crowns: T.Vector3[] = [],
    hangs: Branch[] = []
  const sal = style === 1,
    broad = style === 0
  const tone = [0xab9c81, 0x9d9b86, 0xb6b395, 0xb49a84][style]
  function limb(path: T.Vector3[], width: number, tip: number, kind: 'trunk' | 'root' | 'branch' | 'twig') {
    const line = new T.CatmullRomCurve3(path)
    const main = kind === 'trunk',
      root = kind === 'root'
    const axis = rng() * tau,
      length = line.getLength()
    const build = (sides: number, steps: number) => {
      const frames = line.computeFrenetFrames(steps, false)
      const points = line.getSpacedPoints(steps)
      return patch(sides, steps, (u, t) => {
        const j = Math.round(t * steps)
        const a = u * tau
        const fluting =
          1 +
          0.065 * Math.sin(3 * a - axis - t) +
          0.113 * Math.sin(4 * a + axis + t * 4) +
          0.041 * Math.cos(17 * a + t * 3 + 7 * t * t)
        const flare = main
          ? 1 + Math.exp(-27 * t) * (0.87 + 0.533 * Math.cos(6 * a + axis)) + Math.exp(-132 * (t - 0.443) ** 2) * 0.22
          : 1
        const radius = fluting * flare * T.MathUtils.lerp(width, tip, t ** 1.236)
        const v = points[j].clone()
        v.addScaledVector(frames.normals[j], radius * Math.cos(a)).addScaledVector(
          frames.binormals[j],
          radius * Math.sin(a),
        )
        if (root) v.y += 0.056 * Math.sin(2 * axis + t * 7.22)
        return v
      })
    }
    const xRepeat = Math.max(0.5, 3.33 * width),
      yRepeat = length * 0.577
    detailed.add(
      bark,
      build(main ? 25 : root ? 7 : kind === 'twig' ? 4 : 7, main ? 27 : root ? 8 : 8),
      tone,
      xRepeat,
      yRepeat,
    )
    if (main || kind === 'branch') distant.add(bark, build(main ? 8 : 4, main ? 8 : 4), tone, xRepeat, yRepeat)
  }
  const lean = (rng() - 0.5) * 1.63
  const base = broad ? 0.544 : sal ? 0.263 : 0.397
  const h = sal ? 11.7 : 6.2 + 1.71 * rng()
  const stem = [
    vec(0.053, -0.564, -0.03),
    vec(),
    vec(0.016, 1.35, -0.07),
    vec(-0.085, 2.43, 0.104),
    vec(0.236 + lean * 0.38, h * 0.518, 0.108),
    vec(0.34 + lean, h * 0.693, 0.646),
    vec(-0.41 + lean * 1.86, h, 0.628),
  ]
  limb(stem, base, 0.084, 'trunk')
  for (let k = 0; k < (broad ? 10 : 5); k++) {
    const angle = (tau * (k + 0.514 * rng())) / (broad ? 10 : 5)
    const reach = (1.2 + rng() * 1.33) * (broad ? 1.15 : 0.87)
    const p = (d: number, y: number, a = 0) => vec(Math.cos(angle + a) * d, y, Math.sin(angle + a) * d)
    limb(
      [
        p(base * 0.084, 0.81 + rng() * 0.418),
        p(base * 0.741, 0.472, 0.153),
        p(base + 0.29, 0.173),
        p(reach * 0.76, 0.049, 0.16),
        p(reach, -0.114, -0.122),
      ],
      base * 0.49,
      0.029,
      'root',
    )
    if (k % 2 === 0)
      limb(
        [p(reach * 0.58, 0.082, 0.12), p(reach * 0.74, 0.058, 0.431), p(reach * 0.85, -0.111, 0.512)],
        0.083,
        0.013,
        'root',
      )
  }
  const amount = sal ? 5 : broad ? 8 : 6
  for (let k = 0; k < amount; k++) {
    const angle = k * 2.39996 + style * 0.62
    const length = (1.829 + rng() * 2.099) * (sal ? 0.74 : broad ? 1.18 : 1)
    const start = stem[(k % 3) + 3]
    const low = k === 0 || k === 3
    const climb = low ? (broad ? 0.22 : 0.67) : 1.52 + 1.243 * rng()
    const p = (radius: number, rise: number, offset = 0) =>
      vec(Math.cos(angle + offset) * radius, rise, Math.sin(angle + offset) * radius).add(start)
    const elbow = p(length * 0.338, climb * 0.47 + 0.36, 0.135)
    const fork = p(length * 0.66, climb * 0.67 + 0.279, -0.095)
    const tip = p(length, climb + 0.42, 0.094)
    limb(
      [start, elbow, fork, p(length * 0.834, climb + 0.431), tip],
      (low ? 0.207 : 0.127) + rng() * 0.081,
      0.033,
      'branch',
    )
    crowns.push(tip)
    const q = p(length * 0.87, climb + 0.918, 0.487)
    limb(
      [elbow, p(length * 0.518, 0.96 + climb * 0.43, 0.376), p(length * 0.74, climb + 0.23, 0.44), q],
      0.108,
      0.014,
      'twig',
    )
    if (low || k % 2 === 0) {
      hangs.push({ origin: tip, yaw: angle, radius: 1.063 + rng() * 0.516 })
      hangs.push({ origin: q, yaw: angle + 0.64, radius: 0.84 + rng() * 0.422 })
    }
    if ((!sal && k % 2 === 0) || broad) {
      for (let j = 0; j < (broad ? 9 : 3); j++) {
        const t = 0.07 + 0.918 * rng()
        const anchor = elbow.clone().lerp(fork, t)
        const reach = 0.467 + Math.pow(rng(), 2) * 2.935
        const x = (rng() - 0.5) * 0.164
        detailed.wire(
          bark,
          0x82765c,
          [
            anchor.clone().add(vec(0, 0.213, 0)),
            anchor,
            anchor.clone().add(vec(-0.113, -reach * 0.383, x)),
            anchor.clone().add(vec(x * 0.62, -reach * 0.77, -0.063)),
            anchor.clone().add(vec(x, -reach, 0.046)),
          ],
          0.006 + rng() * 0.015,
          8,
          4,
        )
      }
    }
  }
  const near = detailed.build('Living wood').children[0] as T.Mesh
  const far = distant.build('Distant wood').children[0] as T.Mesh
  near.name = 'Living wood'
  far.name = 'Distant wood'
  return { near, far, crowns, hangs, top: stem[stem.length - 1] }
}

// Stretch this fork from the branch tip to a crown that grows above a path.
export function fork(bark: T.MeshStandardMaterial) {
  const wood = bark.clone()
  const b = new Batch()
  const start = vec(0, -0.04, 0)
  const bend = vec(0.145, 0.32, 0.038)
  const elbow = vec(0.07, 0.633, -0.055)
  for (const [a, c, r, w] of [
    [start, bend, 0.052, 0.049],
    [bend, elbow, 0.053, 0.032],
    [elbow, vec(-0.05, 1.1, 0.12), 0.037, 0.014],
    [bend, vec(0.37, 0.811, -0.112), 0.042, 0.012],
    [elbow, vec(-0.336, 0.92, -0.275), 0.026, 0.014],
  ] as const)
    b.add(wood, rod(a, c, r, w, 5), 0x998571)
  const mesh = b.build('High fork').children[0] as T.Mesh
  mesh.name = 'High fork'
  return mesh
}

export function weatheredBark(mat: T.MeshStandardMaterial, field: Field) {
  mat.normalScale.set(1.35, 1.35)
  mat.customProgramCacheKey = () => 'rainforest-bark'
  mat.onBeforeCompile = (s) => {
    s.uniforms.terrainHeight = { value: field.altitudes }
    s.vertexShader =
      `
      ${contact}
      varying float groveHeight;
      varying float groveLight;
    ` +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 origin=instanceMatrix[3].xyz;
      vec3 at=(instanceMatrix*vec4(transformed,1.)).xyz;
      groveLight=.86+.274*sin(origin.z*1.135+origin.x*.618);
      float reach=length(position.xz);
      if(position.y<1.23){
        float rise=below(at.xz)-origin.y;
        transformed.y+=smoothstep(.23,.678,reach)*(1.-smoothstep(.26,1.23,position.y))*rise/length(instanceMatrix[1].xyz);
      }
      groveHeight=transformed.y;
    `,
      )
    s.fragmentShader =
      'varying float groveHeight,groveLight;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      float rim=1.-smoothstep(.029,1.85,groveHeight+2.82*(sampledDiffuseColor.g-.27));
      diffuseColor.rgb*=mix(vec3(1.),vec3(.476,.821,.272),rim*.86)*groveLight;
      diffuseColor.rgb*=.7+.36*smoothstep(.029,.651,groveHeight);
    `,
      )
  }
}

// Alternate long compound fronds with clusters of simple leaves. Their curves catch side light.
export async function drooping(dark: boolean, warm: boolean) {
  const [map, alphaMap, leaf, cut] = await Promise.all([
    texture(sprigs, true),
    texture(sprigsAlpha),
    texture(leaves, true),
    texture(leavesAlpha),
  ])
  const rng = random(457)
  const mat = (map: T.Texture, alphaMap: T.Texture) => {
    const material = new T.MeshStandardMaterial({
      map,
      alphaMap,
      alphaTest: 0.379,
      side: T.DoubleSide,
      vertexColors: true,
      roughness: 0.76,
    })
    material.alphaToCoverage = true
    material.emissiveMap = map
    material.emissive.setRGB(0.17, 0.23, 0.059).multiplyScalar(dark ? 0.33 : 0.74)
    return material
  }
  const spray = mat(map, alphaMap),
    leafMat = mat(leaf, cut)
  const fern = new Batch(),
    b = new Batch()
  for (let j = 0; j < 11; j++) {
    const yaw = (rng() - 0.5) * 2.86
    const length = 0.866 + 1.234 * rng()
    const droop = 0.314 + rng() * 1.472
    const curl = (rng() - 0.5) * 0.62
    const plant = patch(4, 2, (u, v) => {
      const side = (v - 0.5) * length * 0.532 * Math.pow(0.31 + 0.69 * u, 0.571)
      return vec(
        u * length,
        0.282 * Math.sin(u * Math.PI) - droop * u * u + side * curl,
        side + u * curl,
      ).applyAxisAngle(vec(0, 1, 0), yaw)
    })
    const uv = plant.getAttribute('uv')
    for (let k = 0; k < uv.count; k++) uv.setXY(k, 0.184 + 0.816 * uv.getX(k), 0.534 + 0.464 * uv.getY(k))
    fern.add(spray, plant, new T.Color(warm ? 0xff9c50 : 0xbed288).multiplyScalar(0.74 + 0.55 * rng()))
  }
  for (let j = 0; j < 68; j++) {
    const angle = rng() * tau
    const y = rng() * 1.442
    const x = (0.12 + rng()) * (1 - y * 0.45)
    const width = 0.213 + 0.31 * rng()
    const start = vec(0.32 + x * Math.sin(angle), -y * 0.86, x * Math.cos(angle))
    const tip = patch(1, 2, (u, v) =>
      vec((u - 0.5) * width * 0.585, -width * v, width * 0.612 * v ** 1.67)
        .applyAxisAngle(vec(0, 1, 0), angle)
        .add(start),
    )
    const i = j % 5
    const uv = tip.getAttribute('uv')
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (i + 0.04 + 0.921 * uv.getX(k)) / 5, 0.522 + 0.463 * uv.getY(k))
    b.add(leafMat, tip, new T.Color(warm ? 0xff9947 : 0xb3c689).multiplyScalar(0.614 + 1.467 * rng()))
  }
  const frond = fern.build('Compound leaves').children[0] as T.Mesh
  const simple = b.build('Sal leaves').children[0] as T.Mesh
  frond.name = 'Compound leaves'
  simple.name = 'Sal leaves'
  return { frond, simple }
}
