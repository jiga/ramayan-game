import { imageMap } from '../maps'
import * as T from 'three'
import fit from './fit.json'
import reliefURL from './relief.webp'

// Sun shadows use the city map. The two broad sources above the bridge use nearby blockers.
// Estimate the spread from the gap between the shadow caster and the receiving skin.
const skyShadow = `
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
float cloudShadow(int lamp,sampler2D depths,vec2 extent,float amount,float bias,float size,vec4 coord) {
  if(lamp==0)return getShadow(depths,extent,amount,bias,size,coord);
  vec3 p=coord.xyz/coord.w;
  vec3 dx=dFdx(p),dy=dFdy(p);
  float det=dx.x*dy.y-dx.y*dy.x;
  vec2 slope=vec2(dy.y*dx.z-dx.y*dy.z,dx.x*dy.z-dy.x*dx.z)*sign(det)/max(abs(det),1.e-12);
  slope=clamp(slope,vec2(-.41),vec2(.41));
  if(any(lessThan(p,vec3(0.)))||any(greaterThan(p,vec3(1.))))return 1.;
  p.z+=bias;
  float halfAngle=lamp==1?.092:.346;
  vec2 metres=vec2(lamp==1?2.36:2.5,2.92);
  vec2 scale=vec2(5.7*halfAngle)/metres;
  // A low-discrepancy disk first estimates the average distance to an occluder.
  mat2 spiral=mat2(-.73737,.67549,-.67549,-.73737);
  vec2 dir=vec2(.817,.577);
  float occ=0.,distanceSum=0.;
  for(int i=0;i<12;i++){
    vec2 q=dir*sqrt(float(i)/12.)*.032*scale;
    float z=unpackRGBAToDepth(texture2D(depths,p.xy+q));
    float gap=p.z+dot(q,slope)-z;
    float w=smoothstep(0.,.0015,gap);
    distanceSum+=clamp(gap,.0,.106)*w;
    occ+=w;
    dir=spiral*dir;
  }
  if(occ<.01)return 1.;
  vec2 width=max(1.65/extent,scale*distanceSum/max(occ,1.));
  float transmission=0.;
  float angle=6.28318*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
  dir=vec2(cos(angle),sin(angle));
  for(int i=0;i<28;i++){
    vec2 q=dir*sqrt((float(i)+.5)/28.)*width;
    float z=unpackRGBAToDepth(texture2D(depths,p.xy+q));
    transmission+=smoothstep(-.00011,.00011+.053*length(q),z-p.z-dot(q,slope)+.12*length(q));
    dir=spiral*dir;
  }
  return mix(1.,transmission/28.,amount);
}
#endif
`
const skinSources = T.ShaderChunk.lights_fragment_begin.replace(
  'getShadow( directionalShadowMap[ i ],',
  'cloudShadow( UNROLLED_LOOP_INDEX, directionalShadowMap[ i ],',
)

// Share one response across the face, hands and torso. The rest-space
// coordinates keep detail on the skin when a joint bends.
const direct = `
  uniform highp sampler3D grainVolume;
  uniform sampler2D reliefMap;
  varying vec3 skinCoord;
  varying float bend;
  vec3 dermis;
  float curvature,scatter;
  void lightSkin(const in IncidentLight source, const in vec3 P, const in vec3 N,
      const in vec3 V, const in vec3 coat, const in PhysicalMaterial skin,
      inout ReflectedLight light) {
    vec3 L=source.direction;
    float nl=dot(dermis,L);
    // Broaden the light transition more at thin silhouettes. Shorter
    // wavelengths travel a shorter distance in this approximation.
    vec3 width=vec3(.157,.098,.056)+vec3(.225,.136,.078)*curvature;
    vec3 wrap=.5*(nl+sqrt(nl*nl+width*width));
    light.directDiffuse+=BRDF_Lambert(skin.diffuseColor)*source.color*wrap/(1.+width*.32);
    float rim=pow(max(0.,dot(V,-L)),3.)*pow(1.-clamp(dot(dermis,V),0.,1.),2.);
    // Grazing light passes through the thin edge of a cheek, ear or forearm.
    float edge=pow(1.-clamp(dot(dermis,V),0.,1.),4.);
    float through=.33+.67*smoothstep(-.39,.05,nl);
    light.directDiffuse+=source.color*rim*through*scatter*mix(vec3(.195,.069,.019),vec3(1.374,.692,.195),edge)*(.42+.58*curvature);
    // A weak, sharp surface reflection lies over a broader highlight.
    PhysicalMaterial oil=skin;
    oil.roughness=max(.236,.673*skin.roughness);
    float sebum=1.-smoothstep(.35,.64,skin.roughness);
    vec3 lobe=mix(BRDF_GGX(L,V,N,skin),BRDF_GGX(L,V,N,oil),.074+.19*sebum);
    light.directSpecular+=source.color*max(dot(N,L),0.)*lobe;
  }
  #undef RE_Direct
  #define RE_Direct lightSkin
`

const surface = (visibility: string) => `
  // Project one microscopic height field in the rest frame. Mip levels follow the footprint of each pixel.
  vec3 fx=dFdx(skinCoord), fy=dFdy(skinCoord);
  vec3 weights=abs(cross(fx,fy));
  weights*=weights;
  weights/=max(dot(weights,vec3(1.)),1.e-20);
  vec3 local=skinCoord/.046;
  vec3 samples=vec3(texture2D(reliefMap,local.yz).r,texture2D(reliefMap,local.zx).r,texture2D(reliefMap,local.xy).r);
  float pore=dot(weights,samples)-.545;
  float temperature=textureLod(grainVolume,skinCoord*1.23,0.).r-.5;
  float grain=textureLod(grainVolume,skinCoord*4.04,0.).r-.5;
  float blood=textureLod(grainVolume,skinCoord*2.59+vec3(.42,.71,.19),0.).r-.5;
  float follicles=textureLod(grainVolume,skinCoord*9.85,0.).r-.5;
  float area=max(length(fwidth(vViewPosition)),.00005);
  float visible=1.-smoothstep(.0007,.0021,area);
  // Share coordinates, dye and surface finish across the two sides of the neck seam.
  #ifdef USE_MAP
    float neckBlend=smoothstep(-.305,-.205,skinCoord.y)*(1.-smoothstep(-.129,-.086,skinCoord.y));
    neckBlend*=1.-smoothstep(.11,.17,length(skinCoord.xz-vec2(-.059,.10)));
    vec2 uvRest=vec2(skinCoord.x-skinCoord.z*.75,skinCoord.y-.32*skinCoord.z)*1.68;
    vec3 hueSample=texture2D(map,uvRest).rgb*vColor.rgb;
    diffuseColor.rgb=mix(diffuseColor.rgb,hueSample,neckBlend);
    float neckLevel=smoothstep(-.243,-.158,skinCoord.y)*(1.-smoothstep(-.119,-.046,skinCoord.y));
    neckLevel*=1.-smoothstep(.089,.136,length(skinCoord.xz-vec2(-.056,.101)));
    diffuseColor.rgb*=mix(vec3(1.),vec3(.643,.563,.416),neckLevel);
    roughnessFactor=mix(roughnessFactor,.578,neckBlend);
    normal=normalize(mix(normal,nonPerturbedNormal,neckBlend));
  #endif
  float pigment=smoothstep(.006,.092,diffuseColor.b-diffuseColor.r);
  vec3 undertone=vec3(.912,.926,.948)+vec3(.168,.094,.067)*temperature + vec3(.107,.065,.046)*grain;
  vec3 warmth=vec3(1.)+vec3(.193,.03,-.036)*blood+vec3(.09,.124,.142)*temperature;
  diffuseColor.rgb*=mix(warmth,undertone+vec3(.174,.034,-.035)*blood,pigment);
  float textureContrast=.57*pore+.104*follicles;
  diffuseColor.rgb*=1.+textureContrast*visible;
  roughnessFactor=clamp(roughnessFactor+.098*grain-.078*blood-.68*pore*visible,.264,.79);
  // Convert height in metres into a slope along the actual surface.
  vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition);
  vec3 across=cross(py,normal),spanning=cross(normal,px);
  float jacobian=dot(px,across);
  vec3 slope=(dFdx(pore)*across+dFdy(pore)*spanning)*sign(jacobian)/max(abs(jacobian),1.e-13);
  dermis=normalize(mix(nonPerturbedNormal,normal,.47));
  normal=normalize(normal-slope*(visible*.000815));
  curvature=abs(bend);
  scatter=smoothstep(-.072,.015,bend)*${visibility};
`

// Measure signed curvature on the skin once. Screen derivatives change abruptly from triangle to triangle.
export function skinBend(g: T.BufferGeometry) {
  const { position, normal } = g.attributes
  const indices = g.getIndex()
  if (!indices) throw new Error('Skin geometry requires shared, indexed vertices.')
  const sum = new Float32Array(position.count),
    weight = new Float32Array(position.count)
  const edge = new T.Vector3(),
    turn = new T.Vector3(),
    point = new T.Vector3()
  for (let k = 0; k < indices.count; k += 3) {
    for (let j = 0; j < 3; j++) {
      const a = indices.getX(k + j),
        b = indices.getX(k + ((j + 1) % 3))
      edge.fromBufferAttribute(position, b).sub(point.fromBufferAttribute(position, a))
      turn.fromBufferAttribute(normal, b).sub(point.fromBufferAttribute(normal, a))
      // Weight the change in surface direction by the squared length of the edge.
      const curve = turn.dot(edge)
      const area = edge.lengthSq()
      sum[a] += curve
      sum[b] += curve
      weight[a] += area
      weight[b] += area
    }
  }
  // Compare a 3.3 mm scattering distance with the local radius of curvature.
  for (let i = 0; i < sum.length; i++) sum[i] = T.MathUtils.clamp((0.0033 * sum[i]) / Math.max(weight[i], 1e-12), -1, 1)
  g.setAttribute('skinBend', new T.BufferAttribute(sum, 1))
}

export async function skinLighting(root: T.Group, detail: T.Texture | null, volume: T.Data3DTexture, eyes?: T.Vector3) {
  const relief = await imageMap(reliefURL)
  relief.wrapS = relief.wrapT = T.MirroredRepeatWrapping
  relief.anisotropy = 4
  const materials = new Set<T.MeshStandardMaterial>()
  root.traverse((node) => {
    if (node instanceof T.Mesh && node.material instanceof T.MeshStandardMaterial && node.material.map === detail) {
      skinBend(node.geometry)
      materials.add(node.material)
    }
  })
  // Fade from the ear and cheek into the same thick tissue on both sides of the collar.
  const muscle = 'smoothstep(.27,.93,vColor.r)*(.16+.38*smoothstep(.05,.26,curvature))'
  const cheek = 'smoothstep(.12,.87,ambientAccess)'
  for (const m of materials) {
    const face = m.name === 'Rama face'
    let visibility = '1.'
    if (face) visibility = eyes && detail ? `mix(${cheek},${muscle},neckBlend)` : cheek
    else if (m.name === 'Rama hands') visibility = 'smoothstep(.24,.91,exposure)'
    else if (eyes && m.name === 'RamaSkin') visibility = muscle
    const neutral = new T.Matrix4()
    // Use the same rest coordinates for pores and shadow above and below the collar.
    if (face)
      neutral
        .makeRotationY(eyes ? 0 : fit.turn)
        .scale(new T.Vector3().setScalar(fit.scale))
        .setPosition(new T.Vector3().fromArray(fit.eye))
    else if (eyes && m.name === 'RamaSkin') neutral.setPosition(new T.Vector3().fromArray(fit.eye).sub(eyes))
    const apply = m.onBeforeCompile.bind(m),
      key = m.customProgramCacheKey()
    m.customProgramCacheKey = () => key + '-skin'
    m.onBeforeCompile = (shader, renderer) => {
      apply(shader, renderer)
      shader.uniforms.grainVolume = { value: volume }
      shader.uniforms.reliefMap = { value: relief }
      shader.uniforms.toRest = { value: neutral }
      shader.vertexShader =
        'attribute float skinBend;varying float bend; varying vec3 skinCoord;uniform mat4 toRest;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n skinCoord=(toRest*vec4(position,1.)).xyz; bend=skinBend;',
        )
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n' + skyShadow)
        .replace('#include <lights_fragment_begin>', skinSources)
        .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + direct)
        .replace(
          '#include <lights_physical_fragment>',
          surface(visibility) + '\n#include <lights_physical_fragment>\n material.specularColor=vec3(.028);',
        )
    }
  }
  return () => relief.dispose()
}
