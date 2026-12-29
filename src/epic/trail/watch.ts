import * as T from 'three'
import { random, tau, vec } from '../../bow/art'
import { Batch, patch, turn } from '../../bow/shape'
import { flowersAt, petals } from './flowers'
import { transform, type Land } from './land'
import { arcade, fire, ritual, watchtower } from './palace'
import { ease, type Act, type Route } from './route'
import { runner } from './run'
import { underTree } from './sita'

function flowers(s: number) {
  return 1.54 * ease(s / 3.11) * Math.cos(((s - 6) * Math.PI) / 7.1)
}

// One centre and two radii define the visible pool, the beam and the detection boundary.
function watchlight(route: Route, site: T.Group, index: number) {
  const { scene, id } = route
  const grove = id === 'ashoka',
    city = id === 'lanka'
  const sign = index % 2 ? 1 : -1
  const s = 6 + (grove ? 7.1 : city ? 6.24 : 7.19) * index
  const radius = grove ? 1.53 : city ? 1.48 : 1.41,
    depth = grove ? 1.37 : 0.98
  const origin = city ? vec(0.17, 2.616, 0.44) : vec(0, 2.873, 0)
  site.position.copy(route.point(sign * 2.92, s, -0.093))
  site.rotation.y = -sign * 1.176
  scene.add(site)
  site.localToWorld(origin)
  const tint = grove ? 0xff8742 : city ? 0xffb456 : 0xff5425
  const source = route.spark(tint, 1.95)
  source.material.opacity = 0.98
  source.position.copy(origin)
  const core = new T.Mesh(
    turn(
      [
        [-0.09, 0.017],
        [-0.042, 0.098],
        [0.014, 0.103],
        [0.069, 0.064],
        [0.112, 0.033],
        [0.167, 0.001],
      ],
      13,
    ),
    new T.MeshBasicMaterial({ color: new T.Color(4.32, 2.11, 0.72) }),
  )
  core.position.copy(origin)
  core.scale.y = 1.73
  const light = new T.PointLight(tint, city ? 4.21 : 6.61, 5.5)
  light.position.copy(origin)
  light.position.x -= 0.163 * sign
  const state = { x: 0, s, radius, depth, vx: 0, hit: false }
  const c = { value: 0 },
    heat = { value: new T.Color(tint) },
    clock = { value: 0 }
  const ground = patch(40, 15, (u, v) => route.point((u - 0.5) * 8.6, s + (v - 0.5) * depth * 2.32, 0.032))
  const pool = new T.Mesh(
    ground,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { c, heat, clock, r: { value: radius } },
      vertexShader: `
      varying vec2 at;
      void main(){
        at=(uv-.5)*vec2(8.6,2.32);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec2 at;
      uniform float c,r,clock;
      uniform vec3 heat;
      void main(){
        vec2 p=vec2((at.x-c)/r,at.y);
        float d=length(p);
        float spark=.92+.081*sin(clock*12.+at.x);
        float edge=1.-smoothstep(.011,.035,abs(d-1.));
        float soft=1.-smoothstep(.01,1.04,d);
        float amount=.29*(1.-smoothstep(.84,1.09,d))+.73*soft;
        gl_FragColor=vec4(heat*spark*(amount+edge*.71),1.);
      }`,
    }),
  )
  const cone = patch(36, 5, (u, v) =>
    route.point(radius * Math.cos(u * tau), s + depth * Math.sin(u * tau), 0.057).lerp(origin, v),
  )
  const beam = new T.Mesh(
    cone,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      uniforms: { c, heat, clock },
      vertexShader: `
      varying vec2 st;
      uniform float c;
      void main(){
        st=uv;
        vec3 p=position;
        p.x+=c*(1.-uv.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
      fragmentShader: `
      uniform vec3 heat;
      uniform float clock;
      varying vec2 st;
      void main(){
        float streak=sin(st.x*69.115+st.y*.43+clock*.51);
        float density=.052+.021*streak+.018*cos(st.x*150.8+clock*.93);
        gl_FragColor=vec4(heat,(density+.29*pow(st.y,4.))*(1.-smoothstep(.971,1.,st.y)));
      }`,
    }),
  )
  beam.frustumCulled = false
  scene.add(pool, beam, source, core, light)
  const omega = grove ? 1.13 : city ? 1.24 + (index % 3) * 0.104 : 1.49 + (index % 3) * 0.13
  const arc = grove ? 0.32 : city ? 2.29 : 2.21
  function move() {
    const t = route.time
    const a = t * omega + index * (city ? 1.1 : 1.2)
    state.x = (grove ? 0.74 * sign : 0) + Math.sin(a) * arc
    state.vx = omega * Math.cos(a) * arc
    c.value = state.x
    clock.value = t
    core.rotation.z = 0.14 * Math.sin(5 * t + index)
    core.scale.y = 0.218 * Math.sin(t * 8.71 + index) + 1.52
    light.intensity = (city ? 4.41 : 6.4) + 0.39 * Math.sin(t * 8.71 + index)
  }
  return { move, state }
}

function grove(route: Route, art: Land) {
  const rng = random(24),
    path: T.Matrix4[] = [],
    buds: T.Matrix4[] = [],
    vines = new Batch()
  for (let i = 0; i < route.end * 2; i++) {
    const s = i * 0.5
    path.push(...flowersAt(route, flowers(s), s, 2))
    if (i % 5) continue
    const side = i % 10 ? 1 : -1
    const arc = new T.CatmullRomCurve3([
      route.point(side * 4.63, s - 1.1, 4.67),
      route.point(side * 2.86, s, 3.04),
      route.point(side * 2.06, s + 0.77, 2.63),
      route.point(side * 3.59, s + 2.61, 4.74),
    ])
    vines.add(art.bark, new T.TubeGeometry(arc, 18, 0.023, 5), 0x9b7839)
    for (let j = 0; j < 13; j++) {
      const p = arc.getPoint(0.12 + 0.066 * j)
      buds.push(
        transform(p, rng() * tau, 0.145 + rng() * 0.105).multiply(new T.Matrix4().makeRotationX(Math.PI * 0.63)),
      )
    }
  }
  route.scene.add(vines.build('Ashoka boughs'))
  petals(route, art, path, false)
  petals(route, art, buds, true)
}

export async function stealth(route: Route, art: Land): Promise<Act> {
  const { host, end, id } = route
  const city = id === 'lanka',
    ashoka = id === 'ashoka',
    rite = id === 'nikumbhila'
  if (city) await arcade(route, art)
  if (rite) ritual(route, art, fire(route))
  if (ashoka) grove(route, art)
  const sita = ashoka ? await underTree(route, art) : undefined
  const tower = watchtower(art, city)
  const pools = Array.from({ length: rite ? 7 : 6 }, (_, i) => watchlight(route, tower.clone(), i))
  const { player, advance, look, pointer } = runner(route)
  const top = city ? 3.86 : rite ? 4.64 : 3.72
  const limit = 20
  let chances = 3,
    shock = 0
  function update(dt: number) {
    shock = Math.max(0, shock - dt)
    if (route.started && !route.done && shock === 0) advance(dt, top)
    const { x, s } = player
    for (const lamp of pools) {
      lamp.move()
      const f = lamp.state
      if (f.hit || route.done || !route.started) continue
      if (Math.hypot((x - f.x) / f.radius, (s - f.s) / f.depth) <= 1) {
        f.hit = true
        player.speed = 0
        shock = 0.31
        chances--
        host.sound('hurt', 0.87)
        if (!chances)
          route.finish(
            false,
            'The alarm sounds',
            ashoka
              ? 'Follow the flowers at the edge of the light.'
              : 'Wait for the light to pass before you cross.',
          )
        else host.flash('Spotted')
      }
    }
    const close = ease((s - end + 4) / 4)
    const recoil = route.reduced ? 0 : 0.104 * Math.sin((Math.PI * shock) / 0.31)
    look(
      4.5,
      1.53 - recoil - (ashoka ? 0.32 : 0) * close,
      0.79 + (city ? 0.81 : rite ? 0.92 : 0.025) * close,
      61,
      sita,
    )
    const remaining = Math.max(0, limit - route.active)
    if (rite && !remaining)
      route.finish(false, 'The rite is complete', 'Move between the beams before the time runs out.')
    if (s >= end) {
      player.speed = 0
      if (ashoka) route.finish(true, 'Beneath the Ashoka tree', 'Hanuman finds Sita in the grove.', 2.21)
      else if (city) route.finish(true, 'Past the sentries', 'The watch falls behind Hanuman.', 1.18)
      else route.finish(true, 'The rite is broken', 'Indrajit must face Lakshmana in the open.', 1.56)
    }
    const goal = ashoka ? 'Find Sita' : city ? 'Pass the sentries' : 'Reach the fire'
    const hint = ashoka ? 'Follow the flowers · Avoid the light' : 'Hold to move · Release to wait'
    host.hud({
      goal,
      detail: (rite ? Math.ceil(remaining) + ' s' : Math.ceil(end - s) + ' m') + ' · ' + chances + ' chances',
      progress: s / end,
      hint: s < 2.21 ? hint : '',
    })
  }
  return {
    key() {},
    pointer,
    update,
    state: () => ({
      player: { ...player },
      chances,
      top,
      end,
      flowerX: ashoka ? flowers(player.s + 0.63) : undefined,
      secondsLeft: rite ? Math.max(0, limit - route.active) : undefined,
      lights: pools.map((p) => p.state).filter((l) => l.s > player.s - 1.5 && l.s < player.s + 15),
    }),
  }
}
