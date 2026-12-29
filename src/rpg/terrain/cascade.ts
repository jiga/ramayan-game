import * as T from 'three'
import { patch } from '../../bow/shape'
import { haloMap, vec, random, tau } from '../../bow/art'
import { texture } from '../../setu/materials'
import flow from '../../setu/assets/swell.webp'
import { rough, springs, type Field } from './ground'

// A stream leaves a ledge horizontally. Distance from the face follows time, and the drop follows time squared.
export async function curtain(scene: T.Scene, f: Field, basalt: T.MeshStandardMaterial, clock: { value: number }) {
  const site = springs[f.region]
  if (!site) return
  const { x, z, r, height } = site
  const group = new T.Group()
  group.position.set(x, f.water, z)
  scene.add(group)
  const duration = Math.sqrt((2 * height) / 9.81)
  const moss = f.region === 'kishkindha' ? new T.Color(0xc28e63) : new T.Color(0x88af79)
  const rng = random(249)
  const column = patch(56, 29, (u, t) => {
    const a = u * tau
    const roughness = rough(Math.sin(a) * 6.72, t * 5.13, Math.cos(a) * 5.2)
    const ribs = 0.065 * Math.sin(a * 8.1 + 1.95 * t) + 0.047 * Math.cos(a * 3 - 2.41 * t) + roughness * 0.15
    const squeeze = 1 - 0.44 * t + 0.076 * Math.sin(t * 8) + 0.037 * Math.cos(t * 33)
    const lift = t > 0.936 ? Math.pow(1 - t, 0.7) * 6.95 : 1
    const extent = r * (squeeze + ribs) * Math.min(1, lift)
    return vec(Math.sin(a) * extent, (height + 2.4) * t - 2.4 + roughness * 0.49, Math.cos(a) * extent)
  })
  const p = column.attributes.position,
    uv = column.attributes.uv
  const pigment = new T.BufferAttribute(new Float32Array(p.count * 3), 3)
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i)
    uv.setXY(i, uv.getX(i) * r * 1.68, uv.getY(i) * height * 0.29)
    const c = new T.Color(0xc9c7bb).lerp(moss, 0.54 + 0.42 * rough(p.getX(i) * 0.83, p.getZ(i) * 0.66, y * 0.36))
    c.multiplyScalar(0.8 + 0.392 * Math.sin(y * 4.17) + 0.206 * rng())
    pigment.setXYZ(i, c.r, c.g, c.b)
  }
  column.setAttribute('color', pigment)
  const lip = new T.Mesh(column, basalt)
  lip.castShadow = lip.receiveShadow = true
  group.add(lip)
  const water = await texture(flow)
  const pale = f.region === 'dandaka' ? 0x77a7cc : 0xeff6ed
  const matter = new T.ShaderMaterial({
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: {
      clock,
      fallTime: { value: duration },
      spray: { value: water },
      mist: { value: scene.fog?.color.clone() ?? new T.Color(0xbcc9cf) },
      haze: { value: scene.fog instanceof T.FogExp2 ? scene.fog.density : 0.01 },
      tone: { value: new T.Color(pale) },
    },
    vertexShader: `
      uniform float clock,fallTime;
      varying vec2 q;
      varying float depth;
      void main(){
        q=uv;
        vec3 p=position;
        float drift=uv.y*fallTime-clock;
        p.x+=uv.y*.236*sin(drift*5.715);
        p.z+=uv.y*.173*cos(drift*16.29+uv.x*3.72);
        vec4 at=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*at;
        depth=length(at.xyz);
      }`,
    fragmentShader: `
      uniform float clock,fallTime,haze;
      uniform vec3 mist,tone;
      uniform sampler2D spray;
      varying float depth;
      varying vec2 q;
      void main(){
        float travel=q.y*fallTime-clock;
        vec3 a=texture2D(spray,vec2(q.x*.318,travel*.226)).rgb;
        vec3 b=texture2D(spray,vec2(q.x*.517+.072*a.y,travel*.391)).rgb;
        float edge=1.-smoothstep(.66,1.04,abs(2.*q.x-1.)+.52*(a.y-.5));
        float breakup=smoothstep(.214,.694,.45*a.z+.55*b.z);
        float brightness=.42+.35*breakup+.48*b.x+.18*sin(q.x*34.)+.18*q.y;
        float distanceFog=1.-exp(-depth*depth*haze*haze);
        vec3 colour=mix(tone*brightness,mist,distanceFog);
        gl_FragColor=vec4(colour,edge*(.37+.55*breakup));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  matter.addEventListener('dispose', () => water.dispose())
  for (const [shift, width, offset] of [
    [0, 0.45, 0],
    [-0.325, 0.19, 0.036],
    [0.219, 0.193, 0.094],
    [0.367, 0.136, -0.062],
    [0.061, 0.226, 0.139],
  ]) {
    const sheet = patch(11, 49, (u, t) => {
      const radial = (u - 0.5) * width * (1 + t * t * 0.667)
      const x = shift + radial
      const y = height - 4.905 * (t * duration) ** 2 - 0.12
      const z = r * (0.452 + offset + 0.901 * t - 0.26 * x * x) + 0.058 * Math.sin(31 * u)
      return vec(r * x, y, z)
    })
    const segment = new T.Mesh(sheet, matter)
    segment.name = 'Falls'
    group.add(segment)
  }
  const mist = new T.BufferGeometry()
  const pos = new Float32Array(3 * 243)
  for (let i = 0; i < pos.length; i += 3) {
    pos[i] = (rng() - 0.5) * r * 0.861
    pos[i + 1] = rng()
    pos[i + 2] = 1.351 * r + (rng() - 0.5) * r * 0.25
  }
  mist.setAttribute('position', new T.BufferAttribute(pos, 3))
  const vapor = new T.PointsMaterial({
    map: haloMap(),
    size: 2.79,
    opacity: 0.281,
    color: pale,
    transparent: true,
    depthWrite: false,
  })
  vapor.onBeforeCompile = (s) => {
    s.uniforms.clock = clock
    s.vertexShader =
      'uniform float clock; varying float drift;\n' +
      s.vertexShader
        .replace(
          '#include <begin_vertex>',
          `
      #include <begin_vertex>
      drift=fract(position.y+clock*(.362+.154*sin(position.x*3.78)));
      transformed.y=drift*drift*1.66+.048;
      transformed.x+=drift*(.471+.38*cos(position.z*7.79));
      transformed.z+=drift*(.219+.76*sin(position.x*4.9));
    `,
        )
        .replace('gl_PointSize = size;', 'gl_PointSize=size*(.586+.964*drift);')
    s.fragmentShader =
      'varying float drift;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      diffuseColor.a*=1.-smoothstep(.387,1.,drift);
      #include <opaque_fragment>
    `,
      )
  }
  group.add(new T.Points(mist, vapor))
}
