import * as T from 'three'
import { glow, random, vec } from '../../bow/art'
import { atmosphere } from '../../bow/ocean'
import { deckHeight, seaLevel } from '../../bow/physics'
import { Batch, patch } from '../../bow/shape'
import { instances, meshes } from './land'
import { seal } from './armour'
import type { Range } from './range'

const { smoothstep } = T.MathUtils

// Curl a sheet of water over each crest. The white lip and the strike point move together.
function crest(range: Range, i: number, x: number, z: number) {
  const root = new T.Group()
  const clock = { value: 0 }
  const edge = (f: number) =>
    (0.38 + 3.39 * (1 - smoothstep(Math.abs(f), 0.23, 1))) *
    (1.02 + 0.042 * Math.cos(f * 7 + i) + 0.031 * Math.sin(f * 19 + 2 * i) + 0.012 * Math.sin(f * 53))
  const water = patch(104, 44, (u, v) => {
    const f = 2 * u - 1
    const curl = Math.max(0, (v - 0.72) / 0.28)
    const height = 1 - Math.max(0, 1 - v / 0.77) ** 1.48 - 0.193 * curl ** 2.2
    const forward = 0.93 * curl + Math.abs(f) * 0.48 - 0.92 * Math.sin(Math.PI * v)
    return vec(f * 2.36 + 0.23 * v, height * edge(f) - 0.12, forward)
  })
  const surface = new T.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.17,
    metalness: 0.19,
    side: T.DoubleSide,
    normalMap: range.s.basalt.normalMap,
    normalScale: new T.Vector2(0.48, 0.48),
  })
  surface.onBeforeCompile = (shader) => {
    shader.uniforms.surf = { value: range.field }
    shader.uniforms.waveTime = clock
    shader.vertexShader =
      'uniform float waveTime; varying vec2 wave;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      wave=uv;
      transformed.z+=.083*sin(uv.x*31.+waveTime*2.6+uv.y*9.);
      transformed.y+=.066*sin(uv.x*63.+waveTime*3.2+uv.y)*uv.y;`,
      )
    shader.fragmentShader =
      'uniform highp sampler3D surf; uniform float waveTime; varying vec2 wave;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      vec3 coord=vec3(.48*wave.x,.176*wave.y-.067*waveTime,waveTime*.036);
      float grain=textureLod(surf,coord,0.).r*.53 + textureLod(surf,coord.yzx*3.71,0.).r*.29+
        textureLod(surf,coord*11.2,0.).r*.18;
      float bubbles=smoothstep(.68,.86,wave.y+grain*.71-.357+.092*sin(9.*wave.x));
      float lacing=smoothstep(.58,.78,grain)*smoothstep(.24,.73,wave.y);
      float milk=clamp(bubbles+.51*lacing,0.,1.);
      vec3 blue=mix(vec3(.014,.069,.079),vec3(.096,.513,.493),smoothstep(.15,.97,wave.y));
      diffuseColor.rgb=mix(blue*(.6+grain*.76),vec3(.71,.88,.91),milk);
      totalEmissiveRadiance+=vec3(.05,.25,.23)*wave.y*grain+vec3(.48,.55,.56)*milk;`,
      )
  }
  const lip = new T.Mesh(water, surface)
  const seed = random(733 + i)
  const droplets = new T.BufferGeometry()
  const points = [],
    randoms = []
  for (let j = 0; j < 975; j++) {
    const f = 2 * seed() - 1
    points.push(2.36 * f + 0.17, edge(f) - 0.17, Math.abs(f) * 0.48 - 0.42)
    randoms.push(seed(), seed(), seed())
  }
  droplets.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  droplets.setAttribute('seed', new T.Float32BufferAttribute(randoms, 3))
  const spray = new T.Points(
    droplets,
    new T.ShaderMaterial({
      uniforms: { waveTime: clock },
      transparent: true,
      depthWrite: false,
      vertexShader: `
    uniform float waveTime;
    attribute vec3 seed;
    varying float alpha;
    void main(){
      float t=fract(seed.x+1.32*waveTime)*.77;
      vec3 p=position+vec3(t*(seed.y-.67),t*(1.22+seed.z*2.4)-4.905*t*t,t*(.7+seed.y*2.1));
      vec4 eye=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*eye;
      gl_PointSize=clamp((14.+31.*seed.z)/-eye.z,.8,5.);
      alpha=.74*(1.-t);
    }`,
      fragmentShader: `
    varying float alpha;
    void main(){
      gl_FragColor=vec4(1.08,1.29,1.4,alpha*(1.-smoothstep(.1,.49,length(gl_PointCoord-.5))));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    }),
  )
  const mark = new T.Group()
  mark.position.set(0.19, edge(0) - 0.18, 0.09)
  mark.add(glow(range.halo, 0x31efef, 3.17))
  root.add(lip, spray, mark)
  root.position.set(x, seaLevel, z)
  range.scene.add(root)
  let broken = Infinity
  const target = range.target('Crest ' + (i + 1), mark, 0.67, (shot, point) => {
    target.active = false
    mark.visible = false
    broken = range.time
    range.score++
    range.splash(shot, point)
  })
  return () => {
    clock.value = range.wall + i * 1.735
    const t = range.time
    const fall = smoothstep(t - broken, 0, 1.12)
    root.scale.y = (1 + 0.061 * Math.sin(2.31 * t + i)) * (1 - fall * 0.99)
    root.position.x = x + 0.34 * Math.sin(1.42 * t + i) + (x < 0 ? -1 : 1) * 3.1 * fall
    root.rotation.y = 0.14 * Math.sin(1.94 * t + i)
    root.visible = fall < 1
  }
}

export async function samudra(range: Range) {
  const { scene, s, water, field, hud } = range
  const sea = atmosphere(scene, s, water, field)
  scene.fog = new T.FogExp2(0xb88b6c, 0.0087)
  range.dispose = sea.dispose
  const floor = new Batch()
  floor.add(
    s.basalt,
    patch(34, 19, (u, v) => vec((u - 0.5) * 21, deckHeight - Math.max(0, v - 0.48) ** 2 * 15, 5 - v * 15)),
    0xcdac8e,
    4,
    3,
  )
  scene.add(floor.build('Rock shelf'))
  const rocks = meshes(s.boulders)
  instances(scene, meshes(s.headland)[0], [
    [12.1, -5.48, -22, 1.79, 1.65, 2, -0.18],
    [-18.3, -5.3, -39, 2.2, 2.1, 1.27, 0.23],
    [36, -5.8, -55, 3, 3.2, 3, 0.3],
    [-37, -5.7, -61, 4.2, 4.1, 2.7, 0.41],
  ])
  const rng = random(590)
  const sides: number[][] = []
  for (let j = 0; j < 63; j++) {
    const r = 0.81 + rng() * 2.27
    sides.push([(j % 2 ? -1 : 1) * (3 + 6 * rng()), deckHeight - 0.5, 2 - rng() * 7, r, r * 0.73, r, rng() * 6.28])
  }
  rocks.forEach((m, i) =>
    instances(
      scene,
      m,
      sides.filter((_, j) => j % rocks.length === i),
    ),
  )
  const ledge = rocks[2].clone()
  ledge.position.set(5.88, -5.61, -20.5)
  ledge.scale.set(3.05, 8.82, 2.83)
  const redRock = (ledge.material as T.MeshStandardMaterial).clone()
  redRock.color.set(0xff4e2a)
  ledge.material = redRock
  ledge.castShadow = ledge.receiveShadow = true
  scene.add(ledge)
  const red = seal(range, 0.71, 0xff2012)
  red.position.set(5.71, -0.58, -18.73)
  scene.add(red)
  const shore = range.target('Red shore', red, 0.81, (shot, point) => {
    shore.active = red.visible = false
    range.strike(shore, shot, point)
    range.end(true, 'The ocean answers', 'Rama turns the last arrow away from the sea.')
  })
  shore.active = red.visible = false
  const crests = [
    [-1.1, -11.8],
    [1.19, -15.7],
    [3.37, -10.51],
  ].map(([x, z], i) => crest(range, i, x, z))
  const path = new Batch()
  path.add(
    s.basalt,
    patch(28, 88, (u, v) => {
      const side = u * 2 - 1
      return vec(0.77 + side * (1.63 + 0.36 * Math.sin(13 * v)), -0.81 * side ** 4 + 0.09 * rng(), -6.79 - v * 28)
    }),
    0xf7bd6a,
    1,
    8,
  )
  const bar = path.build('Sandbar')
  let cleared = Infinity
  scene.add(bar)
  range.phase = 'crests'
  return () => {
    sea.update(range.wall)
    crests.forEach((move) => move())
    bar.position.y = seaLevel - 1.03 + 1.39 * smoothstep(range.time - cleared, 0, 0.87)
    if (range.score === 3 && range.phase === 'crests') {
      cleared = range.time
      shore.active = red.visible = true
      range.phase = 'shore'
      range.host.sound('chime')
    }
    const final = range.phase === 'shore'
    hud.goal = final ? 'Spare the sea' : 'Wave crests  ' + range.score + ' / 3'
    hud.hint = final ? 'Turn to the red shore on the right.' : 'Shoot the white tips of the three waves.'
  }
}
