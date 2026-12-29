import {
  BufferAttribute,
  DirectionalLight,
  InstancedMesh,
  Mesh,
  OrthographicCamera,
  type BufferGeometry,
  type Camera,
  type Scene,
} from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { surfaceKey } from './projection'
import projection from './projection.bin?url'

type Range = { full: number; indirect: number }

// Each triangle list points at the real animated vertices. Use the shorter list in mirrors and shadows.
export async function prepareViews(scene: Scene, eye: Camera) {
  const [data] = await Promise.all([fetch(projection).then((reply) => reply.arrayBuffer()), MeshoptDecoder.ready])
  const size = new DataView(data).getUint32(0, true)
  const index: Record<string, [number, number, number]> = JSON.parse(
    new TextDecoder().decode(new Uint8Array(data, 4, size)),
  )
  const ranges = new Map<BufferGeometry, Range>()
  const archer = new Set<number>()
  scene.getObjectByName('Rama')?.traverse((n) => archer.add(n.id))
  // The bridge hides its occupants from the sea beneath it.
  const deck = new Set(archer)
  for (const guard of scene.getObjectsByProperty('name', 'Vanara')) guard.traverse((n) => deck.add(n.id))
  let sun: DirectionalLight | undefined
  function pack(geometry: BufferGeometry) {
    const known = ranges.get(geometry)
    if (known) return known
    const source = geometry.index
    if (!source || source.count < 930 || geometry.drawRange.count !== Infinity) return
    const item = index[surfaceKey(geometry)]
    if (!item) return
    const [offset, length, indirect] = item
    const full = source.count
    const Type = geometry.attributes.position.count > 65535 ? Uint32Array : Uint16Array
    const triangles = new Type(full + indirect)
    triangles.set(source.array)
    const dest = new Uint8Array(triangles.buffer, full * Type.BYTES_PER_ELEMENT)
    MeshoptDecoder.decodeIndexBuffer(
      dest,
      indirect,
      Type.BYTES_PER_ELEMENT,
      new Uint8Array(data, 4 + size + offset, length),
    )
    geometry.setIndex(new BufferAttribute(triangles, 1))
    geometry.setDrawRange(0, full)
    const range = { full, indirect }
    ranges.set(geometry, range)
    return range
  }
  scene.traverse((node) => {
    if (node.layers.isEnabled(0) && (!(node instanceof Mesh) || !deck.has(node.id))) node.layers.enable(7)
    if (node instanceof DirectionalLight && node.castShadow) {
      if (node.shadow.camera.far > 10) sun = node
      const size = node.shadow.camera.far > 10 ? 1536 : 1280
      node.shadow.mapSize.setScalar(size)
      return
    }
    if (!(node instanceof Mesh) || Array.isArray(node.material)) return
    const geometry = node.geometry as BufferGeometry
    const range = pack(geometry)
    if (!range) return
    const { full, indirect } = range
    const hero = archer.has(node.id)
    const keep = hero && geometry.attributes.position.count < 30000 && !(node instanceof InstancedMesh)
    const before = node.onBeforeRender
    node.onBeforeRender = function (renderer, world, camera, shape, material, group) {
      before.call(this, renderer, world, camera, shape, material, group)
      // Retain the full portrait, fingers and face even under sustained load.
      const fine = (scene.userData.renderScale ?? 1) >= 0.9 || (hero && (scene.userData.portrait || keep))
      if (camera === eye && fine) geometry.setDrawRange(0, full)
      else geometry.setDrawRange(full, indirect)
    }
    const cast = node.onBeforeShadow
    // The two short-range lights cannot reach distant cliffs or towers.
    const distant =
      node instanceof InstancedMesh &&
      node.parent === scene &&
      (() => {
        node.computeBoundingBox()
        return !!node.boundingBox && node.boundingBox.max.z < -12
      })()
    node.onBeforeShadow = function (renderer, object, camera, light, shape, material, group) {
      cast.call(this, renderer, object, camera, light, shape, material, group)
      geometry.setDrawRange(full, distant && light instanceof OrthographicCamera && light.far < 10 ? 0 : indirect)
    }
    // Collision queries run between frames and must always hit the full surface.
    const after = node.onAfterRender
    node.onAfterRender = function (...args) {
      geometry.setDrawRange(0, full)
      after.apply(this, args)
    }
    const finish = node.onAfterShadow
    node.onAfterShadow = function (...args) {
      geometry.setDrawRange(0, full)
      finish.apply(this, args)
    }
  })
  const last = eye.position.clone(),
    rotation = eye.quaternion.clone()
  let previous = -1,
    alternate = false
  return (time: number) => {
    const overBridge = Math.abs(eye.position.x) < 1.8 && Math.abs(eye.position.z) < 3.2
    scene.userData.overBridge = overBridge
    // With a steady camera, update one mirror per frame. Water motion still advances every tick.
    const reuse =
      scene.userData.renderScale < 0.9 &&
      overBridge &&
      !scene.userData.portrait &&
      time > previous &&
      time - previous < 0.082 &&
      last.distanceToSquared(eye.position) < 0.001 &&
      rotation.angleTo(eye.quaternion) < 0.018
    alternate = !alternate
    scene.userData.reuse = reuse ? (alternate ? 'sea' : 'pools') : undefined
    if (sun) sun.shadow.autoUpdate = !reuse || alternate
    previous = time
    last.copy(eye.position)
    rotation.copy(eye.quaternion)
  }
}
