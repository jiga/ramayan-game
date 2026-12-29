import * as T from 'three'
import { faces, type Person } from './likeness'
import { eyeCenter as restEyes } from './sculpt'
import type { Fighter } from '../contract'

// Use different skin grain, brow and fold patterns at the socket. Keep each fighter's own colours.
const source: Record<Fighter, Person> = {
  guard: 'ayodhya',
  archer: 'dandaka',
  brute: 'lanka',
  tataka: 'dandaka',
  khara: 'lanka',
  indrajit: 'ayodhya',
  ravana: 'lanka',
  vali: 'hermitage',
  sentinel: 'hermitage',
  tide: 'ayodhya',
}

// Register each fighter's surface against the eye line, nose base and closed lips of the new plate.
const warrior = {
  monkey: { origin: [326, 187, 327, 462], span: 93.5, average: 0xb67748 },
  forest: { origin: [947, 243, 372, 463], span: 102, average: 0xb77a54 },
  scar: { origin: [322, 851, 980, 1084], span: 108, average: 0x945333 },
  royal: { origin: [956, 860, 994, 1091], span: 103, average: 0x9f5c3c },
}
const faceFor: Record<Fighter, keyof typeof warrior> = {
  vali: 'monkey',
  tataka: 'forest',
  khara: 'scar',
  ravana: 'royal',
  indrajit: 'royal',
  guard: 'royal',
  archer: 'forest',
  brute: 'scar',
  tide: 'royal',
  sentinel: 'scar',
}

// Scatter the longer wavelengths farther around the terminator. Keep the lamp's original shadow.
const flesh = `
  float thinTissue;
  void shadeTissue(const in IncidentLight source, const in vec3 P, const in vec3 N,
      const in vec3 V, const in vec3 clearcoat, const in PhysicalMaterial surface,
      inout ReflectedLight reflected) {
    RE_Direct_Physical(source,P,N,V,clearcoat,surface,reflected);
    float nl = dot(N,source.direction);
    vec3 radius = vec3(.183,.094,.063) + thinTissue * vec3(.216,.118,.085);
    vec3 scatter = .5*(sqrt(nl*nl + radius*radius)-abs(nl))*(1.-.81*abs(nl));
    float back=max(.0,-dot(source.direction,V));
    float grazing=1.-clamp(dot(N,V),.0,1.);
    vec3 bleed=vec3(.079,.018,.008)*thinTissue*back*back*back*(.13+.87*grazing);
    reflected.directDiffuse+=source.color*(BRDF_Lambert(surface.diffuseColor)*scatter + bleed);
  }
  #undef RE_Direct
  #define RE_Direct shadeTissue
`

export function complexion(
  m: T.MeshStandardMaterial,
  kind: Fighter,
  atlas: T.Texture,
  pores: T.Texture,
  eyeCenter?: T.Vector3,
) {
  const plate = warrior[faceFor[kind]]
  const { origin, span } = eyeCenter ? faces[source[kind]] : plate
  m.map = atlas
  m.bumpMap = pores
  m.roughness = 0.514
  m.metalness = 0
  m.onBeforeCompile = (shader) => {
    // The complete fighter uses ground coordinates. A separate portrait uses the eyes as its origin.
    shader.uniforms.eyeCenter = { value: eyeCenter ?? restEyes }
    shader.uniforms.reference = { value: new T.Color(plate.average) }
    shader.uniforms.amount = {
      value: eyeCenter ? 0 : kind === 'vali' ? 0.88 : kind === 'tataka' ? 0.61 : kind === 'indrajit' ? 0.265 : 0.42,
    }
    shader.uniforms.features = { value: new T.Vector4().fromArray(origin) }
    shader.uniforms.pixelScale = { value: span / 0.03226 }
    shader.uniforms.fur = { value: kind === 'vali' ? 1 : 0 }
    shader.uniforms.browShape = { value: kind === 'tataka' ? 1.39 : 1 }
    shader.vertexShader =
      'uniform vec3 eyeCenter; varying vec3 landmark;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      landmark=position-eyeCenter;
    `,
      )
    shader.fragmentShader =
      `
      varying vec3 landmark;
      uniform vec4 features;
      uniform vec3 reference;
      uniform float amount;
      uniform float pixelScale,browShape,fur;
    ` +
      shader.fragmentShader
        .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + flesh)
        .replace(
          '#include <map_fragment>',
          `
        vec3 p=landmark;
        float x=abs(p.x), y=p.y;
        float gate=(1.-smoothstep(.050,.073,x))*(1.-smoothstep(.017,.051,p.z));
        gate*=smoothstep(-.105,-.082,y)*(1.-smoothstep(.035,.064,y));
        float orbit=(x-.0326)/.013;
        float line=y-.00024-.00119*orbit;
        float rim=sqrt(max(0.,1.-orbit*orbit));
        float lids=(1.-smoothstep(.004,.010,abs(line)))*(1.-smoothstep(.89,1.63,abs(orbit)));
        float lash=1.-smoothstep(.0004,.0015,abs(line-.0048*rim-.00037));
        float nose=(1.-smoothstep(.012,.021,x))*(1.-smoothstep(.004,.015,abs(y+.041)));
        float mouth=(1.-smoothstep(.019,.033,x))*(1.-smoothstep(.006,.012,abs(y+.065)));
        float brow=smoothstep(.005,.011,y)*(1.-smoothstep(.020,.030,y));
        float lift=.0026-.0048*smoothstep(.009,.051,x);
        float sampling=1.-smoothstep(.002,.013,abs(line));
        float lower=smoothstep(.009,.061,-y);
        float textureX=p.x;
        float remap=(x-.0324)*(1.-smoothstep(.014,.025,abs(x-.0324)))*sampling;
        textureX+=sign(p.x)*remap*(amount>0.?.19:.13);
        textureX*=1.-fur*lower*.123-(browShape-1.)*mouth*.197;
        float row=features.y - (y+lift*brow)*pixelScale;
        row+=smoothstep(0.,.042,-y)*(features.z-features.y-.042*pixelScale);
        row+=smoothstep(.042,.065,-y)*(features.w-features.z-.023*pixelScale);
        vec2 at=vec2(features.x-textureX*pixelScale,1254.-row)/1254.;
        vec3 pigment=texture2D(map,at).rgb;
        // Local contrast removes broad illumination from the atlas. The scene supplies its own light.
        vec3 tone=texture2D(map,at,2.9).rgb;
        vec3 grain=clamp((pigment+.008)/(tone+.008),.23,1.78);
        float shade=dot(pigment,vec3(.3,.57,.13));
        float wrinkles=log(max(.019,shade));
        float hair=(1.-smoothstep(.009,.119,shade))*brow;
        float contrast=(1.-lids)*gate*(1.-.58*nose);
        float cheeks=smoothstep(.022,.047,x)*(1.-smoothstep(.052,.073,x))*(1.-smoothstep(.004,.023,abs(y+.026)));
        float ear=smoothstep(.062,.078,x)*(1.-smoothstep(.096,.119,x))
          *smoothstep(.031,.083,p.z)*(1.-smoothstep(.115,.17,p.z))*(1.-smoothstep(.031,.069,abs(y+.018)));
        thinTissue=clamp(ear+.48*nose*gate+.18*mouth*gate,.0,1.);
        float sides=smoothstep(.041,.061,x);
        float volume=amount*gate*(1.-lids)*smoothstep(.25,.67,1.-mouth)*(.82+.15*sides);
        vec3 tint=clamp((tone+.015)/(reference+.015),vec3(.24),vec3(1.42));
        diffuseColor.rgb*=mix(vec3(1.),tint,volume);
        // Keep the hand-painted markings on the skin. The colour map contributes fur and capillaries.
        float furFace=fur*gate*(1.-.77*lids)*(1.-mouth*.92);
        vec3 tawny=min(tone*vec3(.99,.91,.84),vec3(.735,.477,.245));
        float lightAccess=smoothstep(.027,.38,max(diffuseColor.r,diffuseColor.g));
        diffuseColor.rgb=mix(diffuseColor.rgb,tawny,furFace*lightAccess*.75);
        diffuseColor.rgb*=mix(vec3(1.),grain,contrast*(.94+.24*amount));
        float corners=length(vec2((x-.020)/.004,(y+.001)/.002));
        diffuseColor.rgb*=mix(vec3(.79,.508,.392),vec3(1.),smoothstep(.42,1.,corners));
        float lashFold=1.-smoothstep(.00023,.00134,abs(line+.00317*rim));
        diffuseColor.rgb*=1.-.294*lashFold*lids*gate;
        diffuseColor.rgb*=mix(vec3(1.),vec3(1.196,.927,.864),.84*ear+gate*(.67*cheeks+.46*nose));
        float shoulderCoat=fur*smoothstep(.093,.226,x)*smoothstep(-.594,-.272,y)*(1.-smoothstep(-.216,-.133,y));
        vec2 grainUV=vec2((x-.43*y)*11.,(y-.27*p.z)*.81);
        float fibres=texture2D(bumpMap,grainUV).r-.5;
        diffuseColor.rgb*=1.+shoulderCoat*1.88*fibres;
        wrinkles+=shoulderCoat*fibres*.73;
        diffuseColor.rgb*=1.-(.83-.52*amount)*hair*gate;
        diffuseColor.rgb*=1.-.63*lash*lids*gate;
        diffuseColor.rgb*=1.-.43*mouth*gate*(1.-smoothstep(.0004,.0017,abs(y+.065)));
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        // Resolve the pores only while the projected pixel is small enough to sample them.
        vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
        float visible=1.-smoothstep(.00056,.0028,max(length(sx),length(sy)));
        vec2 skinUv=(p.xy+vec2(-.68,.37)*p.z)*14.3;
        float pore=texture2D(bumpMap,skinUv).r-.52;
        float flush=texture2D(bumpMap,skinUv*.114).r-.52;
        diffuseColor.rgb*=1.+vec3(.45,.309,.215)*flush+.67*pore*visible;
        float detail=(.00079*pore+(.00014+.00016*amount)*wrinkles*contrast)*visible+.00032*fibres*shoulderCoat;
        vec3 a=cross(sy,normal), b=cross(normal,sx);
        float det=dot(sx,a);
        vec3 relief=(a*dFdx(detail)+b*dFdy(detail))*sign(det)/max(1.e-14,abs(det));
        normal=normalize(normal-relief/(1.+2.4*length(relief)));
        roughnessFactor=clamp(roughnessFactor+.24*flush+.42*pore*visible+
          gate*(.054*brow-.109*nose-.085*mouth-.044*cheeks-.13*lashFold*lids)+shoulderCoat*.136,.31,.78);
      `,
        )
  }
}

// The older Story rig stores rest points in packed units. Sample a common skin grain on the chest and throat in metres.
export function bodySkin(m: T.MeshStandardMaterial, decode: T.Matrix4, pores: T.Texture) {
  m.metalness = 0
  m.roughness = 0.57
  m.map = pores
  m.onBeforeCompile = (shader) => {
    shader.uniforms.restFrame = { value: decode }
    shader.vertexShader =
      'varying vec3 restPoint;uniform mat4 restFrame;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n restPoint=(restFrame*vec4(position,1.)).xyz;',
      )
    shader.fragmentShader =
      'varying vec3 restPoint;\n' +
      shader.fragmentShader
        .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + flesh)
        .replace(
          '#include <map_fragment>',
          `
        thinTissue=.0;
        vec2 coord=(restPoint.xy+vec2(.68,-.37)*restPoint.z)*14.3;
        float pore=texture2D(map,coord).r-.52;
        float flush=texture2D(map,coord*.114).r-.52;
        diffuseColor.rgb*=1.+vec3(.45,.309,.215)*flush+.67*pore;
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
        float visible=1.-smoothstep(.00056,.0028,max(length(sx),length(sy)));
        vec3 a=cross(sy,normal),b=cross(normal,sx);
        float det=dot(sx,a);
        vec3 relief=.00079*(a*dFdx(pore)+b*dFdy(pore))*sign(det)/max(1.e-14,abs(det));
        normal=normalize(normal-visible*relief/(1.+2.4*length(relief)));
        roughnessFactor=clamp(roughnessFactor+.24*flush+.42*pore*visible,.31,.78);
      `,
        )
  }
}

export function cornea(m: T.MeshStandardMaterial, iris: T.Texture, gaze: T.Vector2, kind: Fighter) {
  m.map = iris
  m.metalness = 0
  m.roughness = 0.132
  m.onBeforeCompile = (shader) => {
    shader.uniforms.gaze = { value: gaze }
    // Hari can mean green or tawny. A warm centre and a green rim suit Vali's sunlit face.
    shader.uniforms.irisTint = {
      value: new T.Color(kind === 'vali' ? 0x818b51 : kind === 'ravana' ? 0xda392b : 0x000000),
    }
    // The cornea and the magic gems share a material. Only the iris carries light in an eye.
    shader.fragmentShader =
      'uniform vec2 gaze; uniform vec3 irisTint;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        bool optical = vMapUv.x < -.5;
        vec2 uvx=dFdx(vMapUv),uvy=dFdy(vMapUv);
        vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
        if (optical) {
          vec2 disc = vMapUv + vec2(2.,0.) - gaze;
          // The iris sits below the clear cornea. Its apparent position shifts with the camera.
          float signUV=sign(uvx.x*uvy.y-uvx.y*uvy.x);
          vec3 tangent=(dx*uvy.y-dy*uvx.y)*signUV;
          vec3 bitangent=(dy*uvx.x-dx*uvy.x)*signUV;
          tangent*=inversesqrt(max(dot(tangent,tangent),1.e-21));
          bitangent*=inversesqrt(max(dot(bitangent,bitangent),1.e-21));
          vec3 view=normalize(vViewPosition);
          disc-=.076*vec2(dot(view,tangent),dot(view,bitangent));
          float r = length(disc);
          float lid = (1.-.62*smoothstep(-.21,.29,disc.y)) * (1.-.69*smoothstep(.42,.95,r));
          vec3 fibres = texture2D(map, .5 + disc * 1.075).rgb;
          vec3 sclera = mix(vec3(.336,.301,.258),vec3(.29,.09,.075),smoothstep(.50,.91,r));
          float iris = 1. - smoothstep(.42,.468,r);
          float limbus=1.-smoothstep(.018,.069,abs(r-.415));
          float pupil=1.-smoothstep(.114,.166,r);
          vec3 colour=mix(fibres*vec3(1.27,1.76,2.08),vec3(.003,.002,.002),pupil);
          diffuseColor.rgb = mix(sclera, colour, iris) * lid * (1.-.65*limbus);
          float ring = smoothstep(.145,.187,r) * (1.-smoothstep(.365,.411,r));
          vec3 dye=irisTint*ring*lid;
          diffuseColor.rgb+=dye*(.37+1.6*fibres.r);
          totalEmissiveRadiance *= ring * (.009 + .22 * fibres.r) * lid;
          totalEmissiveRadiance = mix(totalEmissiveRadiance, .133*dye, smoothstep(.18,.65,length(irisTint)));
        }
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        #if NUM_DIR_LIGHTS > 0
          if (optical) {
            vec3 sun = normalize(directionalLights[0].direction+mat3(viewMatrix)*vec3(0.,.4,0.));
            float glint = max(0., dot(normal, normalize(normalize(vViewPosition)+sun)));
            outgoingLight += directionalLights[0].color * (.82*pow(glint,321.)+.053*pow(glint,57.));
          }
        #endif
        #include <opaque_fragment>
      `,
        )
  }
}
