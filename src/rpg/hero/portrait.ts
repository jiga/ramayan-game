import * as T from 'three'
import rest from './portrait.bin?url'
import locks from './locks.glb?url'
import visibility from './visibility.bin?url'
import type { Portrait } from '../../rama/head/face'

// Coordinates follow the resting skin. Even when Rama blinks the pigment stays on the moving eyelid.
function skin(atlas: T.Texture) {
  atlas.colorSpace = T.SRGBColorSpace
  atlas.anisotropy = 8
  const material = new T.MeshStandardMaterial({ name: 'Rama face', roughness: 0.52 })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.complexion = { value: atlas }
    const layer = 'varying float ambientAccess; varying vec3 facePosition;\n'
    shader.vertexShader =
      layer +
      'attribute float cavity;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        facePosition = position;
        ambientAccess = cavity;
      `,
      )
    shader.fragmentShader =
      layer +
      'uniform sampler2D complexion;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        #include <map_fragment>
        vec3 point = facePosition;
        float x = abs(point.x);
        float y = point.y;
        float z = point.z;
        // Align the two pupils, nose and mouth to the frontal reference. The cheek rolls out to the temple.
        vec2 uv = vec2(417. - 2660. * point.x, 473. + 2690. * y) / vec2(1536., 1024.);
        vec3 ink = texture2D(complexion, uv).rgb;
        vec3 meanSkin = texture2D(complexion, uv, 2.7).rgb;
        vec3 freckles = clamp((ink+.023)/(meanSkin+.023),.63,1.55);
        float front = (1. - smoothstep(.047,.069,x)) * (1. - smoothstep(.013,.053,z));
        front *= smoothstep(-.113,-.088,y) * (1. - smoothstep(.05,.073,y));
        float mouth = (1. - smoothstep(.021,.028,x)) * (1. - smoothstep(.008,.013,abs(y+.065)));
        float brow = (1. - smoothstep(.005,.011,abs(y-.013))) * smoothstep(.005,.017,x);
        float span = (x-.033)/.013;
        float rim = sqrt(max(0.,1.-span*span));
        float line = y-.00024-.00119*span;
        float orbital = 1. - smoothstep(.80,1.58,abs(span));
        float lid = (1. - smoothstep(.003,.010,abs(line))) * orbital;
        float lower = (1.-smoothstep(.0001,.0021,abs(line+.0032*rim+.0006))) * orbital;
        float upper = (1.-smoothstep(.0004,.0018,abs(line-.0048*rim-.0025))) * orbital;
        float paint = (1. - smoothstep(.015,.019,x)) * smoothstep(.002,.013,y);
        float nose = (1. - smoothstep(.013,.019,x)) * (1. - smoothstep(.002,.007,abs(y+.042)));
        // Remove broad lighting from the source and retain variation in skin pigment.
        vec3 base = vec3(.086,.168,.324);
        vec3 tone = base * clamp(ink / vec3(.193,.266,.464), .65, 1.38);
        float cheek = 1. - smoothstep(.005,.037,length(vec2(x-.044,y+.027)));
        tone *= mix(vec3(1.),freckles, .71*(1.-max(paint,max(brow,lid))));
        tone += vec3(.031,.009,.003) * cheek;
        float beardZone=(1.-smoothstep(.008,.031,y+.071-.28*x))*smoothstep(.0,.021,x);
        tone *= vec3(1.)-vec3(.112,.106,.064)*beardZone*(1.-mouth);
        float eyeBag=exp(-pow(abs(y+.011-.1*(x-.032))/.0043,2.))*orbital;
        tone *= vec3(1.) - vec3(.093,.135,.120)*eyeBag;
        vec3 tint = vec3(.54,.62,.75) * ink;
        tone = mix(tone, tint, max(.88*brow,.50*nose));
        tone = mix(tone, vec3(.093,.072,.074), .57*lid);
        tone = mix(tone,vec3(.19,.084,.081),lower*.48);
        tone *= 1.-upper*.48;
        tone = mix(tone, ink*vec3(.72,.65,.61), mouth*smoothstep(-.078,.028,ink.r-ink.b));
        tone = mix(tone, ink*vec3(.90,.86,.82), paint);
        vec3 collar = diffuseColor.rgb;
        vec3 headTone = mix(base, tone, front);
        diffuseColor.rgb = mix(collar,headTone,smoothstep(-.126,-.09,y+.023*(1.-smoothstep(.003,.046,z))));
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        vec3 contour=normal;
        #include <normal_fragment_maps>
        normal=normalize(mix(normal,contour,.60*smoothstep(-.12,-.06,y)));
        {
          vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
          vec3 ax=cross(dy,normal),ay=cross(normal,dx);
          float det=dot(dx,ax);
          float relief=dot(freckles,vec3(.48,.38,.14));
          vec3 slope=(dFdx(relief)*ax+dFdy(relief)*ay)*sign(det)/max(1.e-13,abs(det));
          float poreMask=front*(1.-max(max(brow,lid),paint))*(1.-smoothstep(.0009,.0027,length(dx)+length(dy)));
          normal=normalize(normal-poreMask*clamp(.00022*slope,vec3(-.16),vec3(.16)));
        }
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        float skinFinish=.502+.064*brow-.098*mouth-.093*nose+.089*paint-.214*lower+.03*beardZone;
        roughnessFactor=mix(roughnessFactor,skinFinish,front*.87);
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        float lightAccess = clamp(ambientAccess,0.,1.);
        outgoingLight *= mix(.17,1.,mix(sqrt(lightAccess),lightAccess,.47));
        #include <opaque_fragment>
      `,
        )
  }
  return material
}

export const portrait: Portrait = { rest, locks, visibility, skin }
