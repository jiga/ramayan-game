// Run against the development server. Measure the posed skin in world space, before projection.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const page = await browser.newPage()
  await page.routeWebSocket(/.*/, () => {})
  await page.goto(process.env.GAME_URL || 'http://127.0.0.1:5363/?test', { waitUntil: 'domcontentloaded' })
  const stats = await page.evaluate(async () => {
    const [T, { createArcher }, { createWeapon }, { loadSurfaces }, { haloMap }] = await Promise.all([
      import('/node_modules/three/build/three.core.js'),
      import('/src/rama/archer.ts'),
      import('/src/bow/weapon.ts'),
      import('/src/bow/surfaces.ts'),
      import('/src/bow/art.ts'),
    ])
    const [actor, surfaces] = await Promise.all([createArcher(), loadSurfaces()])
    const bow = createWeapon(new T.Scene(), haloMap(), surfaces, actor)
    const node = (name) => actor.root.getObjectByName(name)
    const face = node('Rama · face and neck')
    const links = node('RamaBody').userData.collar ?? []
    let skin
    actor.root.children[0].traverse((part) => {
      if (part.isSkinnedMesh && part.material.name === 'RamaSkin') skin = part
    })
    const p = new T.Vector3(),
      q = p.clone(),
      a = p.clone(),
      b = p.clone()
    const point = (mesh, i, out) => mesh.getVertexPosition(i, out).applyMatrix4(mesh.matrixWorld)
    const up = new T.Vector3(0, 1, 0),
      direction = p.clone()
    const bone = new T.Matrix4(),
      source = new T.Vector4(),
      posed = source.clone(),
      part = source.clone()
    const normalMatrix = new T.Matrix3(),
      delta = p.clone()

    // Use the same morph weights and bone transforms as the vertex shader. A normal has no translation.
    function normal(mesh, i, out) {
      const { attributes, morphAttributes, morphTargetsRelative } = mesh.geometry
      out.fromBufferAttribute(attributes.normal, i)
      if (morphAttributes.normal) {
        const weights = mesh.morphTargetInfluences
        if (!morphTargetsRelative) out.multiplyScalar(1 - weights.reduce((x, y) => x + y, 0))
        for (let j = 0; j < weights.length; j++) {
          if (weights[j]) out.addScaledVector(delta.fromBufferAttribute(morphAttributes.normal[j], i), weights[j])
        }
      }
      if (mesh.isSkinnedMesh) {
        source.set(out.x, out.y, out.z, 0).applyMatrix4(mesh.bindMatrix)
        posed.set(0, 0, 0, 0)
        for (let j = 0; j < 4; j++) {
          const w = attributes.skinWeight.getComponent(i, j)
          if (!w) continue
          bone.fromArray(mesh.skeleton.boneMatrices, 16 * attributes.skinIndex.getComponent(i, j))
          posed.addScaledVector(part.copy(source).applyMatrix4(bone), w)
        }
        posed.applyMatrix4(mesh.bindMatrixInverse)
        out.set(posed.x, posed.y, posed.z)
      }
      if (out.lengthSq() < 1e-10) throw new Error('A collar vertex has no normal.')
      return out.applyNormalMatrix(normalMatrix.getNormalMatrix(mesh.matrixWorld))
    }

    // Eye spacing sets a central band for the chin. The neck and the hair must not extend the head measurement.
    function dimensions() {
      const left = node('Rama · eye -1').getWorldPosition(p)
      const right = node('Rama · eye 1').getWorldPosition(q)
      const spacing = left.distanceTo(right)
      const eyes = left.clone().lerp(right, 0.5)
      const skull = face.getWorldQuaternion(new T.Quaternion()).invert()
      const ears = new T.Box3(),
        cranium = new T.Box3()
      let top = -Infinity,
        chin = Infinity,
        ground = Infinity
      for (let i = 0; i < face.geometry.attributes.position.count; i++) {
        point(face, i, p)
        top = Math.max(top, p.y)
        p.sub(eyes).applyQuaternion(skull)
        if (Math.abs(p.x) < spacing * 0.45 && p.z < spacing * 0.22) chin = Math.min(chin, p.y)
        if (p.y > spacing * 0.19) cranium.expandByPoint(p)
        if (Math.abs(p.y) < spacing && Math.abs(p.x) > spacing * 1.27) ears.expandByPoint(p)
      }
      if (ears.isEmpty()) throw new Error('No outer ear landmarks on the head.')
      for (let i = 0; i < skin.geometry.attributes.position.count; i++) ground = Math.min(ground, point(skin, i, p).y)
      const ear = ears.getCenter(a).applyQuaternion(skull.invert()).add(eyes)
      const width = node('ShoulderL').getWorldPosition(p).distanceTo(node('ShoulderR').getWorldPosition(q))
      const shoulders = p.lerp(q, 0.5)
      const forward = new T.Vector3(1, 0, 0).applyQuaternion(node('Chest').getWorldQuaternion(new T.Quaternion()))
      const height = cranium.max.y - chin
      const collar = new T.Box3()
      for (const [i] of links) collar.expandByPoint(point(face, i, b))
      return {
        stature: top - ground,
        height,
        breadth: cranium.max.x - cranium.min.x,
        heads: (top - ground) / height,
        shoulderSpan: width,
        eyeDrop: eyes.y - shoulders.y,
        earOffset: ear.sub(shoulders).dot(forward),
        collarWidth: collar.getSize(b).z,
      }
    }

    let clock = 0,
      poses = 0,
      gap = 0,
      maxAngle = 0
    const directionAt = (yaw, pitch) => direction.set(0, Math.sin(pitch), -Math.cos(pitch)).applyAxisAngle(up, yaw)
    function sample(dt, load, prepared = 1) {
      clock += dt
      bow.align(dt, clock, direction, load, undefined, prepared)
      actor.root.updateMatrixWorld(true)
      skin.skeleton.update()
      for (const [headIndex, bodyIndex] of links) {
        gap = Math.max(gap, point(face, headIndex, p).distanceTo(point(skin, bodyIndex, q)))
        maxAngle = Math.max(maxAngle, normal(face, headIndex, a).angleTo(normal(skin, bodyIndex, b)))
      }
      poses++
    }
    directionAt(0, 0)
    sample(0, 1)
    const shape = dimensions()
    for (const [yaw, pitch] of [
      [0, 0],
      [-0.62, -0.29],
      [0.62, 0.29],
    ]) {
      directionAt(yaw, pitch)
      for (let i = 0; i <= 18; i++) sample(1 / 120, 0, i / 18)
      for (let i = 1; i <= 96; i++) sample(1 / 120, i / 96)
      bow.fire(1)
      for (let i = 0; i < 120 && !bow.ready; i++) sample(i < 12 ? 1 / 600 : 1 / 120, 0)
      if (!bow.ready) throw new Error('The bow did not reset.')
    }
    actor.dispose()
    return {
      shape,
      poses,
      links: links.length,
      headIds: new Set(links.map((v) => v[0])).size,
      bodyIds: new Set(links.map((v) => v[1])).size,
      gapMm: gap * 1000,
      normalDegrees: T.MathUtils.radToDeg(maxAngle),
    }
  })
  console.log(JSON.stringify(stats, null, 2))
  assert(
    stats.links === 128 && stats.headIds === 128 && stats.bodyIds === 128,
    'Expected one complete, paired collar loop.',
  )
  assert(stats.gapMm < 0.1, 'The collar separates during the shot.')
  assert(stats.normalDegrees < 6, 'Head and torso normals break the shading at the collar.')
  // Broad art checks for this adult figure. These are not clinical or population limits.
  const { heads, height, breadth, shoulderSpan, eyeDrop, earOffset, collarWidth } = stats.shape
  const between = (value, lower, upper, label) =>
    assert(value >= lower && value <= upper, label + ' outside the expected range: ' + value)
  between(heads, 6.7, 8.05, 'Stature in head lengths')
  between(breadth / height, 0.52, 0.82, 'Head breadth relative to height')
  between(shoulderSpan / height, 1.43, 2.25, 'Shoulder span relative to head height')
  between(eyeDrop / height, 0.65, 1.16, 'Eye to shoulder height')
  between(earOffset / height, -0.12, 0.5, 'Head offset ahead of shoulders')
  between(collarWidth / breadth, 0.56, 1.08, 'Neck width relative to head breadth')
} finally {
  await browser.close()
}
