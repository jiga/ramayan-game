import * as T from 'three'
import { createArcher } from '../../rama/archer'
import { deckHeight } from '../../bow/physics'
import { createWeapon } from '../../bow/weapon'
import { loadPaint } from '../../rama/paint'
import { sootField } from '../../bow/fire'
import { loadSurfaces } from '../../bow/surfaces'
import { glow, vec as v, random, tau } from '../../bow/art'
import { createSita } from '../trail/sita'
import { plus, smooth, rounded, type Hall } from './hall'
import { place } from './art'

// A released limb still unbends. Follow the carving's joints to find its centre and contact with the dais.
function brokenLimb(node: T.Object3D, upper: boolean) {
  const joints = node.children.filter((part) => part instanceof T.Bone)
  const center = v()
  function centroid() {
    center.setScalar(0)
    for (const bone of joints) center.add(bone.position)
    return center.divideScalar(joints.length).multiply(node.scale)
  }
  const position = centroid().clone().applyQuaternion(node.quaternion).add(node.position)
  const velocity = upper ? v(1.21, 1.86, 0.39) : v(1.47, 0.31, 0.81)
  const spin = upper ? v(-1.51, 0.23, -4.63) : v(1.97, -0.46, 5.16)
  const axis = v(),
    rotation = new T.Quaternion()
  const p = v(),
    point = v()
  let clearance = Infinity,
    hit = false
  function step(dt: number) {
    position.addScaledVector(velocity, dt)
    position.y -= 4.905 * dt * dt
    velocity.y -= 9.81 * dt
    rotation.setFromAxisAngle(axis.copy(spin).normalize(), spin.length() * dt)
    node.quaternion.premultiply(rotation).normalize()
    const pivot = centroid()
    let inertia = 0
    clearance = Infinity
    for (const [j, bone] of joints.entries()) {
      p.copy(bone.position).multiply(node.scale).sub(pivot).applyQuaternion(node.quaternion)
      inertia += p.lengthSq()
      const radius = 0.03 - (0.019 * j) / joints.length
      const height = position.y + p.y - radius
      if (height < clearance) {
        clearance = height
        point.copy(p)
      }
    }
    let impact = 0
    if (clearance < 0) {
      position.y -= clearance
      clearance = 0
      const normalSpeed = velocity.y + spin.z * point.x - spin.x * point.z
      if (normalSpeed < 0) {
        const inv = joints.length / inertia
        const impulse = (-(hit ? 1.05 : 1.29) * normalSpeed) / (1 + (point.x ** 2 + point.z ** 2) * inv)
        velocity.y += impulse
        spin.x -= point.z * impulse * inv
        spin.z += point.x * impulse * inv
        const drag = Math.exp(-0.69 * impulse)
        velocity.x *= drag
        velocity.z *= drag
        spin.multiplyScalar(Math.sqrt(drag))
        if (!hit) impact = -normalSpeed
        hit = true
      }
    }
    node.position.copy(position).sub(pivot.applyQuaternion(node.quaternion))
    return impact
  }
  return { step, state: () => ({ hit, clearance: rounded(clearance), position: position.toArray().map(rounded) }) }
}

export async function mithila(h: Hall) {
  const { host, scene, camera } = h
  const field = sootField()
  const [actor, paint, materials, sita] = await Promise.all([
    createArcher(field, true),
    loadPaint(),
    loadSurfaces(),
    createSita('standing'),
  ])
  const stage = new T.Scene()
  scene.add(stage)
  const bow = createWeapon(stage, h.halo, materials, actor, true)
  paint(actor.root)
  stage.position.set(-0.27, -deckHeight, 0)
  stage.rotation.y = -2.198
  const site = place(scene, sita.root, 1.044, 0.004, -1.22)
  site.rotation.y = -0.546
  const rim = new T.DirectionalLight(0xffb274, 1.825)
  rim.position.set(-0.37, 1.57, -1.81)
  scene.add(rim)
  const key = new T.DirectionalLight(0xffeecc, 0.84)
  key.position.set(1.4, 2, 3)
  scene.add(key)
  const backdrop = new T.Mesh(new T.PlaneGeometry(80, 33), new T.MeshBasicMaterial({ map: materials.sky, fog: false }))
  backdrop.position.set(0, 5.6, -26)
  scene.add(backdrop)
  scene.environmentIntensity = 0.42
  h.art.jade.roughness = 0.7
  h.art.jade.clearcoat = 0.085
  const shade = place(scene, new T.PointLight(0x8fbdff, 7, 6, 2), 0.21, 2.94, 1.233)
  shade.castShadow = false
  scene.fog = new T.FogExp2(0x724351, 0.032)
  const stoneLight = new T.PointLight(0x66edff, 0, 1.7)
  scene.add(stoneLight)
  const hinge = glow(h.halo, 0x77efff, 0.452)
  scene.add(hinge)
  const burst = new T.InstancedMesh(
    new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({ color: new T.Color(4, 1.61, 0.218) }),
    127,
  )
  burst.frustumCulled = false
  scene.add(burst)
  burst.visible = false
  const rng = random(778)
  const cast = Array.from({ length: burst.count }, () => {
    const a = rng() * tau,
      speed = 1.04 + rng() * 4
    return v(Math.cos(a) * speed, Math.sin(a) * speed, (rng() - 0.52) * speed)
  })
  const dust = new T.Object3D()
  const intervals: [[number, number], [number, number], [number, number]] = [
    [0.38, 0.72],
    [0.61, 0.84],
    [0.855, 1],
  ]
  const phase = ['Lift the bow', 'Set the string', 'Bend the bow']
  let attempt = 0,
    round = 0,
    pressed = '',
    began = 0,
    strength = 0,
    cool = 0,
    misses = 0,
    brokenAt = -1,
    shotTime = 0,
    draw = 0,
    lift = 0.06
  const heading = v(0, 0, -1)
  const splinters: ReturnType<typeof brokenLimb>[] = []
  const origin = v()
  function press(source: string) {
    if (pressed || h.finished || h.time < cool) return
    pressed = source
    began = h.time
    host.sound('draw', 0.73 + 0.09 * round)
  }
  function release(source: string) {
    if (pressed !== source) return
    pressed = ''
    if (h.finished) return
    const [min, max] = intervals[round]
    attempt++
    if (strength < min || strength > max) {
      misses++
      host.sound('hurt', 0.79)
      host.flash(strength < min ? 'Too soon' : 'Too far')
      if (misses >= 4)
        h.finish(
          false,
          'A steadier hand',
          'Hold the bow until the moving line enters the gold band. Release inside it.',
          0.55,
        )
    } else {
      round++
      if (round === 3) {
        brokenAt = h.time
        origin.copy(bow.grip.localToWorld(v()))
        for (const [i, node] of bow.limbs.entries()) {
          scene.attach(node)
          splinters.push(brokenLimb(node, i === 0))
        }
        bow.fire(1)
        host.sound('rumble', 1.16)
        host.sound('gate', 0.52)
        for (const off of [-0.18, 0, 0.18]) h.flashAt(origin.clone().add(v(0, off, 0)), 0xffcb57)
        h.finish(true, 'Thunder in Mithila', 'The great bow has broken.', 2.47)
      } else {
        host.sound('chime', 0.71 + 0.16 * round)
        host.flash(round === 1 ? 'Lifted' : 'String set')
      }
    }
    strength = 0
    cool = h.time + 0.285
  }
  const action = h.play({
    update(dt) {
      const time = h.time
      const snap = brokenAt < 0 ? 0 : time - brokenAt
      const stageIndex = Math.min(round, 2)
      const [min, max] = intervals[stageIndex]
      const wave = pressed ? (time - began) * (0.81 + 0.089 * round) : 0
      strength = 1 - Math.abs((wave % 2) - 1)
      const good = strength >= min && strength <= max
      if (!h.finished) {
        lift = T.MathUtils.damp(
          lift,
          round === 0 ? 0.083 + 0.527 * strength : round === 1 ? 0.57 + 0.386 * strength : 1,
          8.58,
          dt,
        )
        draw = T.MathUtils.damp(
          draw,
          round === 2 ? Math.min(1, 0.16 + strength * 1.081) : round === 1 ? 0.148 * strength : 0,
          16,
          dt,
        )
      }
      heading.y = 0.027 + 0.093 * lift - 0.22 * (1 - lift)
      const line = heading.clone().normalize()
      // The limbs, hands and sparks share the same clock through the slow motion.
      const elapsed = 0.217 * snap + 0.161 * snap * snap
      const stretch = brokenAt < 0 ? dt : elapsed - shotTime
      shotTime = elapsed
      bow.align(
        stretch,
        brokenAt < 0 ? time : brokenAt + shotTime,
        line,
        brokenAt < 0 ? draw : 0,
        undefined,
        brokenAt < 0 ? lift : 0,
      )
      const held = bow.grip.localToWorld(v())
      hinge.position.copy(held)
      hinge.material.opacity = good && pressed ? 0.958 : 0.033 + strength * 0.144
      stoneLight.position.copy(held).add(v(0, 0.12, 0.04))
      stoneLight.intensity = (good ? 0.192 : 0.087) * strength
      if (brokenAt >= 0) {
        const t = shotTime
        hinge.material.opacity = 1 - smooth(snap, 0, 0.316)
        stoneLight.intensity = 6 * (1 - smooth(snap, 0, 0.331))
        for (const limb of splinters) if (limb.step(stretch) > 0.8) host.sound('stone', 0.68)
        burst.visible = true
        for (let i = 0; i < cast.length; i++) {
          dust.position.copy(origin).addScaledVector(cast[i], t)
          dust.position.y -= t * t * 4.905
          dust.scale.setScalar((0.012 + 0.0014 * (i % 5)) * (1 - smooth(snap, 0.45, 1.94)))
          dust.rotation.set(t * i, t * 0.35 * i, t)
          dust.updateMatrix()
          burst.setMatrixAt(i, dust.matrix)
        }
        burst.instanceMatrix.needsUpdate = true
      }
      sita.animate(time, 0.16 * smooth(snap, 0, 1.14))
      const distance = 3.82
      const height = Math.max(2.99, 2.32 / h.aspect)
      const f = (2 * Math.atan((0.5 * height) / distance) * 180) / Math.PI
      camera.fov = f
      camera.position.set(0.187 + 0.063 * Math.sin(time * 0.51), 1.24, 3.87)
      camera.lookAt(0.065, 1.234 + 0.103 * lift, 0.04)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      scene.userData.focalDistance = 3.53
      scene.userData.aperture = 1.6
      if (!h.finished)
        host.hud({
          goal: phase[stageIndex],
          detail: stageIndex + 1 + ' / 3   ·   ' + (4 - misses) + ' chances',
          hint: pressed
            ? good
              ? 'Release now'
              : 'Release inside the gold band'
            : 'Hold the screen or Space. Release in gold.',
          progress: strength,
          band: [min, max],
        })
      else h.hud('Mithila', '', '')
    },
    key(code, down) {
      if (plus(code)) {
        if (down) press(code)
        else release(code)
      }
    },
    pointer(phase) {
      if (phase === 'down') press('pointer')
      if (phase === 'up') release('pointer')
      if (phase === 'cancel') pressed = ''
    },
    state: () => ({
      modeName: 'mithila',
      round,
      attempt,
      misses,
      pressed: !!pressed,
      ready: h.time >= cool,
      band: intervals[Math.min(2, round)],
      strength: rounded(strength),
      draw: rounded(draw),
      broken: brokenAt >= 0,
      pieces: splinters.map((limb) => limb.state()),
    }),
  })
  return {
    ...action,
    beforeRender: actor.display,
    resize(width: number, height: number) {
      action.resize(width, height)
      actor.display()
    },
    dispose() {
      action.dispose?.()
      actor.dispose()
      field.dispose()
    },
  }
}
