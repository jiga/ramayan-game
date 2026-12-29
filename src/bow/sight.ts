import * as T from 'three'
import { paint, tau, vec } from './art'
import { solution, type Fireball } from './physics'
import { anchorAt } from '../rama/stance'

export type Point = { x: number; y: number }
export function project(point: T.Vector3, camera: T.PerspectiveCamera) {
  const p = point.clone().project(camera)
  return { x: p.x * 0.5 + 0.5, y: 0.5 - p.y * 0.5 }
}
export function radiusPx(ball: Fireball, camera: T.PerspectiveCamera, height: number) {
  return (
    (height * ball.radius * camera.projectionMatrix.elements[5] * 0.5) /
    Math.max(1, -ball.position.clone().applyMatrix4(camera.matrixWorldInverse).z)
  )
}
export function sight(scene: T.Scene) {
  const map = paint(192, 192, (c) => {
    c.translate(96, 96)
    c.shadowColor = '#170822'
    c.shadowBlur = 7
    c.strokeStyle = c.fillStyle = '#fffff1'
    c.lineWidth = 3.7
    for (let i = 0; i < 4; i++) {
      c.rotate(tau / 4)
      c.beginPath()
      c.arc(0, 0, 52, -0.38, 0.38)
      c.stroke()
      c.beginPath()
      c.moveTo(62, 0)
      c.lineTo(79, -4.7)
      c.lineTo(86, 0)
      c.lineTo(79, 4.7)
      c.closePath()
      c.fill()
    }
    c.beginPath()
    c.arc(0, 0, 4.1, 0, tau)
    c.fill()
  })
  const mount = new T.Group()
  const ring = new T.Sprite(new T.SpriteMaterial({ map, depthWrite: false, depthTest: false }))
  const meter = new T.Mesh(
    new T.RingGeometry(0.345, 0.37, 96, 1, 0, tau),
    new T.MeshBasicMaterial({ color: 0xa6f5ff, transparent: true, depthWrite: false, depthTest: false }),
  )
  meter.rotation.z = Math.PI / 2
  const dots = new T.InstancedMesh(
    new T.CircleGeometry(1, 12),
    new T.MeshBasicMaterial({
      color: 0xaff9ff,
      depthWrite: false,
      depthTest: false,
      transparent: true,
      opacity: 0.82,
    }),
    7,
  )
  const point = new T.Object3D()
  dots.frustumCulled = false
  dots.renderOrder = 10
  meter.renderOrder = 11
  ring.renderOrder = 12
  mount.add(dots, ring, meter)
  scene.add(mount)
  let width = 1,
    height = 1

  const target = (
    camera: T.PerspectiveCamera,
    balls: Fireball[],
    aim: Point,
    charge: number,
    padding: number,
    time = 0,
  ) => {
    let best: Fireball | undefined
    let closest = Infinity
    for (const b of balls) {
      const p = project(b.position, camera)
      const distance = Math.hypot(width * (p.x - aim.x), height * (p.y - aim.y))
      if (distance <= radiusPx(b, camera, height) + padding && distance < closest) {
        closest = distance
        best = b
      }
    }
    const ray = vec(aim.x * 2 - 1, 1 - aim.y * 2, 0.5)
      .unproject(camera)
      .sub(camera.position)
      .normalize()
    // The right cheek lies beside the camera ray. Move the bow around the
    // eyes and solve again, so aiming also works across the shoulder.
    const point = camera.position.clone().addScaledVector(ray, 36)
    const free = ray.clone()
    for (let i = 0; i < 6; i++) free.subVectors(point, anchorAt(free, charge, time)).normalize()
    if (!best) return { direction: free, center: aim, gaze: point }
    let nock = anchorAt(free, charge, time)
    let prediction = solution(nock, best, charge)
    for (let j = 0; j < 3 && prediction; j++) {
      nock = anchorAt(prediction.direction, charge, time)
      prediction = solution(nock, best, charge)
    }
    if (!prediction) return { direction: free, center: aim, gaze: point }
    const center = project(best.position, camera)
    const radius = radiusPx(best, camera, height)
    // Preserve aim error at the edge. The guide compensates for target motion and gravity.
    const weighting = closest / Math.max(1, radius + padding)
    const residual = ray.sub(best.position.clone().sub(camera.position).normalize())
    const allowance = (best.radius / prediction.point.distanceTo(nock)) * 0.94 * weighting
    const direction = prediction.direction.add(residual.clampLength(0, allowance)).normalize()
    const future = project(prediction.point, camera)
    return {
      direction,
      center,
      gaze: best.position,
      lock: { id: best.id, radius, future, seconds: prediction.seconds },
    }
  }
  return {
    target,
    resize(w: number, h: number) {
      width = w
      height = h
    },
    draw(camera: T.PerspectiveCamera, aim: ReturnType<typeof target>, charge: number, visible: boolean) {
      mount.visible = visible
      if (!visible) return
      const scale = (2 * 0.175) / camera.projectionMatrix.elements[5]
      mount.position.set(0, 0, -0.175).applyQuaternion(camera.quaternion).add(camera.position)
      mount.quaternion.copy(camera.quaternion)
      const local = (p: Point) => vec((p.x - 0.5) * camera.aspect * scale, (0.5 - p.y) * scale)
      const center = local(aim.center)
      const px = scale / height
      ring.position.copy(center)
      ring.material.color.setHex(aim.lock ? 0x67ebff : 0xfff6d1)
      ring.scale.setScalar(px * (aim.lock ? Math.min(142, 4 * aim.lock.radius + 22) : 58))
      meter.position.copy(center)
      meter.scale.copy(ring.scale)
      meter.geometry.setDrawRange(0, Math.floor(charge * 96) * 6)
      meter.visible = charge > 0
      dots.visible = !!aim.lock && charge > 0
      if (aim.lock && dots.visible) {
        const future = local(aim.lock.future)
        for (let j = 0; j < 7; j++) {
          point.position.lerpVectors(center, future, (j + 1) / 7)
          point.scale.setScalar(px * (j === 6 ? 3 : 1.32))
          point.updateMatrix()
          dots.setMatrixAt(j, point.matrix)
        }
        dots.instanceMatrix.needsUpdate = true
      }
    },
  }
}
