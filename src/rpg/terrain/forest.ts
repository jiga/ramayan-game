import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { random, tau, vec } from '../../bow/art'
import { broadleaf, coconut } from '../../leap/forest'
import { trunk, fork, drooping, weatheredBark } from './trees'
import { normalized, transform } from '../../epic/trail/land'
import { texture } from '../../setu/materials'
import { bendPlant } from '../../setu/wind'
import { stoneMaps } from './path'
import { columns, rows, spacing, west, south, stride, springs, type Field } from './ground'
import type { Solid } from '../contract'
import canopy from '../../landscape/canopy.webp'
import rocks from '../../landscape/rocks.glb?url'
import fern from '../../landscape/fern.glb?url'
import brush from '../../landscape/brush.glb?url'

async function stock() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const [bark, leaves, boulder, plants, shrub] = await Promise.all([
    stoneMaps('bark'),
    texture(canopy, true),
    loader.loadAsync(rocks),
    loader.loadAsync(fern),
    loader.loadAsync(brush),
  ])
  const shapes = (group: T.Group) =>
    group.children.filter((p): p is T.Mesh<T.BufferGeometry, T.MeshStandardMaterial> => p instanceof T.Mesh)
  const stone = shapes(boulder.scene),
    fernShapes = shapes(plants.scene),
    small = shapes(shrub.scene)
  return { bark, leaves, stone, fernShapes, small }
}

// A convex patch of shade stays under a rock even beyond the moving shadow map.
function penumbra(shade: Float32Array, x: number, z: number, r: number, strength: number) {
  const n = Math.ceil(r / spacing)
  const ox = (x - west) / spacing,
    oz = (z - south) / spacing
  for (let i = Math.max(0, Math.round(ox) - n); i <= Math.min(columns, Math.round(ox) + n); i++)
    for (let j = Math.max(0, Math.round(oz) - n); j <= Math.min(rows, Math.round(oz) + n); j++) {
      const t = (((i - ox) ** 2 + (j - oz) ** 2) * spacing ** 2) / (r * r)
      if (t < 1) shade[j * stride + i] *= 1 - strength * (1 - t) ** 2
    }
}

// Copy each transform once. The meadow can reuse one matrix for every blade and flower.
export class Plants {
  private readonly local: T.Sphere
  private readonly sphere = new T.Sphere()
  matrices: Float32Array
  bounds: Float64Array
  length = 0

  constructor(src: T.Mesh, capacity = 512) {
    src.geometry.computeBoundingSphere()
    this.local = src.geometry.boundingSphere!
    this.matrices = new Float32Array(capacity * 16)
    this.bounds = new Float64Array(capacity * 4)
  }
  push(m: T.Matrix4) {
    const i = this.length++
    if (i * 4 === this.bounds.length) {
      const { matrices, bounds } = this
      this.matrices = new Float32Array(matrices.length * 2)
      this.bounds = new Float64Array(bounds.length * 2)
      this.matrices.set(matrices)
      this.bounds.set(bounds)
    }
    m.toArray(this.matrices, i * 16)
    this.sphere.copy(this.local).applyMatrix4(m)
    this.sphere.center.toArray(this.bounds, i * 4)
    this.bounds[i * 4 + 3] = this.sphere.radius + 2.5
  }
}

// The eye can only see plants inside a square of side 2r. Bound its population before allocating GPU buffers.
function layerCapacity(bounds: Float64Array, radius: number) {
  const total = bounds.length / 4
  if (total < 512) return total
  const tile = 8
  const width = Math.ceil((columns * spacing) / tile) + 1
  const height = Math.ceil((rows * spacing) / tile) + 1
  const plants = new Uint32Array(width * height)
  for (let i = 0; i < bounds.length; i += 4) {
    const x = T.MathUtils.clamp(1 + Math.floor((bounds[i] - west) / tile), 1, width - 1)
    const z = T.MathUtils.clamp(1 + Math.floor((bounds[i + 2] - south) / tile), 1, height - 1)
    plants[x + z * width]++
  }
  // Sum each square from the four corners of a prefix table. The extra tile covers partial overlaps.
  const span = Math.ceil((2 * radius) / tile) + 1
  let largest = 0
  for (let z = 1; z < height; z++) {
    const dz = Math.min(z, span) * width
    for (let x = 1; x < width; x++) {
      const i = x + z * width,
        dx = Math.min(x, span)
      plants[i] += plants[i - 1] + plants[i - width] - plants[i - 1 - width]
      largest = Math.max(largest, plants[i] - plants[i - dx] - plants[i - dz] + plants[i - dx - dz])
    }
  }
  return largest
}

// Cull individual plants before the draw. The second mesh holds only the shadow casters.
export function batches(scene: T.Scene, clock: { value: number }) {
  const margin = 8
  const anchor = vec(Infinity, 0, 0)
  const previous = vec(888, 0, 888),
    lastRay = vec(),
    direction = vec()
  const projection = new T.Matrix4(),
    frustum = new T.Frustum()
  const batches: ((eye: T.Vector3, refresh: boolean) => void)[] = []
  const animated = new Set<T.Material>()
  let eyeCamera: T.Camera
  let lastZoom = 0
  function emit(
    src: T.Mesh,
    sites: T.Matrix4[] | Plants,
    distance: number,
    cast: boolean,
    sway = false,
    lod?: T.Mesh,
    range = 32,
  ) {
    if (!sites.length) return
    const mat = src.material as T.MeshStandardMaterial
    let shadow: T.MeshDepthMaterial | undefined
    if (sway) {
      if (!animated.has(mat)) {
        animated.add(mat)
        const prior = mat.onBeforeCompile
        const cache = mat.customProgramCacheKey()
        bendPlant(mat, 'brush', clock)
        const wind = mat.onBeforeCompile
        mat.customProgramCacheKey = () => cache + '-brush'
        mat.onBeforeCompile = (s, renderer) => {
          prior.call(mat, s, renderer)
          wind.call(mat, s, renderer)
          // Fade leaves that would otherwise cross the lens on steep ground.
          s.fragmentShader = s.fragmentShader.replace(
            '#include <alphatest_fragment>',
            `
          diffuseColor.a*=smoothstep(.561,1.79,length(vViewPosition));
          #include <alphatest_fragment>
        `,
          )
        }
      }
      if (cast) {
        shadow = new T.MeshDepthMaterial({
          depthPacking: T.RGBADepthPacking,
          map: mat.map,
          alphaTest: mat.alphaTest,
          alphaMap: mat.alphaMap,
          side: mat.side,
        })
        bendPlant(shadow, 'brush', clock)
      }
    }
    const capacity = sites.length
    function layer(near: boolean, reach: number, geometry = src.geometry) {
      const draw = new T.InstancedMesh(geometry, mat, layerCapacity(bounds, reach))
      draw.name = src.name || mat.name
      draw.castShadow = near
      draw.receiveShadow = true
      draw.frustumCulled = false
      if (shadow) draw.customDepthMaterial = shadow
      draw.instanceMatrix.setUsage(T.DynamicDrawUsage)
      scene.add(draw)
      return draw
    }
    const plants = Array.isArray(sites) ? new Plants(src, capacity) : sites
    if (Array.isArray(sites)) for (const m of sites) plants.push(m)
    const bounds = plants.bounds.subarray(0, capacity * 4)
    const matrices = plants.matrices
    const sphere = new T.Sphere()
    const nearby = new Uint32Array(capacity)
    let count = 0
    const reach = (distance + margin) ** 2
    const detailRange = lod ? range : distance > 75 ? 27 : 14
    const distant = layer(false, distance, lod?.geometry)
    const close = cast || lod ? layer(cast, Math.min(distance, detailRange + 4)) : null
    const depthSq = distance * distance
    const outside = cast && close ? new Uint32Array(close.instanceMatrix.count) : null
    let visible = 0,
      total = 0
    if (outside && close) {
      // The sun and water can see plants behind the viewer. Only the player's view takes the shorter range.
      close.onBeforeRender = (_renderer, _scene, camera) => {
        close.count = camera === eyeCamera ? visible : total
      }
      close.onAfterRender = () => {
        close.count = total
      }
    }
    function append(group: T.InstancedMesh, i: number) {
      const offset = group.count++ * 16
      const dest = group.instanceMatrix.array
      for (let j = 0; j < 16; j++) dest[offset + j] = matrices[i * 4 + j]
    }
    function upload(layer: T.InstancedMesh) {
      layer.visible = layer.count > 0
      if (!layer.visible) return
      layer.instanceMatrix.clearUpdateRanges()
      layer.instanceMatrix.addUpdateRange(0, layer.count * 16)
      layer.instanceMatrix.needsUpdate = true
    }
    batches.push((eye, refresh) => {
      // This list includes every plant in range until the eye leaves the margin.
      if (refresh) {
        count = 0
        for (let i = 0; i < bounds.length; i += 4) {
          const dx = eye.x - bounds[i],
            dy = eye.y - bounds[i + 1],
            dz = eye.z - bounds[i + 2]
          if (dx * dx + dy * dy + dz * dz <= reach) nearby[count++] = i
        }
      }
      if (close) close.count = 0
      distant.count = 0
      let hidden = 0
      for (let n = 0; n < count; n++) {
        const i = nearby[n]
        sphere.center.fromArray(bounds, i)
        const d = eye.distanceToSquared(sphere.center)
        if (d > depthSq) continue
        sphere.radius = bounds[i + 3]
        const full = close && d < (detailRange + Math.min(4, sphere.radius * 0.51)) ** 2
        if (frustum.intersectsSphere(sphere)) append(full ? close : distant, i)
        else if (full && outside) outside[hidden++] = i
      }
      upload(distant)
      if (close) {
        visible = close.count
        if (outside) for (let k = 0; k < hidden; k++) append(close, outside[k])
        total = close.count
        upload(close)
      }
    })
  }
  return {
    emit,
    update(camera: T.Camera) {
      eyeCamera = camera
      camera.getWorldDirection(direction)
      const zoom = camera.projectionMatrix.elements[0]
      if (
        camera.position.distanceToSquared(previous) < 0.16 &&
        lastRay.distanceToSquared(direction) < 0.00066 &&
        Math.abs(lastZoom - zoom) < 0.008
      )
        return
      previous.copy(camera.position)
      lastRay.copy(direction)
      lastZoom = zoom
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      frustum.setFromProjectionMatrix(projection)
      const refresh = anchor.distanceToSquared(camera.position) >= margin * margin
      if (refresh) anchor.copy(camera.position)
      for (const update of batches) update(camera.position, refresh)
    },
  }
}
export type Planting = ReturnType<typeof batches>['emit']

// Keep the shade from the tree crowns beyond the detailed shadow map.
function canopyLight(field: Field, crowns: T.Matrix4[], sun: T.Vector3) {
  const light = new Float32Array(field.height.length).fill(1)
  const p = vec()
  for (const crown of crowns) {
    const { elements: m } = crown
    const width = Math.hypot(m[0], m[2])
    if (width < 1.25) continue
    for (const v of [0.2, 0.45, 0.7]) {
      p.set(0, v, 0).applyMatrix4(crown)
      const travel = (p.y - field.floor(p.x, p.z)) / sun.y
      if (travel < 0) continue
      p.addScaledVector(sun, -travel)
      const refine = (p.y - field.floor(p.x, p.z)) / sun.y
      p.addScaledVector(sun, -refine)
      penumbra(light, p.x, p.z, width * 0.84, 0.67)
    }
  }
  return light
}

export async function forest(
  field: Field,
  shade: Float32Array,
  solids: Solid[],
  emit: Planting,
  mobile: boolean,
  sun: T.Vector3,
) {
  const { floor, region, water, sample } = field
  const plain = region === 'ayodhya' || region === 'sarayu'
  const dense = region === 'dandaka'
  const sea = region === 'shore'
  const fire = region === 'lanka'
  const red = region === 'kishkindha'
  const jungle = dense || region === 'hermitage'
  const intensity = fire ? 0.053 : dense ? 0.938 : jungle ? 0.63 : red ? 0.45 : sea ? 0.26 : 0.24
  const [art, twigs] = await Promise.all([stock(), drooping(dense, red || fire)])
  const { bark, leaves } = art
  const rng = random(1103 + region.charCodeAt(0) * 61 + region.charCodeAt(3))
  bark.color.setHex(dense ? 0x74706d : 0xb3a699)
  weatheredBark(bark, field)
  const woods = [0, 1, 2, 3].map((style) => trunk(bark, style))
  const fronds = broadleaf(leaves)
  fronds.name = 'Canopy'
  // Blend highlights across the crown. A flat spray otherwise reflects the sun as one sheet.
  const { position, normal } = fronds.geometry.attributes
  const n = vec()
  for (let i = 0; i < position.count; i++) {
    n.fromBufferAttribute(position, i)
    n.y = 0.33 + 0.61 * n.y
    n.normalize()
    normal.setXYZ(i, n.x, n.y, n.z)
  }
  fronds.material.roughness = 0.96
  fronds.material.customProgramCacheKey = () => 'canopy'
  fronds.material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal = normalize(vNormal);',
    )
  }
  fronds.material.color.setHex(dense ? 0x78b396 : red ? 0xf6a338 : fire ? 0xbd6b40 : 0xb4cd82)
  fronds.material.emissiveIntensity = dense ? 0.126 : red ? 0.79 : 0.436
  fronds.material.alphaTest = 0.57
  const trunks = woods.map(() => [] as T.Matrix4[])
  const sprays = [[], []] as T.Matrix4[][]
  const crowns: T.Matrix4[] = [],
    high: T.Matrix4[] = [],
    palms: T.Matrix4[] = []
  const species = random(69926 + region.length)
  function reserved(x: number, z: number, r: number) {
    if (sea && z < -162 && Math.abs(x) < 21) return true
    if (sample(field.opening, x, z) < r + 0.133) return true
    if (floor(x, z) < water + 0.136) return true
    return solids.some((s) => (x - s.x) ** 2 + (z - s.z) ** 2 < (r + s.r + 0.3) ** 2)
  }
  function plant(x: number, z: number, scale: number, palm = false, style = Math.floor(4 * species())) {
    const r = scale * (palm ? 0.251 : style === 1 ? 0.344 : style === 0 ? 0.675 : 0.524)
    if (reserved(x, z, r)) return
    if (region === 'hermitage' && z < -20 && z > -52 && Math.abs(x) < 5.14) return
    const y = floor(x, z),
      yaw = rng() * tau
    if (palm) {
      const h = scale * 10.42
      palms.push(transform(vec(x, y - 0.19, z), yaw, h))
    } else {
      const frame = transform(vec(x, y - 0.097, z), yaw, scale, scale * (0.86 + 0.33 * rng()), scale)
      const wood = woods[style]
      trunks[style].push(frame)
      crowns.push(frame.clone().multiply(transform(wood.top.clone().add(vec(0, -1.74, 0)), yaw, 4.86, 5.14, 4.61)))
      for (const tip of wood.crowns) {
        const span = 2.96 + 2.23 * species()
        const center = tip.clone().add(vec(0, -1.18 - 0.61 * species(), 0))
        const m = transform(center, species() * tau, span, 2.99 + 1.38 * species(), span * 1.27)
        const crown = frame.clone().multiply(m)
        const [cx, cy, cz] = crown.elements.slice(12, 15)
        const path = sample(field.road, cx, cz)
        if (path < 4.7 || sample(field.opening, cx, cz) < 1.38) {
          crown.elements[13] = Math.max(cy, floor(cx, cz) + 4.14)
        }
        const join = tip.clone().applyMatrix4(frame)
        const spanY = crown.elements[13] + 0.51 * crown.elements[5] - join.y
        if (spanY > scale * 0.52) high.push(transform(join, yaw + tip.z, scale, spanY, scale))
        crowns.push(crown)
      }
      for (const { origin, yaw, radius } of wood.hangs) {
        const m = transform(origin, -yaw, radius, radius * (0.671 + 0.413 * species()), radius)
        const overhang = frame.clone().multiply(m)
        const [sx, sy, sz] = overhang.elements.slice(12, 15)
        const simple = species() < 0.68
        if (sample(field.opening, sx, sz) < 1.5 || sample(field.road, sx, sz) < 5.6 || sy < floor(sx, sz) + 2.36)
          continue
        sprays[0].push(overhang)
        if (simple) sprays[1].push(overhang)
      }
    }
    solids.push({ x, z, r, bottom: y - 0.45, top: y + scale * (palm ? 7.31 : 5.21) })
    penumbra(shade, x, z, r * 3.8, 0.79)
    penumbra(shade, x, z, r * 7.1, 0.33)
  }
  if (region === 'hermitage') {
    plant(-5.81, -10.35, 1.79, false, 0)
    plant(9.34, -8.72, 1.37, false, 3)
    plant(-10.12, -1.83, 1.86, false, 2)
    plant(10.48, 3.94, 1.93, false, 0)
    plant(11.84, -24.8, 1.91, false, 2)
    plant(-13.7, -32.41, 1.046, false, 1)
  }
  const gap = 8.83 - 2.92 * intensity
  for (let x = -103; x < 106; x += gap)
    for (let z = -207; z < 33; z += gap) {
      if (rng() > intensity) continue
      const px = x + (rng() - 0.5) * gap,
        pz = z + (rng() - 0.5) * gap
      if (plain && Math.abs(px) < 15) continue
      const palm = (sea && rng() < 0.81) || ((red || plain || fire) && rng() < 0.257)
      plant(px, pz, 0.68 + 1.55 * rng() ** 1.91, palm)
    }
  woods.forEach((wood, i) => emit(wood.near, trunks[i], mobile ? 81 : 123, true, false, wood.far, mobile ? 21 : 30))
  emit(fork(bark), high, mobile ? 81 : 123, true)
  emit(twigs.frond, sprays[0], mobile ? 28 : 45, false, true)
  emit(twigs.simple, sprays[1], mobile ? 17 : 28, false, true)
  const sunlight = canopyLight(field, crowns, sun)
  // The same leaf clusters grow in the shelter of the forest. Their height falls away at each trail.
  if (jungle || red || sea) {
    const seed = random(913 + region.length)
    const clusters = jungle ? 1910 : red ? 781 : 524
    for (let i = 0; i < clusters; i++) {
      const x = (seed() - 0.5) * 182
      const z = 22 - seed() * 219
      if (sample(field.opening, x, z) < 0.4 || (sea && z < -159)) continue
      const span = 1.17 + seed() ** 1.53 * 2.61
      const tilt = seed() * tau
      for (let j = 0; j < 4; j++) {
        const px = x + Math.cos(tilt) * j * span * 0.62 + (seed() - 0.5) * span
        const pz = z + Math.sin(tilt) * j * span * 0.62 + (seed() - 0.5) * span
        const h = floor(px, pz)
        const edge = sample(field.opening, px, pz)
        if (edge < 0 || h < water || sample(field.cover, px, pz) < 0.29) continue
        const w = span * (0.57 + 0.67 * seed())
        const rise = Math.min(0.62 + edge * 0.49, w * (0.36 + 0.383 * seed()))
        crowns.push(transform(vec(px, h - rise * 0.21, pz), tau * seed(), w, rise, w * (0.62 + 0.67 * seed())))
        penumbra(shade, px, pz, w * 0.89, 0.67)
      }
    }
  }
  emit(fronds, crowns, mobile ? 86 : 128, true, true)
  if (palms.length) emit(coconut(481), palms, mobile ? 74 : 114, true)
  const stoneKinds = [art.stone[0], art.stone[2], art.stone[5]]
  const stoneSites = stoneKinds.map(() => [] as T.Matrix4[])
  // Tumbled blocks gather beside the plunge pool, where the sheet breaks into spray.
  const spring = springs[region]
  if (spring) {
    const rockSeed = random(512)
    for (let i = 0; i < 23; i++) {
      const side = i % 2 === 0 ? -1 : 1
      const fraction = (i % 6) / 6
      const spread = (0.516 + 0.37 * rockSeed()) * spring.r
      const x = spring.x + side * spread,
        z = spring.z + spring.r * (0.771 + fraction * 1.01)
      const width = (0.141 + 0.318 * rockSeed()) * spring.r
      if (sample(field.opening, x, z) < width * 0.569) continue
      const y = floor(x, z),
        top = Math.max(water + 0.073, y) + width * (0.032 + rockSeed() * 0.376)
      const h = top - y + 0.37
      stoneSites[i % 3].push(transform(vec(x, y - 0.37, z), tau * rockSeed(), width, h, width * 0.81))
      solids.push({ x, z, r: width * 0.412, bottom: y - 0.37, top })
      penumbra(shade, x, z, width * 0.68, 0.883)
    }
  }
  for (let i = 0; i < (plain ? 295 : 658); i++) {
    const x = (rng() - 0.5) * 215,
      z = 31 - rng() * 245
    const big = red || fire || dense
    const w = 0.91 + rng() ** 2.4 * (big ? 8.24 : 4.72)
    const h = w * (0.36 + 0.45 * rng())
    if (reserved(x, z, w * 0.52)) continue
    const y = floor(x, z)
    const mat = transform(vec(x, y - h * 0.296, z), rng() * tau, w, h, w * 0.867)
    stoneSites[i % stoneSites.length].push(mat)
    solids.push({ x, z, r: w * 0.417, bottom: y - h * 0.54, top: y + h * 0.642 })
    penumbra(shade, x, z, w * 0.83, 0.935)
  }
  stoneKinds.forEach((model, i) => emit(normalized(model), stoneSites[i], mobile ? 67 : 112, true))
  const styles = [art.fernShapes[2], art.fernShapes[3], art.small[1]]
  const sites = styles.map(() => [] as T.Matrix4[])
  for (let i = 0; i < (jungle ? 8940 : fire ? 1200 : 4400); i++) {
    const x = (rng() - 0.5) * 186,
      z = 27 - rng() * 227,
      y = floor(x, z)
    const road = sample(field.road, x, z)
    if (road < 2.03 || sample(field.cover, x, z) < 0.31 || y < water - 0.1) continue
    if (sea && z < -164 && Math.abs(x) < 23) continue
    const opening = sample(field.opening, x, z)
    const j = rng() > 0.412 ? i % 2 : 2
    const size = (0.51 + 2.16 * rng() ** 2.1) * (opening < 0.8 ? 0.45 : 1)
    sites[j].push(transform(vec(x, y - 0.049, z), rng() * tau, size, size * (0.26 + 0.286 * rng()), size))
    if (size > 1) penumbra(shade, x, z, size * 0.647, 0.44)
  }
  styles.forEach((plant, j) => {
    const shape = normalized(plant)
    const m = plant.material
    m.map!.anisotropy = 4
    m.alphaTest = 0.393
    m.alphaToCoverage = true
    m.emissiveMap = m.map
    m.emissive.setRGB(0.16, 0.21, 0.102).multiplyScalar(dense ? 0.14 : 0.68)
    m.color.setHex(red || fire ? 0xe1a569 : 0xcee099)
    emit(shape, sites[j], mobile ? 29 : 53, true, true)
  })
  return sunlight
}
