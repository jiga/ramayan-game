import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { random, tau, vec } from '../../bow/art'
import { Batch, patch } from '../../bow/shape'
import { texture } from '../../setu/materials'
import { normalized } from '../../epic/trail/land'
import { yieldToBrowser } from '../../scheduling'
import { type Field, rough } from './ground'
import { Plants, type Planting } from './forest'
import type { Solid } from '../contract'

const maps = import.meta.glob<string>('./maps/*.{webp,glb}', { eager: true, import: 'default', query: '?url' })

async function plant(name: 'marigold' | 'sorrel' | 'star' | 'sedge' | 'stump', index: number) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const src = './maps/' + name
  const [file, map, normal, alpha] = await Promise.all([
    loader.loadAsync(maps[src + '.glb']),
    texture(maps[src + '.webp'], true, false),
    texture(maps[src + '-normal.webp'], false, false),
    name === 'stump' ? null : texture(maps[src + '-alpha.webp'], false, false),
  ])
  const shape = normalized(file.scene.children[index] as T.Mesh)
  const mat = new T.MeshStandardMaterial({
    map,
    normalMap: normal,
    roughness: 0.831,
    side: alpha ? T.DoubleSide : T.FrontSide,
    alphaMap: alpha,
    alphaTest: alpha ? 0.4 : 0,
    alphaToCoverage: !!alpha,
  })
  mat.name = name
  return new T.Mesh(shape.geometry, mat)
}

function blades(field: Field, clock: { value: number }, player: T.Vector3, distance: number) {
  const rng = random(92966)
  const vertices: number[] = [],
    colors: number[] = [],
    indices: number[] = [],
    normal: number[] = []
  const dry = field.region === 'lanka' || field.region === 'kishkindha',
    shade = field.region === 'dandaka'
  const pale = field.region === 'sarayu'
  const tone = new T.Color()
  for (let i = 0; i < 43; i++) {
    const angle = tau * rng(),
      radius = 0.494 * Math.sqrt(rng())
    const x = Math.cos(angle) * radius,
      z = Math.sin(angle) * radius
    const h = 0.144 + 0.298 * rng()
    const a = angle + 0.6 * rng()
    const lean = 0.192 + 0.84 * rng()
    const half = 0.0055 + 0.01 * rng()
    const dx = Math.sin(a),
      dz = Math.cos(a)
    tone.setHSL(
      (dry ? 0.09 : shade ? 0.285 : 0.168) + 0.066 * rng(),
      0.34 + rng() * 0.4,
      0.317 + 0.226 * rng() + (pale ? 0.05 : 0),
      T.SRGBColorSpace,
    )
    const n = vertices.length / 3
    for (let j = 0; j < 5; j++) {
      const u = j < 2 ? 0 : j < 4 ? 0.541 : 1
      const w = j === 4 ? 0 : ((j % 2) * 2 - 1) * half * (1 - 0.56 * u)
      vertices.push(
        x + w * dz + dx * h * lean * u * u,
        h * (u - 0.251 * u * u) - 0.024,
        z - w * dx + dz * h * lean * u * u,
      )
      normal.push(dx * 0.43, 0.92, dz * 0.43)
      const light = 0.113 + 1.67 * u
      colors.push(tone.r * light, tone.g * light, tone.b * light)
    }
    indices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2, n + 2, n + 3, n + 4)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  const mat = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true })
  mat.name = 'Grasses'
  mat.customProgramCacheKey = () => 'deccan-grass'
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      foot: { value: player },
      clock,
      extent: { value: distance },
      luster: { value: shade ? 0.33 : 1.0 },
    })
    s.vertexShader =
      'uniform vec3 foot; uniform float clock,extent,luster; varying vec3 gold;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 anchor=instanceMatrix[3].xyz;
      float h=max(0.,position.y/.342);
      float gust=sin(.73*anchor.x+.46*anchor.z-clock*2.1)+.57*cos(1.93*anchor.z+clock*4.13);
      vec2 offset=anchor.xz-foot.xz;
      float d=length(anchor-foot);
      float sway=gust*h*h*.046;
      vec3 world=(instanceMatrix*vec4(transformed,1.)).xyz;
      vec3 press=vec3(offset.x,0.,offset.y);
      float bend=1.-smoothstep(.153,.842,d);
      vec3 force=(vec3(sway,-.45*abs(sway),sway*.55)+bend*h*(press*.38-vec3(0.,.112,0.)));
      transformed+=force*mat3(instanceMatrix);
      float range=distance(cameraPosition,anchor);
      float shelter=max(1.-smoothstep(.67,1.92,range),smoothstep(extent-11.,extent-1.,range));
      transformed.y-=h*.42*shelter;
      float rim=pow(max(0.,dot(normalize(world-cameraPosition),normalize(vec3(.29,.16,-1.)))),3.);
      vec3 light=mix(vec3(.14,.22,.11),vec3(.621,.524,.153),rim);
      gold=.747*luster*color*(light+vec3(.087,.056,.041)*sin(.23*world.x+.313*world.z));
    `,
      )
    s.fragmentShader =
      'varying vec3 gold;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      outgoingLight+=gold;
      #include <opaque_fragment>
    `,
      )
  }
  return new T.Mesh(geo, mat)
}

// Beyond a few pixels, one curved flower head carries the same colour and alpha as the whole plant.
function farPetal(pale: boolean) {
  const [x, y, width, radius] = pale ? [0.668, 0.557, 0.216, 0.256] : [0.173, 0.716, 0.316, 0.178]
  const bud = patch(2, 2, (u, t) =>
    vec((u - 0.5) * 2 * radius, 0.841 - t * 0.112 + 0.186 * (u - 0.5) ** 2, (0.5 - t) * radius * 1.68),
  )
  const uv = bud.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, x + width * (uv.getX(i) - 0.5), y + width * (uv.getY(i) - 0.5))
  return new T.Mesh(bud)
}

async function mulch(field: Field) {
  const [map, alphaMap] = await Promise.all([
    texture(maps['./maps/leaves.webp'], true),
    texture(maps['./maps/leaves-alpha.webp']),
  ])
  const b = new Batch(),
    rng = random(1974)
  const mat = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    roughness: 0.563,
    map,
    alphaMap,
    alphaTest: 0.51,
    alphaToCoverage: true,
  })
  mat.name = 'Fallen leaves'
  const red = field.region === 'kishkindha' || field.region === 'lanka'
  const bloom = field.region === 'ayodhya' || field.region === 'sarayu'
  const tint = bloom
    ? [0xff8f25, 0xf5c530, 0x9d3116, 0xeb5b17]
    : red
      ? [0xb84a15, 0x9e2511, 0xf99925, 0xeecd43]
      : [0x8a511b, 0xc88e2b, 0xcca249, 0x7b6221, 0x756120]
  for (let i = 0; i < 11; i++) {
    const h = 0.081 + 0.086 * rng(),
      w = h * (0.221 + rng() * 0.096)
    const leaf = patch(2, 3, (u, v) =>
      vec((u - 0.5) * w * 2.31, 0.001 + v * v * 0.011 + (u - 0.5) ** 2 * 0.008, h * (v - 0.5)),
    )
    const uv = leaf.attributes.uv
    for (let k = 0; k < uv.count; k++)
      uv.setXY(k, ((i % 5) + 0.04 + 0.921 * uv.getX(k)) / 5, 0.522 + 0.463 * uv.getY(k))
    leaf.rotateY(rng() * tau).translate((rng() - 0.5) * 0.43, rng() * 0.008, (rng() - 0.5) * 0.37)
    b.add(mat, leaf, new T.Color(tint[i % tint.length]).multiplyScalar(5.6))
  }
  return b.build('Leaf litter', false).children[0] as T.Mesh
}

async function scree() {
  const map = await texture(maps['./maps/soil.webp'], true)
  const mat = new T.MeshStandardMaterial({ roughness: 0.716, vertexColors: true, map })
  mat.name = 'Gravel'
  const b = new Batch(),
    rng = random(759)
  for (let i = 0; i < 7; i++) {
    const r = 0.017 + 0.036 * rng() ** 2.4
    const g = new T.IcosahedronGeometry(r, 0)
    const normals = g.attributes.normal
    const vertices = g.attributes.position
    for (let i = 0; i < normals.count; i++)
      normals.setXYZ(i, vertices.getX(i) / r, vertices.getY(i) / r, vertices.getZ(i) / r)
    g.scale(0.784 + rng(), 0.3 + rng() * 0.43, 0.678 + rng() * 0.45)
      .rotateY(rng() * tau)
      .translate((rng() - 0.5) * 0.52, 0.005, (rng() - 0.5) * 0.56)
    b.add(mat, g, new T.Color([0xabacaf, 0xb2b7c6, 0x9a9c9b, 0x91989f][i % 4]).multiplyScalar(2.14), 0.19, 0.21)
  }
  return b.build('Gravel', false).children[0] as T.Mesh
}

export async function meadow(
  field: Field,
  solids: Solid[],
  emit: Planting,
  mobile: boolean,
  clock: { value: number },
  player: T.Vector3,
) {
  const { floor, sample, water, region } = field
  const fire = region === 'lanka',
    red = region === 'kishkindha',
    sea = region === 'shore'
  const plain = region === 'ayodhya' || region === 'sarayu'
  const dark = region === 'dandaka'
  const [litter, grit, sedge, star, marigold, sorrel, stump] = await Promise.all([
    mulch(field),
    scree(),
    plant('sedge', 1),
    plant('star', 0),
    plant('marigold', 1),
    plant('sorrel', 1),
    plant('stump', 0),
  ])
  const rng = random(43112 + region.charCodeAt(3))
  const range = mobile ? 30 : 48
  const grass = blades(field, clock, player, range)
  const green = new Plants(grass),
    leaves = new Plants(litter),
    debris = new Plants(grit),
    stumps = new Plants(stump)
  const mixes = [sedge, star, marigold, sorrel]
  const sites = mixes.map((model) => new Plants(model))
  const tilt = new T.Matrix4(),
    p = new T.Vector3(),
    n = new T.Vector3()
  const normal = vec(0, 1, 0),
    up = new T.Quaternion(),
    yaw = new T.Quaternion()
  function site(x: number, y: number, z: number, w: number, h: number, align = 1) {
    n.set(
      (floor(x - 0.19, z) - floor(x + 0.19, z)) * align,
      0.38,
      (floor(x, z - 0.19) - floor(x, z + 0.19)) * align,
    ).normalize()
    up.setFromUnitVectors(normal, n)
    yaw.setFromAxisAngle(normal, rng() * tau)
    return tilt.compose(p.set(x, y, z), up.multiply(yaw), n.set(w, h, w))
  }
  const density = fire ? 0.23 : plain ? 0.676 : 1
  // A dense meadow can take several frames. Keep the seed local and let input run between batches.
  let deadline = performance.now() + 8
  for (let j = 0; j < 145000 * density; j++) {
    if (j % 1024 === 0 && performance.now() >= deadline) {
      await yieldToBrowser()
      deadline = performance.now() + 8
    }
    const x = (rng() - 0.5) * 183,
      z = -201 + 229 * rng()
    const y = floor(x, z)
    if (y < water - 0.18 || (sea && z < -164 && Math.abs(x) < 23)) continue
    const trail = sample(field.road, x, z)
    const width = sample(field.cover, x, z)
    const color = sample(field.paved, x, z)
    if ((trail < 2.296 || color > 0.5) && rng() < 0.326) {
      if (rng() < 0.53) {
        const size = 0.641 + 1.01 * rng()
        leaves.push(site(x, y + 0.003, z, size, size))
      } else {
        const size = 0.66 + 0.782 * rng()
        debris.push(site(x, y, z, size, size))
      }
    }
    if (trail < 1.31 || rng() > width * 0.946 + 0.041 || color > 0.57) continue
    const body = sample(field.opening, x, z)
    const thick = rough(x * 0.183, z * 0.183, 9.123) + 0.52 * rough(x * 0.921, z * 0.921, 31.674)
    const wild = Math.max(0, Math.min(1, 0.611 + thick * 0.92))
    const scale = body < -0.3 ? 0.765 : 1.067
    if (rng() < 0.487 + 0.586 * wild) {
      const h = (0.634 + 1.12 * wild) * scale * (0.637 + 0.563 * rng())
      green.push(site(x, y, z, 1.023 + 0.412 * rng(), h))
      if (trail < 5.6 && rng() < 0.827) {
        const px = x + rng() - 0.5,
          pz = z + rng() - 0.5
        green.push(site(px, floor(px, pz), pz, 1.1, h * 0.788))
      }
    }
    if (rng() < 0.113 + 0.286 * wild) {
      const h = (0.32 + 0.46 * wild) * scale * (0.592 + 0.627 * rng())
      sites[0].push(site(x, y - 0.017, z, h * 1.132, h, 0.37))
    }
    if (rng() < 0.023 * wild && body > -0.81 && trail > 3.47) {
      const w = 0.928 + 1.72 * wild * rng()
      sites[3].push(site(x, y - 0.09, z, w, w * 0.633, 0.46))
    }
    if (!fire && rng() < 0.046 * (plain ? 2 : 1) && trail < 19) {
      const key = dark || rng() > 0.47 ? 1 : 2
      for (let k = 0; k < 6 + 10 * rng(); k++) {
        const tx = x + (rng() - 0.5) * 1.47,
          tz = z + (rng() - 0.5) * 1.29
        const size = 0.34 + 0.335 * rng()
        sites[key].push(site(tx, floor(tx, tz) - 0.012, tz, size * 0.897, size, 0.314))
      }
    }
    if (rng() < 0.0012 && body > 1.3) {
      const w = 0.73 + 0.847 * rng()
      if (solids.some((s) => (s.x - x) ** 2 + (s.z - z) ** 2 < (s.r + 0.76) ** 2)) continue
      const h = w * (0.417 + 0.354 * rng())
      stumps.push(site(x, y - 0.18, z, w, h, 0.29))
      solids.push({ x, z, r: w * 0.296, bottom: y - 0.33, top: y + h * 0.69 })
    }
  }
  await yieldToBrowser()
  const lightGrass = new T.Mesh(grass.geometry.clone(), grass.material)
  lightGrass.geometry.setDrawRange(0, 13 * 9)
  emit(grass, green, range, false, false, lightGrass, mobile ? 9 : 14)
  emit(litter, leaves, mobile ? 15 : 21, false)
  emit(grit, debris, mobile ? 13 : 19, false)
  emit(stump, stumps, mobile ? 23 : 39, true)
  mixes.forEach((plant, i) => {
    const mat = plant.material
    mat.color.setHex(i === 1 ? (dark ? 0xb7e5ff : 0xfff5cb) : i === 2 ? 0xffc980 : fire || red ? 0xeba857 : 0xbad18a)
    mat.emissiveMap = mat.map
    if (i === 1 || i === 2) {
      mat.emissive.setRGB(1.516, 1.192, 0.644)
      mat.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `
          #include <emissivemap_fragment>
          float petal=smoothstep(.035,.256,sampledDiffuseColor.r);
          totalEmissiveRadiance*=mix(vec3(.12),vec3(1.31,.823,.56),petal);
        `,
        )
      }
    } else mat.emissive.setRGB(0.214, 0.291, 0.119).multiplyScalar(dark ? 0.21 : 0.92)
    const distant = i === 1 || i === 2 ? farPetal(i === 1) : undefined
    emit(plant, sites[i], i === 0 ? (mobile ? 24 : 35) : range - 1, i === 3, true, distant, mobile ? 7 : 11)
  })
}
