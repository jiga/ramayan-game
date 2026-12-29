import * as T from 'three'
import { glow, random, tau, vec } from './art'
import { bendLimbs, profile, shelfX, shelfY } from './limbs'
import { neckPivot, nockingPoint, pitchOf, yawOf } from '../rama/stance'
import type { Archer } from '../rama/archer'
import { elasticShaft, flexShaft } from './shaft'
import { astra } from './astra'
import { arrowLength, headRadius, brace, drawLength, deflection, strokeTime, nockTime, reloadTime } from './physics'
import { Batch, jewel, patch, rod, turn } from './shape'
import type { WeaponSurfaces } from './surfaces'

const burnished = 0xffce93
const bright = 0xffeda7
const aged = 0xad6d3f
const ruby = 0x85191c
const forward = vec(0, 0, -1)
const shaftOrientation = new T.Quaternion().setFromUnitVectors(vec(0, 1), forward)

export function carveLimb({ wood, gold, relief }: WeaponSurfaces) {
  const work = new Batch(),
    bosses = new Batch()
  const station = 0.15
  const path = profile()
  const nockTip = path.getPoint(1)
  const widths = [0.017, 0.024, 0.023, 0.018, 0.0165, 0.0155, 0.013, 0.01, 0.004]
  function section(t: number) {
    const p = path.getPointAt(t),
      v = path.getTangentAt(t)
    const i = Math.min(Math.floor(t * 8), 7)
    const r = T.MathUtils.lerp(widths[i], widths[i + 1], t * 8 - i)
    const side = vec(v.y, -v.x, 0).normalize()
    const front = side.clone().cross(v)
    const relief = smoothstep(t, 0.041, 0.126) * (1 - smoothstep(t, 0.789, 0.941))
    const depth = 0.68 + relief * (0.376 + 0.268 * smoothstep(t, 0.18, 0.382))
    return { p, side, front, r, depth }
  }
  // A sleeve and its ornaments sample the same points along the bow many times.
  const sections = new Map<number, ReturnType<typeof section>>()
  function at(t: number, across: number, height: number) {
    let frame = sections.get(t)
    if (!frame) {
      frame = section(t)
      sections.set(t, frame)
    }
    const { p, side, front, r, depth } = frame
    return p
      .clone()
      .addScaledVector(side, across * r)
      .addScaledVector(front, height * r * depth)
  }
  function sleeve(a: number, b: number, r: number) {
    return patch(Math.ceil(144 * (b - a)) + 1, 32, (u, v) =>
      at(T.MathUtils.lerp(a, b, u), Math.cos(v * tau) * r, Math.sin(v * tau) * r),
    )
  }
  work.add(wood, sleeve(0, 1, 1), 0x8b4a37, 3, 0.65)
  // Leave the engraved metal visible between the raised ornaments.
  const inlay = relief.clone()
  inlay.normalScale.setScalar(0.65)
  inlay.roughness = 0.937
  const bronze = new T.Color(aged).lerp(new T.Color(ruby), 0.21).multiplyScalar(0.79)
  work.add(inlay, sleeve(0, 0.975, 1.045), 0xffedcd, 6.1, 2.2)
  for (const t of [0.006, 0.024, 0.303, 0.788, 0.942]) {
    work.add(gold, sleeve(t - 0.005, t + 0.006, 1.083), aged, 0.19, 1)
    work.add(gold, sleeve(t - 0.002, t + 0.002, 1.117), bright, 0.09, 1)
  }

  // The vines follow the elliptical cross section of the bow.
  const surface = (t: number, angle: number, r: number) => at(t, Math.sin(angle) * r, Math.cos(angle) * r)
  const center = 0.724
  const along = (from: number, to: number, steps: number, point: (t: number, u: number) => T.Vector3) =>
    Array.from({ length: steps + 1 }, (_, i) => point(T.MathUtils.lerp(from, to, i / steps), i / steps))

  // The full carving wraps around the wood so a player behind the bow sees the same motif.
  function filigree(center: number) {
    const panel = (t: number, a: number, r: number) => surface(t, center + 0.812 * (a - center), r)
    for (const sign of [-1, 1]) {
      const edge = center + sign * 1.29
      work.wire(
        gold,
        aged,
        along(0.041, 0.968, 64, (t) => panel(t, edge, 1.014)),
        0.00241,
        134,
      )
      work.wire(
        gold,
        bright,
        along(0.041, 0.968, 64, (t) => panel(t, edge, 1.13)),
        0.00136,
        134,
      )
      work.wire(
        gold,
        burnished,
        along(0.043, 0.943, 62, (t) => panel(t, edge - sign * 0.23, 1.08)),
        0.00105,
        120,
      )
      if (sign < 0)
        work.wire(
          gold,
          bright,
          [panel(0.845, edge, 1.02), panel(0.876, edge, 1.15), panel(0.948, edge, 1.08), nockTip],
          0.00153,
          32,
        )
    }

    // A raised midrib folds each tapered leaf into two facets.
    function leaf(start: number, end: number, tip: number, curl: number, width: number, index: number, root = 0) {
      const vein = (u: number) => T.MathUtils.lerp(root, tip, u) + curl * Math.sin(Math.PI * u)
      const petal = patch(13, 6, (u, v) => {
        const x = (1 - 2 * v) * Math.sign(end - start)
        const swell = Math.max(0.008, Math.sin(Math.PI * u)) ** 0.74 * (0.76 + 0.48 * u)
        const angle = center + vein(u) + x * width * swell
        return panel(
          T.MathUtils.lerp(start, end, u),
          angle,
          1.063 + swell * (0.078 + 0.163 * (1 - Math.abs(x)) + 0.024 * Math.cos(x * Math.PI * 2)),
        )
      })
      work.add(gold, petal, index % 2 === 0 ? 0xfff9de : 0xffe2ad, 0.52, 0.19)
      if (width > 0.26) {
        work.wire(
          gold,
          bright,
          along(start, end, 10, (t, u) => panel(t, center + vein(u), 1.057 + 0.286 * Math.sin(Math.PI * u) ** 0.73)),
          0.00091,
          12,
        )
      }
    }

    // The ornaments taper toward the nock. Leave the paired rails visible between the leaves.
    const stem = (t: number) => 0.214 * Math.sin(13 * Math.PI * (t - 0.26))
    work.wire(
      gold,
      bright,
      along(0.269, 0.86, 70, (t) => panel(t, center + stem(t), 1.126)),
      0.00096,
      100,
    )
    leaf(0.042, 0.082, 0.021, 0.052, 0.183, 1)
    for (const sign of [-1, 1]) {
      leaf(0.146, 0.049, sign * 0.81, -sign * 0.27, 0.319, 0, sign * 0.152)
      leaf(0.128, 0.061, sign * 0.14, sign * 0.28, 0.182, 1, -sign * 0.17)
      leaf(0.22, 0.305, sign * 0.94, -sign * 0.266, 0.327, 0, sign * 0.181)
      for (let i = 0; i < 9; i++) {
        const start = 0.278 + i * 0.068 + 0.013 * sign
        leaf(start, start + 0.081, sign * 0.81, -sign * 0.32, 0.292, i, stem(start))
        if (i < 5) {
          const hook = along(start, start + 0.063, 16, (t, u) => {
            const r = 1 - u
            return panel(
              t + 0.021 * r * Math.cos(u * tau),
              center + sign * (0.745 + 0.27 * r * Math.sin(u * tau)),
              1.12,
            )
          })
          work.wire(gold, burnished, hook, 0.00107, 24, 5)
        }
      }
      // Scrolls spring from the sides of the sun. Each curls into a gold bead.
      for (const [origin, direction] of [
        [0.142, -1],
        [0.2, 1],
      ]) {
        const scroll = along(0, 1, 23, (_, f) => {
          const turn = f * tau * 1.11,
            r = 1 - 0.91 * f
          return panel(
            origin + direction * (0.038 + 0.036 * r * Math.sin(turn)),
            center + sign * (0.65 + 0.42 * r * Math.cos(turn)),
            1.16,
          )
        })
        work.wire(gold, aged, scroll, 0.00257, 22, 6)
        work.wire(
          gold,
          bright,
          scroll.map((p) => p.clone().addScaledVector(vec(Math.sin(center), 0, Math.cos(center)), 0.0021)),
          0.00115,
          28,
        )
        work.add(gold, jewel(scroll[scroll.length - 1], 0.0045, 0.0042, 0.0038, 9), burnished)
      }
    }

    sun(station, 0.01645, 12, center)
  }
  for (let i = 0; i < 3; i++) filigree(center - (i * tau) / 3)

  // A flared guard frames the lotus on each side of the grip.
  for (const sign of [-1, 1]) {
    const rim = (u: number, v: number) => {
      const t = 0.055 + 0.221 * u
      const sweep =
        sign < 0 ? Math.sin(Math.PI * u) * Math.exp(-Math.abs((u - 0.43) * 5.1)) : Math.sin(Math.PI * u) ** 1.55
      const edge = 1.065 + sweep * (sign < 0 ? 0.84 : 0.173)
      const flank = center + sign * (1.084 + 0.533 * v)
      const rib = T.MathUtils.lerp(0.995, edge, v) + 0.093 * Math.sin(v * Math.PI)
      return surface(t, flank, rib)
    }
    work.add(
      gold,
      patch(36, 8, (u, v) => rim(u, sign < 0 ? v : 1 - v)),
      burnished,
      1,
      0.3,
    )
    work.wire(
      gold,
      bright,
      along(0, 1, 49, (t) => rim(t, 1)),
      0.00196,
      66,
    )
    work.wire(
      gold,
      aged,
      along(0, 1, 22, (t) => rim(t, 0.27)),
      0.00158,
      54,
    )
  }

  // The lotus has a cast seat, twelve pointed petals and a fluted sun at its center.
  function sun(t: number, radius: number, count: number, center: number) {
    const axis = path.getTangentAt(t)
    const lateral = vec(axis.y, -axis.x, 0).normalize()
    const normal = lateral.clone().cross(axis).applyAxisAngle(axis, center)
    const side = axis.clone().cross(normal)
    const origin = surface(t, center, 1.126)
    const place = (r: number, a: number, z: number) =>
      origin
        .clone()
        .addScaledVector(side, radius * r * Math.cos(a))
        .addScaledVector(axis, radius * r * Math.sin(a))
        .addScaledVector(normal, radius * z)
    const wheel = (layers: number[][], color: T.ColorRepresentation) => {
      const disk = patch(layers.length - 1, 48, (u, v) => {
        const [r, h] = layers[Math.round(u * (layers.length - 1))]
        return place(r, v * tau, h)
      })
      bosses.add(gold, disk, color, 0.48, 0.25)
    }
    wheel(
      [
        [0.015, 0.09],
        [0.84, 0.08],
        [1.05, -0.036],
        [1.195, -0.392],
      ],
      bronze,
    )
    for (let i = 0; i < count; i++) {
      const petal = patch(10, 6, (u, v) => {
        const x = 2 * v - 1
        const rise = Math.max(0.006, Math.sin(u * Math.PI)) ** 0.72
        const a = ((i + 0.476 * x * rise) * tau) / count
        const r = 0.72 + u * (0.594 + 0.342 * Math.sin((i * tau) / count) ** 2)
        return place(r, a, 0.067 + 0.212 * rise * (1 - Math.abs(x)) - 0.215 * u * u)
      })
      bosses.add(gold, petal, i % 2 ? burnished : bright, 0.19, 0.17)
    }
    wheel(
      [
        [0.06, 0.173],
        [0.65, 0.174],
        [0.716, 0.135],
        [0.767, 0.218],
        [0.825, 0.173],
        [0.885, 0.012],
      ],
      bright,
    )
    bosses.add(
      gold,
      patch(8, 64, (u, v) =>
        place(0.002 + 0.688 * u, v * tau, 0.187 + (0.222 + 0.052 * Math.cos(16 * v * tau) * u) * (1 - u * u)),
      ),
      burnished,
      0.35,
      0.3,
    )
  }

  work.add(gold, jewel(nockTip, 0.0058), bright)
  const arm = work.build('Rosewood limb')
  const cast = bosses.build('Sun discs').children[0]
  cast.userData.station = station
  arm.add(cast)
  return arm
}

const hinge = vec(0.0105 - shelfX, shelfY - 0.0102, 0)

function grip({ leather, gold, relief, thread }: WeaponSurfaces) {
  const work = new Batch()
  work.add(
    leather,
    turn([
      [-0.079, 0.0195],
      [-0.053, 0.0182],
      [0.018, 0.0176],
      [0.062, 0.019],
      [0.071, 0.021],
    ]),
  )
  for (let i = 0; i < 15; i++) {
    const knot = Array.from({ length: 25 }, (_, j) => {
      const t = j / 24
      return vec(0.0186 * Math.cos(t * tau), -0.059 + (i + t) * 0.0082, 0.0186 * Math.sin(t * tau))
    })
    work.wire(thread, 0x401915, knot, 0.001, 24)
  }
  for (const s of [-1, 1]) {
    const base = turn([
      [0.046, 0.016],
      [0.048, 0.021],
      [0.053, 0.022],
      [0.065, 0.024],
      [0.066, 0.022],
      [0.074, 0.022],
      [0.075, 0.017],
    ])
    if (s < 0) base.rotateZ(Math.PI)
    work.add(relief, base, burnished, 7, 1)
    for (const t of [0.049, 0.063, 0.069]) {
      work.add(gold, new T.TorusGeometry(0.023, 0.0015, 8, 44).rotateX(Math.PI / 2).translate(0, s * t, 0), bright)
    }
  }
  // The grip is mirrored. The fixed pin seats the moving horn leaf in the top ferrule.
  work.add(gold, jewel(vec(-hinge.x, hinge.y, 0), 0.0027), bright)
  return work.build('Plaited grip')
}

// A sprung horn rest supports the shaft, then folds against the grip so the
// feathers can pass. Its hinge sits 10.5 mm to the right of the shaft.
function arrowRest({ gold, leather }: WeaponSurfaces) {
  const rest = new Batch()
  rest.add(gold, rod(vec(), vec(-0.0105, 0.0032, 0), 0.0018, 0.00125, 12), aged)
  rest.add(leather, new T.BoxGeometry(0.006, 0.003, 0.003).translate(-0.0105, 0.0041, 0), 0x9d744e)
  const leaf = rest.build('Arrow rest')
  leaf.position.copy(hinge)
  return leaf
}

export function createArrow({ gold, wood, thread }: WeaponSurfaces) {
  const work = new Batch()
  const tip = 0.594
  work.add(wood, new T.CylinderGeometry(0.00455, 0.00455, 0.574, 24, 48).translate(0, 0.287, 0), 0x3e241e, 0.33, 4)
  // Flush gold inlay leaves the shaft free to move across the horn rest.
  for (const t of [0.098, 0.213, 0.42, 0.508, 0.552, 0.564]) {
    work.add(gold, rod(vec(0, t), vec(0, t + 0.009), 0.00459, 0.00459, 24), aged)
    for (let j = 0; j < 3; j++)
      work.add(
        gold,
        new T.TorusGeometry(0.00422, 0.000379, 8, 24).rotateX(Math.PI / 2).translate(0, t + 0.003 * j, 0),
        bright,
      )
  }
  const steel = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.92, roughness: 0.29, side: T.DoubleSide })
  work.add(
    steel,
    turn([
      [0.56, 0.004],
      [0.565, 0.006],
      [0.572, 0.006],
      [0.582, 0.004],
      [tip, 0],
    ]),
    0xbcc7cf,
  )
  const rnd = random(785)
  work.add(
    gold,
    turn(
      [
        [-0.003, 0.002],
        [0.001, 0.0065],
        [0.007, 0.0065],
        [0.012, 0.005],
        [0.023, 0.0058],
        [0.025, 0.0047],
      ],
      22,
    ),
    burnished,
  )
  for (const y of [0.009, 0.016, 0.022, 0.189, 0.203, 0.31, 0.471]) {
    work.add(gold, new T.TorusGeometry(0.00422, 0.000379, 8, 24).rotateX(Math.PI * 0.5).translate(0, y, 0), bright)
  }
  for (let j = 0; j < 2; j++) {
    work.wire(
      gold,
      burnished,
      Array.from({ length: 82 }, (_, i) => {
        const t = i / 81,
          a = t * tau * 5 + j * Math.PI
        return vec(Math.cos(a) * 0.00425, 0.218 + 0.173 * t, Math.sin(a) * 0.00425)
      }),
      0.00034,
      88,
      5,
    )
  }
  for (let i = 0; i < 3; i++) {
    const a = (i * tau) / 3 + Math.PI / 3 - 0.163
    const point = (y: number, r: number, b = 0) => vec(Math.cos(a + b) * r, y, Math.sin(a + b) * r)
    const feather = (t: number, v: number) => {
      const width = 0.014 * Math.pow(Math.max(0, 1 - t * t), 0.72) * (0.87 + 0.13 * Math.sin(t * 5.4))
      return point(0.047 + 0.114 * t - v * 0.01 * (1 - t), 0.0039 + width * v, 0.23 * t + 0.115 * Math.sin(v * 2.21))
    }
    work.add(
      thread,
      patch(46, 6, (u, v) => feather(u, v * 0.745)),
      i === 1 ? 0xf3dcbe : 0xeddcbd,
    )
    for (let k = 0; k < 109; k++) {
      const t = k / 109,
        height = (0.93 + 0.07 * rnd()) * (k % 27 === 0 ? 0.84 : 1)
      const barb = patch(1, 5, (u, v) => feather(Math.min(1, t + u * (0.0091 - 0.0011 * v)), v * height))
      const dark = k < 2 || k === 12
      work.add(thread, barb, dark ? 0xbe9561 : k % 3 === 1 ? 0xe7d8be : 0xfff9e7)
    }
    work.wire(gold, burnished, [point(0.033, 0.0047), point(0.089, 0.005, 0.064), point(0.164, 0.005, 0.22)], 0.00088)
    const wire = 0.0012
    const base = headRadius - wire
    const edge = (t: number) => Math.pow(1 - t, 1.52) * (base - 0.005) + 0.0024 * Math.sin(t * Math.PI)
    const blade = patch(24, 5, (u, v) =>
      point(0.568 + u * (tip - 0.568) - 0.006 * v * (1 - u), 0.005 * (1 - u) + edge(u) * v, 0.25 * (1 - v)),
    )
    work.add(steel, blade, 0xb2bfc8)
    work.wire(
      gold,
      bright,
      [point(0.562, base), point(0.571, 0.0098), point(0.585, 0.0052), point(0.593, 0.0009)],
      wire,
    )
    work.wire(gold, burnished, [point(0.567, 0.008), point(0.578, 0.006), point(0.584, 0.004)], 0.0013)
  }
  const arrow = work.build('Divine arrow')
  // Lengthen the wooden spine without stretching the feathers or the broadhead.
  const extension = arrowLength - tip
  for (const section of arrow.children) {
    if (!(section instanceof T.Mesh)) continue
    if (section.material === thread) section.name = 'Fletching'
    const a = section.geometry.getAttribute('position')
    for (let i = 0; i < a.count; i++) {
      const y = a.getY(i)
      a.setY(i, y + extension * T.MathUtils.smoothstep(y, 0.25, 0.49))
    }
    elasticShaft(section.geometry)
    section.updateMorphTargets()
  }
  return arrow
}

const { smoothstep, lerp } = T.MathUtils
const gripOffset = vec(shelfX, -shelfY, 0)
export const arrowLight = () => new T.PointLight(0xffb834, 0, 0.47, 2)

// Each shaft has its own charge. The nocked arrow and the first instant of flight share one appearance.
export function chargeArrow(arrow: T.Group, halo: T.Texture, fire: T.PointLight) {
  const formed = { value: 1 }
  const power = { value: 0 }
  arrow.userData.radiant = { power, formed }
  // At reload the shadow ends at the same point as the visible shaft.
  const cutoff: T.Material['onBeforeCompile'] = (shader) => {
    shader.uniforms.formed = formed
    shader.vertexShader =
      'varying float along;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n along=position.y;')
    shader.fragmentShader =
      'varying float along;uniform float formed;\n' +
      shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>\n if(along>formed)discard;',
      )
  }
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking })
  depth.onBeforeCompile = cutoff
  for (const part of arrow.children) {
    if (!(part instanceof T.Mesh)) continue
    part.customDepthMaterial = depth
    const material: T.MeshStandardMaterial = part.material.clone()
    material.onBeforeCompile = (shader, renderer) => {
      cutoff(shader, renderer)
      shader.uniforms.haloPower = power
      shader.uniforms.pointY = { value: arrowLength }
      shader.fragmentShader =
        'uniform float haloPower,pointY;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
          float edge=formed-along;
          float head=smoothstep(pointY-.042,pointY-.02,along);
          float intensity=smoothstep(.201,pointY,along);
          outgoingLight+=haloPower*(intensity*vec3(1.91,.60,.011)+head*vec3(6.61,2.96,.413));
          outgoingLight+=vec3(6.,2.,.12)*(1.-smoothstep(0.,.071,edge));
          #include <opaque_fragment>
        `,
        )
    }
    part.material = material
  }
  const light = glow(halo, 0xffac32, 0.08)
  light.position.y = arrowLength - 0.017
  arrow.add(light)
  const ignite = astra(arrow)
  return (time: number, charge: number, formation: number, distance = 0) => {
    power.value = 0.16 + 0.84 * charge * charge
    formed.value = lerp(-0.004, arrowLength + 0.081, formation)
    ignite(time, (0.38 + 0.62 * charge) * smoothstep(formation, 0.86, 1))
    light.material.opacity = smoothstep(formation, 0.89, 1) * (0.44 + 0.29 * charge)
    light.scale.setScalar(0.054 + 0.077 * charge + 0.006 * Math.sin(time * 7) + Math.min(0.237, distance * 0.005))
    fire.position
      .set(0, arrowLength - 0.021, 0)
      .applyQuaternion(arrow.quaternion)
      .add(arrow.position)
    fire.intensity = formation * (0.0095 + charge * 0.045)
  }
}

export function createWeapon(
  scene: T.Object3D,
  halo: T.Texture,
  surfaces: WeaponSurfaces,
  actor: Pick<Archer, 'root' | 'pose' | 'measure'>,
  trial = false,
  upper = carveLimb(surfaces),
) {
  const group = new T.Group(),
    bow = new T.Group()
  const lower = upper.clone()
  const limbs = bendLimbs(upper, lower)
  bow.position.copy(gripOffset)
  const handle = grip(surfaces)
  handle.scale.x = -1
  const rest = arrowRest(surfaces)
  bow.add(upper, lower, handle, rest)
  const arrow = createArrow(surfaces)
  const fire = arrowLight()
  const illuminate = chargeArrow(arrow, halo, fire)
  const cord = new T.MeshStandardMaterial({ color: 0xffdaa0, emissive: 0x48220c, roughness: 0.57 })
  const strings = [1, -1].map(() => new T.Mesh(new T.CylinderGeometry(0.0009, 0.0009, 1, 8), cord))
  group.add(bow, arrow, fire, ...strings)
  if (trial) rest.visible = arrow.visible = fire.visible = false
  actor.root.add(group)
  scene.add(actor.root)
  arrow.quaternion.copy(shaftOrientation)

  const nock = vec(),
    tipPosition = vec(),
    direction = forward.clone()
  const shelf = vec(),
    gripHand = vec(),
    drawHand = vec(),
    onString = vec()
  const lowerBow = new T.Quaternion()
  const cant = new T.Quaternion().setFromAxisAngle(forward, -0.025)
  const loweringPivot = vec(-0.083, -0.232, -0.116)
  const restingHand = vec(0.171, -0.46, -0.024)
  const end = vec(),
    lastHeading = vec(),
    lastAnchor = vec()
  let impulse = 0,
    velocity = 0,
    since = 1,
    released = 0,
    bend = 0

  function align(dt: number, t: number, heading: T.Vector3, charge: number, lookAt?: T.Vector3, prepared = 1) {
    since += dt
    const broken = trial && released > 0
    if (since > strokeTime) {
      velocity += (-1280 * impulse - 28 * velocity) * dt
      impulse += velocity * dt
    }
    const returnAim = smoothstep(since, 0.115, reloadTime)
    const recover = smoothstep(since, 0.142, nockTime)
    const reload = prepared * smoothstep(since, nockTime, reloadTime)
    const draw = lerp(released, charge, recover)
    const elapsed = Math.max(0, since - strokeTime)
    const extension = drawLength(released) - brace
    const vibration = 0.052 * extension * Math.sin(174 * elapsed) * Math.exp(-elapsed * 21) * (1 - reload)
    const drive = extension * deflection(since)
    const pull = brace + drive + (drawLength(charge) - brace) * reload - vibration

    direction.lerpVectors(lastHeading, heading, returnAim).normalize()
    const pitch = pitchOf(direction)
    const yaw = yawOf(direction)
    actor.root.rotation.y = yaw
    if (since > strokeTime) actor.root.position.copy(neckPivot(pitch, yaw, draw, t))
    // The bow arm stays up for the follow-through. It then returns toward
    // the ribs and drops at the shoulder as the fingers find the new nock.
    const fold = recover * (1 - reload)
    const relax = smoothstep(since, 0.089, nockTime) * (1 - reload)
    // The relaxed hand tips the lower limb away from the cloth at the hip.
    lowerBow.setFromEuler(new T.Euler(-0.31 * relax, 0, 0.154 * relax, 'XYZ'))
    group.rotation.set(pitch, 0, 0)
    nockingPoint(shelf, draw).z -= drawLength(draw)
    shelf.z += 0.011 * impulse * (1 - reload) + 0.26 * fold
    shelf.sub(loweringPivot).applyQuaternion(lowerBow).add(loweringPivot)
    if (broken) {
      const drop = smoothstep(since, 0.129, 0.873)
      shelf.x -= 0.063 * drop
      shelf.y -= 0.271 * drop
      shelf.z -= 0.138 * drop
    }
    group.position.copy(shelf).applyQuaternion(group.quaternion)
    group.quaternion.multiply(lowerBow).multiply(cant)
    const drop = smoothstep(since, 0, 0.008) * (1 - smoothstep(since, 0.031, 0.128))
    nock.set(0, 0, pull)
    bend = limbs.flex(pull)
    bow.rotation.x = limbs.tilt
    // Keep the horn pad level while the grip pitches. It drops and folds away at release.
    const level = Math.asin((0.0102 * (1 - Math.cos(limbs.tilt))) / 0.0105)
    rest.rotation.set(-limbs.tilt, -1.47 * drop, level + 0.028 * drop, 'XYZ')
    bow.position.copy(gripOffset).applyQuaternion(bow.quaternion)
    for (let i = 0; i < 2; i++) {
      const strand = strings[i]
      end.copy(i === 0 ? limbs.tip : limbs.tail)
      strand.position.lerpVectors(nock, end, 0.5)
      strand.scale.y = end.distanceTo(nock)
      // The lower strand passes through 180 degrees at brace. Its angle in
      // the bow plane remains well defined even at exact opposition.
      strand.rotation.x = Math.atan2(end.z - pull, end.y)
    }
    gripHand.copy(bow.position).applyQuaternion(cant).applyQuaternion(lowerBow).add(shelf)
    onString.copy(nock).applyQuaternion(lowerBow).add(shelf)
    if (broken || since < nockTime) {
      // Relax the fingers. The hand follows the jaw toward the ear. It only
      // meets the string again after the arrow has left and the limbs settle.
      const follow = smoothstep(since, 0, 0.097)
      drawHand.copy(lastAnchor)
      // Clear the wider jaw angle before the wrist reaches the ear.
      drawHand.x += 0.022 * smoothstep(since, 0, 0.073)
      drawHand.z += 0.115 * follow
      drawHand.y += 0.011 * follow
      // A broken bow has no string to catch. Let the open hand come down to the ribs.
      drawHand.lerp(broken ? restingHand : onString, broken ? smoothstep(since, 0.108, 0.81) : recover)
      drawHand.x += 0.068 * Math.sin(Math.PI * recover)
      drawHand.y -= 0.043 * Math.sin(Math.PI * recover)
    } else drawHand.copy(onString)
    const slope = Math.tan(limbs.opening)
    actor.pose(
      dt,
      t,
      pitch,
      gripHand,
      drawHand,
      slope,
      draw,
      impulse,
      broken ? Math.min(since, 0.31) : since < nockTime ? since : -1,
      lookAt,
      group.quaternion,
      limbs.tilt,
      limbs.hook,
    )

    if (trial) return
    // The shaft belongs to the bow until the nock leaves the string at brace height.
    const driving = since <= strokeTime
    arrow.position.copy(nock)
    arrow.visible = driving || since >= nockTime
    flexShaft(arrow, driving ? since : 0, released)
    illuminate(t, driving ? released : charge, driving || prepared < 1 ? 1 : reload, driving ? extension - drive : 0)
    tipPosition.copy(nock).addScaledVector(forward, arrowLength)
    group.localToWorld(tipPosition)
  }
  return {
    align,
    direction,
    limbs: [upper, lower],
    grip: handle,
    arrowLight: fire,
    get kick() {
      return impulse
    },
    get ready() {
      return since >= reloadTime
    },
    get tip() {
      return tipPosition
    },
    get orientation() {
      return arrow.getWorldQuaternion(new T.Quaternion())
    },
    measure() {
      const position = (node: T.Object3D, local: T.Vector3) => node.localToWorld(local).toArray()
      return {
        balance: Math.cos(limbs.opening + limbs.hook) / Math.cos(limbs.opening - limbs.hook),
        length: strings[0].scale.y + strings[1].scale.y,
        bend,
        recoil: impulse,
        nock: position(group, nock.clone()),
        shelf: position(bow, vec(-shelfX, shelfY, 0)),
        upper: position(strings[0], vec(0, 0.5)),
        lower: position(strings[1], vec(0, 0.5)),
        tail: position(arrow, vec()),
        tip: position(arrow, vec(0, arrowLength)),
        direction: direction.toArray(),
        loaded: since >= reloadTime,
        ...actor.measure(),
      }
    },
    fire(charge: number) {
      if (trial) for (const cord of strings) cord.visible = false
      lastHeading.copy(direction)
      lastAnchor.copy(drawHand)
      released = charge
      velocity += 16 + charge * 28
      since = 0
    },
  }
}
