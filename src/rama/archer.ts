import * as T from 'three'
import { createRamaBody } from './body'
import { createHead } from './head'
import { skinLighting } from './skin'
import { createHands } from './hands'

export async function createArcher(volume?: T.Data3DTexture, deferSilk = false) {
  const [body, head, hands] = await Promise.all([createRamaBody(), createHead(), createHands()])
  hands.matchSkin(body.root)
  head.matchSkin(body.root)
  head.followArm(body.drawArm)
  const root = new T.Group()
  root.name = 'Rama'
  root.add(body.root, head.root, hands.group)
  const disposeSkin = volume ? await skinLighting(root, hands.skin.map, volume) : undefined
  const grip = new T.Vector3(),
    hook = new T.Vector3()
  const eye = new T.Vector3(0, 0, -1)
  function pose(
    dt: number,
    t: number,
    pitch: number,
    gripPosition: T.Vector3,
    drawPosition: T.Vector3,
    slope: number,
    draw: number,
    recoil: number,
    sinceRelease: number,
    target?: T.Vector3,
    orientation?: T.Quaternion,
    tilt = 0,
    hookPitch = 0,
  ) {
    head.root.rotation.x = pitch
    const q = head.root.quaternion
    grip.copy(gripPosition).applyQuaternion(q)
    hook.copy(drawPosition).applyQuaternion(q)
    hands.pose(orientation ?? q, grip, hook, sinceRelease, slope, tilt, hookPitch)
    body.pose(hands.leftWrist, hands.rightWrist, draw, t, pitch, sinceRelease, root.rotation.y)
    if (!deferSilk) body.display()
    if (target) {
      eye
        .subVectors(target, root.position)
        .applyQuaternion(root.quaternion.clone().invert())
        .applyQuaternion(q.clone().invert())
        .sub(head.skull.position)
        .normalize()
    } else eye.set(0, 0, -1)
    head.update(dt, t, draw, recoil, eye)
  }
  function measure() {
    const world = (v: T.Vector3) => root.localToWorld(v.clone()).toArray()
    return {
      eye: world(head.skull.position.clone().applyQuaternion(head.root.quaternion)),
      grip: world(grip),
      hook: world(hook),
      leftWrist: world(hands.leftWrist),
      rightWrist: world(hands.rightWrist),
      leftElbow: world(body.elbows.left),
      rightElbow: world(body.elbows.right),
    }
  }
  return {
    root,
    pose,
    display: body.display,
    measure,
    dispose() {
      head.dispose()
      disposeSkin?.()
    },
  }
}
export type Archer = Awaited<ReturnType<typeof createArcher>>
