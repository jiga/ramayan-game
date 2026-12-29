import * as T from 'three'

const tau = 2 * Math.PI

function seedGeometry() {
  const geo = new T.SphereGeometry(1, 36, 26)
  const p = geo.getAttribute('position')
  const colors = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const a = Math.atan2(x, z) + 0.128 * Math.sin(y * 11)
    const pit = Math.pow(0.5 + 0.5 * Math.sin(a * 6), 7)
    const texture = Math.sin(28 * x + 4 * Math.sin(y * 7)) * Math.cos(18 * y + z * 7) * Math.cos(16 * z + x * 7)
    const r = 1 + (0.086 * texture - 0.098 * pit) * (1 - y * y)
    p.setXYZ(i, x * r, y * (r * 0.94), z * r)
    const shade = 0.84 + texture * 0.348 - pit * 0.446
    colors.push(shade, shade, shade)
  }
  geo.computeVertexNormals()
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  return geo
}

export function ornaments(root: T.Group) {
  const gold = new T.MeshStandardMaterial({ metalness: 0.91, roughness: 0.265, color: 0xffc565 })
  const antique = new T.MeshStandardMaterial({ metalness: 0.76, roughness: 0.334, color: 0xbd6a1d })
  const seeds = new T.InstancedMesh(
    seedGeometry(),
    new T.MeshStandardMaterial({ vertexColors: true, color: 0x4a2514, roughness: 0.38 }),
    58,
  )
  const spacer = new T.InstancedMesh(new T.SphereGeometry(1, 10, 7), antique, 58)
  const dummy = new T.Object3D()
  let idx = 0
  for (const [count, rx, rz, h, offset] of [
    [30, 0.063, 0.073, 0.098, 0],
    [28, 0.06, 0.068, 0.112, 0.5],
  ]) {
    for (let i = 0; i < count; i++) {
      const a = ((i + offset) * tau) / count
      dummy.position.set(rx * Math.cos(a), h - 0.014 * Math.sin(a) + 0.001 * Math.cos(5 * a), 0.112 + rz * Math.sin(a))
      dummy.rotation.set(a * 2.19, a, a * 3)
      dummy.scale.setScalar(0.006 + 0.00048 * Math.sin(a * 7.1))
      dummy.updateMatrix()
      seeds.setMatrixAt(idx, dummy.matrix)
      seeds.setColorAt(idx, new T.Color().setScalar(0.81 + 0.237 * Math.sin(a * 2.6)))
      const b = a + (0.5 * tau) / count
      dummy.position.set(rx * Math.cos(b), h - 0.014 * Math.sin(b) + 0.001 * Math.cos(5 * b), 0.112 + rz * Math.sin(b))
      dummy.scale.setScalar(0.00186)
      dummy.updateMatrix()
      spacer.setMatrixAt(idx++, dummy.matrix)
    }
  }
  root.add(seeds, spacer)

  const stud = new T.SphereGeometry(1, 26, 20)
  const petals = new T.SphereGeometry(1, 9, 5)
  const earrings = [-1, 1].map((sign) => {
    const seat = new T.Group()
    seat.position.set(0.0744 * sign, -0.0375, 0.06515)
    seat.rotation.y = sign * 2.08
    root.add(seat)
    const drop = new T.Group()
    function gem(parent: T.Group, mat: T.Material, y: number, z: number, r: number, ry: number, depth: number) {
      const part = new T.Mesh(stud, mat)
      part.position.set(0, y, z)
      part.scale.set(r, ry, depth)
      parent.add(part)
    }
    gem(seat, antique, 0, 0, 0.00447, 0.00529, 0.00361)
    gem(seat, gold, 0.00051, 0.0021, 0.00347, 0.00463, 0.00275)
    drop.position.set(0, -0.0041, 0.00081)
    seat.add(drop)
    const link = new T.Mesh(new T.TorusGeometry(0.00271, 0.000585, 7, 24), gold)
    link.position.set(0, -0.00229, 0.00036)
    link.rotation.y = 0.65
    drop.add(link)
    const medallion = new T.Group()
    medallion.position.set(0, -0.0134, 0.00059)
    drop.add(medallion)
    gem(medallion, antique, 0, 0, 0.00731, 0.00838, 0.00232)
    gem(medallion, gold, 0, 0.0027, 0.00319, 0.00381, 0.00271)
    const cord = new T.Mesh(new T.TorusGeometry(0.00725, 0.00062, 9, 6), gold)
    cord.position.z = 0.00195
    cord.rotation.z = Math.PI / 6
    cord.scale.x = 1.154
    const granules = new T.Mesh(new T.TorusGeometry(0.00468, 0.00051, 8, 28), gold)
    granules.position.z = 0.00261
    medallion.add(granules)
    medallion.add(cord)
    const flutes = new T.InstancedMesh(petals, gold, 16)
    for (let j = 0; j < 16; j++) {
      const a = (tau * j) / 16
      dummy.position.set(-0.00543 * Math.sin(a), 0.00628 * Math.cos(a), 0.00227)
      dummy.rotation.set(0.31, 0, a)
      dummy.scale.set(0.00085, 0.00108, 0.00092)
      dummy.updateMatrix()
      flutes.setMatrixAt(j, dummy.matrix)
    }
    medallion.add(flutes)
    gem(medallion, antique, -0.00915, 0, 0.00187, 0.00177, 0.00164)
    gem(medallion, gold, -0.0109, 0, 0.00128, 0.00185, 0.00126)
    return { drop, seat, center: new T.Vector3(), last: new T.Vector3(), ready: false }
  })
  const down = new T.Vector3(0, -1, 0),
    pivot = new T.Vector3(),
    direction = new T.Vector3(),
    velocity = new T.Vector3()
  const orientation = new T.Quaternion(),
    inverse = new T.Quaternion()
  return (dt: number, t: number, recoil: number) => {
    for (const e of earrings) {
      e.drop.getWorldPosition(pivot)
      e.seat.getWorldQuaternion(orientation)
      if (!e.ready || e.center.distanceTo(pivot) > 0.08) {
        e.center.copy(pivot).addScaledVector(down, 0.0134)
        e.last.copy(e.center)
        e.ready = true
      }
      if (dt > 0) {
        velocity.subVectors(e.center, e.last).multiplyScalar(Math.exp(-6.4 * dt))
        e.last.copy(e.center)
        e.center.add(velocity)
        e.center.y -= 9.81 * dt * dt
        e.center.x -= dt * dt * (0.47 + 0.21 * Math.sin(t * 3.8))
        e.center.z += 0.9 * recoil * dt * dt
      }
      // Project the hanging part onto its link. A stop keeps it clear of the cheek.
      direction.subVectors(e.center, pivot).normalize().applyQuaternion(inverse.copy(orientation).invert())
      direction
        .set(
          T.MathUtils.clamp(direction.x, -0.52, 0.52),
          Math.min(-0.72, direction.y),
          T.MathUtils.clamp(direction.z, 0.07, 0.48),
        )
        .normalize()
      e.drop.quaternion.setFromUnitVectors(down, direction)
      e.center.copy(pivot).addScaledVector(direction.applyQuaternion(orientation), 0.0134)
    }
  }
}
