import * as T from 'three'
import { random, tau, vec } from '../../bow/art'
import type { Flight } from '../flight'

// Sundara 5.1.53–55 places flowers on Hanuman at takeoff. The wind shakes them off over the sea.
export function blossoms(scene: T.Scene, hero: T.Group, camera: T.Camera) {
  let skin!: T.SkinnedMesh
  hero.traverse((n) => {
    if (n instanceof T.SkinnedMesh && n.material.name === 'Skin') skin = n
  })
  const rng = random(5155)
  const { position, normal, skinIndex, skinWeight, color } = skin.geometry.attributes
  const fixed = new Set(['ShoulderL', 'ShoulderR', 'ElbowL', 'ElbowR', 'Spine'])
  const candidates: number[] = []
  for (let i = 0; i < position.count; i++) {
    if (skinWeight.getX(i) < 0.94 || color.getX(i) < 0.61) continue
    const back = normal.getY(i) * 0.766 + normal.getZ(i) * 0.643
    if (back > 0.54 && fixed.has(skin.skeleton.bones[skinIndex.getX(i)].name)) candidates.push(i)
  }
  const pins: { i: number; p: T.Vector3 }[] = []
  for (let attempt = 0; candidates.length && attempt < 280 && pins.length < 14; attempt++) {
    const i = candidates[Math.floor(rng() * candidates.length)]
    const p = vec().fromBufferAttribute(position, i)
    if (pins.some((f) => f.p.distanceToSquared(p) < 0.061 ** 2)) continue
    pins.push({ i, p })
  }
  const flowers = pins.map(({ i, p }) => ({
    i,
    joint: skin.skeleton.bones[skinIndex.getX(i)],
    drop: 0.054 + 0.441 * rng(),
    out: Math.sign(p.x) * (2.19 + 3.46 * rng()),
    spin: (rng() - 0.5) * 16,
    lift: 0.37 + rng() * 2.41,
    angle: tau * rng(),
    size: 0.029 + 0.023 * rng(),
    start: vec(),
    velocity: vec(),
    rotation: new T.Quaternion(),
    free: false,
  }))
  const geometry = new T.BufferGeometry()
  const xyz: number[] = [],
    shade: number[] = [],
    faces: number[] = []
  for (let j = 0; j < 5; j++) {
    const a = (tau * j) / 5,
      r = Math.cos(a),
      s = Math.sin(a)
    for (let row = 0; row <= 4; row++)
      for (let col = 0; col <= 3; col++) {
        const v = row / 4,
          u = (2 * col) / 3 - 1
        const reach = 0.024 + v * (1 - 0.079 * u * u)
        const along = 0.487 * u * Math.sin(0.077 + 2.94 * v) ** 0.71
        const first = xyz.length / 3
        xyz.push(r * reach - s * along, s * reach + r * along, 0.229 * v * v + 0.143 * u * u * v)
        shade.push(1, 0.51 + 0.49 * v, 0.11 + 0.89 * v)
        if (row < 4 && col < 3) faces.push(first, first + 4, first + 1, first + 1, first + 4, first + 5)
      }
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(shade, 3))
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  const petals = new T.InstancedMesh(
    geometry,
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.74 }),
    flowers.length,
  )
  petals.name = 'Blossoms from Mahendra'
  petals.frustumCulled = false
  petals.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const dye = [0xffe5bd, 0xe54637, 0xffa01a, 0xf8bc91]
  for (let i = 0; i < flowers.length; i++) petals.setColorAt(i, new T.Color(dye[i % dye.length]))
  scene.add(petals)
  const up = vec(0, 0, 1),
    n = vec(),
    view = vec(),
    leaf = new T.Object3D()
  const smooth = T.MathUtils.smoothstep
  return (pilot: Flight) => {
    if (pilot.elapsed > 1.32) {
      petals.visible = false
      return
    }
    hero.updateWorldMatrix(true, false)
    hero.updateMatrixWorld(true)
    camera.getWorldDirection(view)
    for (let k = 0; k < flowers.length; k++) {
      const f = flowers[k]
      const age = Math.max(0, pilot.elapsed - f.drop)
      if (!f.free) {
        n.fromBufferAttribute(normal, f.i).transformDirection(f.joint.matrixWorld)
        skin.getVertexPosition(f.i, f.start).applyMatrix4(skin.matrixWorld).addScaledVector(n, 0.005)
        f.rotation.setFromUnitVectors(up, n)
        if (age > 0) {
          f.velocity.set(f.out + pilot.vx, pilot.vy + f.lift, -0.78 * pilot.speed)
          f.free = true
        }
      }
      // Integrate gravity and linear air resistance from the instant each blossom leaves the skin.
      const drag = 3.22,
        flight = (1 - Math.exp(-drag * age)) / drag
      leaf.position.copy(f.start).addScaledVector(f.velocity, flight)
      leaf.position.y -= (9.81 * (age - flight)) / drag
      leaf.quaternion.copy(f.rotation)
      leaf.rotateZ(f.angle + age * f.spin)
      leaf.rotateX(age * (7.4 + 0.74 * f.spin))
      const depth = n.subVectors(leaf.position, camera.position).dot(view)
      leaf.scale.setScalar(f.size * (1 - smooth(age, 0.53, 0.82)) * smooth(depth, 1.9, 3.47))
      leaf.updateMatrix()
      petals.setMatrixAt(k, leaf.matrix)
    }
    petals.instanceMatrix.needsUpdate = true
  }
}
