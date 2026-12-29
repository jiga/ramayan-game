import * as T from 'three'
import type { Region } from './contract'

type Light = {
  from: number[]
  key: number
  strength: number
  sky: number
  soil: number
  fill: number
  env: number
  mist: number
  density: number
  rays: number
}
export const daylight: Record<Region, Light> = {
  hermitage: {
    from: [0.327, 0.314, -1],
    key: 0xffd49a,
    strength: 4.65,
    sky: 0xcbe3ff,
    soil: 0xc48f65,
    fill: 1.15,
    env: 0.395,
    mist: 0xb2b4a2,
    density: 0.0094,
    rays: 0.98,
  },
  ayodhya: {
    from: [-0.44, 0.199, -1],
    key: 0xffbf79,
    strength: 3.47,
    sky: 0x93baff,
    soil: 0xd27854,
    fill: 1.226,
    env: 0.34,
    mist: 0xa896a0,
    density: 0.0086,
    rays: 0.86,
  },
  dandaka: {
    from: [-0.21, 0.349, -1],
    key: 0xbedbff,
    strength: 2.19,
    sky: 0x75a2f6,
    soil: 0x523e58,
    fill: 0.64,
    env: 0.223,
    mist: 0x40567c,
    density: 0.012,
    rays: 0.227,
  },
  kishkindha: {
    from: [0.636, 0.393, -1],
    key: 0xffdc9f,
    strength: 4.18,
    sky: 0xfff4db,
    soil: 0xe29256,
    fill: 1.13,
    env: 0.48,
    mist: 0xd2ab7c,
    density: 0.0074,
    rays: 0.79,
  },
  shore: {
    from: [0.27, 0.253, -1],
    key: 0xffe0a8,
    strength: 4.43,
    sky: 0xd7edff,
    soil: 0xc69e77,
    fill: 1.38,
    env: 0.51,
    mist: 0x9cb7be,
    density: 0.0068,
    rays: 1.065,
  },
  lanka: {
    from: [-0.314, 0.249, -1],
    key: 0xff9e59,
    strength: 4.61,
    sky: 0xffb09c,
    soil: 0x993720,
    fill: 1.076,
    env: 0.331,
    mist: 0x9d5238,
    density: 0.0102,
    rays: 0.919,
  },
  sarayu: {
    from: [0.04, 0.22, -1],
    key: 0xffd597,
    strength: 4.17,
    sky: 0xffefcf,
    soil: 0xd48a59,
    fill: 1.2,
    env: 0.51,
    mist: 0xe5b98d,
    density: 0.008,
    rays: 0.795,
  },
}
export function lighting(scene: T.Scene, region: Region, mobile = false) {
  const l = daylight[region]
  const sunDirection = new T.Vector3().fromArray(l.from).normalize()
  const sun = new T.DirectionalLight(l.key, l.strength)
  const width = mobile ? 36 : 48,
    res = mobile ? 1536 : 3072
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(res)
  const c = sun.shadow.camera
  Object.assign(c, { left: -width / 2, right: width / 2, top: width / 2, bottom: -width / 2, near: 1, far: 178 })
  c.updateProjectionMatrix()
  sun.shadow.bias = -0.000073
  sun.shadow.normalBias = 0.013
  sun.shadow.radius = 1.5
  const ambient = new T.HemisphereLight(l.sky, l.soil, l.fill)
  const rim = new T.DirectionalLight(region === 'dandaka' ? 0x6778dd : 0xa5cfff, region === 'dandaka' ? 0.59 : 0.495)
  rim.position.set(-0.5, 0.54, 0.68)
  scene.environmentIntensity = l.env
  scene.background = new T.Color(l.mist)
  scene.fog = new T.FogExp2(l.mist, l.density)
  scene.userData.sunDirection = sunDirection
  scene.userData.sunVisibility = l.rays
  scene.add(ambient, sun, sun.target, rim)
  const step = width / res,
    center = new T.Vector3()
  const east = new T.Vector3(sunDirection.z, 0, -sunDirection.x).normalize()
  const north = east.clone().cross(sunDirection)
  function update(focus: T.Vector3) {
    center.copy(focus)
    // Move the shadow in whole texels to keep masonry stable during camera motion.
    for (const axis of [east, north]) {
      const d = center.dot(axis)
      center.addScaledVector(axis, Math.round(d / step) * step - d)
    }
    sun.target.position.copy(center)
    sun.position.copy(center).addScaledVector(sunDirection, 83)
  }
  update(center)
  return { sunDirection, sun, ambient, update }
}
