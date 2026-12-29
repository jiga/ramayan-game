import { fitBrows } from '../hero/profile'
import * as T from 'three'
import { portrait } from '../hero/portrait'
import type { Portrait } from '../../rama/head/face'
import type { Role } from './guideDress'
import complexion from './complexions.webp?url'

export type Person = Exclude<Role, 'kishkindha'>

// Atlas landmarks in pixels. Each set starts at the eyes, then gives the nose and lips.
export const faces = {
  hermitage: { origin: [322, 266, 395, 464], span: 85, tone: 0x9f6041, jaw: 0.934, nose: 1.08, cheek: 0.0055 },
  ayodhya: { origin: [947, 269, 381, 447], span: 84, tone: 0x74432f, jaw: 1.066, nose: 1.03, cheek: -0.0028 },
  dandaka: { origin: [327, 902, 1026, 1086], span: 85, tone: 0xbb7950, jaw: 0.961, nose: 0.938, cheek: 0.0007 },
  lanka: { origin: [956, 893, 1015, 1079], span: 86, tone: 0x664035, jaw: 1.121, nose: 1.23, cheek: -0.0035 },
}
const { smoothstep: smooth } = T.MathUtils
const bell = (x: number, c: number, r: number) => Math.exp(-(((x - c) / r) ** 2))

// Pigment comes from the atlas. Leave the eyelid aperture, lashes and corneas to their own surfaces.
const pigmentation = `
  vec3 p=landmark;
  float x=abs(p.x);
  float y=p.y;
  float front=(1.-smoothstep(.047,.068,x))*(1.-smoothstep(.016,.048,p.z));
  front*=smoothstep(-.109,-.087,y)*(1.-smoothstep(.049,.074,y));
  float mouth=(1.-smoothstep(.016,.034,x))*(1.-smoothstep(.007,.018,abs(y+.065)));
  float nose=(1.-smoothstep(.012,.026,x))*(1.-smoothstep(.006,.018,abs(y+.041)));
  float row=atlasLandmarks.y-y*2630.;
  row+=smoothstep(0.,.042,-y)*(atlasLandmarks.z-atlasLandmarks.y-.042*2630.);
  row+=smoothstep(.042,.065,-y)*(atlasLandmarks.w-atlasLandmarks.z-.023*2630.);
  vec2 uv=vec2(atlasLandmarks.x-p.x*pixelScale*(1.+.105*mouth+.063*nose),1254.-row)/1254.;
  vec3 pigmentSample=texture2D(guideMap,uv).rgb;
  float span=(x-.03226)/.01325;
  float diagonal=y-.00032-.00119*span;
  float lid=(1.-smoothstep(.85,1.53,abs(span)))*(1.-smoothstep(.0038,.009,abs(diagonal)));
  float rim=sqrt(max(0.,1.-span*span));
  float lash=1.-smoothstep(.00035,.0015,abs(diagonal-.0048*rim-.0011));
  float lip=abs(y+.065+.0018*smoothstep(.011,.028,x));
  float crease=(1.-smoothstep(.00013,.00118,lip))*(1.-smoothstep(.017,.026,x));
  // Remove broad light from the reference without losing stubble, freckles or the eyelid fold.
  vec3 localColour=texture2D(guideMap,uv,2.55).rgb;
  vec3 variation=clamp((pigmentSample+.022)/(localColour+.022),.42,1.67);
  float wrinkle=log(max(.035,dot(variation,vec3(.30,.58,.12))));
  vec3 tone=skinTone*clamp(localColour/atlasBase,vec3(.32),vec3(1.62));
  float skinPlane=(1.-lid)*(1.-mouth);
  tone*=mix(vec3(1.),variation,.82+.48*skinPlane);
  float orbit=length(vec2((x-.032)/.022,(y+.003)/.012));
  float underEye=exp(-pow(abs(orbit-1.04)/.34,2.))*(1.-smoothstep(-.011,-.004,y));
  float cheekFlush=exp(-dot((vec2(x,y)-vec2(.046,-.029))/vec2(.018,.021),
                             (vec2(x,y)-vec2(.046,-.029))/vec2(.018,.021)));
  tone*=vec3(1.)+vec3(.086,-.027,-.056)*cheekFlush-vec3(.092,.145,.149)*underEye;
  float brow=(1.-smoothstep(.004,.011,abs(y-.015)))*smoothstep(.004,.017,x);
  tone=mix(tone,.69*pigmentSample,brow*.7);
  tone=mix(tone,skinTone*vec3(.67,.48,.46),lid);
  float tear=(1.-smoothstep(.00023,.00088,abs(diagonal+.00317*rim)))*(1.-smoothstep(.75,1.03,abs(span)));
  tone=mix(tone,skinTone*vec3(.97,.48,.41),.68*tear);
  float shadowRim=abs(diagonal-.0048*rim);
  float lower=abs(diagonal+.0032*rim);
  float foldMask=1.-smoothstep(.83,1.23,abs(span));
  tone*=1.-.48*lash*lid;
  tone=mix(tone,skinTone*vec3(.69,.402,.337),.54*foldMask*(1.-smoothstep(.0002,.0015,lower)));
  tone*=1.-foldMask*.26*(1.-smoothstep(.0003,.0012,shadowRim));
  float corner=length(vec2((x-.021)/.0038,(y+.0016)/.0021));
  tone=mix(tone,skinTone*vec3(.84,.36,.37),.69*(1.-smoothstep(.52,1.,corner)));
  tone=mix(tone,pigmentSample*.79,mouth*.81);
  tone*=1.-.48*crease;
  // A soft lid must not inherit the dark outline of the eye in the atlas.
  float bag=(1.-smoothstep(.008,.019,abs(y+.010)))*(1.-smoothstep(.010,.023,abs(x-.033)));
  float socketLight=bag*(1.-smoothstep(-.009,-.005,y))*(sage?.32:.47);
  tone=mix(tone,skinTone*vec3(.79,.672,.594)*variation,socketLight);
  // The sage wears three horizontal ash strokes. The younger men wear a vertical tilak.
  float grit=.00019*sin(1981.*p.x+554.*y)+.00026*sin(651.*p.x-302.*y)+.00037*sin(174.*p.x);
  float high=(1.-smoothstep(.024,.033,x))*smoothstep(.008,.022,y);
  float daub=y-.034+.00045*sin(p.x*156.)-2.1*p.x*p.x;
  float stripe=min(abs(daub),abs(abs(daub)-.006));
  float fork=abs(x-.008*sqrt(smoothstep(.012,.037,y)));
  float chalk=sage?1.-smoothstep(.001,.0022,stripe+grit):1.-smoothstep(.0011,.0023,fork+grit);
  float dotMark=sage?length(vec2(x,y-.034)):max(x*.99,abs(y-.032)*.142);
  float red=1.-smoothstep(sage?.003:.0011,sage?.00455:.0025,dotMark+grit*.45);
  tone=mix(tone,vec3(.865,.777,.63),chalk*high*(sage?.72:.87));
  tone=mix(tone,vec3(.482,.018,.008),red*high);
  diffuseColor.rgb=mix(diffuseColor.rgb,tone,front);
  // Add fine relief along the skin creases. Do not emboss eyes or pigment marks.
  vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
  vec3 ax=cross(sy,normal),ay=cross(normal,sx);
  float det=dot(sx,ax);
  vec3 ridge=(ax*dFdx(wrinkle)+ay*dFdy(wrinkle))*sign(det)/max(1.e-12,abs(det));
  float detail=visible*front*(1.-max(lid,max(brow,mouth)));
  normal=normalize(normal-clamp(ridge*(sage?.00036:.00019),vec3(-.23),vec3(.23))*detail);
  float localSheen=.539+.062*brow-.111*nose-.104*mouth-.039*cheekFlush+.04*underEye;
  roughnessFactor=mix(roughnessFactor,clamp(localSheen-.076*wrinkle,.30,.69),front*.87);
  roughnessFactor=mix(roughnessFactor,.224,tear*front);
`

export function features(role: Person): Portrait {
  const { origin, span } = faces[role]
  return {
    ...portrait,
    complexion,
    skin(atlas) {
      atlas.colorSpace = T.SRGBColorSpace
      atlas.anisotropy = 8
      const mat = new T.MeshStandardMaterial({ name: 'Rama face', roughness: 0.58 })
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.guideMap = { value: atlas }
        shader.uniforms.atlasLandmarks = { value: new T.Vector4(...origin) }
        shader.uniforms.pixelScale = { value: span / 0.03226 }
        shader.uniforms.sage = { value: role === 'hermitage' }
        shader.uniforms.atlasBase = {
          value: new T.Color({ hermitage: 0xb87c59, ayodhya: 0xcf976e, dandaka: 0xd59670, lanka: 0xb27350 }[role]),
        }
        const vary = 'varying float ambientAccess; varying vec3 landmark;\n'
        shader.vertexShader =
          vary +
          'attribute float cavity; attribute vec3 neutral;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\n landmark=neutral;ambientAccess=cavity;',
          )
        shader.fragmentShader =
          vary +
          `
        uniform vec4 atlasLandmarks;
        uniform sampler2D guideMap;
        uniform float pixelScale;
        uniform bool sage;
        uniform vec3 atlasBase;
      ` +
          shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
        outgoingLight*=mix(.265,1.,sqrt(clamp(ambientAccess,0.,1.)));
        #include <opaque_fragment>
      `,
          )
      }
      return mat
    },
  }
}

// The two transverse folds cross the palm. The third curves around the base of the thumb.
const palmLines = `
  vec2 palmPoint=1000.*vec2(skinCoord.y+.026,.133-skinCoord.z);
  float u=palmPoint.x,v=palmPoint.y;
  float facing=(1.-smoothstep(.028,.041,skinCoord.x))*smoothstep(-.012,.002,skinCoord.x);
  float palmZone=(1.-smoothstep(31.,44.,abs(u)))*smoothstep(5.,22.,v)*(1.-smoothstep(82.,103.,v));
  vec3 foldsAtPalm=vec3(
    v-68.-.13*u-.0055*u*u+.68*sin(.37*u+.12*v),
    v-52.-.39*u-.0027*u*u+.45*sin(.42*u),
    u-1.7-.017*(v-34.)*(v-34.)+.61*cos(v*.32)
  );
  vec3 spanAtPalm=vec3(1.-smoothstep(6.,23.,u),smoothstep(-33.,-11.,u),1.-smoothstep(59.,73.,v));
  float footprint=1100.*area;
  vec3 depthOfFold=exp(-foldsAtPalm*foldsAtPalm/(.77+footprint*footprint));
  float tension=dot(depthOfFold*spanAtPalm,vec3(.19,.18,.21));
  float heel=exp(-.0017*((v-40.)*(v-40.)+(u-24.)*(u-24.)));
  float pads=exp(-.014*(v-87.)*(v-87.))*(.69+.31*cos(.31*u-2.95));
  vec3 warm=vec3(1.27,1.235,1.25)+vec3(.092,-.015,-.021)*(heel+pads);
  diffuseColor.rgb*=mix(vec3(1.),warm*(1.-tension),palmZone*facing);
  roughnessFactor+=.045*palmZone*facing;
`

export function complexionOf(material: T.MeshStandardMaterial, role: Role) {
  const face = material.name === 'Rama face' && role !== 'kishkindha'
  const tone = new T.Color(role === 'kishkindha' ? 0xac5d32 : faces[role].tone)
  const current = material.onBeforeCompile.bind(material)
  const key = material.customProgramCacheKey()
  material.customProgramCacheKey = () => key + '-companion-' + material.name
  material.onBeforeCompile = (shader, renderer) => {
    current(shader, renderer)
    shader.uniforms.skinTone = { value: tone }
    shader.fragmentShader =
      'uniform vec3 skinTone;\n' +
      shader.fragmentShader.replace(
        '#include <lights_physical_fragment>',
        `
        float value=dot(diffuseColor.rgb,vec3(.24,.56,.20));
        diffuseColor.rgb=skinTone*clamp(value/.194,.085,1.38);
        ${face ? pigmentation : ''}
        ${material.name === 'Rama hands' ? palmLines : ''}
        #include <lights_physical_fragment>
      `,
      )
  }
}

// Express the same lift on a brow hair and its root, in local metres.
function liftAt(x: number, y: number, z: number) {
  const height = smooth(y, 0.005, 0.01) * (1 - smooth(y, 0.021, 0.037))
  return height * (1 - smooth(z, 0.016, 0.057)) * bell(Math.abs(x), 0.027, 0.026) * (0.00253 + 0.00057 * Math.sign(x))
}

function normalChange(g: T.BufferGeometry, offset: T.BufferAttribute) {
  const { position, normal } = g.attributes
  const posed = position.clone()
  for (let i = 0; i < posed.array.length; i++) posed.array[i] += offset.array[i]
  const surface = new T.BufferGeometry().setIndex(g.index).setAttribute('position', posed)
  surface.computeVertexNormals()
  const change = surface.getAttribute('normal') as T.BufferAttribute
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) < -0.112) change.setXYZ(i, 0, 0, 0)
    else
      change.setXYZ(
        i,
        change.getX(i) - normal.getX(i),
        change.getY(i) - normal.getY(i),
        change.getZ(i) - normal.getZ(i),
      )
  }
  surface.dispose()
  return change
}

export function likeness(scalp: T.Object3D, role: Person) {
  const face = scalp.getObjectByName('Rama · face and neck') as T.Mesh
  const { jaw, nose, cheek } = faces[role]
  const sage = role === 'hermitage'
  const king = role === 'lanka'
  const { geometry: g } = face
  const { position, normal } = g.attributes
  const neutral = position.clone()
  g.setAttribute('neutral', neutral)
  const speak = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
  const emphasis = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
  const original = normal.clone()
  for (let i = 0; i < position.count; i++) {
    const x = neutral.getX(i),
      y = neutral.getY(i),
      z = neutral.getZ(i),
      side = Math.abs(x)
    const front = 1 - smooth(z, 0.024, 0.069)
    if (!front || y < -0.115) continue
    const lower = smooth(-y, 0.018, 0.07) * (1 - smooth(-y, 0.094, 0.115)) * front
    const bridge = bell(side, 0, 0.016) * bell(y, -0.032, 0.022) * front
    const cheekbone = bell(side, 0.042, 0.021) * bell(y, -0.023, 0.014) * front
    const hollow = bell(side, 0.047, 0.017) * bell(y, -0.053, 0.019) * front
    const furrow = bell(side, 0.022 - 0.36 * (y + 0.045), 0.0045) * bell(y, -0.056, 0.02) * front
    const lip = (1 - smooth(side, 0.015, 0.032)) * bell(y, -0.065, 0.014) * front
    const chin = bell(side, 0, 0.033) * bell(y, -0.09, 0.015) * front
    const under = bell(side, 0.032, 0.017) * bell(y, -0.012, 0.0038) * front
    const rise = smooth(y, 0.005, 0.015) * (1 - smooth(y, 0.019, 0.04)) * front
    const brow = rise * bell(side, 0.014, 0.021)
    const width = 1 + (jaw - 1) * lower * smooth(side, 0.011, 0.042) + (nose - 1) * bridge
    const droop = sage ? 0.0044 : king ? 0.0015 : 0
    const dz =
      (cheek - 0.0024) * hollow -
      0.00145 * cheekbone +
      droop * (0.64 * furrow - 0.21 * under) -
      0.018 * (nose - 1) * bridge +
      (sage ? 0.0023 : -0.0013) * chin +
      0.00346 * brow
    const dy = -droop * (0.84 * bridge + 0.46 * hollow) + brow * 0.00395 + 0.00052 * lip * smooth(side, 0.009, 0.024)
    // Keep the socket and the 128 collar vertices fixed. Shape the tissues around them.
    const plane = front * smooth(-y, 0.008, 0.018) * (1 - smooth(-y, 0.092, 0.113))
    const fold = bell(side, 0.016 - 0.41 * (y + 0.041), 0.0038) * bell(y, -0.053, 0.016)
    const malar = bell(side, 0.039, 0.019) * bell(y, -0.032, 0.012)
    const nostril = bell(side, 0.0132, 0.004) * bell(y, -0.04, 0.005)
    const corner = bell(side, 0.023, 0.005) * bell(y, -0.066, 0.006)
    const chinFold = bell(side, 0.0, 0.017) * bell(y, -0.079, 0.0046)
    const age = sage ? 1 : king ? 0.63 : role === 'ayodhya' ? 0.48 : 0.2
    const tissue =
      0.00097 * chinFold +
      0.0015 * corner +
      (0.00064 + 0.0012 * age) * fold -
      0.0014 * nostril -
      (0.00096 - age * 0.00059) * malar +
      0.00078 * age * Math.sign(x) * hollow
    const asymmetry = Math.sign(x) * (0.00091 * lip * bell(side, 0.017, 0.011) - 0.00073 * cheekbone)
    position.setXYZ(
      i,
      x * width + 0.00086 * plane * (chin - bridge),
      y + dy + plane * asymmetry,
      z + dz + tissue * plane,
    )
    // The lower jaw pivots behind the cheek. The upper lip stays close to the teeth.
    const jawMotion =
      smooth(-y, 0.063, 0.073) * (1 - smooth(-y, 0.092, 0.114)) * (1 - smooth(side, 0.021, 0.06)) * front
    speak.setXYZ(
      i,
      -0.00142 * Math.sign(x) * corner * plane,
      -0.00555 * jawMotion + 0.00085 * lip,
      0.00177 * jawMotion - 0.00064 * lip,
    )
    const lift = liftAt(position.getX(i), position.getY(i), position.getZ(i))
    const cheekRise = cheekbone * smooth(-y, 0.009, 0.02)
    emphasis.setXYZ(
      i,
      0.00049 * Math.sign(x) * cheekRise,
      lift + 0.00085 * cheekRise + 0.00061 * corner * plane,
      -0.18 * lift - 0.00048 * cheekRise,
    )
  }
  g.computeVertexNormals()
  for (let i = 0; i < position.count; i++) {
    if (neutral.getY(i) < -0.11) normal.setXYZ(i, original.getX(i), original.getY(i), original.getZ(i))
  }
  const brows = scalp.getObjectByName('Rama · brows and lashes') as T.Mesh<T.BufferGeometry, T.MeshLambertMaterial>
  const skinAt = fitBrows(face, brows, role)
  const fibres = brows.geometry.attributes.position
  const hairs = new T.BufferAttribute(new Float32Array(fibres.count * 3), 3)
  const sweep = brows.geometry.morphAttributes.position![0]
  for (let i = 0; i < fibres.count; i++) {
    if (Math.abs(sweep.getY(i)) > 0.0003) continue
    const at = liftAt(fibres.getX(i), fibres.getY(i), fibres.getZ(i))
    hairs.setXYZ(i, 0, at, -0.18 * at)
  }
  // The guides have no archery stance. Reuse that motion channel for the brow.
  brows.geometry.morphAttributes.position![1] = hairs
  brows.geometry.morphAttributes.normal![1] = normalChange(brows.geometry, hairs)
  g.morphAttributes.position![1] = emphasis
  g.morphAttributes.normal![1] = normalChange(g, emphasis)
  g.morphAttributes.position!.push(speak)
  g.morphAttributes.normal!.push(normalChange(g, speak))
  const blink = brows.morphTargetInfluences!
  const target = (face.morphTargetInfluences = [...blink, 0])
  const phase = role === 'hermitage' ? 0.39 : role === 'ayodhya' ? 2.14 : role === 'dandaka' ? 1.09 : 0.92
  const speakAt = (weight: number, time: number, talk: number) => {
    const rise = smooth(Math.sin(time * 2.31 + phase) + 0.27 * Math.cos(time * 3.91), -0.42, 0.92)
    const focus = (sage ? 0.095 : king ? 0.072 : 0.042) + 0.019 * Math.sin(1.39 * time + phase)
    blink[0] = target[0] = focus + (1 - focus) * target[0]
    blink[1] = target[1] = (0.19 + 0.79 * talk) * rise * (1 - 0.71 * target[0])
    target[2] = weight
  }
  return { speakAt, skinAt }
}
