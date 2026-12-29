import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'
import { vec as v, tau, random } from '../../bow/art'
import { Batch, patch, rod, turn } from '../../bow/shape'
import { towerKit } from '../../bow/citadel'
import { broadleaf } from '../../leap/forest'
import { cliffs } from '../../leap/terrain'
import { texture } from '../../setu/materials'
import sunrise from '../../landscape/flight-sky.webp'
import evening from '../../landscape/bow-sky.webp'
import night from '../../landscape/indigo.webp'
import leaves from '../../landscape/canopy.webp'
import wave from '../../setu/assets/swell.webp'
import { instances, transform } from '../trail/land'
import { fire, gold, place, type Art } from '../court/art'
import { type Sky, smoothstep } from '../flight/sky'
import type { RoadId } from './index'

export interface Boulder {
  d: number
  x: number
  r: number
}
export const bank = (s: number) => 1.61 * Math.sin(s * 0.076) + 0.664 * Math.sin(s * 0.163)
export const onRiver = (x: number, d: number, y = 0) => v(bank(d) + x, y, -d)
export function tide(x: number, d: number, time: number, energy: number) {
  return (
    energy *
    (0.032 * Math.sin(x * 1.736 + d * 0.68 - time * 1.746) + 0.017 * Math.cos(d * 2.456 + x * 0.612 - time * 2.94))
  )
}

async function reflection(s: Sky, id: RoadId, obstacles: Boulder[], end: number, energy: number) {
  const weather = await texture(wave)
  const night = id === 'dasharatha' || id === 'valmiki'
  const mirror = new Reflector(new T.PlaneGeometry(64, end + 110, 156, 390), {
    textureWidth: s.host.touch ? 416 : 864,
    textureHeight: s.host.touch ? 760 : 514,
    clipBias: 0.0008,
    multisample: 0,
  })
  mirror.rotation.x = -Math.PI / 2
  mirror.position.z = -end * 0.5
  const reflected = mirror.material as T.ShaderMaterial
  const boat = { value: new T.Vector4(-100, -100, 0, 0) }
  const clock = { value: 0 }
  const water = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.19, metalness: 0.06 })
  const rocks = Array.from({ length: 20 }, (_, k) => {
    const o = obstacles[k]
    return o ? v(o.x + bank(o.d), -o.d, o.r) : v(-110, -50, 0)
  })
  const tint = id === 'ganga' ? 0x177e96 : night ? 0x06172b : id === 'sarayu' ? 0x275659 : 0x0e5a54
  water.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      time: clock,
      current: boat,
      energy: { value: energy },
      eddy: { value: rocks },
      base: { value: new T.Color(tint) },
      ripples: { value: weather },
      reflected: reflected.uniforms.tDiffuse,
      plane: reflected.uniforms.textureMatrix,
    })
    shader.vertexShader =
      `
    varying vec4 lookup;
    varying vec3 riverP;
    uniform float time,energy;
    uniform mat4 plane;
  ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
   #include <begin_vertex>
   vec3 p=(modelMatrix*vec4(position,1.)).xyz;
   float d=-p.z;
   transformed.z+=energy*(.032*sin(p.x*1.736+d*.68-time*1.746)+.017*cos(d*2.456+p.x*.612-time*2.94));
   lookup=plane*vec4(position,1.);
   riverP=(modelMatrix*vec4(transformed,1.)).xyz;
  `,
      )
    shader.fragmentShader =
      `
    uniform vec4 current;
    uniform float time,energy;
    uniform vec3 base,eddy[20];
    uniform sampler2D ripples, reflected;
    varying vec4 lookup;
    varying vec3 riverP;
  ` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
    vec2 p=riverP.xz;
    vec3 w1=texture2D(ripples,p*.062+vec2(.073,-.33)*time*energy).rgb;
    vec3 w2=texture2D(ripples,p.yx*.221+vec2(.094,-.061)*time*energy+w1.xy*.047).rgb;
    vec3 w3=texture2D(ripples,p*.823+vec2(.061,-.128)*time*energy).rgb;
    vec2 slope=energy*((w1.xy-.5)*.321+(w2.xy-.5)*.194+(w3.xy-.5)*.078);
    float shore=abs(p.x+1.61*sin(p.y*.076)+.664*sin(p.y*.163));
    float proximity=smoothstep(6.5,7.4,shore+.45*w2.z);
    float nearest=1000.;
    for(int i=0;i<20;i++){
     vec2 q=p-eddy[i].xy;
     nearest=min(nearest,length(q)-eddy[i].z);
    }
    float foam=1.-smoothstep(-.22,.632,nearest+.506*(w2.z-.5));
    vec2 delta=p-current.xy;
    float stern=delta.y;
    float lateral=delta.x+delta.y*current.z;
    float flank=abs(lateral)-.35-.23*max(stern,0.);
    float drag=exp(-flank*flank*5.7)*smoothstep(-1.41,1.1,stern)*(1.-smoothstep(1.27,8.64,stern))*current.w;
    float wash=exp(-abs(length(delta*vec2(1.,.56))-.669)*10.)*.78*current.w;
    float waves=sin(26.*flank+time*3.26);
    slope+=vec2(sign(lateral),-.12)*(drag*.14*waves+wash*.104);
    float froth=clamp(foam*.78+proximity*.86+wash+drag,0.,1.);
    vec3 N=normalize(vec3(slope.x,1.,slope.y));
    vec3 view=normalize(cameraPosition-riverP);
    float fresnel=.175+.82*pow(1.-abs(dot(view,N)),3.);
    vec2 uv=lookup.xy/lookup.w;
    vec3 reflectionColor=texture2D(reflected,clamp(uv+vec2(.13,.16)*slope,.001,.999)).rgb;
    float scatter=smoothstep(.28,.82,dot(vec3(w1.z,w2.z,w3.z),vec3(.16,.52,.32)));
    diffuseColor.rgb=(1.-fresnel)*mix(base*(.78+.554*scatter),vec3(.442,.752,.72),froth*scatter);
  `,
        )
        .replace('#include <normal_fragment_maps>', 'normal=normalize(mat3(viewMatrix)*N);')
        .replace(
          '#include <opaque_fragment>',
          `
      outgoingLight+=fresnel*reflectionColor+froth*scatter*vec3(.48,.527,.55);
      #include <opaque_fragment>
    `,
        )
  }
  mirror.material = water
  mirror.receiveShadow = true
  s.scene.add(mirror)
  return {
    clock,
    boat,
    dispose() {
      reflected.dispose()
      mirror.dispose()
      weather.dispose()
    },
  }
}

function skyDome(s: Sky, map: T.Texture, sun: T.Vector3, tint: number, dark: boolean, mountain: boolean) {
  const dome = new T.Mesh(
    new T.SphereGeometry(400, 54, 27),
    new T.ShaderMaterial({
      depthWrite: false,
      side: T.BackSide,
      uniforms: {
        clouds: { value: map },
        sun: { value: sun },
        veil: { value: new T.Color(tint) },
        dark: { value: dark ? 1 : 0 },
        ice: { value: mountain ? 1 : 0 },
      },
      vertexShader:
        'varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `
   varying vec3 dir;
   uniform sampler2D clouds;
   uniform vec3 sun,veil;
   uniform float dark,ice;
   void main(){
    vec3 d=normalize(dir);
    vec3 c=texture2D(clouds,vec2(.46+atan(d.x,-d.z)*.233,.41+d.y*.737)).rgb;
    vec3 hue=mix(vec3(1.,.59,.235),vec3(.48,.666,1.),dark);
    vec3 tone=mix(c*1.31,c.bgr*vec3(.521,.739,.981),ice)*mix(1.,.69,dark);
    float p=clamp(dot(d,sun),0.,1.);
    vec3 col=mix(veil,tone,smoothstep(-.145,.183,d.y));
    col+=hue*(.32*pow(p,8.)+1.42*pow(p,284.)+9.*smoothstep(.999018,.99937,p));
    gl_FragColor=vec4(col,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`,
    }),
  )
  dome.renderOrder = 92
  s.scene.add(dome)
  return dome
}

function temples(s: Sky, a: Art, tower: Awaited<ReturnType<typeof towerKit>>, end: number) {
  const b = new Batch(),
    rng = random(131)
  const bases: T.Matrix4[] = [],
    spires: T.Matrix4[] = []
  const lamps: number[] = []
  for (const side of [-1, 1]) {
    for (let j = 0; j < 6; j++) {
      const width = 1.32,
        y = -0.43 + j * 0.49,
        x = side * (8.54 + j * width)
      b.add(a.stone, new T.BoxGeometry(width + 0.05, 0.852, end + 49).translate(x, y, -end * 0.5), 0xcd7750, 1, 45)
      b.add(
        a.frieze,
        new T.BoxGeometry(0.24, 0.263, end + 49).translate(x - side * 0.563, y + 0.192, -end * 0.5),
        0xf4bb7c,
        0.33,
        54,
      )
      for (let k = 0; k < end + 18; k += 2) lamps.push(x - side * 0.387, y + 0.7, -k + 9)
    }
    for (let k = -1; k <= end / 10 + 2; k++) {
      const z = -k * 10.23
      const pos = v(side * (15.7 + 0.8 * rng()), 2.32, z)
      bases.push(transform(pos, -side * 0.16, 0.97 + rng() * 0.55))
      spires.push(transform(v(22.6 * side, 1.76, z - 2.6), 0.12 * side, 1.4 + rng() * 0.84))
      for (let i = 0; i < 6; i++) lamps.push(side * 13.47, 3.23 + i * 0.75, z)
    }
  }
  for (const [kind, matrix] of [
    ['hall', bases],
    ['great', spires],
  ] as const) {
    const kit = tower(kind)
    for (const part of kit.children) instances(s.scene, part as T.Mesh, matrix, false)
  }
  s.scene.add(b.build('Ayodhya ghats'))
  const point = new T.BufferGeometry()
  point.setAttribute('position', new T.Float32BufferAttribute(lamps, 3))
  const lights = new T.Points(
    point,
    new T.PointsMaterial({
      map: s.halo,
      color: new T.Color(4.9, 1.64, 0.41),
      transparent: true,
      blending: T.AdditiveBlending,
      size: 0.928,
      depthWrite: false,
    }),
  )
  s.scene.add(lights)
}

function canyon(s: Sky, a: Art, end: number, ice: boolean, rocks: T.Mesh[], canopy: T.Texture) {
  const b = new Batch(),
    rng = random(5432)
  const ridges = new ImprovedNoise()
  const crowns: T.Matrix4[] = [],
    forests: T.Matrix4[] = [],
    plates: T.Matrix4[][] = [[], [], []]
  for (const side of [-1, 1]) {
    const g = patch(26, Math.round((end + 68) * 1.53), (u, t) => {
      const m = side === 1 ? u : 1 - u
      const d = t * (end + 68) - 19
      const h = ridges.noise(d * 0.127, m * 5, 3.52)
      return onRiver(
        (6.04 + 17 * m + 0.553 * h) * side,
        d,
        -0.619 + (0.54 + 1.63 * m) * h + (ice ? 13.9 : 4.43) * m ** 0.712,
      )
    })
    const uv = g.attributes.uv
    for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * 6, uv.getY(j) * ((end + 42) / 4))
    b.add(a.basalt, g, ice ? 0xbbd4d0 : 0x9e9651)
    for (let i = 0; i < Math.floor((end + 34) * 0.681); i++) {
      const d = rng() * (end + 34) - 9
      const r = 7.15 + rng() * 3.48
      const l = 0.66 + rng() * 3.87
      plates[i % 3].push(transform(onRiver(side * r, d, -0.513), rng() * tau, l, l * (ice ? 0.967 : 0.523), l * 1.16))
    }
    for (let j = 0; j < (end + 58) * 0.23; j++) {
      const d = rng() * (end + 55) - 9
      const tall = ice ? 8 + rng() * 14 : 3 + rng() * 8
      plates[j % 3].push(
        transform(onRiver(side * (15 + rng() * 4.5), d, -1.14), tau * rng(), 9 + rng() * 7, tall, 11 + rng() * 13),
      )
    }
    if (!ice) {
      for (let j = 0; j < (end + 21) * 0.44; j++) {
        const p = onRiver((8.585 + rng() * 4.16) * side, rng() * (end + 29) - 9, 0.21)
        const reach = 2.63 + rng() * 3.81
        const up = p.clone().add(v(-side * 0.417, reach, 0.362))
        b.add(a.wood, rod(p, up, 0.25, 0.112, 11), 0xa28047, 0.8, 3)
        for (let k = 0; k < 4; k++) {
          const root = up.clone().add(v((rng() - 0.5) * 3.7, 0.947 * rng(), (rng() - 0.5) * 3.7))
          b.add(a.wood, rod(up.clone().lerp(p, 0.32), root, 0.094, 0.032, 8), 0x895033)
          crowns.push(transform(root, tau * rng(), 4.15 + 3.16 * rng()))
        }
        for (let k = 0; k < 5; k++) {
          const pos = onRiver((7.53 + rng() * 5.8) * side, rng() * (end + 29) - 9, 0.26 + rng() * 0.676)
          forests.push(transform(pos, rng() * tau, 1.25 + rng() * 3.61))
        }
      }
    }
    for (let row = 0; row < 4; row++) {
      const y = ice ? 18 : 10
      const layer = patch(132, 25, (u, t) => {
        const d = (side === 1 ? u : 1 - u) * 264 - 43
        const swell =
          0.267 +
          0.33 * ridges.noise(0.0371 * d, 1.611 * row, 8) +
          0.148 * ridges.noise(0.154 * d, 0.903 * row, 4) +
          0.051 * ridges.noise(0.56 * d, 0.6, row)
        const x = (15 + row * 13 + 32 * t + 3 * ridges.noise(d * 0.2, row, t * 6)) * side
        const high = y * (0.26 + row * 0.21 + swell * 1.63)
        return v(x, -2 + high * t ** 0.83 + 1.36 * ridges.noise(0.246 * d, t * 7, row), -d)
      })
      const color = new T.BufferAttribute(new Float32Array(layer.attributes.position.count * 3), 3)
      for (let j = 0; j < color.count; j++) {
        const height = layer.attributes.position.getY(j)
        const stone = new T.Color(ice ? 0x798a96 : 0x677557)
        if (ice) stone.lerp(new T.Color(0xdef5ff), smoothstep(height, 10.7, 17))
        color.setXYZ(j, stone.r, stone.g, stone.b)
      }
      layer.setAttribute('color', color)
      const mesh = new T.Mesh(
        layer,
        new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 1, flatShading: true }),
      )
      s.scene.add(mesh)
    }
  }
  for (let j = 0; j < 3; j++) instances(s.scene, rocks[j], plates[j], false)
  if (!ice) {
    const leaf = broadleaf(canopy)
    instances(s.scene, leaf, crowns, true)
    instances(s.scene, leaf, forests, false)
  }
  s.scene.add(b.build('Riverbanks'))
}

export async function river(s: Sky, id: RoadId, end: number, a: Art, obstacles: Boulder[]) {
  const dark = id === 'dasharatha' || id === 'valmiki',
    city = id === 'dasharatha' || id === 'sarayu',
    ice = id === 'ganga'
  const energy = ice ? 1.61 : id === 'guha' ? 1.022 : 0.567
  const [mirror, cloud, plants, rocks, tower] = await Promise.all([
    reflection(s, id, obstacles, end, energy),
    texture(dark ? night : ice || city ? sunrise : evening, true),
    texture(leaves, true),
    cliffs(),
    towerKit(a),
  ])
  const skyColor = dark ? 0x273664 : ice ? 0xb3d7ee : city ? 0xf7b773 : 0xf1ae76
  const sunDirection = v(ice ? -0.235 : city ? 0.12 : 0.167, dark ? 0.294 : ice ? 0.253 : 0.146, -1).normalize()
  s.scene.userData.sunDirection = sunDirection
  s.scene.userData.sunVisibility = dark ? 0.31 : 0.934
  s.scene.environmentIntensity = dark ? 0.22 : 0.479
  s.scene.fog = new T.FogExp2(skyColor, ice ? 0.018 : dark ? 0.022 : 0.016)
  s.scene.background = new T.Color(skyColor)
  const dome = skyDome(s, cloud, sunDirection, skyColor, dark, ice)
  const sun = new T.DirectionalLight(dark ? 0x92acff : ice ? 0xf4fcff : 0xffc979, dark ? 1.68 : 3.2)
  const direction = sunDirection
    .clone()
    .add(v(-0.28, 0.36, 0.16))
    .normalize()
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(s.host.touch ? 1024 : 2048)
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 17, bottom: -16, near: 1, far: 75 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.00019
  sun.shadow.normalBias = 0.012
  const hue = new T.HemisphereLight(dark ? 0x96abe3 : 0xfff5dc, dark ? 0x305c9a : 0xa7d9d1, dark ? 0.77 : 1.42)
  s.scene.add(sun, sun.target, hue)
  if (city) temples(s, a, tower, end)
  else canyon(s, a, end, ice, rocks, plants)
  const wall = new Batch()
  for (const [j, r] of obstacles.entries()) {
    const point = onRiver(r.x, r.d, -0.26)
    const rock = rocks[j % 3].clone()
    rock.scale.set(r.r * 2.26, 1.44 * r.r, r.r * 2.04)
    rock.position.copy(point)
    rock.rotation.y = j * 1.51
    rock.receiveShadow = rock.castShadow = true
    s.scene.add(rock)
    if (!ice) {
      const p = point.clone().add(v(0.0, 1.21 * r.r, 0))
      wall.add(a.wood, rod(p, p.clone().add(v(0, 0.776, 0)), 0.033, 0.024, 8), 0x823915)
      wall.add(a.silk, new T.PlaneGeometry(0.116, 0.54).translate(p.x, p.y + 0.506, p.z), 0xee3917)
    }
  }
  if (ice) {
    for (const rock of rocks) (rock.material as T.MeshStandardMaterial).color.setRGB(1.4, 1.65, 1.96)
  }
  if (!ice && obstacles.length) s.scene.add(wall.build('Warning pennants'))
  const cities = city ? [] : [-1, 1]
  for (const side of cities)
    for (let k = 0; k < 3; k++) {
      const p = onRiver((8.73 + k * 1.03) * side, end + 1 + 7 * k, 1.063)
      const t = tower(k ? 'dome' : 'hall')
      place(s.scene, t, p.x, p.y, p.z, 0.827 + 0.24 * k)
    }
  const terrace = new Batch()
  const flames: ReturnType<typeof fire>[] = []
  if (id === 'guha' || id === 'valmiki' || id === 'sarayu') {
    for (let i = 0; i < 8; i++) {
      const p = onRiver(0, end + 4.5 + 0.95 * i, 0.035 + i * 0.269)
      terrace.add(a.stone, new T.BoxGeometry(23, 0.501, 1.023).translate(p.x, p.y, p.z), 0xc49366, 8, 0.43)
      terrace.add(
        a.frieze,
        new T.BoxGeometry(23, 0.12, 0.142).translate(p.x, p.y + 0.088, p.z + 0.49),
        0xdeae77,
        12,
        0.46,
      )
    }
    for (const side of [-1, 1])
      for (let k = 0; k < 8; k++) {
        const p = onRiver(side * 2.209, end + 4.32 + k * 0.94, 0.46 + k * 0.269)
        terrace.add(
          a.gold,
          turn([
            [-0.23, 0.1],
            [-0.21, 0.26],
            [-0.191, 0.18],
            [-0.095, 0.09],
            [0.01, 0.247],
          ]).translate(p.x, p.y, p.z),
          gold,
        )
        terrace.add(a.wood, rod(p, p.clone().add(v(0, 0.058, 0)), 0.022, 0.009), 0x4c1a16)
        const flame = fire(s.scene, s.halo, k * 1.21 + side, 0.76)
        flame.root.position.copy(p)
        flame.root.position.y -= 0.012
        flames.push(flame)
      }
    s.scene.add(terrace.build('Landing steps'))
    if (id === 'sarayu') {
      for (const side of [-1, 1]) {
        for (let k = 0; k < 3; k++) {
          const base = onRiver(side * (3.7 + 2.08 * k), end + 12.35 + 2.4 * k, 1.08)
          place(s.scene, tower(k === 1 ? 'tower' : 'dome'), base.x, base.y, base.z, 1.26 + 0.27 * k)
        }
      }
    }
  }
  return {
    energy,
    update(x: number, d: number, slope = 0, wake = 0) {
      for (const flame of flames) flame.update(s.time)
      dome.position.copy(s.camera.position)
      sun.target.position.set(x, 0, -d - 7)
      sun.position.copy(sun.target.position).addScaledVector(direction, 35)
      mirror.clock.value = s.time
      mirror.boat.value.set(x, -d, slope, wake)
    },
    dispose() {
      mirror.dispose()
      cloud.dispose()
      plants.dispose()
    },
  }
}
