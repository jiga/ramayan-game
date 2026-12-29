import * as T from 'three'

const { clamp, smoothstep } = T.MathUtils
const h = 1 / 120
const axis = new T.Vector3(0.32, 0.325, 0.968).normalize()
const gripCenter = new T.Vector3(0.569, -0.246, -0.087)
export const maceHead = gripCenter.clone().addScaledVector(axis, 0.551)
export const maceEnd = gripCenter.clone().addScaledVector(axis, -0.16)
export const localPoint = (p: T.Vector3, bone: T.Object3D, model: T.Object3D) => {
  for (let node: T.Object3D | null = bone; node && node !== model; node = node.parent)
    p.applyQuaternion(node.quaternion).add(node.position)
  return p
}

// Integrate a damped hinge. The target is the angle applied by muscle or the force of the air.
class Hinge {
  angle = 0
  rate = 0
  step(target: number, frequency: number, damping: number) {
    this.rate += h * (frequency ** 2 * (target - this.angle) - 2 * damping * frequency * this.rate)
    this.angle += h * this.rate
    return this.angle
  }
}

/** The gada turns about the gripping hand. The weight acts at the center of the fluted head. */
function weapon(wrist: T.Object3D, model: T.Object3D) {
  const previous = new T.Vector3()
  const velocity = new T.Vector3()
  const force = new T.Vector3()
  const torque = new T.Vector3()
  const rotation = new T.Vector3()
  const spin = new T.Vector3()
  const world = new T.Vector3()
  const local = new T.Quaternion()
  const lever = maceHead.clone().sub(localPoint(new T.Vector3(), wrist, model))
  const leverLength = lever.length()
  lever.normalize()
  const axis = new T.Vector3()
  let initialized = false
  return (
    body: T.Quaternion,
    grip: T.Vector3,
    hand: T.Quaternion,
    acceleration: T.Vector3,
    speed: number,
    impact: number
  ) => {
    local.copy(body).multiply(hand)
    world.copy(grip).applyQuaternion(body)
    if (!initialized) {
      initialized = true
      previous.copy(world)
    }
    // Changes in elbow position accelerate the wrist as well as the whole body.
    force
      .subVectors(world, previous)
      .multiplyScalar(1 / h)
      .sub(velocity)
      .multiplyScalar(1 / h)
      .clampLength(0, 28)
    velocity.subVectors(world, previous).multiplyScalar(1 / h)
    previous.copy(world)
    force.negate().sub(acceleration)
    force.y -= 9.81 + 11 * impact
    force.z += 0.004 * speed * speed
    force.applyQuaternion(local.invert())
    torque.crossVectors(axis.copy(lever).applyQuaternion(wrist.quaternion), force).multiplyScalar(1 / leverLength)
    spin
      .addScaledVector(torque, h)
      .addScaledVector(rotation, -117 * h)
      .multiplyScalar(Math.exp(-12.6 * h))
    spin.clampLength(0, 4.15)
    rotation.addScaledVector(spin, h)
    if (rotation.lengthSq() > 0.38 ** 2) {
      rotation.setLength(0.38)
      axis.copy(rotation).normalize()
      spin.addScaledVector(axis, -Math.max(0, axis.dot(spin)))
    }
    wrist.quaternion.setFromAxisAngle(axis.copy(rotation).normalize(), rotation.length())
  }
}

/** A change in direction travels from the root of the tail to the tuft. */
function balance(tail: T.Object3D[]) {
  const links = tail.map(() => ({ sweep: new Hinge(), curl: new Hinge(), lift: new Hinge() }))
  return (air: number, bank: number, pull: number, impulse: T.Vector3, gust: number) => {
    for (let i = 0; i < links.length; i++) {
      const { sweep, curl, lift } = links[i]
      const parent = links[i - 1]
      const frequency = 18.2 - 1.62 * i + air * 2.8
      const stiffness = 0.29 + 0.061 * i
      const drag = i === 0 ? 0.225 * air : -0.041 * air
      const yaw = (parent?.sweep.angle ?? 0) * 0.61 + drag - 0.052 * bank - impulse.x * 0.0045
      const idleDrop = (1 - smoothstep(air, 0, 0.44)) * (i === 0 ? 0.147 : i === 1 ? 0.021 : -0.039)
      const bend = (parent?.curl.angle ?? 0) * 0.39 + idleDrop + (i === 0 ? -0.046 : 0.014) * pull + gust * 0.046
      const sag = (parent?.lift.angle ?? 0) * 0.56 + impulse.y * 0.0036 + 0.024 * air - 0.019 * gust
      tail[i].rotation.set(
        lift.step(clamp(sag, -0.142, 0.136), frequency, 0.67),
        sweep.step(clamp(yaw, -stiffness, stiffness), frequency, 0.65),
        curl.step(clamp(bend, -0.154, 0.15), frequency, 0.63)
      )
    }
  }
}

export function bodyMotion(hero: T.Group, model: T.Object3D, muscles: number[]) {
  const joint = (name: string) => model.getObjectByName(name)!
  const spine = joint('Spine'),
    head = joint('Head'),
    mane = joint('Mane')
  const front = joint('ShoulderL'),
    back = joint('ShoulderR')
  const leadElbow = joint('ElbowL'),
    elbow = joint('ElbowR'),
    wrist = joint('WristR')
  const hips = [joint('HipL'), joint('HipR')]
  const knees = [joint('KneeL'), joint('KneeR')]
  const ankles = [joint('AnkleL'), joint('AnkleR')]
  const tail = Array.from({ length: 6 }, (_, i) => joint('Tail' + i))
  const swing = weapon(wrist, model)
  const trail = balance(tail)
  const roll = new Hinge(),
    pitchAxis = new Hinge(),
    drive = new Hinge(),
    speed = new Hinge()
  const kick = new Hinge(),
    jolt = new Hinge(),
    leg = new Hinge(),
    maneYaw = new Hinge(),
    manePitch = new Hinge()
  const body = new T.Quaternion()
  const grip = new T.Vector3(),
    hand = new T.Quaternion(),
    acceleration = new T.Vector3()
  const wake = {
    force: new T.Vector3(),
    up: new T.Vector3(),
    floor: -5,
    skim: 0,
    speed: 0,
    distance: 0,
    turnRate: 0,
    climbRate: 0,
    launch: 0,
    turn: 0,
  }
  const inertia = new T.Vector3()
  let airDistance = 0

  function pose(
    time: number,
    bank: number,
    pitch: number,
    boost: number,
    airSpeed: number,
    impact: number,
    clearance: number
  ) {
    const turn = clamp(roll.step(bank, 21, 0.87), -1, 1)
    const climb = clamp(pitchAxis.step(pitch, 18, 0.84), -1, 1)
    const v = Math.max(0, speed.step(airSpeed, 11, 0.9))
    const launch = clamp(drive.step(smoothstep(airSpeed, 0, 18), 14, 0.83), 0, 1.09)
    const cruise = smoothstep(v, 18, 43)
    const pulse = kick.step(clamp((airSpeed - v) / 14 + boost * 0.79, -0.7, 1), 22, 0.74)
    const recoil = jolt.step(impact, 29, 0.58)
    const hover = 1 - launch
    const skim = 1 - smoothstep(clearance, 1.2, 4.9)
    const low = 1 - smoothstep(clearance, 1.14, 2.72)
    // Level the inside shoulder near the surface. Otherwise the heavy gada can dip through a wave.
    const bankRoom = 1 - 0.444 * low * Math.abs(turn)
    const lean = clamp(roll.rate / 6.3, -1, 1)
    const load = clamp(pitchAxis.rate / 6.3, -1, 1)
    const breath = Math.sin(time * 2.7) * (0.55 + hover * 0.45)
    airDistance += h * (3.1 + v)
    const gust = 0.64 * Math.sin(airDistance * 0.28) + 0.36 * Math.sin(airDistance * 0.49 + 0.8)

    // Roll about the flight path first. The spine then leads the hips toward the horizon.
    hero.rotation.set(0.308 * climb, -0.072 - Math.atan2(11.5 * turn, Math.max(23, v)), -0.902 * turn * bankRoom, 'YXZ')
    hero.position.set(
      0.062 * lean,
      0.058 * breath * hover + 0.046 * load + 0.083 * skim + 0.089 * low + 0.039 * recoil,
      0.119 * recoil - 0.12 * pulse
    )
    model.rotation.x = 0.111 - 0.33 * launch - 0.11 * cruise - 0.073 * pulse + 0.122 * recoil
    spine.rotation.set(
      -0.121 * launch - 0.083 * pulse + 0.026 * breath + 0.096 * load + 0.141 * recoil,
      -0.118 * turn,
      -0.094 * lean
    )
    head.rotation.set(
      0.244 * launch + 0.057 * cruise + 0.106 * pulse - 0.2 * recoil,
      -0.142 * bank + 0.061 * Math.sin(1.42 * time) * hover,
      0.302 * turn
    )
    const hairX = manePitch.step(0.06 * gust + 0.152 * load + 0.142 * recoil - 0.06 * launch, 17, 0.56)
    const hairY = maneYaw.step(0.115 * gust - 0.336 * lean - 0.152 * bank, 14.5, 0.64)
    mane.rotation.set(hairX, hairY, 0.132 * gust + 0.248 * lean)

    front.rotation.set(
      0.066 + 0.128 * launch + 0.039 * climb + 0.039 * breath * hover - 0.197 * recoil,
      0.106 + 0.019 * hover - 0.111 * turn,
      0.121 * hover + 0.089 * lean
    )
    leadElbow.rotation.set(
      (-0.143 + 0.066 * Math.sin(time * 1.94)) * hover + 0.041 * pulse - 0.277 * recoil,
      -0.132 * hover,
      -0.19 * hover + 0.06 * load
    )
    back.rotation.set(
      0.099 * launch + 0.1 * load,
      0.062 * launch - 0.134 * lean,
      0.122 * hover + 0.132 * turn + 0.174 * recoil + 0.14 * skim + 0.156 * low * Math.max(0, turn)
    )
    elbow.rotation.set(
      -0.098 * pulse + 0.087 * climb - 0.236 * recoil,
      0.135 * hover - 0.146 * turn,
      (0.119 + 0.048 * breath) * hover + 0.06 * lean + 0.138 * recoil
    )

    const tuck = leg.step(
      clamp(0.37 * launch + 0.197 * cruise + 0.188 * pulse - 0.162 * load - 0.206 * recoil, -0.18, 0.71),
      11.6,
      0.76
    )
    hips[0].rotation.set(
      0.008 + 0.092 * cruise - 0.186 * climb + 0.089 * recoil - 0.102 * skim,
      0.063 * launch - 0.034 * hover + 0.095 * turn,
      0.061 * lean
    )
    hips[1].rotation.set(-tuck - 0.18 * skim, 0.054 * hover - 0.123 * turn, -0.062 * turn + 0.067 * recoil)
    knees[0].rotation.set(0.136 * tuck + 0.073 * load - 0.114 * hover, -0.123 * lean, 0.062 * recoil)
    knees[1].rotation.set(
      1.37 * tuck + 0.188 * launch + 0.071 * cruise + 0.021 * climb + 0.044 * turn + 0.23 * skim,
      0.13 * lean,
      0.081 * turn
    )
    ankles[0].rotation.set(0.117 * launch - 0.08 * pulse + 0.022 * breath, 0.081 + 0.115 * turn, 0)
    ankles[1].rotation.set(0.131 * launch - 0.125 * load + 0.132 * recoil, 0.19 - 0.136 * turn, 0)

    body.copy(hero.quaternion).multiply(model.quaternion)
    acceleration.set(roll.rate * 5.8, pitchAxis.rate * 4.1 + 15 * recoil, -0.41 * speed.rate).clampLength(0, 29)
    hand.copy(spine.quaternion).multiply(back.quaternion).multiply(elbow.quaternion)
    localPoint(grip.setScalar(0), wrist, model)
    swing(body, grip, hand, acceleration, v, recoil)
    inertia.copy(acceleration).applyQuaternion(body.invert())
    trail(launch * 0.47 + 0.53 * cruise, turn, climb, inertia, gust)
    muscles[0] = clamp(0.21 + 0.35 * launch + 0.36 * pulse + 0.31 * Math.abs(turn), 0, 1)
    muscles[1] = clamp(
      0.31 + 0.17 * launch + 0.42 * Math.abs(wrist.quaternion.x) + 0.29 * recoil + 0.41 * Math.abs(lean),
      0,
      1
    )
    muscles[2] = 0.51 + 0.48 * breath
    wake.up.set(0, 1, 0).applyQuaternion(body)
    wake.floor = (0.084 - clearance - hero.position.y) / model.scale.x
    wake.skim = skim
    wake.force.copy(wake.up).multiplyScalar(-9.81).sub(inertia).divideScalar(model.scale.x)
    wake.speed = v
    wake.distance = airDistance
    wake.turnRate = lean
    wake.climbRate = load
    wake.turn = turn
    wake.launch = launch
    return wake
  }
  return pose
}

export type Wake = ReturnType<ReturnType<typeof bodyMotion>>
