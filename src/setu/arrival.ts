import * as T from 'three'
import { DECK, PI, seeded, smooth, TAU, v, type Materials } from './materials'

function marigolds(scene: T.Scene) {
  const petal = new T.PlaneGeometry(0.062, 0.091, 4, 5)
  const pos = petal.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      t = y / 0.091 + 0.5
    pos.setXYZ(i, x * (0.34 + 0.62 * Math.sin(t * 2.67)), y, 9 * x * x + 8 * y * y)
  }
  petal.computeVertexNormals()
  const material = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    roughness: 0.68,
    emissive: 0xf25910,
    emissiveIntensity: 0.46,
  })
  const flowers = new T.InstancedMesh(petal, material, 287)
  const rnd = seeded(2249)
  const launch = Array.from({ length: flowers.count }, (_, i) => {
    flowers.setColorAt(
      i,
      new T.Color().setHSL(0.025 + rnd() * 0.115, 0.936, 0.47 + rnd() * 0.22, T.SRGBColorSpace),
    )
    return {
      delay: rnd() * 1.36,
      side: i % 2 ? 1 : -1,
      phase: rnd() * TAU,
      spread: rnd() * 1.92,
      speed: 1.05 + rnd() * 3.15,
      lift: 0.19 + rnd() * 2.2,
    }
  })
  flowers.visible = false
  flowers.frustumCulled = false
  flowers.castShadow = true
  const m = new T.Object3D()
  scene.add(flowers)
  return (elapsed: number) => {
    flowers.visible = elapsed > 0 && elapsed < 3.77
    if (!flowers.visible) return
    for (const [i, p] of launch.entries()) {
      const t = Math.max(0, elapsed - p.delay)
      // Exact flight under gravity and linear air resistance. Damping depends on the petal's orientation.
      const drag = 1.28 + 0.254 * Math.sin(p.phase)
      const flight = (1 - Math.exp(-drag * t)) / drag
      const x = 6.31 - p.speed * flight
      const y = 2.31 + (p.lift + 4.15 / drag) * flight - (4.15 * t) / drag
      const z = p.side * (0.944 - p.spread * flight) + 0.093 * Math.sin(p.phase + 7 * t)
      const floor = Math.abs(z) > 0.745 ? 0.018 : DECK + Math.max(0, Math.floor((x - 4.93) / 0.079) + 1) * 0.07
      m.position.set(x, Math.max(floor + 0.014, y), z)
      if (y > floor) m.rotation.set(t * 6.7 + p.phase, t * 7.2 + z, p.phase + t * 8.1)
      else m.rotation.set(-PI / 2, 0, p.phase)
      m.scale.setScalar(smooth(t, 0, 0.11) * (1 - smooth(elapsed, 2.71, 3.66)) * 0.64)
      m.updateMatrix()
      flowers.setMatrixAt(i, m.matrix)
    }
    flowers.instanceMatrix.needsUpdate = true
  }
}

export function arrival(scene: T.Scene, asset: Materials, gold: T.MeshStandardMaterial) {
  const petals = marigolds(scene)
  const dark = new T.MeshStandardMaterial({
    map: asset.frieze,
    bumpMap: asset.frieze,
    bumpScale: 0.021,
    color: 0xbd7235,
    metalness: 0.43,
    roughness: 0.61,
  })
  const doors = [-1, 1].map((side) => {
    const hinge = new T.Group()
    hinge.position.set(6.582, 2.257, side * 0.384)
    const door = new T.Mesh(new T.BoxGeometry(0.056, 0.769, 0.381), dark)
    door.castShadow = door.receiveShadow = true
    door.position.z = -side * 0.191
    hinge.add(door)
    const studs = new T.InstancedMesh(new T.SphereGeometry(0.011, 7, 5), gold, 14)
    let k = 0
    for (let j = 0; j < 7; j++)
      for (const end of [0.023, 0.352])
        studs.setMatrixAt(k++, new T.Matrix4().makeTranslation(-0.031, j * 0.111 - 0.333, -side * end))
    const border = new T.Mesh(new T.BoxGeometry(0.021, 0.772, 0.032), gold)
    border.position.set(-0.037, 0, -side * 0.38)
    const ring = new T.Mesh(new T.TorusGeometry(0.042, 0.008, 6, 20), gold)
    ring.rotation.y = PI / 2
    ring.position.set(-0.054, 0.016, -side * 0.281)
    hinge.add(studs, border, ring)
    scene.add(hinge)
    return { hinge, side }
  })

  const shrine = new T.Group()
  shrine.position.set(7.175, 2.273, 0)
  shrine.rotation.y = -PI / 2
  const halo = new T.MeshStandardMaterial({
    color: 0xffbd3b,
    metalness: 0.7,
    roughness: 0.25,
    emissive: 0xff8c16,
    emissiveIntensity: 1,
  })
  const disk = new T.Mesh(new T.SphereGeometry(0.133, 32, 18), halo)
  disk.scale.z = 0.45
  const crown = new T.Mesh(new T.TorusGeometry(0.273, 0.009, 6, 64), halo)
  const ring = new T.Mesh(new T.TorusGeometry(0.165, 0.007, 6, 48), gold)
  const rays = new T.InstancedMesh(new T.ConeGeometry(0.019, 0.147, 6), halo, 24)
  const target = new T.Object3D()
  for (let i = 0; i < 24; i++) {
    const a = (i * TAU) / 24
    target.position.set(-Math.sin(a) * 0.214, Math.cos(a) * 0.214, 0)
    target.rotation.z = a
    target.scale.y = i % 2 ? 0.71 : 1.22
    target.updateMatrix()
    rays.setMatrixAt(i, target.matrix)
  }
  shrine.add(disk, crown, ring, rays)
  scene.add(shrine)
  const beacon = new T.PointLight(0xffa739, 0, 2.32, 1.75)
  beacon.position.set(6.82, 2.236, 0)
  scene.add(beacon)
  const oil = new T.PointLight(0xff9328, 0, 2.26, 1.82)
  scene.add(oil)

  const locations: T.Vector3[] = []
  for (let i = 0; i < 9; i++)
    for (const side of [-1, 1]) {
      const stair = i * 2 + 1
      locations.push(v(4.97 + stair * 0.079, DECK + (stair + 1) * 0.07 + 0.188, 0.722 * side))
    }
  const profile = [
    [0, -0.04],
    [0.031, -0.038],
    [0.016, -0.023],
    [0.033, -0.011],
    [0.063, 0.014],
    [0.065, 0.029],
    [0.058, 0.033],
    [0.048, 0.014],
    [0.0, 0.007],
  ]
  const cups = new T.InstancedMesh(
    new T.LatheGeometry(
      profile.map(([r, h]) => new T.Vector2(r, h)),
      16,
    ),
    gold,
    locations.length,
  )
  const flameGeo = new T.SphereGeometry(1, 9, 10)
  const attr = flameGeo.getAttribute('position')
  for (let i = 0; i < attr.count; i++) {
    const u = attr.getY(i) * 0.5 + 0.5
    attr.setXYZ(i, attr.getX(i) * (1.17 - u) + 0.352 * u * u, 2 * u, attr.getZ(i) * (1.17 - u))
  }
  const fire = new T.InstancedMesh(
    flameGeo,
    new T.MeshBasicMaterial({ color: new T.Color(9.8, 2.86, 0.278) }),
    locations.length,
  )
  fire.frustumCulled = false
  locations.forEach((p, i) => cups.setMatrixAt(i, new T.Matrix4().makeTranslation(p.x, p.y, p.z)))
  scene.add(cups, fire)
  return (time: number, untilArrival: number) => {
    const light = smooth(untilArrival, -1.69, -1.07)
    const open = smooth(untilArrival, -0.858, 0.26)
    const sweep = smooth(untilArrival, -1.56, -0.056)
    petals(untilArrival + 0.94)
    for (const { hinge, side } of doors) hinge.rotation.y = -side * open * 1.51
    halo.emissiveIntensity = 0.41 + open * 6.2
    beacon.intensity = open * (1.87 + 0.24 * Math.sin(time * 5.36))
    oil.position.set(4.913 + 1.44 * sweep, 0.687 + 1.31 * sweep, 0)
    oil.intensity = light * (1.08 + 0.1 * Math.cos(time * 9))
    for (const [i, p] of locations.entries()) {
      const phase = time * 14.7 + i * 1.251
      const lit = smooth(untilArrival - Math.floor(i / 2) * 0.108, -1.67, -1.38)
      target.position.copy(p)
      target.position.y += 0.019
      target.rotation.set(0.133 * Math.sin(phase), 0, 0.136 + 0.159 * Math.sin(phase * 0.64))
      target.scale.set(0.02, 0.051 + 0.016 * Math.sin(phase), 0.023).multiplyScalar(lit)
      target.updateMatrix()
      fire.setMatrixAt(i, target.matrix)
    }
    fire.instanceMatrix.needsUpdate = true
  }
}
