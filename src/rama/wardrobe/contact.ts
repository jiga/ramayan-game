import * as T from 'three'

/** Segment-shaped collision volumes follow the live rig. Their radii taper toward the wrists. */
export function bodyContact(root: T.Group) {
  const joint = (name: string) => root.getObjectByName(name)!
  const shoulder = joint('ShoulderL'),
    elbow = joint('ElbowL'),
    wrist = joint('WristL')
  const chest = joint('Chest'),
    waist = joint('Waist'),
    torso = joint('Torso')
  const collar = new T.Vector3(),
    upper = new T.Vector3(),
    lower = new T.Vector3(),
    hand = new T.Vector3()
  const ribs = new T.Vector3(),
    belt = new T.Vector3(),
    back = new T.Vector3()
  const caseShape = joint('RamaBody').userData.quiver as [number, number, number, number][]
  const barrel = caseShape.map(() => new T.Vector3())
  function capsule(a: T.Vector3, b: T.Vector3, ra: number, rb: number) {
    const axis = new T.Vector3()
    const offset = new T.Vector3(),
      push = new T.Vector3()
    let inverse = 0
    const span = new T.Box3()
    const reach = Math.max(ra, rb)
    return {
      refresh() {
        inverse = 1 / Math.max(1e-9, axis.subVectors(b, a).lengthSq())
        span.min.copy(a).min(b).addScalar(-reach)
        span.max.copy(a).max(b).addScalar(reach)
      },
      project(p: T.Vector3, last: T.Vector3) {
        if (!span.containsPoint(p)) return
        const t = T.MathUtils.clamp(offset.subVectors(p, a).dot(axis) * inverse, 0, 1)
        const radius = T.MathUtils.lerp(ra, rb, t)
        offset.addScaledVector(axis, -t)
        const rr = offset.lengthSq()
        if (rr >= radius * radius) return
        offset.normalize()
        p.addScaledVector(offset, radius - Math.sqrt(rr))
        push.subVectors(p, last)
        push.addScaledVector(offset, -push.dot(offset))
        p.addScaledVector(push, -0.192)
      },
    }
  }
  const colliders = [
    capsule(upper, lower, 0.105, 0.065),
    capsule(lower, hand, 0.068, 0.044),
    capsule(collar, upper, 0.119, 0.113),
    capsule(ribs, belt, 0.165, 0.171),
    capsule(ribs, back, 0.156, 0.138),
    ...barrel.slice(1).map((end, i) => capsule(barrel[i], end, caseShape[i][3], caseShape[i + 1][3])),
  ]
  function update() {
    upper.setFromMatrixPosition(shoulder.matrixWorld)
    lower.setFromMatrixPosition(elbow.matrixWorld)
    hand.setFromMatrixPosition(wrist.matrixWorld)
    ribs.setFromMatrixPosition(chest.matrixWorld)
    collar.copy(ribs).lerp(upper, 0.71)
    belt.set(-0.112, -0.633, 0.099).applyMatrix4(waist.matrixWorld)
    back.subVectors(upper, collar).multiplyScalar(0.72).add(ribs)
    for (let i = 0; i < barrel.length; i++) barrel[i].fromArray(caseShape[i]).applyMatrix4(torso.matrixWorld)
    for (const c of colliders) c.refresh()
  }
  function project(p: T.Vector3, last: T.Vector3) {
    for (const c of colliders) c.project(p, last)
  }
  return { update, project }
}
