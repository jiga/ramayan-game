import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { random, tau, vec } from '../../bow/art'
import { patch } from '../../bow/shape'
import { noise, texture } from '../../setu/materials'
import sunrise from '../../landscape/flight-sky.webp'
import sunset from '../../landscape/bow-sky.webp'
import dusk from '../../landscape/indigo.webp'
import fern from '../../landscape/fern.glb?url'
import brush from '../../landscape/brush.glb?url'
import canopy from '../../landscape/canopy.webp'
import rocks from '../../landscape/rocks.glb?url'
import soil from '../../landscape/basalt-Diffuse.webp'
import grain from '../../landscape/basalt-nor_gl.webp'
import dirt from '../../landscape/basalt-arm.webp'
import grass from '../../setu/assets/aerial_grass_rock-color.webp'
import { clamp, ease, mix, night, shore, type Route } from './route'

const urls = import.meta.glob<string>('../../setu/assets/*.webp', { eager: true, import: 'default' })
export async function surface(name: string) {
  const [map, normalMap, orm] = await Promise.all(
    ['color', 'normal', 'orm'].map((s) =>
      texture(urls['../../setu/assets/' + name + '-' + s + '.webp'], s === 'color'),
    ),
  )
  return new T.MeshStandardMaterial({ map, normalMap, aoMap: orm, roughnessMap: orm, vertexColors: true })
}

export async function landscape(route: Route) {
  const { id } = route
  const cavern = id === 'search',
    city = id === 'lanka',
    forest = !city && !cavern
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const [bark, stone, sandstone, sand, earth, leaves, plants, scan, sky] = await Promise.all([
    surface('palm_bark'),
    surface('dark_rock_02'),
    surface('old_sandstone_02'),
    surface('coast_sand_02'),
    Promise.all([texture(soil, true), texture(grain), texture(dirt), texture(grass, true)]),
    forest ? texture(canopy, true) : null,
    forest ? Promise.all([loader.loadAsync(fern), loader.loadAsync(brush)]) : [],
    city ? null : loader.loadAsync(rocks),
    cavern ? null : texture(night(id) ? dusk : id === 'trail' || id === 'sampati' ? sunset : sunrise, true),
  ])
  const [map, normalMap, orm, moss] = earth
  const mud = new T.MeshStandardMaterial({ map, normalMap, aoMap: orm, roughnessMap: orm, vertexColors: true })
  const gold = new T.MeshStandardMaterial({ metalness: 0.75, roughness: 0.34, vertexColors: true })
  const silk = new T.MeshStandardMaterial({ roughness: 0.76, vertexColors: true, side: T.DoubleSide })
  const meshes = (root: T.Group) =>
    root.children.filter((m): m is T.Mesh<T.BufferGeometry, T.MeshStandardMaterial> => m instanceof T.Mesh)
  const terrain = {
    mud,
    silk,
    gold,
    bark,
    stone,
    sandstone,
    sand,
    moss,
    leaves,
    plants: plants.flatMap((p) => meshes(p.scene)),
    rocks: scan ? meshes(scan.scene) : [],
  }
  light(route, sky)
  if (!city) ground(route, terrain)
  if (!city && !cavern) particles(route)
  return terrain
}
export type Land = Awaited<ReturnType<typeof landscape>>

// The camera and the shadow window move along the same centreline.
function light(route: Route, sky: T.Texture | null) {
  const { scene, id, camera } = route
  const cave = id === 'search',
    dark = night(id),
    red = id === 'trail' || id === 'sampati',
    dawn = id === 'bharata',
    early = id === 'exile'
  const mist = early
    ? 0x737394
    : cave
      ? 0x304459
      : dark
        ? id === 'ashoka'
          ? 0x315373
          : 0x323558
        : red
          ? 0xdc8b61
          : dawn
            ? 0xfad4aa
            : 0xabcabb
  const sunDirection = vec(dark ? -0.176 : red ? 0.39 : -0.32, dark ? 0.422 : red ? 0.21 : 0.316, -1).normalize()
  scene.fog = new T.FogExp2(mist, early ? 0.022 : cave ? 0.051 : dark ? 0.031 : red ? 0.025 : dawn ? 0.05 : 0.034)
  scene.background = new T.Color(mist)
  scene.environmentIntensity = early ? 0.32 : cave ? 0.22 : dark ? 0.28 : red ? 0.52 : 0.69
  const key = new T.DirectionalLight(
    early ? 0xffaf89 : dark ? 0x93baff : red ? 0xff9042 : 0xffdb93,
    early ? 2.6 : dark ? 1.65 : red ? 5.2 : 5.5,
  )
  key.castShadow = true
  key.shadow.mapSize.setScalar(route.host.touch ? 1024 : 1536)
  Object.assign(key.shadow.camera, { left: -10, right: 10, bottom: -10, top: 10, near: 0.3, far: 59 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias = -0.000135
  key.shadow.normalBias = 0.011
  key.shadow.intensity = 0.94
  const hemisphere = new T.HemisphereLight(
    dark ? 0x7ca3ec : 0xd3eaff,
    dark ? 0x7c4e50 : 0xbe9757,
    dark ? 0.5 : 0.91,
  )
  scene.add(key, key.target, hemisphere)
  if (cave) {
    key.castShadow = false
    key.position.set(-3, 6, -1)
    return
  }
  scene.userData.sunDirection = sunDirection
  scene.userData.sunVisibility = dark ? 0.42 : 1
  const dome = new T.Mesh(
    new T.SphereGeometry(201, 48, 22),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        horizon: { value: sky },
        sun: { value: sunDirection },
        haze: { value: new T.Color(mist) },
        night: { value: dark ? 1 : 0 },
        dawn: { value: early ? 1 : 0 },
      },
      vertexShader: `
      varying vec3 direction;
      void main(){
        direction=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec3 direction;
      uniform sampler2D horizon;
      uniform vec3 sun,haze;
      uniform float night,dawn;
      void main(){
        vec3 p=normalize(direction);
        vec2 st=vec2(.22+atan(p.x,-p.z)*.239,.475+p.y*.59);
        if(night>.5)st=vec2(.733+.19*atan(p.x,-p.z),.23+.67*p.y);
        vec3 clouds=texture2D(horizon,st).rgb;
        vec3 sky=mix(haze,clouds*1.7,smoothstep(-.19,.32,p.y));
        sky=mix(sky,sky*vec3(.43,.36,.54)+vec3(.22,.066,.043)*exp(-6.*abs(p.y-.101)),dawn);
        float mu=max(dot(p,sun),0.);
        vec3 hue=mix(vec3(1.,.62,.23),vec3(.56,.76,1.),night);
        sky+=hue*(.39*pow(mu,18.)+1.65*pow(mu,285.)+11.*smoothstep(.99934,.99944,mu));
        if(night>.5){
          vec2 q=vec2(.338,.58)+vec2(3.614,7.2)*(p.xy-sun.xy);
          sky=mix(sky,vec3(2.2,1.9,1.7)+texture2D(horizon,q).rgb*1.1,smoothstep(.99951,.99956,mu));
        }
        gl_FragColor=vec4(sky,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  )
  dome.renderOrder = 90
  scene.add(dome)
  if (sky) route.teardown.push(() => sky.dispose())
  const ray = vec(sunDirection.x, 0.6, sunDirection.z).normalize()
  route.animations.push(() => {
    dome.position.copy(camera.position)
    const s = Math.round(-camera.position.z + 6)
    key.target.position.copy(route.point(0, s))
    key.position.copy(key.target.position).addScaledVector(ray, 28)
  })
}

function ground(route: Route, art: Land) {
  const { scene, id } = route
  const wet = shore(id),
    cliff = id === 'sampati',
    cave = id === 'search',
    road = id === 'exile'
  const width = cliff ? 8 : 14,
    end = route.end + 17
  const cols = 96,
    rows = Math.ceil(end * 4)
  const bed = patch(cols, rows, (u, v) => route.point((2 * u - 1) * width, v * (end + 4) - 4))
  const p = bed.getAttribute('position'),
    uv = bed.getAttribute('uv')
  const shades = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      s = -p.getZ(i),
      y = p.getY(i)
    if (road && s < 55) p.setY(i, y - 0.038 * (1 - ease((s - 53) / 2)))
    const lateral = Math.abs(x - route.centre(s))
    const edge = wet
      ? ease((y - 0.08) * 2.1)
      : ease((lateral - (road ? 4.12 : id === 'horse' ? 1.92 : 1.44) + noise(x * 1.8, s * 0.69) * 0.9) * 0.84)
    const shade = 1 + 0.26 * noise(0.6 * x, 0.9 * s) + 0.54 * noise(0.28 * x, 0.24 * s)
    const light = (wet ? 0.72 + ease(y * 3) * 0.61 : cliff ? 0.96 : cave ? 0.71 : 1.42) * shade
    const green = edge * (cliff ? 0.18 : cave ? 0 : 1)
    shades.push(light * (1.16 - 0.86 * green), light * (1.06 - 0.36 * green), light * (0.82 - 0.46 * green))
    uv.setXY(i, x * 0.316, s * 0.316)
  }
  if (road) bed.computeVertexNormals()
  // Use the rendered triangle below each hoof. Rows follow bends in the trail.
  route.surface = (x, z) => {
    if (road && -z < 54.5) return 0.043
    const row = clamp(((4 - z) * rows) / (end + 4), 0, rows)
    const j = Math.min(rows - 1, Math.floor(row)),
      stride = cols + 1
    const start = j * stride
    const v = (z - p.getZ(start)) / (p.getZ(start + stride) - p.getZ(start))
    const left = mix(p.getX(start), p.getX(start + stride), v)
    const u = clamp(((x - left) * cols) / (2 * width), 0, cols)
    const i = Math.min(cols - 1, Math.floor(u)),
      a = start + i
    const f = u - i
    const h = p.getY(a),
      right = p.getY(a + 1),
      far = p.getY(a + stride),
      corner = p.getY(a + stride + 1)
    return f + v <= 1
      ? h + f * (right - h) + v * (far - h)
      : corner + (1 - v) * (right - corner) + (1 - f) * (far - corner)
  }
  bed.setAttribute('color', new T.Float32BufferAttribute(shades, 3))
  const ground = (cave ? art.stone : wet || road ? art.sand : cliff ? art.sandstone : art.mud).clone()
  if (!cave && !cliff) {
    route.teardown.push(() => art.moss.dispose())
    ground.onBeforeCompile = (shader) => {
      shader.uniforms.moss = { value: art.moss }
      shader.fragmentShader =
        'uniform sampler2D moss;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `
        #include <map_fragment>
        float cover=1.-smoothstep(.44,1.05,vColor.r/max(vColor.g,.01));
        vec3 grass=texture2D(moss,vMapUv*.78).rgb;
        diffuseColor.rgb=mix(diffuseColor.rgb,grass*vec3(.63,.82,.74),cover*.89);
      `,
        )
    }
  }
  const earth = new T.Mesh(bed, ground)
  earth.receiveShadow = true
  scene.add(earth)
  if (cave) return
  const hills = patch(152, 85, (u, v) => {
    const x = 140 * (u - 0.5),
      s = (end + 60) * v - 3
    const f = ease(Math.max(Math.abs(x) - 10, s - end + 3) / 19)
    const y =
      -1.78 + f * (9.2 + noise(x * 0.17, s * 0.11) * 6.7 + noise(x * 0.24, s * 0.32) * 2 + noise(x * 0.8, s * 0.67))
    return vec(x, cliff && x > 1 ? -9 : y + (cliff ? 0.167 * s - 1.39 : 0), -s)
  })
  const foothills = new T.MeshStandardMaterial({ map: art.moss, color: 0x689562, roughness: 0.97 })
  const detail = hills.getAttribute('uv')
  for (let i = 0; i < detail.count; i++) detail.setXY(i, detail.getX(i) * 24, detail.getY(i) * 36)
  scene.add(new T.Mesh(hills, foothills))
}

export function instances(scene: T.Object3D, source: T.Mesh, matrices: T.Matrix4[], shadows = true) {
  const mesh = new T.InstancedMesh(source.geometry, source.material, matrices.length)
  matrices.forEach((m, i) => mesh.setMatrixAt(i, m))
  mesh.castShadow = mesh.receiveShadow = shadows
  scene.add(mesh)
  return mesh
}

export function transform(position: T.Vector3, yaw: number, x: number, y = x, z = x) {
  return new T.Matrix4().compose(position, new T.Quaternion().setFromAxisAngle(vec(0, 1), yaw), vec(x, y, z))
}

export function normalized(source: T.Mesh) {
  const g = source.geometry.clone().applyQuaternion(source.quaternion)
  g.computeBoundingBox()
  const size = g.boundingBox!.getSize(vec())
  const centre = g.boundingBox!.getCenter(vec())
  g.translate(-centre.x, -g.boundingBox!.min.y, -centre.z)
  g.scale(1 / size.x, 1 / size.y, 1 / size.z)
  return new T.Mesh(g, source.material)
}

// Pollen moves within the grove. Each mote drifts at its own speed.
function particles(route: Route) {
  const rng = random(812),
    dark = night(route.id)
  const pos = []
  for (let i = 0; i < route.end * 15 + 210; i++) {
    const s = rng() * (route.end + 7)
    pos.push(route.centre(s) + (rng() - 0.5) * 14, rng() ** 1.58 * 6 + route.height(0, s) + 0.16, -s)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  const t = { value: 0 }
  const mat = new T.PointsMaterial({
    map: route.halo,
    color: new T.Color(dark ? 2.2 : 1.7, 1.22, 0.37),
    size: dark ? 0.098 : 0.061,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    opacity: 0.78,
  })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.clock = t
    shader.vertexShader =
      'uniform float clock;\n' +
      shader.vertexShader
        .replace(
          '#include <begin_vertex>',
          `
      #include <begin_vertex>
      float a=clock*.74+position.z*3.;
      transformed+=vec3(.31*sin(a),.19*sin(a*1.51),.35*cos(a*.4));
    `,
        )
        .replace('gl_PointSize = size;', 'gl_PointSize = size * (.71+.36*cos(a*3.1));')
  }
  const motes = new T.Points(g, mat)
  route.scene.add(motes)
  const phase = rng() * tau
  route.animations.push((time) => (t.value = time + phase))
}
