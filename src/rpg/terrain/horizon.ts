import * as T from 'three'
import { tau, vec } from '../../bow/art'
import { patch } from '../../bow/shape'
import { texture } from '../../setu/materials'
import { rough, type Field } from './ground'
import dawn from '../../landscape/flight-sky.webp'
import clouds from '../../landscape/bow-sky.webp'
import showers from './maps/monsoon.webp'
import night from '../../landscape/moon.webp'
import type { climate } from './weather'
import ridges from './elevations.bin?url'
import cliff from '../../landscape/basalt-Diffuse.webp'

export async function horizon(
  scene: T.Scene,
  field: Field,
  sun: T.Vector3,
  clock: { value: number },
  weather: ReturnType<typeof climate>,
) {
  const { region } = field
  const dark = region === 'dandaka',
    red = region === 'lanka',
    veiled = region === 'ayodhya'
  const tropical = region === 'shore' || region === 'sarayu'
  const [sky, rock, buffer] = await Promise.all([
    texture(veiled ? showers : dark ? night : red ? clouds : dawn, true),
    texture(cliff, true),
    new T.FileLoader().setResponseType('arraybuffer').loadAsync(ridges),
  ])
  sky.wrapS = sky.wrapT = T.ClampToEdgeWrapping
  if (veiled) sky.wrapS = T.RepeatWrapping
  const haze = scene.fog?.color.clone() ?? new T.Color(0x99aaa8)
  const disc = dark
    ? new T.Vector2(0.492, 0.742)
    : red || veiled
      ? new T.Vector2(0.698, 0.586)
      : new T.Vector2(0.616, 0.336)
  const grading = new T.Color().fromArray(
    dark
      ? ([0.68, 0.83, 1.28] as const)
      : red
        ? ([1.39, 0.63, 0.5] as const)
        : veiled
          ? ([0.63, 0.69, 1.35] as const)
          : tropical
            ? ([1.23, 1.13, 1.07] as const)
            : ([1.17, 0.839, 0.516] as const),
  )
  const shader = new T.ShaderMaterial({
    uniforms: {
      density: { value: weather.noise },
      flash: weather.flash,
      storm: { value: weather.strength },
      atlas: { value: sky },
      sun: { value: sun },
      haze: { value: haze },
      disc: { value: disc },
      grade: { value: grading },
      dark: { value: +dark },
      time: clock,
    },
    side: T.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=(projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.)).xyww;
      }
    `,
    fragmentShader: `
      varying vec3 ray;
      uniform sampler2D atlas;
      uniform vec3 sun,haze,grade;
      uniform vec2 disc;
      uniform float dark,time,flash,storm;
      uniform highp sampler3D density;
      void main(){
        vec3 view=normalize(ray);
        float bearing=atan(view.x,-view.z)-atan(sun.x,-sun.z);
        float angle=atan(sin(bearing),cos(bearing));
        float separation=length(view-sun);
        vec3 star=mix(vec3(1.,.643,.282),vec3(.554,.69,.98),dark);
        vec3 c;
        if(storm<=.9){
          float elevation=asin(view.y)-asin(sun.y);
          float skyward=smoothstep(.55,.997,view.y);
          float breeze=sin(time*.0165)*.041*smoothstep(.093,.29,separation);
          vec2 size=dark>.5?vec2(.48,.95):vec2(.226,.521);
          vec2 uv=disc+vec2(angle,elevation)*size+vec2(breeze,0.);
          vec2 behind=vec2(.224+.167*sin(angle*2.+breeze*6.),.42+.353*view.y-.10*cos(angle));
          float mask=smoothstep(.006,.18,min(uv.x,1.-uv.x));
          vec3 back=texture2D(atlas,behind).rgb;
          vec3 weather=mix(back,texture2D(atlas,uv).rgb,mask);
          vec3 tint=grade*weather*(1.2+.46*weather.r);
          vec3 zenith=mix(vec3(.053,.187,.34),vec3(.005,.014,.082),dark);
          tint=mix(tint,zenith,skyward);
          c=mix(haze,tint,smoothstep(-.13,.231,view.y));
          float halo=exp(-separation*9.)*(1.06-.84*dark) + exp(-separation*2.)*.22;
          c+=star*halo;
          c+=star*12.*(1.-smoothstep(.017,.0195,separation))*(1.-dark);
          c+=weather*1.39*dark*(1.-smoothstep(.090,.116,separation));
        }
        if(storm>0.){
          vec2 sheet=view.xz/(.396+max(view.y,.0));
          vec3 flow=vec3(sheet.x*.164-time*.0033,.715+time*.00168,sheet.y*.165);
          float a=textureLod(density,flow,0.).r;
          float b=textureLod(density,flow.yzx*2.336,0.).r;
          float cloud=smoothstep(.096,.844,.76*a+.24*b);
          float gold=exp(-separation*5.62);
          float low=1.-smoothstep(.028,.447,view.y);
          if(storm>.9){
            vec2 mapped=vec2(.559+.15915*angle+.024*sin(.041*time),.483+.386*asin(view.y));
            vec3 bank=texture2D(atlas,mapped).rgb;
            float relief=smoothstep(.094,.78,bank.r+.08*a);
            vec3 steel=bank*vec3(.465,.604,.876)*(.593+.443*relief);
            steel+=vec3(.361,.137,.026)*gold*(1.-.42*cloud);
            steel*=.791+cloud*.247;
            vec3 edge=vec3(1.53,.571,.118)*gold+vec3(.28,.106,.031)*relief;
            c=mix(steel,bank+edge,low*.721);
            c=mix(haze,c,smoothstep(-.063,.173,view.y));
            c+=star*gold*(.912+.75*relief);
            c+=star*1.89*(1.-smoothstep(.021,.043,separation));
          } else {
            vec3 veil=mix(vec3(.061,.096,.16),vec3(.021,.039,.065),cloud);
            c=mix(c,veil,storm*(.26+.42*cloud));
          }
          c+=vec3(.465,.69,.944)*flash*storm*(.34+cloud*.713);
        }
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  shader.addEventListener('dispose', () => sky.dispose())
  const dome = new T.Mesh(new T.SphereGeometry(480, 58, 36), shader)
  dome.name = 'Sky'
  dome.frustumCulled = false
  dome.renderOrder = 100
  scene.add(dome)
  const mountain = new T.MeshStandardMaterial({
    map: rock,
    roughness: 1,
    vertexColors: true,
    fog: false,
    side: T.DoubleSide,
  })
  mountain.onBeforeCompile = (s) => {
    s.uniforms.haze = { value: haze }
    s.uniforms.sunGate = { value: sun }
    s.fragmentShader =
      'uniform vec3 haze,sunGate;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      float d=length(vViewPosition);
      vec3 ray=inverseTransformDirection(-vViewPosition,viewMatrix);
      float scattering=pow(max(0.,dot(sunGate,ray)),6.);
      vec3 air=haze*(.79+.324*scattering);
      float mist=1.-exp(-d*.00346);
      float height=ray.y*d+cameraPosition.y;
      float low=1.-smoothstep(10.,72.,height);
      mist+=low*.177*smoothstep(42.,207.,d);
      outgoingLight=mix(outgoingLight,air,clamp(mist,0.,.943));
      #include <opaque_fragment>
    `,
      )
  }
  // The four elevation samples retain the measured ridges and saddles. The region sets the scale and bearing.
  const [sample, angle, height] = {
    hermitage: [0, 0, 126],
    ayodhya: [2, 0, 82],
    dandaka: [1, 17, 96],
    kishkindha: [2, 14, 141],
    shore: [3, 7, 71],
    lanka: [3, -1, 127],
    sarayu: [1, -7, 61],
  }[region]
  const width = 1024,
    rings = 80
  const heights = new Uint16Array(buffer as ArrayBuffer, sample * width * (rings + 1) * 2, width * (rings + 1))
  const neutral = new T.Color(red ? 0x967461 : dark ? 0x676f89 : tropical ? 0x6f876c : 0x818473)
  const snow = new T.Color(0xdee6e9)
  const { lerp, smoothstep } = T.MathUtils
  const g = patch(width, rings, (u, t) => {
    const bearing = u * tau,
      dx = Math.sin(bearing),
      dz = -Math.cos(bearing)
    const inside = Math.min(112 / Math.abs(dx), 128 / Math.abs(dz)) - 0.54
    const extent = lerp(inside, 471, t ** 1.24)
    const column = (Math.round(u * width) + angle * 32 + width) % width
    const measured = heights[column + Math.round(t * rings) * width] / 65535
    const shoreline = region === 'shore' ? smoothstep(dz, -0.952, -0.63) : 1
    const slope = (1.12 * measured + 0.036) * (0.127 + 0.957 * t) * height + rough(dx * 17, dz * 17, t * 8) * 1.16
    const limit = field.floor(dx * inside, dz * inside - 92)
    const elevation = lerp(limit - 0.32, lerp(-4, slope, shoreline), smoothstep(t, 0, 0.214))
    return vec(dx * extent, elevation, dz * extent - 92)
  })
  const pos = g.getAttribute('position'),
    normal = g.getAttribute('normal'),
    uv = g.getAttribute('uv')
  const color = new T.BufferAttribute(new Float32Array(pos.count * 3), 3)
  const tint = new T.Color()
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i),
      x = pos.getX(i),
      z = pos.getZ(i)
    const slope = normal.getY(i)
    const variation = rough(x * 0.031, z * 0.027)
    const ice = region === 'hermitage' ? smoothstep(y + 15 * slope + 9 * variation, 79, 109) : 0
    tint.copy(neutral).multiplyScalar((1.42 + 0.21 * variation) * (1.32 + 0.63 * slope))
    tint.lerp(snow, ice)
    tint.multiplyScalar(1.26 + ice * 8)
    color.setXYZ(i, tint.r, tint.g, tint.b)
    uv.setXY(i, (x + z * 0.157) * 0.062, (y * 0.96 - z) * 0.058)
  }
  g.setAttribute('color', color)
  const slice = width / 16
  // The mountain normals span the full ring. Cull only whole sectors outside the view.
  for (let i = 0; i < width; i += slice) {
    const indices = new Uint32Array(slice * rings * 6)
    const box = new T.Box3(),
      v = new T.Vector3()
    for (let j = 0; j <= rings; j++) {
      if (j < rings)
        indices.set(g.index!.array.subarray((j * width + i) * 6, (j * width + i + slice) * 6), j * slice * 6)
      for (let k = i; k <= i + slice; k++) box.expandByPoint(v.fromBufferAttribute(pos, j * (width + 1) + k))
    }
    const wedge = new T.BufferGeometry()
    for (const key of Object.keys(g.attributes)) wedge.setAttribute(key, g.attributes[key])
    wedge.setIndex(new T.BufferAttribute(indices, 1))
    wedge.boundingSphere = box.getBoundingSphere(new T.Sphere())
    const ridge = new T.Mesh(wedge, mountain)
    ridge.name = 'Ridges'
    scene.add(ridge)
  }
}
