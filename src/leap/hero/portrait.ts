import { imageMap } from '../../maps'
import * as T from 'three'
import { vertexNormals } from '../../bow/shape'
import tawny from './tawny.webp?url'

export async function characterPigment() {
  const map = await imageMap(tawny)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

const smooth = T.MathUtils.smoothstep
const bell = (x: number, c: number, r: number) => Math.exp(-(((x - c) / r) ** 2))

// A shared neutral coordinate fixes pigment to the surface through eyelid and jaw motion.
export function muzzle(g: T.BufferGeometry, upright?: T.Matrix4) {
  const { position: p, normal: n } = g.attributes
  const ref = new T.BufferAttribute(new Float32Array(p.count * 3), 3)
  const a = new T.Vector3(),
    inverse = upright?.clone().invert()
  const keep = n.clone()
  const change = new Float32Array(p.count)
  for (let i = 0; i < p.count; i++) {
    a.fromBufferAttribute(p, i)
    if (upright) a.applyMatrix4(upright)
    const r = Math.abs(a.x),
      h = a.y
    ref.setXYZ(i, a.x, a.y, a.z)
    const front =
      (1 - smooth(r, 0.054, 0.083)) *
      (1 - smooth(a.z, -0.109, -0.064)) *
      smooth(h, 0.041, 0.059) *
      (1 - smooth(h, 0.173, 0.199))
    // Smooth the outer helix, leaving the lobes at their original earring attachments.
    const ear =
      smooth(r, 0.072, 0.091) *
      (1 - smooth(r, 0.097, 0.124)) *
      smooth(h, 0.117, 0.158) *
      (1 - smooth(h, 0.179, 0.199)) *
      smooth(a.z, -0.089, -0.053) *
      (1 - smooth(a.z, 0.0, 0.026))
    if (!front && !ear) continue
    a.x -= Math.sign(a.x) * 0.0075 * ear * smooth(h, 0.141, 0.158)
    a.y -= 0.006 * ear * smooth(h, 0.143, 0.17)
    const chin = bell(h, 0.064, 0.026),
      cheek = bell(h, 0.127, 0.026) * bell(r, 0.048, 0.022)
    const lower = bell(h, 0.093, 0.042),
      mouth = bell(h, 0.089, 0.009) * smooth(r, 0.008, 0.037)
    const nose = bell(h, 0.125, 0.014) * (1 - smooth(r, 0.017, 0.031))
    const fold = bell(r, 0.018 + 0.54 * (0.125 - h), 0.0047) * bell(h, 0.111, 0.018)
    const soft = bell(r, 0.031, 0.022) * bell(h, 0.157, 0.011)
    const lifted = bell(r, 0.019, 0.019) * bell(h, 0.174, 0.009)
    a.x *= 1 + front * (-0.106 * lower - 0.124 * chin - 0.171 * nose + 0.057 * cheek)
    a.z +=
      front *
      (0.009 * chin +
        0.006 * lower +
        0.012 * bell(r, 0.049, 0.027) * lower -
        0.004 * cheek +
        0.002 * nose +
        0.0021 * fold)
    a.y += front * (0.0044 * chin - 0.0018 * nose + 0.00108 * mouth + 0.00047 * soft + 0.0024 * lifted)
    if (inverse) a.applyMatrix4(inverse)
    p.setXYZ(i, a.x, a.y, a.z)
    change[i] = Math.max(front, ear)
  }
  g.setAttribute('vanara', ref)
  vertexNormals(g)
  for (let i = 0; i < n.count; i++)
    if (change[i] < 1) {
      a.fromBufferAttribute(keep, i).lerp(vector.fromBufferAttribute(n, i), change[i]).normalize()
      n.setXYZ(i, a.x, a.y, a.z)
    }
}
const vector = new T.Vector3()

// The atlas supplies pigment and small creases. The live lids mask both iris regions.
const skin = `
{
  vec3 q=restVanara;
  float x=abs(q.x),y=q.y;
  float faceGate=(1.-smoothstep(-.099,-.038,q.z))*(1.-smoothstep(.061,.078,x))*
    smoothstep(.042,.065,y)*(1.-smoothstep(.198,.223,y));
  faceGate*=smoothstep(.026,.049,y);
  float bridge=smoothstep(.096,.124,y)*(1.-smoothstep(.124,.16,y));
  float under=1.-smoothstep(.084,.116,y);
  float row=383.+(.16-y)*8100.;
  row+=37.*smoothstep(.0,.036,.16-y)-48.*smoothstep(.0,.022,y-.16);
  row+=47.*smoothstep(.013,.039,x)*under;
  row-=93.*smoothstep(.071,.117,.160-y);
  row=clamp(row,19.,1230.);
  vec2 tex=vec2(633.+bridge*17.-q.x*(5760.-424.*bridge+690.*under),1254.-row)/1254.;
  vec3 samplePigment=texture2D(vanaraMap,tex).rgb;
  float eye=1.-smoothstep(.97,1.26,length(vec2((x-.0348)/.018,(y-.1595)/.0069)));
  float lips=(1.-smoothstep(.0008,.0057,abs(y-.089-.002*smoothstep(.017,.038,x))))*(1.-smoothstep(.026,.041,x));
  float nostril=(1.-smoothstep(.0015,.0068,abs(y-.121)))*(1.-smoothstep(.0015,.0083,abs(x-.011)));
  float detail=faceGate*(1.-max(max(lips,nostril),eye));
  vec3 bone=clamp(samplePigment*vec3(.982,.899,.802),vec3(.014,.007,.003),vec3(.88));
  float occlusion=smoothstep(.04,.72,vColor.r);
  bone*=.56+.44*occlusion;
  diffuseColor.rgb=mix(diffuseColor.rgb,bone,detail);
  diffuseColor.rgb*=1.-faceGate*(.36*eye+.38*nostril+.17*lips);
  float fur=smoothstep(.039,.064,x);
  // Soft mineral pigment follows the forehead beneath the diadem.
  float dust = samplePigment.r-.32;
  float edge=smoothstep(.166,.179,y)*(1.-smoothstep(.201,.216,y))*(1.-smoothstep(.012,.021,x));
  float arc=abs(x-.0107*sqrt(smoothstep(.168,.202,y)));
  float ochre=1.-smoothstep(.00128,.00264,arc+.0014*dust);
  float red=1.-smoothstep(.0015,.0038,x+.0019*dust+.002*(1.-smoothstep(.172,.192,y)));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.712,.589,.413)*(.82+.46*dust),edge*faceGate*ochre);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.506,.017,.009)*(.79+.58*dust),edge*faceGate*red);
  float relief=log(.029+dot(samplePigment,vec3(.32,.54,.14)));
  vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
  vec3 ax=cross(dy,normal),ay=cross(normal,dx);
  float det=dot(dx,ax);
  vec3 slope=(ax*dFdx(relief)+ay*dFdy(relief))*sign(det)/max(abs(det),1e-12);
  float limit=1.-smoothstep(.00043,.00141,max(length(dx),length(dy)));
  normal=normalize(normal-detail*limit*clamp(slope*.00023,vec3(-.26),vec3(.26)));
  roughnessFactor=mix(roughnessFactor,.57+.15*fur-.081*lips-.045*bridge,faceGate);
}
`

export function pigment(material: T.MeshStandardMaterial, map: T.Texture) {
  const apply = material.onBeforeCompile.bind(material)
  const key = material.customProgramCacheKey()
  material.customProgramCacheKey = () => key + '-vanara'
  material.onBeforeCompile = (shader, renderer) => {
    apply(shader, renderer)
    shader.uniforms.vanaraMap = { value: map }
    const vary = 'varying vec3 restVanara;\n'
    shader.vertexShader =
      vary +
      'attribute vec3 vanara;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nrestVanara=vanara;')
    shader.fragmentShader =
      vary +
      'uniform sampler2D vanaraMap;\n' +
      shader.fragmentShader.replace(
        '#include <lights_physical_fragment>',
        skin + '\n#include <lights_physical_fragment>',
      )
  }
  material.addEventListener('dispose', () => map.dispose())
}
