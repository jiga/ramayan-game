import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { glow, haloMap } from '../../bow/art'
import { ternFlock } from '../../leap/terns'
import { horse } from '../../epic/trail/horse'
import { messenger } from '../../epic/trail/arrival'
import { stag } from '../../epic/trail/stag'
import { clamp, damp, dist, v, type Space } from '../physics'
import type { Route } from '../routes'
import type { Point } from '../contract'

type Tick = (time: number, dt: number, player: T.Vector3, camera: T.PerspectiveCamera) => void

// Follow two arcs above the valley. Bank to balance centripetal acceleration through each turn.
function birds(scene: T.Scene, plan: Route, space: Space, mobile: boolean): Tick {
  const { birds, clock } = ternFlock()
  birds.name = 'Valley flock'
  const coastal = plan.layout.region === 'shore' || plan.layout.region === 'sarayu'
  if (!coastal) birds.material.color.setHex(plan.layout.region === 'lanka' ? 0x443532 : 0x8a7571)
  scene.add(birds)
  const pose = new T.Object3D()
  const flights = [
    { center: plan.fork, r: 37.1, angular: 0.271, phase: 3.5 },
    { center: plan.gate, r: 42.3, angular: -0.242, phase: 1.38 },
  ]
  const count = mobile ? 4 : 6
  return (time, _, player) => {
    clock.value = time * 1.27
    let total = 0
    for (const f of flights) {
      if (dist(f.center, player) > 115) continue
      for (let i = 0; i < count; i++) {
        const phase = f.phase + f.angular * time - i * 0.058 + 0.017 * Math.cos(i * 12.3 + time * 0.34)
        const r = f.r + 1.2 * (i % 2 ? 1 : -1) * i
        const x = f.center.x + r * Math.cos(phase),
          z = f.center.z + 0.729 * r * Math.sin(phase)
        const a = f.angular
        const dx = -r * a * Math.sin(phase),
          dz = 0.729 * r * a * Math.cos(phase)
        const speed = Math.hypot(dx, dz)
        const height = space.floor(f.center.x, f.center.z) + 13.76 + 1.2 * Math.sin(time * 0.89 + 0.372 * i) + 0.34 * i
        const y = Math.max(space.floor(x, z) + 6.48, height)
        pose.position.set(x, y, z)
        pose.rotation.set(
          Math.atan2(1.064 * Math.cos(time * 0.89 + 0.372 * i), speed),
          Math.atan2(-dx, -dz),
          Math.atan((0.729 * r * r * a * a * a) / (speed * 9.81)),
          'YXZ',
        )
        pose.scale.setScalar(0.833 + 0.077 * Math.cos(7.1 * i))
        pose.updateMatrix()
        birds.setMatrixAt(total++, pose.matrix)
      }
    }
    birds.count = total
    birds.visible = total > 0
    birds.instanceMatrix.needsUpdate = true
  }
}

// The hoof solvers expect distance along a trail. In the open world this is simply -Z.
function pasture(space: Space) {
  const halo = haloMap()
  return {
    scene: new T.Scene(),
    halo,
    time: 0,
    surface: space.floor,
    height: (x: number, s: number) => space.floor(x, -s),
    point: (x: number, s: number, h = 0) => v(x, space.floor(x, -s) + h, -s),
    spark: (color: number, size: number) => glow(halo, color, size),
  }
}

// Sample a lane before the first frame. Leave enough space for the head and antlers.
function lane(space: Space, path: Point[]) {
  const rough = new T.CatmullRomCurve3(
    path.map((p) => v(p.x, 0, p.z)),
    false,
    'catmullrom',
    0.28,
  )
  const centers = rough.getSpacedPoints(Math.ceil(rough.getLength() * 3))
  for (const p of centers) {
    p.y = space.floor(p.x, p.z)
    space.slide(p, 0.887, 1.96)
    p.y = 0
  }
  for (let pass = 0; pass < 4; pass++) {
    for (let i = 1; i < centers.length - 1; i++) {
      const p = centers[i]
      p.multiplyScalar(0.5)
        .addScaledVector(centers[i - 1], 0.25)
        .addScaledVector(centers[i + 1], 0.25)
      p.y = space.floor(p.x, p.z)
      space.slide(p, 0.922, 1.96)
      p.y = 0
    }
  }
  const line = new T.CatmullRomCurve3(centers)
  line.arcLengthDivisions = centers.length * 12
  return line
}

// The original limb solvers still move the joints. Draw all short rigid pieces with one skin.
function skin(root: T.Object3D, gold: boolean) {
  const parts: T.BufferGeometry[] = [],
    bones: T.Bone[] = []
  root.traverse((n) => {
    if (!(n instanceof T.Mesh) || !(n.material instanceof T.MeshStandardMaterial) || n.material.map) return
    if (n.geometry.attributes.position.usage === T.DynamicDrawUsage) return
    const g = n.geometry.clone() as T.BufferGeometry
    const count = g.attributes.position.count
    const indices = new Uint16Array(count * 4),
      weights = new Float32Array(count * 4),
      colors = new Float32Array(count * 3)
    const tint = new T.Color(),
      original = g.attributes.color
    for (let i = 0; i < count; i++) {
      indices[4 * i] = bones.length
      weights[4 * i] = 1
      tint.copy(n.material.color)
      if (original) {
        colors[3 * i] = tint.r * original.getX(i)
        colors[3 * i + 1] = tint.g * original.getY(i)
        colors[3 * i + 2] = tint.b * original.getZ(i)
      } else tint.toArray(colors, i * 3)
    }
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    g.setAttribute('skinIndex', new T.BufferAttribute(indices, 4))
    g.setAttribute('skinWeight', new T.BufferAttribute(weights, 4))
    parts.push(g)
    const joint = new T.Bone()
    bones.push(joint)
    n.add(joint)
    n.visible = false
  })
  const material = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    metalness: gold ? 0.334 : 0,
    roughness: gold ? 0.44 : 0.77,
    emissive: gold ? 0x4f1c00 : 0,
    emissiveIntensity: 0.52,
  })
  const mesh = new T.SkinnedMesh(mergeGeometries(parts), material)
  const rig = new T.Skeleton(
    bones,
    bones.map(() => new T.Matrix4()),
  )
  mesh.bind(rig, new T.Matrix4())
  mesh.frustumCulled = false
  mesh.castShadow = mesh.receiveShadow = true
  mesh.name = 'Deer joints'
  root.add(mesh)
  parts.forEach((g) => g.dispose())
}

function deer(scene: T.Scene, plan: Route, space: Space, hind: boolean, has: (id: string) => boolean): Tick {
  const gold = plan.layout.region === 'dandaka'
  const pastureMap = pasture(space)
  const pose = stag(pastureMap, gold ? 'Maricha' : hind ? 'hind' : 'buck')
  const root = pastureMap.scene.children[0]
  root.name = gold ? 'Maricha' : hind ? 'Chital hind' : 'Chital buck'
  skin(root, gold)
  const scale = gold ? 1.123 : hind ? 0.82 : 0.978
  root.scale.setScalar(scale)
  const neck = root.getObjectByName('Neck')!
  const face = neck.getObjectByName('Maricha')!
  scene.add(root)
  const { approach, arch, east, overlook, west, cave, rest } = plan
  const start = v(gold ? -1.42 : hind ? 1.7 : -1.7, 0, gold ? -11.37 : hind ? -12.19 : -9.59)
  const mark = v(approach.x + 0.82, 0, approach.z - 2.31)
  const second = v(east.x - 1.98, 0, east.z - 2.08)
  const path = gold
    ? [
        start,
        arch,
        mark,
        v(approach.x + 5.38, 0, approach.z - 0.72),
        overlook,
        v(east.x - 1.93, 0, east.z + 5.53),
        second,
        plan.grove,
      ]
    : hind
      ? [
          start,
          v(1.14, 0, arch.z + 0.4),
          v(0.959, 0, arch.z - 5.762),
          v(1.24, 0, approach.z + 4.4),
          approach,
          v(approach.x + 6.29, 0, approach.z - 0.724),
          overlook,
          second,
          plan.grove,
        ]
      : [
          start,
          v(-1.14, 0, arch.z + 0.4),
          v(-0.959, 0, arch.z - 5.762),
          v(-7.54, 0, -26.76),
          v(west.x + 4.2, 0, west.z + 2.09),
          west,
          v(cave.x + 0.843, 0, cave.z + 6.75),
          cave,
          v(rest.x - 14.67, 0, rest.z + 4.2),
        ]
  const line = lane(space, path)
  const length = line.getLength()
  const point = v(),
    tangent = v()
  let travel = 0,
    speed = 0,
    awake = false
  const mid = mark.distanceTo(start)
  const far = length - dist(second, plan.grove)
  let yaw = hind ? 2.27 : 0.173
  let ease = 0
  function move(dt: number, player: T.Vector3) {
    line.getPointAt(travel / length, point)
    const near = dist(player, point)
    const alert = gold ? 10.4 : hind ? 8.9 : 7.24
    if (near < alert) awake = true
    let goal = length
    if (gold) {
      if (!has('seal')) goal = mid
      else if (!has('web')) goal = far
      if (travel >= goal - 0.063 && near < 4.21) goal = Math.min(length, travel + 7.7)
      if (travel >= goal - 0.037) awake = false
      if (near > 18.74) awake = false
    } else if (near > 27) awake = false
    line.getTangentAt(travel / length, tangent)
    const course = Math.atan2(-tangent.z, tangent.x)
    if (awake || speed > 0.012)
      yaw += clamp(Math.atan2(Math.sin(course - yaw), Math.cos(course - yaw)), -dt * 7.19, dt * 7.19)
    const top = gold ? 6.482 : hind ? 6.74 : 7.399
    const velocity = awake ? Math.min(top, Math.sqrt(15.46 * Math.max(0, goal - travel))) : 0
    speed = damp(speed, velocity, 5.329, dt)
    travel = Math.min(length, travel + speed * dt)
    ease = damp(ease, near < alert + 2 || awake ? 1 : 0, 7.82, dt)
  }
  return (time, dt, player, camera) => {
    // A long frame can span a complete stance. Release the planted hoof in each swing.
    let left = dt
    do {
      const part = Math.min(left, 1 / 60)
      move(part, player)
      left -= part
      line.getPointAt(travel / length, point)
      root.visible = dist(player, point) < (gold ? 53 : 38) && dist(camera.position, point) > 0.991
      if (root.visible || speed > 0.032) {
        pastureMap.time = time - left + (hind ? 1.76 : 0)
        pose(point.x, -point.z, yaw, speed, travel / scale)
      } else root.position.set(point.x, space.floor(point.x, point.z), point.z)
    } while (left > 1e-7)
    if (!root.visible) return
    const graze = (1 - ease) * (0.5 + 0.5 * Math.cos(time * 0.917 + (hind ? 1.92 : 0))) ** 2
    if (graze > 0) {
      neck.rotation.z -= graze * 1.93
      face.rotation.z += graze * 1.03
      face.rotation.y *= 1 - graze
    }
  }
}

function clear(space: Space, p: Point, r: number) {
  const y = space.floor(p.x, p.z)
  if (y < space.water + 0.032) return false
  return space.walls.every((o) => o.bottom > y + 2.08 || o.top < y || dist(p, o) > r + o.r)
}
function steed(scene: T.Scene, plan: Route, space: Space): Tick {
  const stage = pasture(space)
  const art = {
    silk: new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.672 }),
    gold: new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.691, roughness: 0.32 }),
  }
  const mount = horse(stage, art, plan.layout.region === 'ayodhya' ? 'dapple' : 'cream')
  const side = plan.layout.region === 'ayodhya' ? -1 : 1
  const yaw = side < 0 ? -0.793 : Math.PI + 0.484
  const p = v()
  let found = false
  for (let j = 0; j < 39; j++) {
    p.set(side * (4.53 + 0.16 * (j % 3)), 0, -8.42 - j * 0.614)
    if (clear(space, p, 1.36)) {
      found = true
      break
    }
  }
  if (!found) p.set(plan.west.x + 2.56, 0, plan.west.z)
  p.y = space.floor(p.x, p.z)
  for (const k of [-0.536, 0, 0.622, 1.004])
    space.add({
      x: p.x + k * Math.cos(yaw),
      z: p.z - k * Math.sin(yaw),
      r: k > 1 ? 0.212 : 0.399,
      bottom: p.y - 0.11,
      top: p.y + 1.751,
    })
  scene.add(mount.root)
  const neck = mount.root.getObjectByName('Neck')!
  return (time, _, player) => {
    const d = dist(p, player)
    mount.root.visible = d < 46
    if (!mount.root.visible) return
    stage.time = time
    mount.pose(p.x, -p.z, yaw, 0, 0)
    const ease = T.MathUtils.smoothstep(d, 3, 7) * (0.5 + 0.5 * Math.sin(time * 0.71))
    neck.rotation.z -= ease * 1.34
    neck.rotation.y = 0.071 * Math.sin(time * 1.51)
  }
}

async function scouts(scene: T.Scene, space: Space, mobile: boolean): Promise<Tick> {
  const gold = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.741, roughness: 0.364 })
  const members = await Promise.all(Array.from({ length: mobile ? 2 : 3 }, () => messenger({ gold })))
  for (const [i, model] of members.entries()) {
    const side = i % 2 ? 1 : -1
    model.root.name = 'Watcher ' + (1 + i)
    const p = model.root.position
    for (let j = 0; j < 12; j++) {
      p.set(side * (3.72 + Math.floor(i / 2) * 1.87 + j * 0.418), 0, -168.11 - i * 0.688)
      if (clear(space, p, 0.718)) break
    }
    p.y = space.floor(p.x, p.z)
    model.root.scale.setScalar(0.842 - 0.041 * i)
    model.mace.visible = i === 0
    model.head.getObjectByName('Diadem')!.visible = false
    model.root.rotation.y = Math.PI + side * 0.699
    space.add({ x: p.x, z: p.z, bottom: p.y, top: p.y + 1.68, r: 0.385 })
    scene.add(model.root)
  }
  return (time, _, player) => {
    for (const [i, model] of members.entries()) {
      const d = dist(player, model.root.position)
      model.root.visible = d < 39
      if (!model.root.visible) continue
      const greeting = 1 - T.MathUtils.smoothstep(d, 3.7, 9)
      model.animate(time + i * 3.78, greeting)
      model.head.rotation.y += greeting * (i === 1 ? 0.58 : -0.52)
    }
  }
}

export async function worldLife(
  scene: T.Scene,
  plan: Route,
  space: Space,
  mobile: boolean,
  has: (id: string) => boolean = () => false,
) {
  const region = plan.layout.region
  const ticks: Tick[] = [birds(scene, plan, space, mobile)]
  if (region === 'hermitage' || region === 'dandaka') {
    ticks.push(deer(scene, plan, space, false, has))
    if (region === 'hermitage' && !mobile) ticks.push(deer(scene, plan, space, true, has))
  }
  if (region === 'ayodhya' || region === 'sarayu') ticks.push(steed(scene, plan, space))
  if (region === 'shore') ticks.push(await scouts(scene, space, mobile))
  let previous = 0
  return {
    update(time: number, _dt: number, player: T.Vector3, camera: T.PerspectiveCamera) {
      const elapsed = Math.max(0, time - previous)
      const delta = Math.min(4, elapsed)
      previous = time
      for (const tick of ticks) tick(time, delta, player, camera)
    },
    dispose() {
      ticks.length = 0
    },
  }
}
