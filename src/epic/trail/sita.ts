import { imageMap } from '../../maps'
import * as T from 'three'
import { random, tau, vec } from '../../bow/art'
import { Batch, jewel, patch, rod, turn } from '../../bow/shape'
import { sculpt, skin, skinLight } from './sita/portrait'
import { clothMap } from '../../rpg/foes/robes'
import handURL from './sita/hands.bin?url'
import silk from '../assets/silk.webp'
import relief from '../../rama/relief.webp'
import { tree } from './grove'
import { petals } from './flowers'
import { normalized, transform, type Land } from './land'
import { ease, type Route } from './route'

const trim = 0xffcd68,
  border = 0x8b111e,
  hair = 0x160c10

// Each scene keeps the same face and body. The garment and the gesture follow the episode.
type Dress = 'court' | 'forest' | 'grove' | 'reunion' | 'hermitage' | 'oath'
const dyes = {
  court: { cloth: 0xbd4f2a, edge: 0x861922, shoulder: 0xd36a20 },
  forest: { cloth: 0xdfad53, edge: 0x813820, shoulder: 0x93603c },
  grove: { cloth: 0xc79d4c, edge: 0x9e6d2d, shoulder: 0xcfa54d },
  reunion: { cloth: 0xbc1727, edge: 0x6f1015, shoulder: 0xc92626 },
  hermitage: { cloth: 0xbe632e, edge: 0x7a341d, shoulder: 0xd58138 },
  oath: { cloth: 0xb5572c, edge: 0x7a341d, shoulder: 0xc26a32 },
} as const

async function materials(dress: Dress) {
  const royal = dress === 'court' || dress === 'reunion'
  const [thread, grain, palms] = await Promise.all([
    royal ? imageMap(silk) : clothMap(),
    imageMap(relief),
    new T.FileLoader().setResponseType('arraybuffer').loadAsync(handURL),
  ])
  thread.colorSpace = T.SRGBColorSpace
  for (const map of [grain, thread]) {
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.anisotropy = 8
  }
  const common = { vertexColors: true, side: T.DoubleSide }
  const drape = new T.MeshPhysicalMaterial({
    ...common,
    map: thread,
    roughness: royal ? 0.681 : 0.921,
    sheen: royal ? 0.191 : 0.036,
    sheenColor: 0xffbc69,
    sheenRoughness: 0.6,
    bumpMap: grain,
    bumpScale: royal ? 0.00043 : 0.00081,
  })
  drape.customProgramCacheKey = () => (royal ? 'court silk' : 'forest cloth')
  drape.onBeforeCompile = (shader) => {
    shader.uniforms.aged = { value: dress === 'grove' ? 1 : dress === 'forest' ? 0.51 : 0.19 }
    shader.uniforms.exile = { value: dress === 'forest' ? 1 : 0 }
    shader.vertexShader =
      'varying vec3 threadPoint;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n threadPoint=position;')
    shader.fragmentShader =
      'varying vec3 threadPoint; uniform float aged; uniform float exile;\n' + shader.fragmentShader
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      ${
        royal
          ? `
        vec3 yarn=texture2D(map,vMapUv).rgb;
        diffuseColor.rgb*=vec3(.78,.71,.69)+vec3(.32,.68,.59)*yarn.r;
        float weft=yarn.r*.31;
        `
          : `
        // The bark layer crosses the silk at Sita's shoulder. Mirror the weave within its own tile.
        vec2 warp=vec2(threadPoint.x+.27*threadPoint.z,threadPoint.y+.16*threadPoint.z);
        float bark=exile*(1.-smoothstep(.19,.3,vColor.g));
        vec2 strand=vMapUv*mix(vec2(2.13,1.56),vec2(1.09,.66),bark);
        vec2 thread=.017+.466*abs(fract(.5*strand)*2.-1.)+vec2(0.,.5*bark);
        vec3 yarn=textureGrad(map,thread,.466*dFdx(strand),.466*dFdy(strand)).rgb;
        float weft=yarn.r-.42-.11*bark;
        float patchiness=texture2D(bumpMap,warp*.516+vec2(.16,.24)).r-.532;
        float wear=texture2D(bumpMap,warp*2.41).r-.532;
        float dust=(1.-smoothstep(-.026,.316,threadPoint.y))*(.19+.66*wear);
        diffuseColor.rgb*=1.+weft*(.73+.31*bark)+aged*(.58*wear+1.47*patchiness);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.51,.438,.381),aged*dust);
      `
      }

    `,
    )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `
      #include <normal_fragment_maps>
      vec3 deltaX=dFdx(-vViewPosition),deltaY=dFdy(-vViewPosition);
      vec3 across=cross(deltaY,normal),along=cross(normal,deltaX);
      float area=dot(deltaX,across);
      vec3 threadNormal=(across*dFdx(weft)+along*dFdy(weft))*sign(area)/max(abs(area),1.e-14);
      float resolve=1.-smoothstep(.00068,.004,max(length(deltaX),length(deltaY)));
      normal=normalize(normal-resolve*clamp(threadNormal*.00057,vec3(-.22),vec3(.22)));
    `,
    )
  }
  const flesh = new T.MeshStandardMaterial({ ...common, roughness: 0.556, bumpMap: grain, bumpScale: 0.00027 })
  flesh.onBeforeCompile = (shader) => {
    skinLight(shader)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      float pore=texture2D(bumpMap,vBumpMapUv).r-.536;
      float warmth=texture2D(bumpMap,vBumpMapUv*.259).r-.536;
      float blood=texture2D(bumpMap,vBumpMapUv*.044).r-.536;
      diffuseColor.rgb*=vec3(.92,.89,.88)+vec3(.53,.45,.40)*warmth+vec3(.64,.49,.44)*pore+vec3(.57,.71,.92)*blood;
    `,
    )
  }
  const locks = new T.MeshStandardMaterial({ ...common, map: grain, roughness: 0.56, envMapIntensity: 0.25 })
  // The reflection runs along each bundle. Tight curves no longer behave like polished metal.
  locks.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <lights_physical_pars_fragment>',
        `
      #include <lights_physical_pars_fragment>
      vec3 strand;
      void lightHair(const in IncidentLight incident, const in vec3 P, const in vec3 N,
        const in vec3 V, const in vec3 coat, const in PhysicalMaterial hair,
        inout ReflectedLight result) {
        vec3 L=incident.direction;
        float n=max(dot(N,L),0.);
        result.directDiffuse += incident.color * n * BRDF_Lambert(hair.diffuseColor);
        float a=dot(strand,normalize(L+V));
        float tight=pow(max(0.,1.-(a+.08)*(a+.08)),36.);
        float soft=pow(max(0.,1.-(a-.14)*(a-.14)),13.);
        result.directSpecular+=incident.color*(.105+.89*n)*(
          vec3(.021,.020,.021)*tight+vec3(.011,.007,.005)*soft);
      }
      #undef RE_Direct
      #define RE_Direct lightHair
    `,
      )
      .replace(
        '#include <map_fragment>',
        `
      vec2 along=vMapUv;
      float fibre=along.y*260.2+.83*sin(16.86*along.x+4.18*along.y);

      float band=along.y*29.5+.28*sin(7.1*along.x+1.3*along.y);
      float visibility=1.-smoothstep(.31,1.15,fwidth(fibre));
      float stripe=visibility*(.28*sin(6.283*fibre)+.163*sin(4.39*fibre));
      float textile=texture2D(map,vec2(along.x*.087,along.y*3.1)).r;
      float clump=sin(6.283*band)*(1.-smoothstep(.21,.78,fwidth(band)));
      diffuseColor.rgb *= max(.24,.051+1.65*textile+stripe*1.28+.23*clump);
      vec3 tangent=dFdx(-vViewPosition)*dFdy(along.y)-dFdy(-vViewPosition)*dFdx(along.y);
      float det=dFdx(along.x)*dFdy(along.y)-dFdx(along.y)*dFdy(along.x);
      strand=tangent * sign(det) / max(1.e-13,length(tangent));
    `,
      )
      .replace(
        '#include <aomap_fragment>',
        `
      #include <aomap_fragment>
      reflectedLight.indirectSpecular *= .147;
    `,
      )
  }
  return {
    dress,
    royal,
    dye: dyes[dress],
    hair: locks,
    hands: new Int16Array(palms as ArrayBuffer),
    skin: flesh,
    silk: drape,
    gold: new T.MeshStandardMaterial({ ...common, metalness: 0.79, roughness: 0.33 }),
    brocade: new T.MeshStandardMaterial({
      ...common,
      map: thread,
      bumpMap: thread,
      bumpScale: 0.00052,
      roughness: 0.54,
      metalness: 0.19,
    }),
  }
}
type Cloth = Awaited<ReturnType<typeof materials>>
function bead(p: T.Vector3, r: number, height = r, depth = r) {
  return new T.SphereGeometry(1, 7, 5).scale(r, height, depth).translate(p.x, p.y, p.z)
}

// Fit the hair and ornaments to Sita’s skull before the first head turn.
async function portrait(art: Cloth) {
  const { royal } = art
  const root = new T.Group(),
    skull = new T.Group()
  root.name = 'Sita · portrait'
  skull.position.z = 0.074
  skull.rotation.y = Math.PI
  skull.scale.set(0.952, 1, 0.955)
  root.add(skull)
  const { position: p, animate: expression } = await sculpt(skull, art.skin.bumpMap, art.dress === 'grove', royal)
  const b = new Batch()
  // A local depth sample holds the hair roots and forehead ornaments against the curved forehead.
  const points = Array.from({ length: p.count }, (_, i) =>
    vec(-0.952 * p.getX(i), p.getY(i), 0.074 - 0.955 * p.getZ(i)),
  ).filter((q) => q.y > 0.002 && q.z > 0.01)
  function forehead(x: number, y: number) {
    let z = 0,
      total = 0
    for (const q of points) {
      const d = (q.x - x) ** 2 + (q.y - y) ** 2
      if (d > 0.000091) continue
      const w = 1 / (d + 0.000002)
      z += q.z * w
      total += w
    }
    return total ? z / total : 0
  }
  if (art.dress !== 'grove')
    b.add(
      art.hair,
      jewel(vec(0, 0.029, forehead(0, 0.029) + 0.00019), royal ? 0.0035 : 0.0025, royal ? 0.0043 : 0.0032, 0.00073),
      royal ? 0xb8281e : 0x842b16,
    )
  // Hair leaves the centre part in shallow waves. The last sweep tucks into the braid.
  const scalp = (angle: number, arc: number, lift = 0) =>
    vec(
      (0.0774 + lift) * Math.sin(angle) * Math.sin(arc),
      0.006 + (0.11 + lift) * Math.cos(arc),
      -0.016 + (0.103 + lift) * Math.cos(angle) * Math.sin(arc),
    )
  // Fit each side to its own hairline. The roots grow out through the forehead, then follow the sweep.
  function hairline(side: number) {
    const edge: T.Vector3[] = []
    for (const [x, y, z] of [
      [0, 0.064, 0],
      [0.011, 0.066, 0],
      [0.031, 0.0645, 0],
      [0.047, 0.057, 0],
      [0.057, 0.043, 0],
      [0.061, 0.031, 0],
      [0.065, 0.017, 0],
      [0.067, 0.002, 0.036],
      [0.066, 0.008, 0.023],
      [0.063, 0.015, 0.002],
      [0.064, -0.009, -0.021],
      [0.072, -0.041, -0.036],
      [0.056, -0.071, -0.063],
      [0.033, -0.084, -0.079],
      [0, -0.087, -0.091],
    ]) {
      edge.push(vec(side * x, y + side * 0.00068, z || forehead(side * x, y) - 0.0018))
    }
    return new T.CatmullRomCurve3(edge)
  }
  const left = hairline(-1),
    right = hairline(1)
  function crown(u: number, v: number, side: number, offset = 0) {
    const sweep = Math.sin(u * Math.PI),
      fade = Math.sin(v * Math.PI)
    const a = (u - 0.066 * fade * sweep + 0.007 * sweep * Math.sin(6.1 * v + side)) * Math.PI
    const edge = 1.015 + 1.512 * ease((0.986 - Math.cos(a)) / 1.69)
    const wave = 0.011 * Math.sin(10.41 * u + 4.21 * v + side) + 0.013 * Math.sin(23 * u + 11 * v + 1.76 * side)
    const arc = (v - 0.086 * fade * sweep + wave * sweep * fade) * edge
    const ridge =
      0.0021 * Math.sin(19 * v + 4.53 * u + side) +
      0.0018 * Math.sin(v * 41 + u * 2.74 + side * 0.788) +
      0.00087 * Math.sin(v * 83 - u * 3.22) +
      0.00031 * Math.sin(v * 191 - u * 9.2)
    const puff = (ridge + 0.0076) * Math.sqrt(Math.max(0, sweep)) * ease(v / 0.15)
    const q = scalp(side * a, arc, puff + 0.0061)
    q.x += side * 0.00049 * (1 + 0.29 * Math.sin(36 * v)) * (1 - ease(u / 0.018)) * ease(v / 0.3)
    // Individual waves bunch near the centre part and lie flatter behind the ear.
    const root = (side < 0 ? left : right).getPoint(T.MathUtils.clamp(u, 0, 1))
    const margin = ease((v - 0.72) / 0.29)
    q.lerp(root, margin)
    const ear =
      ease((0.016 - q.y) / 0.018) *
      ease((q.y + 0.052) / 0.022) *
      ease((0.036 - q.z) / 0.016) *
      ease((q.z + 0.026) / 0.015)
    q.x += (side * 0.067 - q.x) * ear
    q.y += 0.00126 * margin * Math.sin(73 * u + side * 1.83) + 0.00071 * margin * Math.sin(162 * u + 1.7 * side)
    const normal = q
      .clone()
      .sub(vec(0, 0.006, -0.016))
      .normalize()
    return q.addScaledVector(normal, offset)
  }
  // Keep a narrow broken part over the scalp.
  b.add(
    art.hair,
    patch(64, 6, (t, u) => crown(0.018, t, -1, -0.00094).lerp(crown(0.018, t, 1, -0.00094), u)),
    0x4b3125,
  )
  const rng = random(421)
  for (const side of [-1, 1]) {
    const at = (x: number, y: number, z: number) => vec(side * x, y, z)
    // The brow pigmentation already follows the skin. Add individual tapered hairs, without a solid stripe.
    for (let j = 0; j < 139; j++) {
      const t = 0.92 * rng()
      const density = Math.sin(0.12 + Math.PI * t)
      const x = 0.01 + 0.046 * t
      const y =
        0.0156 -
        0.00131 * t +
        0.00515 * Math.sin(Math.PI * t) -
        0.0021 * ease((t - 0.72) / 0.27) +
        0.0033 * (rng() - 0.53) * (1.16 - 0.59 * t) -
        0.00032 * side
      const dx = 0.0013 + 0.0039 * t + 0.0021 * rng()
      const dy = 0.0038 * (1 - t) - 0.0026 * t + 0.0012 * (rng() - 0.5)
      const z0 = forehead(side * x, y),
        z1 = forehead(side * (x + dx), y + dy)
      if (!z0 || !z1) continue
      b.add(
        art.hair,
        patch(4, 1, (s, u) => {
          const p = at(
            x + s * dx,
            y + s * dy + 0.00054 * Math.sin(Math.PI * s),
            z0 + s * (z1 - z0) + 0.00083 + 0.0004 * Math.sin(Math.PI * s),
          )
          p.y += (u - 0.5) * (0.00012 + 0.00011 * density) * (1 - s)
          return p
        }),
        j % 4 ? 0x261413 : 0x512c1d,
      )
    }
    b.add(
      art.hair,
      patch(69, 104, (u, v) => crown(u, v, side)),
      0x201616,
    )
    for (let j = 0; j < 99; j++) {
      const t = j < 23 ? 0.94 + rng() * 0.085 : rng()
      const start = 0.012 * rng()
      const drift = 0.63 + rng() * 0.348
      const lift = 0.00169 + rng() * (art.dress === 'grove' ? 0.0072 : 0.0044)
      const nodes = Array.from({ length: 26 }, (_, k) => {
        const s = k / 25
        const f = Math.sin(s * Math.PI)
        return crown(start + s * drift, t + 0.0071 * Math.sin(s * 11 + j * 6.4), side, -0.0012 + lift * f)
      })
      b.wire(art.hair, j % 5 === 1 ? 0x523331 : j % 3 ? 0x2a1b1b : 0x0f090b, nodes, 0.00008 + rng() * 0.000119, 23, 3)
    }
    // Short fine hairs cross the hairline. Lock each root to the skull.
    for (let j = 0; j < 228; j++) {
      const begin = 0.009 + 0.462 * rng()
      const end = begin + 0.018 + 0.113 * rng()
      const root = crown(begin, 1, side)
      root.y -= 0.0008 + 0.0053 * rng()
      const z = forehead(root.x, root.y)
      if (z && root.y > 0.004) root.z = z - 0.00145
      const length = 0.029 + 0.133 * rng()
      const curve = 0.001 + 0.0027 * rng()
      const width = 0.000103 + 0.00016 * rng()
      b.add(
        art.hair,
        patch(9, 1, (u, v) => {
          const pt = crown(begin + u * (end - begin), 1 - length * u, side, 0.00082)
          pt.lerp(root, 1 - ease(u / 0.655))
          pt.z += curve * Math.sin(Math.PI * u)
          pt.y += (v - 0.5) * width * (1 - u * u)
          return pt
        }),
        j % 5 ? 0x321d19 : 0x583427,
      )
    }
    // Fine wisps grow beside the temple. The lower half of each lock can move in the wind.
    for (let j = 0; j < 43; j++) {
      const family = j % 4
      const t = family / 3 + rng() * 0.11
      const loose = art.dress === 'grove' ? 1.33 : art.dress === 'reunion' ? 1.16 : 0.86
      const length = loose * (0.56 + 0.36 * t + 0.23 * rng())
      const p = side * 0.0021 + 0.0026 * rng()
      const strand = new T.CatmullRomCurve3([
        at(0.049 + 0.007 * t, 0.062, 0.054 - 0.008 * t),
        at(0.066 + 0.005 * t, 0.045, 0.043 - 0.005 * t),
        at(0.069 + 0.004 * t, 0.022, 0.031 + p),
        at(0.068 + 0.004 * t, -0.003, 0.038 + p),
        at(0.071 - 0.003 * t, -0.022 * length, 0.051 + p),
        at(0.068 - 0.009 * t, -0.046 * length, 0.049 + p),
        at(0.067 + 0.005 * t, -0.068 * length, 0.042 + p),
        at(0.059 + 0.003 * t, -0.087 * length, 0.046 + p),
      ])
      const steps = 28,
        frame = strand.computeFrenetFrames(steps, false)
      const arc = family * 1.63 + 0.4 * side,
        phase = rng() * 6.28
      const width = j < 9 ? 0.00046 + 0.00018 * rng() : 0.000115 + 0.00013 * rng()
      b.add(
        art.hair,
        patch(steps, 3, (u, v) => {
          const k = Math.round(u * steps)
          const q = strand.getPointAt(u)
          const t = ease(u / 0.64)
          const r = width * (0.28 + 0.72 * ease(u / 0.33)) * (1 - ease((u - 0.47) / 0.53))
          q.x += side * t * (0.0031 * Math.sin(13.9 * u + arc) + 0.0012 * Math.cos(15.6 * u + phase))
          q.z += t * (0.0042 * Math.sin(11 * u + arc) + 0.0011 * Math.sin(25.4 * u + phase))
          return q
            .addScaledVector(frame.normals[k], r * Math.cos(tau * v))
            .addScaledVector(frame.binormals[k], r * Math.sin(tau * v))
        }),
        j % 4 ? hair : 0x37231d,
        1,
        0.018,
      )
    }
    if (!royal) continue
    const pin = at(0.074, -0.031, 0.012)
    b.add(art.gold, jewel(pin, 0.0068, 0.0068, 0.004, 10), trim)
    b.add(art.hair, bead(pin.clone().add(vec(0, 0, 0.003)), 0.0037), border)
    b.add(art.gold, new T.TorusGeometry(0.008, 0.0017, 5, 15).translate(pin.x, pin.y - 0.009, pin.z), trim)
    const drop = turn(
      [
        [0, 0.009],
        [0.002, 0.01],
        [0.004, 0.009],
        [0.008, 0.006],
        [0.011, 0.002],
      ],
      13,
    )
    b.add(art.gold, drop.translate(pin.x, pin.y - 0.026, pin.z), trim)
    for (let i = 0; i < 7; i++)
      b.add(
        art.gold,
        bead(
          at(0.074 + 0.008 * Math.sin((i * tau) / 7), -0.059, 0.017 + 0.008 * Math.cos((i * tau) / 7)),
          0.0021,
          0.0028,
        ),
        0xffebbd,
      )
    {
      const chain = Array.from({ length: 24 }, (_, i) => {
        const t = i / 23
        return crown(t * 0.347, 0.958 - 0.121 * Math.sin(t * 2.59), side, 0.0017)
      })
      b.wire(art.gold, trim, chain, 0.00159, 35, 5)
      for (const mark of new T.CatmullRomCurve3(chain).getSpacedPoints(17)) b.add(art.gold, bead(mark, 0.0031), trim)
    }
  }
  if (royal) {
    const drop = vec(0, 0.054, forehead(0, 0.054) + 0.00336)
    b.add(art.gold, jewel(drop, 0.009, 0.011, 0.004), trim)
    b.add(art.hair, jewel(drop.clone().add(vec(0, 0, 0.003)), 0.0054, 0.007, 0.003), 0x921423)
    b.add(art.gold, bead(vec(0, 0.042, forehead(0, 0.042) + 0.0021), 0.0025, 0.0031, 0.0027), 0xffeccc)
    for (let j = 0; j < 18; j++) b.add(art.gold, bead(scalp(0, 1.141 - 0.066 * j, 0.0094), 0.0042), trim)
  }
  const ornaments = b.build('Sita · hair and earrings')
  root.add(ornaments)
  const locks = ornaments.children.find((mesh) => mesh instanceof T.Mesh && mesh.material === art.hair) as T.Mesh
  const hairPoints = locks.geometry.attributes.position
  const flutter = new T.BufferAttribute(new Float32Array(hairPoints.count * 3), 3)
  for (let i = 0; i < hairPoints.count; i++) {
    const x = hairPoints.getX(i),
      z = hairPoints.getZ(i)
    const amount = ease(-hairPoints.getY(i) / 0.083) * ease((z - 0.023) / 0.013) * ease((Math.abs(x) - 0.041) / 0.019)
    flutter.setXYZ(i, 0.0053 * amount, 0.00165 * amount, Math.sign(x) * 0.0047 * amount)
  }
  locks.geometry.morphTargetsRelative = true
  locks.geometry.morphAttributes.position = [flutter]
  locks.updateMorphTargets()
  const drops = ornaments.children.find((mesh) => mesh instanceof T.Mesh && mesh.material === art.gold) as T.Mesh
  if (drops) {
    const earring = drops.geometry.attributes.position
    // The earrings hang from their pins, even when Sita bows.
    const arc = new T.BufferAttribute(new Float32Array(earring.count * 3), 3)
    for (let i = 0; i < earring.count; i++) {
      const h = Math.max(0, -earring.getY(i) - 0.031)
      arc.setXYZ(i, 0, 0.024 * h, 0.22 * h)
    }
    drops.geometry.morphTargetsRelative = true
    drops.geometry.morphAttributes.position = [arc]
    drops.updateMorphTargets()
  }
  return {
    root,
    animate(t: number, bow: number, lookAt: T.Vector3 | undefined, talk: number) {
      expression(t, bow, lookAt, talk)
      locks.morphTargetInfluences![0] = 0.57 * Math.sin(1.26 * t + 0.35) + 0.29 * Math.sin(2.73 * t) + 0.52 * bow
      if (drops) drops.morphTargetInfluences![0] = bow - 0.122 + 0.069 * Math.sin(3.26 * t - 1.11)
    },
  }
}

// The band shares its outline with the cloth. A thread runs along each edge.
type Sheet = (u: number, v: number) => T.Vector3
function borderBand(b: Batch, a: Cloth, edge: Sheet, repeat: number) {
  const columns = Math.max(25, Math.ceil(repeat * 27))
  if (!a.royal) {
    // Weave the stripes into the same vertices as the border. A separate thread sinks into a tight pleat.
    const rows = [0, 0.19, 0.214, 0.26, 0.284, 0.5, 0.736, 0.76, 0.806, 0.83, 1]
    const ribbon = b.add(
      a.silk,
      patch(columns, 10, (u, v) => edge(u, rows[Math.round(10 * v)])),
      a.dye.edge,
      repeat,
      0.171,
    )
    const thread = new T.Color(a.dress === 'grove' ? 0xe9bc59 : a.dye.shoulder)
    const { color, uv } = ribbon.attributes
    for (let i = 0; i < color.count; i++) {
      const j = Math.floor(i / (columns + 1))
      uv.setY(i, rows[j] * 0.171)
      if (j === 2 || j === 3 || j === 7 || j === 8) color.setXYZ(i, thread.r, thread.g, thread.b)
    }
    return
  }
  b.add(a.brocade, patch(columns, 4, edge), 0xfff9df, repeat, 0.171)
  for (const t of [0, 1])
    b.wire(
      a.gold,
      trim,
      Array.from({ length: columns + 1 }, (_, i) => edge(i / columns, t)),
      0.0025,
      columns,
      5,
    )
}

function robes(art: Cloth, standing: boolean) {
  const b = new Batch()
  // Tuck the folds under the belt. The free end can pass behind it.
  function gather(p: T.Vector3) {
    const t = ease((p.y - 0.286) / 0.079) * ease((0.489 - p.y) / 0.058)
    const scale = 1 - t + t / Math.max(1, Math.hypot(p.x / 0.161, (p.z - 0.006) / 0.133))
    p.x *= scale
    p.z = 0.006 + (p.z - 0.006) * scale
    return p
  }
  // Large pleats gather at the waist. The tension fans out across her knees when seated.
  function skirt(u: number, t: number, offset = 0) {
    const a = (u - 0.5) * tau
    const front = Math.cos(a),
      side = Math.sin(a),
      spread = 1 - t
    const knee = Math.exp(-(((t - 0.787) / 0.17) ** 2))
    const pleats = Math.exp(-(((a + 0.041 * t) / 0.67) ** 2))
    const drift = 0.28 * Math.sin(4 * t + 0.6) + 0.166 * t
    const overlap = 0.012 * Math.sin(14 * a - 8 * t + drift) + 0.011 * Math.cos(9 * a + 3 * t)
    const ribs = 0.016 * Math.cos(27 * a + 0.93 * t) + 0.007 * Math.sin(52 * a - 1.14 * t)
    const density = 0.017 * Math.cos(17 * a + 4 * t) + 0.021 * Math.sin(12 * a - 6 * t)
    const fold =
      offset + (standing ? (overlap * (1 - pleats) + ribs * pleats) * (0.53 + 0.47 * spread) : density * spread)
    const width = standing
      ? 0.143 + 0.12 * spread ** 1.6 + 0.044 * knee
      : 0.154 + 0.214 * spread + 0.058 * Math.sin(t * Math.PI) * side * side
    const depth = standing
      ? 0.115 + 0.075 * spread ** 1.7 + 0.024 * knee
      : 0.121 + 0.234 * spread + 0.069 * Math.sin(t * Math.PI)
    const rise = standing
      ? -0.59 + 0.995 * t
      : 0.155 * t +
        0.252 * t ** 1.62 +
        (0.052 * side * side + 0.022 * Math.sin(9 * a - 2 * t) - 0.046 * front) * Math.sin(t * Math.PI) * ease(t / 0.37)
    return gather(
      vec(
        (width + fold) * side + 0.016 * spread,
        rise + 0.013 * (Math.sin(3 * a + t * 6) + 0.41 * Math.cos(5 * a)) * Math.sin(t * Math.PI),
        (depth + fold) * front + (standing ? 0.008 : 0.152) * spread + 0.017 * t,
      ),
    )
  }
  b.add(art.silk, patch(140, 44, skirt), art.dye.cloth, 3.4, standing ? 1.99 : 1.15)
  if (!standing && art.royal) {
    // The free edge of the skirt lies across the folded knees.
    borderBand(
      b,
      art,
      (u, v) => {
        const t = 0.031 + 0.83 * ease(u) + v * 0.085
        const p = skirt(0.178 + 0.538 * u, t, 0.007)
        p.y += 0.006
        return p
      },
      1.89,
    )
  }
  borderBand(b, art, (u, t) => skirt(u, 0.021 + 0.079 * t, 0.0056), 3.86)
  b.add(
    art.silk,
    patch(140, 2, (u, t) => skirt(u, 0.106 + 0.014 * t, 0.0056)),
    art.royal ? border : art.dye.cloth,
  )
  // Sleeves and blouse meet along the shoulder line.
  const profile = new T.CatmullRomCurve3([
    vec(0.155, 0.367, 0.106),
    vec(0.153, 0.397, 0.118),
    vec(0.139, 0.448, 0.106),
    vec(0.124, 0.497, 0.102),
    vec(0.135, 0.551, 0.118),
    vec(0.149, 0.605, 0.128),
    vec(0.165, 0.663, 0.144),
    vec(0.159, 0.706, 0.119),
    vec(0.154, 0.731, 0.104),
    vec(0.135, 0.761, 0.087),
    vec(0.088, 0.795, 0.085),
    vec(0.042, 0.808, 0.046),
  ])
  const blouse = (u: number, v: number) => {
    const p = profile.getPoint(v),
      a = (u - 0.5) * tau,
      fold =
        0.0022 * Math.sin(17 * a + 5 * v) * ease((0.95 - v) / 0.22) +
        0.0038 * Math.sin(9 * a - 13.6 * v) * ease((0.74 - v) / 0.49) +
        0.0031 * Math.cos(15 * a - 36 * v + 0.6 * Math.cos(4 * a - 9 * v)) * ease((0.745 - v) / 0.27)
    const hem = 0.059 * ease((v - 0.685) / 0.315) * (0.44 + 0.56 * Math.cos(a))
    return vec((p.x + fold) * Math.sin(a), p.y - hem, (p.z + fold) * Math.cos(a) + 0.017 * v)
  }
  b.add(art.royal ? art.brocade : art.silk, patch(80, 36, blouse), art.royal ? 0xffd2c7 : art.dye.cloth, 1.72, 0.841)
  // The turned edge follows the measured opening. The back of the neck sits higher than the front.
  function facing(u: number, t: number) {
    const angle = tau * (u - 0.5)
    const front = Math.cos(angle)
    const edge = 0.956 + 0.039 * Math.max(0, -front) + 0.004 * Math.sin(2 * angle) ** 2 * Math.max(0, front)
    const q = blouse(u, edge - 0.032 + 0.0367 * t)
    q.y += 0.00071 + 0.0034 * Math.sin(Math.PI * t) + 0.00034 * Math.sin(16 * angle + 1.14 * t)
    return q
  }
  const rim = b.add(
    art.royal ? art.brocade : art.silk,
    patch(96, 9, facing),
    art.royal ? 0xffdbbd : art.dye.cloth,
    1.06,
    0.048,
  )
  const tones = rim.attributes.color
  for (let i = 0; i < tones.count; i++) {
    const t = Math.floor(i / 97) / 9
    const light = 0.46 + 0.51 * ease(t / 0.24) - 0.66 * ease((t - 0.48) / 0.43)
    tones.setXYZ(i, tones.getX(i) * light, tones.getY(i) * light, tones.getZ(i) * light)
  }
  const stitch = Array.from({ length: 97 }, (_, i) => facing(i / 96, 0.21).add(vec(0, 0.00078, 0)))
  b.wire(art.royal ? art.gold : art.silk, art.royal ? trim : art.dye.edge, stitch, 0.00125, 113, 5)
  // The pallu crosses the chest, passes over the left shoulder and falls down the back.
  const edge = (outer: boolean) =>
    new T.CatmullRomCurve3(
      outer
        ? [
            vec(0.115, 0.356, 0.104),
            vec(0.118, 0.455, 0.081),
            vec(0.136, 0.524, 0.069),
            vec(0.151, 0.603, 0.073),
            vec(0.192, 0.677, 0.074),
            vec(0.209, 0.727, 0.046),
            vec(0.197, 0.751, 0.001),
            vec(0.202, 0.726, -0.061),
            vec(0.217, 0.518, -0.141),
            vec(0.219, 0.268, -0.159),
            vec(0.21, standing ? -0.218 : 0.015, standing ? -0.194 : -0.303),
          ]
        : [
            vec(-0.146, 0.356, 0.099),
            vec(-0.142, 0.499, 0.06),
            vec(-0.142, 0.595, 0.074),
            vec(-0.06, 0.68, 0.151),
            vec(0.023, 0.728, 0.146),
            vec(0.087, 0.766, 0.089),
            vec(0.076, 0.797, 0.029),
            vec(0.076, 0.781, -0.061),
            vec(0.056, 0.557, -0.151),
            vec(0.024, 0.297, -0.178),
            vec(-0.005, standing ? -0.178 : 0.019, standing ? -0.187 : -0.317),
          ],
    )
  const upper = edge(false),
    lower = edge(true)
  // A thin layer of fabric must follow the torso even along the receding selvage.
  const support = Array.from({ length: 103 }, (_, i) => profile.getPoint(0.022 + i * 0.007))
  function drape(u: number, v: number, d = 0) {
    const t = v * 10,
      fold = Math.sin(u * Math.PI),
      summit = Math.exp(-(((t - 6.12) / 0.967) ** 2)),
      undulation =
        0.0052 * Math.sin(22.5 * u + t * 0.475 + 1.63 * Math.sin(4.6 * u - 0.68 * t)) +
        0.0033 * Math.sin(13.74 * u - 1.23 * t) +
        0.0011 * Math.sin(50.1 * u - 0.16 * t),
      relief =
        undulation * (1 - 0.79 * summit) +
        summit * (0.006 * Math.cos(6.55 * u + 0.52 * t) + 0.003 * Math.sin(12.9 * u - 1.23 * t))
    const p = upper.getPoint(v).lerp(lower.getPoint(v), u)
    const bend = ease((t - 4.5) / 2.83) * Math.PI,
      front = Math.cos(bend)
    // The cloth bunches under the waist band. Pleats run toward the shoulder and spread over the chest.
    const tension = u + 0.057 * Math.sin(0.87 * t + 2.2 * u) + 0.026 * Math.cos(6.16 * u - 1.49 * t)
    const pulls = Math.sin(21.4 * tension - 1.16 * t) + 0.43 * Math.cos(31.2 * tension - 0.46 * t)
    const ridge = Math.pow(0.5 + 0.5 * Math.sin(26.7 * tension - 0.83 * t), 3)
    const bunch = Math.exp(-(((t - 1.61) / 1.29) ** 2))
    const pleat =
      (0.0069 * pulls + 0.0123 * ridge + 0.0031 * Math.sin(53.4 * tension - 0.82 * t)) *
      ease(t / 0.79) *
      ease((7.4 - t) / 1.21) *
      (0.54 + 0.46 * fold) *
      (0.95 - 0.46 * summit)
    const range = (1 - ease((t - 2) / 3)) * 0.073 + 0.019
    p.z += front * (relief + pleat + d + fold * range + 0.005)
    p.y += Math.sin(bend) * (relief + pleat + d + 0.0055) - 0.026 * fold * (1 - ease((t - 3) / 3))
    p.y -= 0.038 * fold * ease(t / 1.9) * (1 - ease((t - 2.74) / 3.06))
    p.x += 0.0073 * fold * (1 - summit) * pulls * bunch
    p.x += ease((t - 6.7) / 2.1) * (0.013 * Math.sin(24 * u + t) + 0.009 * Math.cos(12 * u - t))
    if (!art.royal) {
      p.y += 0.023 * (1 - ease(t / 1.23))
      const inside = (1 - ease(u / 0.369)) * ease((t - 0.44) / 0.73) * (1 - ease((t - 2.7) / 0.8))
      p.x += 0.008 * inside
      p.z += 0.022 * inside
      p.z += 0.004 * ease((t - 0.6) / 1.5) * (1 - ease((t - 4) / 2))
    }
    if (t < 2) {
      gather(p)
      // The tuck compresses both layers. Let the woven edge rise clear above the belt.
      const rise = d * ease((p.y - 0.394) / 0.02) * (1 - ease((p.y - 0.441) / 0.065))
      p.x += rise * (p.x / 0.17)
      p.z += rise * (p.z / 0.14)
    }
    if (t < 4 && p.y > 0.395) {
      const i = support.findIndex((q) => q.y > p.y)
      if (i > 0) {
        const q = support[i - 1],
          next = support[i]
        const radius = q.clone().lerp(next, (p.y - q.y) / (next.y - q.y))
        const a = Math.min(1, Math.abs(p.x) / radius.x)
        const front = 0.017 * (0.022 + i * 0.007) + radius.z * Math.sqrt(1 - a * a)
        const clearance = front + 0.0068 + d - p.z
        p.z +=
          0.5 * (clearance + Math.hypot(clearance, 0.004)) * ease((p.y - 0.395) / 0.032) * (1 - ease((t - 3.1) / 0.9))
      }
    }
    return p
  }
  b.add(art.silk, patch(78, 81, drape), art.dye.shoulder, 0.64, 2.3)
  for (const side of [0, 1]) {
    borderBand(b, art, (u, v) => drape(side === 0 ? v * 0.152 : 1 - 0.152 * v, u, 0.0044), 3.25)
  }
  const belt = (u: number, v: number) => {
    const a = tau * u
    const lift = art.royal ? 0 : -0.005
    return vec(
      0.166 * Math.sin(a),
      0.373 + lift + (0.051 - 2.4 * lift) * v - 0.016 * Math.cos(a),
      0.143 * Math.cos(a) + 0.006,
    )
  }
  if (art.royal) borderBand(b, art, belt, 2.77)
  else {
    b.add(
      art.silk,
      patch(96, 29, (u, t) => {
        const pt = belt(u, t)
        const vent = 0.013 * Math.cos(29 * t + 1.1 * Math.sin(tau * u) + 0.56 * Math.sin(12.566 * u + 1.1 * t))
        pt.x *= 1 + vent
        pt.z *= 1 + vent
        pt.y += 0.008 * Math.sin(tau * u - 0.8)
        return pt
      }),
      art.dye.cloth,
      2.71,
      0.48,
    )
  }
  if (art.royal) {
    for (const edge of [0, 1])
      b.add(
        art.gold,
        patch(72, 2, (u, t) => {
          const pt = belt(u, edge)
          pt.z *= 1 - 0.31 * t
          pt.x *= 1 - 0.18 * t
          pt.y += 0.004 * (1 - 2 * edge) * t
          return pt
        }),
        trim,
      )
    for (let j = 0; j < 38; j++) {
      const pt = belt(j / 38, 0.44)
      b.add(art.gold, bead(pt, 0.008, 0.011, 0.008), trim)
    }
    b.add(art.gold, jewel(vec(0, 0.381, 0.15), 0.051, 0.044, 0.013, 18), trim)
    b.add(art.skin, jewel(vec(0, 0.381, 0.163), 0.016, 0.022, 0.006), 0x970c18)
    for (let j = 0; j < 14; j++) {
      const a = (j * tau) / 14
      b.add(art.gold, bead(vec(0.034 * Math.sin(a), 0.381 + 0.032 * Math.cos(a), 0.161), 0.0058), 0xffe699)
    }
  }
  for (const side of [-1, 1]) arm(b, art, standing, side)
  adorn(b, art, blouse, standing)
  return b.build('Sita · robe and braid')
}

// The palm, the receiving hand and the prayer share one topology and wrist seam.
function arm(b: Batch, a: Cloth, standing: boolean, side: number) {
  const [count, triangles, width] = a.hands
  const ring = a.hands.subarray(3, 3 + width)
  const index = Array.from(a.hands.subarray(3 + width, 3 + width + 3 * triangles))
  const prayer = a.dress === 'oath'
  const pose = prayer ? 2 : a.dress === 'grove' ? 1 : 0
  const start = 3 + width + index.length + (2 * pose + Number(side > 0)) * count * 4
  const xyz: number[] = []
  const uv: number[] = []
  const colour: number[] = []
  const base = new T.Color(skin),
    nail = new T.Color(0xe7a289)
  const vertex = (p: T.Vector3, shadow: number, plate: number, warmth = 0) => {
    xyz.push(p.x, p.y, p.z)
    uv.push((p.x - 0.61 * p.y) * 13.7, (p.z + 0.39 * p.y) * 13.7)
    const rim = 1 - Math.min(1, Math.abs(plate - 0.4) * 4)
    const tone = base
      .clone()
      .lerp(nail, plate)
      .multiplyScalar(shadow * (1 - 0.17 * rim))
    colour.push(tone.r * (1 + 0.071 * warmth), tone.g * (1 - 0.127 * warmth), tone.b * (1 - 0.091 * warmth))
  }
  const depth = prayer ? 0.286 : standing ? 0.237 : 0.266
  const rise = prayer ? 0.553 : 0.436
  for (let i = 0; i < count; i++) {
    const j = start + 4 * i
    const packed = a.hands[j + 3]
    const palm = vec(a.hands[j] * 0.00001, rise + a.hands[j + 1] * 0.00001, depth + a.hands[j + 2] * 0.00001)
    vertex(palm, 0.28 + (0.72 * ((packed >>> 8) & 255)) / 255, (packed & 255) / 255)
  }
  // Extend the wrist to the shoulder. Neighbouring rows share one loop of vertices.
  const seam = Array.from(ring, (i) => vec().fromArray(xyz, 3 * i))
  const wrist = seam.reduce((c, p) => c.add(p), vec()).divideScalar(width)
  const joint = vec(0.157 * side, 0.699, 0.018)
  const elbow = prayer ? vec(0.231 * side, 0.46, 0.164) : vec(0.225 * side, 0.465, depth - (standing ? 0.121 : 0.158))
  // Round the elbow through a tangent arc. A tight spline folds the forearm back into itself.
  const towardWrist = wrist.clone().sub(elbow).normalize()
  const towardShoulder = joint.clone().sub(elbow).normalize()
  const reach = prayer ? 0.095 : 0.076
  const lower = elbow.clone().addScaledVector(towardWrist, reach)
  const upper = elbow.clone().addScaledVector(towardShoulder, reach)
  const control = wrist.clone().add(prayer ? vec(0.026 * side, -0.041, -0.013) : vec(0.054 * side, -0.001, -0.009))
  const path = new T.CurvePath<T.Vector3>()
  path.add(new T.CubicBezierCurve3(wrist, control, lower.clone().addScaledVector(towardWrist, 0.037), lower))
  path.add(new T.QuadraticBezierCurve3(lower, elbow, upper))
  path.add(new T.LineCurve3(upper, joint))
  // Measure the hinge along the bent arm. Its position changes when Sita joins her palms.
  const lengths = path.getCurveLengths()
  const jointT = (lengths[0] + lengths[1]) / (2 * lengths[2])
  const inside = towardWrist.clone().add(towardShoulder).normalize()
  const through = towardWrist.clone().cross(towardShoulder).normalize()
  const radius = (t: number) =>
    0.023 +
    0.0177 * ease(t / 0.773) +
    0.0073 * Math.exp(-(((t - 0.321) / 0.154) ** 2)) -
    0.0033 * Math.exp(-(((t - jointT) / 0.085) ** 2)) +
    0.0027 * Math.exp(-(((t - 0.693) / 0.139) ** 2))
  let previous = Array.from(ring)
  const axis = prayer ? vec(0, -1, 0) : vec(side, 0, 0)
  const offsets = seam.map((p) => p.sub(wrist))
  const bend = new T.Quaternion()
  const rows = 50
  for (let i = 1; i <= rows; i++) {
    const t = i / rows,
      r = radius(t)
    const origin = path.getPointAt(t),
      direction = path.getTangentAt(t)
    const next = previous.map((_, j) => xyz.length / 3 + j)
    bend.setFromUnitVectors(axis, direction)
    const forearm = Math.exp(-(((t - 0.236) / 0.165) ** 2)) * ease((t - 0.119) / 0.082)
    const hinge = Math.exp(-(((t - jointT) / 0.074) ** 2))
    const tendon = Math.exp(-(((t - jointT + 0.103) / 0.096) ** 2))
    const muscle = Math.exp(-(((t - jointT - 0.193) / 0.145) ** 2))
    for (const [k, offset] of offsets.entries()) {
      const j = (k + 1) % width
      const circle = offset.clone().addScaledVector(axis, -offset.dot(axis)).setLength(r)
      const delta = offset.lerp(circle, ease(t / 0.132)).applyQuaternion(bend)
      // Compress the inner fold and keep the tip of the elbow on the outside.
      const n = delta.clone().normalize()
      const radial = n.dot(inside),
        medial = n.dot(through)
      const bone = ease((-radial - 0.12) / 0.83)
      const flexor = ease((radial - 0.13) / 0.78)
      const crease = flexor * Math.exp(-(((t - jointT + 0.029 * medial) / 0.031) ** 2))
      const bulge =
        0.0026 * forearm * (1.4 * n.y * n.y - 0.6) +
        0.005 * hinge * bone +
        0.0022 * muscle * flexor +
        0.0019 * tendon * (1 - 1.36 * medial * medial) -
        0.00174 * crease
      const shade = 0.149 * hinge * (1 - bone) + 0.148 * crease + 0.082 * forearm * ease(-n.y)
      vertex(
        delta.clone().addScaledVector(n, bulge).add(origin),
        1 - shade - 0.41 * ease((t - 0.633) / 0.129),
        0,
        hinge,
      )
      index.push(previous[j], previous[k], next[k], previous[j], next[k], next[j])
    }
    previous = next
    axis.copy(direction)
  }
  if (side > 0)
    for (let k = 0; k < index.length; k += 3) {
      const tmp = index[k]
      index[k] = index[k + 1]
      index[k + 1] = tmp
    }
  const geo = new T.BufferGeometry()
  geo.setIndex(index)
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.computeVertexNormals()
  b.add(a.skin, geo).setAttribute('color', new T.Float32BufferAttribute(colour, 3))
  const bangles = a.royal ? 7 : a.dress === 'forest' ? 2 : 0
  for (let i = 0; i < bangles; i++) {
    const t = 0.055 + 0.0214 * i,
      center = path.getPointAt(t)
    const bend = new T.Quaternion().setFromUnitVectors(vec(0, 0, 1), path.getTangentAt(t))
    const bracelet = new T.TorusGeometry(radius(t) + 0.0048, i === 0 || i === bangles - 1 ? 0.0045 : 0.0031, 8, 36)
    b.add(
      i % 3 === 1 ? a.silk : a.gold,
      bracelet.applyQuaternion(bend).translate(center.x, center.y, center.z),
      i % 3 === 1 ? border : trim,
    )
  }
  // Let the cuff follow the direction of the upper arm. The folds meet the underarm seam.
  const down = elbow.clone().sub(joint).normalize()
  const outward = vec()
    .crossVectors(vec(0, 0, 1), down)
    .normalize()
  const forward = vec().crossVectors(down, outward).normalize()
  const sleeve = (u: number, t: number, d = 0) => {
    const a = tau * u,
      inner = side * Math.sin(a)
    const v = (t - 0.327) / 0.673
    const q = joint.clone().lerp(elbow, 0.452 * Math.max(v, 0))
    const shoulder = Math.min(0, v / 0.486)
    q.y -= 0.056 * shoulder
    q.x += side * 0.013 * shoulder
    const crease = Math.sin(5 * a + 16.6 * t + 0.52 * Math.sin(2 * a - 5 * t))
    const compression = (0.0022 + 0.0019 * inner) * crease + 0.00153 * Math.sin(7 * a - 6.2 * t)
    const r = (0.055 - 0.0063 * v + d + compression * ease(t / 0.48)) * Math.sqrt(Math.max(0, 1 - shoulder ** 2))
    const flat = vec(-Math.sin(a), -0.104 * inner, -Math.cos(a))
    const ring = outward.clone().multiplyScalar(-Math.sin(a)).addScaledVector(forward, -Math.cos(a))
    const rim = flat.lerp(ring, ease((t - 0.1) / 0.72))
    q.y += 0.0036 * Math.sin(3 * a + 5 * t) * t + 0.0011 * Math.cos(8 * a - t) * ease(t / 0.64)
    return q.addScaledVector(rim, r)
  }
  b.add(a.royal ? a.brocade : a.silk, patch(48, 26, sleeve), a.royal ? 0xffcec3 : a.dye.cloth, 0.51, 0.39)
  if (!a.royal) {
    for (const t of [0.868, 0.953]) {
      b.add(
        a.silk,
        patch(42, 3, (u, v) => sleeve(u, t + 0.041 * v, 0.0009)),
        a.dye.edge,
      )
    }
    return
  }
  for (const t of [0.797, 0.965]) {
    b.add(
      a.gold,
      patch(30, 3, (u, v) => sleeve(u, t + 0.043 * v, 0.0017)),
      trim,
    )
  }
}

function adorn(b: Batch, a: Cloth, blouse: Sheet, standing: boolean) {
  const braid = new T.CatmullRomCurve3([
    vec(0, 0.897, -0.028),
    vec(-0.058, 0.829, -0.046),
    vec(-0.105, 0.802, 0.007),
    vec(-0.126, 0.767, 0.079),
    vec(-0.149, 0.732, 0.129),
    vec(-0.118, 0.638, 0.169),
    vec(-0.129, 0.537, 0.153),
    vec(-0.141, 0.451, 0.114),
    vec(-0.145, 0.381, 0.111),
    vec(-0.133, 0.306, standing ? 0.161 : 0.224),
    vec(-0.114, 0.269, standing ? 0.179 : 0.272),
  ])
  const axis = braid.computeFrenetFrames(54, false)
  for (let i = 0; i < 3; i++) {
    const phase = (i * tau) / 3
    const nodes = Array.from({ length: 55 }, (_, j) => {
      const r = 0.0123 - 0.0061 * ease(j / 58) + 0.00064 * Math.sin(j * 0.44 + i)
      const a = j * 0.802 + phase + 0.139 * Math.sin(j * 0.84)
      return braid
        .getPointAt(j / 54)
        .addScaledVector(axis.normals[j], r * Math.cos(a))
        .addScaledVector(axis.binormals[j], r * Math.sin(2 * a) * 0.7)
    })
    const strand = new T.CatmullRomCurve3(nodes)
    const frames = strand.computeFrenetFrames(99, false)
    const centre = Array.from({ length: 100 }, (_, k) => strand.getPointAt(k / 99))
    const surface = (u: number, t: number) => {
      const k = Math.round(99 * t)
      const angle = tau * u + 2.1 * t
      const r = 0.0118 - 0.0048 * ease((t - 0.36) / 0.64) + 0.00062 * Math.cos(9 * angle + 0.19 * k)
      return centre[k]
        .clone()
        .addScaledVector(frames.normals[k], r * Math.cos(angle))
        .addScaledVector(frames.binormals[k], r * Math.sin(angle))
    }
    const plait = b.add(
      a.hair,
      patch(99, 14, (t, u) => surface(u, t)),
      i ? hair : 0x291922,
      1.7,
      0.027,
    )
    const tint = plait.attributes.color
    for (let k = 0; k < tint.count; k++) {
      const factor = 0.74 + 0.18 * Math.sin((k % 100) * 1.583) + 0.14 * Math.sin(k * 0.38 + i)
      tint.setXYZ(k, tint.getX(k) * factor, tint.getY(k) * factor, tint.getZ(k) * factor)
    }
    for (let j = 0; j < 24; j++) {
      const trail = centre.map((_, k) => {
        const turn = j / 24 + 0.042 * Math.sin(k * 0.207 + i * 0.84)
        const p = surface(turn, k / 99)
        const bump = 0.00044 + 0.0019 * (0.5 + 0.5 * Math.cos(9.1 * j + 0.51 * k))
        return p
          .addScaledVector(frames.normals[k], bump * Math.cos(turn * tau + k * 0.021))
          .addScaledVector(frames.binormals[k], bump * Math.sin(turn * tau + k * 0.021))
      })
      b.wire(a.hair, j % 5 === 0 ? 0x512c20 : j % 2 ? 0x381e19 : 0x170f10, trail, j % 5 ? 0.000156 : 0.000252, 81, 3)
    }
  }
  const tie = braid.getPoint(0.936),
    end = braid.getPoint(1)
  const thread = a.royal ? a.gold : a.hair
  b.add(thread, rod(tie, end, 0.0152, 0.0136, 21), a.royal ? trim : hair)
  const rng = random(301)
  for (let i = 0; i < 45; i++) {
    const angle = tau * rng()
    const radius = 0.003 + 0.008 * rng()
    const tip = 0.037 + 0.044 * rng()
    b.add(
      a.hair,
      patch(11, 4, (t, u) => {
        const r = (0.0009 + 0.0025 * (1 - t)) * (1 - ease((t - 0.66) / 0.34))
        const a = angle + 0.28 * Math.sin(t * 5 + i)
        const f = standing ? 0.0 : 0.59
        return end
          .clone()
          .add(
            vec(
              (radius + 0.005 * t) * Math.sin(a) + r * Math.sin(u * tau) + 0.017 * t,
              -tip * t * (1 - f),
              radius * Math.cos(a) + r * Math.cos(tau * u) + tip * t * (0.29 + f),
            ),
          )
      }),
      i % 4 ? hair : 0x301e21,
      1.2,
      0.008,
    )
  }
  if (!a.royal) return
  // The gold rests on the blouse, beneath the edge of the sari.
  const chain = Array.from({ length: 91 }, (_, i) => {
    const t = i / 90,
      a = (t - 0.5) * tau
    const v = 0.921 - 0.179 * Math.max(Math.cos(a), 0) ** 3.76
    return blouse(t, v).add(vec(0.0025 * Math.sin(a), 0.0037, 0.0042 * Math.cos(a)))
  })
  const neck = new T.CatmullRomCurve3(chain).getSpacedPoints(64)
  b.wire(a.gold, trim, neck, 0.0022, 97, 6)
  for (const p of neck) b.add(a.gold, bead(p, 0.00381, 0.0048, 0.004), trim)
  {
    const jewelAt = chain[45].clone().add(vec(0, -0.017, 0.009))
    b.add(a.gold, jewel(jewelAt, 0.013, 0.018, 0.007, 12), trim)
    b.add(a.skin, jewel(jewelAt.clone().add(vec(0, 0, 0.005)), 0.007, 0.011, 0.005, 12), 0x103737)
    for (let i = 0; i < 9; i++) {
      const angle = (i * tau) / 9
      b.add(
        a.gold,
        bead(jewelAt.clone().add(vec(0.013 * Math.sin(angle), 0.017 * Math.cos(angle), 0.003)), 0.0031),
        0xffeead,
      )
    }
  }
  if (a.dress === 'reunion') {
    // Agni returns her garland unscorched. Anchor both ends behind the shoulder line.
    const garland = new T.CatmullRomCurve3([
      vec(-0.091, 0.795, -0.057),
      vec(-0.098, 0.813, 0.038),
      vec(-0.096, 0.738, 0.137),
      vec(-0.086, 0.654, 0.166),
      vec(-0.067, 0.545, 0.191),
      vec(0, 0.486, 0.198),
      vec(0.068, 0.549, 0.199),
      vec(0.086, 0.637, 0.205),
      vec(0.102, 0.713, 0.191),
      vec(0.116, 0.771, 0.148),
      vec(0.127, 0.826, 0.049),
      vec(0.124, 0.831, -0.043),
      vec(0.117, 0.812, -0.113),
      vec(0.109, 0.765, -0.149),
    ])
    for (const [i, pt] of garland.getSpacedPoints(54).entries()) {
      const dye = i % 11 === 0 ? 0xaf1730 : 0xffeaca
      for (let j = 0; j < 6; j++) {
        const angle = (j * tau) / 6 + 0.6 * i
        b.add(
          a.silk,
          bead(pt.clone().add(vec(0.011 * Math.cos(angle), 0.011 * Math.sin(angle), 0.0045)), 0.0085, 0.009, 0.0095),
          dye,
        )
      }
      b.add(a.silk, bead(pt.clone().add(vec(0, 0, 0.01)), 0.01, 0.009, 0.012), i % 11 === 0 ? 0xdf7321 : 0xffce48)
    }
  }
}

// Feet or seat at the origin. +Z faces the viewer. Scale once at the root.
export async function createSita(pose: 'standing' | 'seated' = 'standing', dress: Dress = 'court') {
  const art = await materials(dress)
  const standing = pose === 'standing'
  const root = new T.Group()
  const head = portrait(art)
  const body = robes(art, standing)
  const { root: face, animate: expression } = await head
  const lift = standing ? 0.59 : 0
  body.position.y = lift
  // Hold the base of the throat against the clavicles. The skull takes the full turn above the jaw.
  const collar = new T.Group(),
    neck = new T.Group()
  face.position.set(0, 0.127, 0.032)
  neck.add(face)
  collar.add(neck)
  body.add(collar)
  const source = face.getObjectByName('Sita · face and neck') as T.Mesh
  const skull = source.parent!
  const g = source.geometry,
    p = g.attributes.position
  const indices = new T.Uint8BufferAttribute(new Uint8Array(4 * p.count), 4)
  const weights = new T.Uint8BufferAttribute(new Uint8Array(4 * p.count), 4, true)
  for (let i = 0; i < p.count; i++) {
    const height = -p.getY(i)
    const nape = ease((p.getZ(i) - 0.064) / 0.059)
    const hold =
      ease((height - 0.075 + 0.029 * nape) / 0.051) *
      Math.max(ease((p.getZ(i) - 0.002) / 0.042), ease((height - 0.1) / 0.035))
    indices.setXY(i, 0, 1)
    weights.setXY(i, 1 - hold, hold)
  }
  g.setAttribute('skinIndex', indices)
  g.setAttribute('skinWeight', weights)
  const shaped = new T.SkinnedMesh(g, source.material)
  shaped.name = source.name
  shaped.castShadow = shaped.receiveShadow = true
  shaped.morphTargetInfluences = source.morphTargetInfluences
  face.updateMatrix()
  skull.updateMatrix()
  const bind = new T.Matrix4().multiplyMatrices(face.matrix, skull.matrix)
  // The local rig is independent of the scene transform. This keeps bounds correct before the first frame.
  const swivel = new T.Bone()
  shaped.bindMode = T.DetachedBindMode
  shaped.bind(new T.Skeleton([swivel, new T.Bone()]), bind)
  shaped.applyMatrix4(bind)
  source.removeFromParent()
  collar.add(shaped)
  const palm = new T.Object3D()
  palm.name = 'Sita · cupped palm'
  palm.position.set(0, 0.436, 0.266)
  if (dress === 'grove') body.add(palm)
  const focus = vec()
  root.add(body)
  root.name = 'Sita'
  // Both poses breathe from the ribs. The hands and bangles keep the same contact.
  const drapery: T.Mesh[] = []
  for (const mesh of body.children) {
    if (!(mesh instanceof T.Mesh)) continue
    const geometry = mesh.geometry as T.BufferGeometry
    const p = geometry.attributes.position
    const breath = new T.BufferAttribute(new Float32Array(p.count * 3), 3)
    const wind = new T.BufferAttribute(new Float32Array(p.count * 3), 3)
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i),
        z = p.getZ(i)
      const w = standing ? ease((0.324 - y) / 0.584) * ease((-0.075 - z) / 0.098) : 0
      const plait = mesh.material === art.hair ? ease((0.755 - y) / 0.485) : 0
      const chest = ease((y - 0.48) / 0.27)
      const shift = 0.5 * ease((y - 0.32) / 0.089) + 0.5 * chest
      wind.setXYZ(i, 0.013 * w + 0.006 * plait, 0.0035 * w + 0.002 * plait, -0.021 * w + 0.004 * plait)
      breath.setXYZ(i, 0.0026 * shift, 0.0031 * chest, 0.0021 * chest + 0.0031 * chest * ease((z - 0.07) / 0.07))
    }
    geometry.morphTargetsRelative = true
    geometry.morphAttributes.position = [wind, breath]
    mesh.updateMorphTargets()
    drapery.push(mesh)
  }
  const animate = (t: number, bow = 0, lookAt?: T.Vector3, talk = 0) => {
    if (dress === 'oath') bow = 0.44 + 0.5 * bow
    const breeze = 0.47 + 0.28 * Math.sin(t * 1.76) + 0.19 * Math.sin(t * 2.83)
    const breath = Math.sin(t * 1.73 + 0.145 * Math.sin(t * 1.91))
    for (const cloth of drapery) {
      cloth.morphTargetInfluences![0] = breeze
      cloth.morphTargetInfluences![1] = breath
    }
    collar.position.set(0.0026 * breath, 0.789 + 0.0031 * breath, 0.014 + 0.0021 * breath)
    let turn = 0.024 * Math.sin(t * 0.946) + 0.014 * Math.sin(t * 1.747 - 0.35)
    if (dress === 'grove') {
      // The ring follows the same breath as the finger pads beneath it.
      palm.position.x = 0.0013 * breath
      if (lookAt) {
        root.worldToLocal(focus.copy(lookAt))
        turn += 0.707 * T.MathUtils.clamp(Math.atan2(focus.x, Math.max(0, focus.z)), -0.94, 0.94)
      }
    }
    neck.rotation.set(
      -0.022 + bow * 0.239 + 0.011 * Math.sin(t * 2.31) + 0.009 * talk * Math.sin(t * 5.3),
      turn,
      0.006 + 0.005 * Math.sin(t * 1.078),
    )
    swivel.matrixWorld.makeRotationFromQuaternion(neck.quaternion)
    expression(t, bow, lookAt, talk)
  }
  animate(0)
  return { root, animate, palm }
}

export async function underTree(route: Route, art: Land) {
  const { scene, end } = route
  const s = end + 3.27,
    rng = random(123)
  const { root: figure, animate } = await createSita('seated', 'grove')
  figure.rotation.y = -0.218
  figure.scale.setScalar(1.19)
  figure.position.copy(route.point(0, s, 0.231))
  scene.add(figure)
  const seat = normalized(art.rocks[6])
  seat.position.copy(route.point(0, s, -0.126))
  seat.scale.set(2.11, 0.418, 1.96)
  seat.receiveShadow = seat.castShadow = true
  scene.add(seat)
  const bark = tree(art, 44).trunk
  bark.position.copy(route.point(-0.19, s + 1.11))
  bark.rotation.y = 0.31
  bark.scale.setScalar(1.49)
  scene.add(bark)
  const blossoms = []
  for (let i = 0; i < 47; i++) {
    const a = rng() * tau,
      r = 0.57 + rng() * 0.97
    const x = Math.sin(a) * r,
      z = s + Math.cos(a) * r
    const p = route.point(x, z, 0.033 + 0.19 * ease((1 - r) * 4))
    blossoms.push(transform(p, rng() * tau, 0.079 + rng() * 0.087))
  }
  petals(route, art, blossoms, true)
  const light = new T.PointLight(0xffad67, 3.1, 4.75)
  light.position.copy(route.point(-1.17, s - 1.3, 1.91))
  const fill = new T.PointLight(0x9fd8ff, 1.72, 3.17)
  fill.position.copy(route.point(1.2, s + 0.28, 1.53))
  scene.add(light, fill)
  route.animations.push((t) => {
    const close = ease((end + route.camera.position.z - 3.7) / 4.7)
    animate(t, 0.23 + close * 0.71)
  })
  return figure.position.clone().add(vec(0, 0.656, 0))
}
