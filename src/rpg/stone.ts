import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { Batch, patch, rod, turn } from '../bow/shape'
import { random, tau, vec as v } from '../bow/art'
import { palaceSurfaces } from '../bow/surfaces'
import { texture } from '../setu/materials'
import { surface } from '../epic/trail/land'
import { ring } from '../epic/court/art'
import fabric from '../epic/assets/silk.webp'
import bands from './assets/bands.webp'
import type { Region } from './contract'

export const patina = 0x94603d,
  gilt = 0xe4aa53,
  sand = 0xbfa988,
  chalk = 0xffe3ac

// Preserve the four horizontal rows on one carved stone atlas. The relief changes with the sun.
export function band(geometry: T.BufferGeometry, row: number) {
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setY(i, (3 - row + 0.015 + uv.getY(i) * 0.97) * 0.25)
  return geometry
}
export function brick(w: number, h: number, d: number, bevel = 0.028) {
  return bevel > 0
    ? new RoundedBoxGeometry(w, h, d, 1, Math.min(bevel, h * 0.21, d * 0.14, w * 0.14))
    : new T.BoxGeometry(w, h, d)
}
export async function masonry(region: Region) {
  const [palace, stone, deep, frieze, silk] = await Promise.all([
    palaceSurfaces(),
    surface('old_sandstone_02'),
    surface('dark_rock_02'),
    texture(bands, true),
    texture(fabric, true),
  ])
  const clock = { value: 0 }
  const city = region === 'ayodhya' || region === 'sarayu' || region === 'lanka'
  const terrain = city ? palace.stone : stone
  const carve = new T.MeshStandardMaterial({
    map: frieze,
    bumpMap: frieze,
    bumpScale: 0.047,
    roughness: 0.837,
    vertexColors: true,
  })
  const mineral = new T.MeshStandardMaterial({
    map: frieze,
    bumpMap: frieze,
    bumpScale: 0.038,
    roughness: 0.57,
    metalness: 0.68,
    vertexColors: true,
  })
  const cloth = new T.MeshStandardMaterial({
    map: silk,
    side: T.DoubleSide,
    vertexColors: true,
    roughness: 0.775,
    bumpMap: silk,
    bumpScale: 0.00171,
  })
  cloth.onBeforeCompile = (s) => {
    s.uniforms.stormTime = clock
    s.vertexShader =
      'uniform float stormTime;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float uWind=1.-uv.y;
      float wave=stormTime*2.54+position.z*.61+position.y*2.12+position.x;
      transformed.z+=uWind*uWind*(.23*sin(wave)+.16*sin(wave*.71+uv.x*4.3));
      transformed.x+=uWind*uWind*(.27+.22*sin(wave*.79+.5));
      transformed.y+=uWind*.04*cos(wave+position.x*3.);
    `,
      )
  }
  for (const m of [terrain, deep, carve, palace.frieze]) {
    m.onBeforeCompile = (s) => {
      s.vertexShader =
        'varying vec3 estate;\n' +
        s.vertexShader.replace(
          '#include <project_vertex>',
          `
        vec4 masonryPoint=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          masonryPoint=instanceMatrix*masonryPoint;
        #endif
        estate=(modelMatrix*masonryPoint).xyz;
        #include <project_vertex>
      `,
        )
      s.fragmentShader =
        'varying vec3 estate;\n' +
        s.fragmentShader.replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        vec2 u=vec2(estate.x*.41+estate.z*.34,estate.y*.26);
        vec3 fleck=texture2D(map,u*.471).rgb;
        float mineral=dot(fleck,vec3(.331,.537,.132));
        float seep=sin(3.27*estate.x+4.34*estate.z+2.*fleck.g)+.52*sin(12.18*estate.x+estate.z*7.7+estate.y*.46);
        float damp=clamp(.48+.27*seep-mineral*.83,.0,1.);
        diffuseColor.rgb*=mix(vec3(1.126,1.089,1.),vec3(.42,.474,.38),damp)+.46*fleck;
      `,
        )
    }
    m.customProgramCacheKey = () => 'aged stone'
  }
  return {
    ...palace,
    clock,
    terrain,
    deep,
    carve,
    mineral,
    cloth,
    city,
    color: region === 'lanka' ? 0xdca78e : city ? 0xf7d999 : region === 'dandaka' ? 0x898d89 : 0xb8b4a6,
  }
}
export type Stone = Awaited<ReturnType<typeof masonry>>

export function banner(
  work: Batch,
  a: Stone,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  pigment = 0xb21c10,
) {
  const sample = (u: number, t: number) => {
    const turn = 1 - t
    const point = Math.abs(2 * u - 1)
    return v(
      x + (u - 0.5) * w + 0.061 * turn * Math.sin(z + x + turn * 5),
      y - h * turn + turn * turn * turn * (0.215 * point + 0.026 * Math.sin(u * 85 + 0.32)),
      z +
        w *
          (0.069 * Math.cos(u * 5 * Math.PI + turn * 1.1) +
            0.053 * Math.sin(turn * 4 - 0.3) +
            0.017 * Math.cos(u * 40 + turn * 2)),
    )
  }
  work.add(a.cloth, patch(27, 25, sample), pigment, 1, 1)
  for (const edge of [0, 1])
    work.add(
      a.cloth,
      patch(2, 21, (u, q) => sample(0.039 * u + 0.961 * edge, q).add(v(0, 0, 0.007))),
      0xffeb98,
    )
  work.add(a.gold, rod(v(x - w * 0.65, y, z), v(x + w * 0.65, y, z), 0.038, 0.045, 10), gilt)
}
export function shaft(a: Stone, whole: boolean) {
  const w = new Batch()
  const color = a.color
  const height = whole ? 4.923 : 1.763
  for (const [size, y, h] of [
    [1.558, -0.073, 0.516],
    [1.432, 0.284, 0.226],
    [1.304, 0.449, 0.122],
    [1.23, 0.556, 0.126],
  ]) {
    w.add(a.terrain, brick(size, h, size).translate(0, y, 0), color, 0.841, 0.37)
  }
  w.add(
    a.carve,
    band(
      turn(
        [
          [0.61, 0.853],
          [1.139, 0.853],
        ],
        8,
      ).rotateY(Math.PI / 8),
      2,
    ),
    chalk,
    2,
  )
  w.add(
    a.terrain,
    turn(
      [
        [0.585, 0.775],
        [0.656, 0.807],
        [0.694, 0.769],
        [1.083, 0.761],
        [1.163, 0.809],
        [1.223, 0.811],
        [1.29, 0.652],
        [1.536, 0.603],
        [height, 0.491],
        [height + 0.06, 0.471],
        [height + 0.065, 0],
      ],
      16,
    ),
    color,
    2,
    2,
  )
  for (const [r, y, t] of [
    [0.786, 0.612, 0.043],
    [0.781, 1.122, 0.042],
    [0.768, 1.218, 0.022],
    [0.596, 1.507, 0.033],
    [0.57, 1.577, 0.022],
  ])
    w.add(a.deep, ring(r, t, y, 36), 0xfff2dc)
  w.add(
    a.carve,
    band(
      turn(
        [
          [1.299, 0.65],
          [1.516, 0.612],
        ],
        24,
      ),
      3,
    ),
    chalk,
    3,
  )
  if (whole) {
    for (let i = 0; i < 14; i++) {
      const angle = (tau * i) / 14
      w.add(
        a.terrain,
        turn(
          [
            [1.58, 0.017],
            [1.77, 0.071],
            [4.124, 0.053],
            [4.2, 0.005],
          ],
          6,
        )
          .translate(0, 0, 0.56)
          .rotateY(angle),
        color,
        0.13,
        1.027,
      )
    }
    for (const [width, y, h] of [
      [0.667, 1.67, 0.116],
      [0.651, 3.83, 0.11],
      [0.72, 4.11, 0.182],
      [0.832, 4.362, 0.422],
      [0.965, 4.674, 0.227],
    ]) {
      w.add(
        a.carve,
        band(
          turn(
            [
              [y - h * 0.5, width * 0.91],
              [y, width],
              [y + h * 0.5, width * 0.93],
            ],
            16,
          ),
          0,
        ),
        0xffebd6,
        3,
      )
      w.add(a.terrain, ring(width * 0.96, 0.037, y + h * 0.49, 32), color)
    }
    w.add(a.terrain, brick(1.957, 0.28, 1.926).translate(0, 4.964, 0), color)
  }
  return w.build(whole ? 'Carved pillar' : 'Broken pillar')
}
export function lotusCap(w: Batch, a: Stone, x: number, y: number, z: number, r: number) {
  w.add(
    a.gold,
    turn(
      [
        [0, 0.821],
        [0.133, 0.979],
        [0.258, 0.715],
        [0.364, 0.552],
        [0.614, 0.769],
        [0.86, 0.619],
        [1.22, 0.222],
        [1.329, 0.284],
        [1.436, 0.125],
        [1.856, 0.014],
      ],
      14,
    )
      .scale(r, r, r)
      .translate(x, y, z),
    gilt,
  )
  w.add(a.gold, ring(r * 0.897, 0.061 * r, y + 0.115 * r, 22).translate(x, 0, z), chalk)
}
export function torch(a: Stone) {
  const w = new Batch()
  w.add(a.deep, brick(0.732, 0.253, 0.741).translate(0, 0.042, 0), chalk)
  w.add(
    a.terrain,
    turn(
      [
        [0.15, 0.342],
        [0.231, 0.321],
        [0.281, 0.213],
        [0.794, 0.137],
        [0.827, 0.226],
        [0.943, 0.219],
        [0.964, 0.196],
        [1.011, 0.276],
      ],
      8,
    ),
    a.color,
  )
  w.add(
    a.carve,
    band(
      turn(
        [
          [0.321, 0.24],
          [0.623, 0.183],
        ],
        12,
      ),
      3,
    ),
    0xe1caa8,
  )
  w.add(
    a.gold,
    turn(
      [
        [0.987, 0.125],
        [1.036, 0.191],
        [1.077, 0.265],
        [1.156, 0.327],
        [1.231, 0.361],
        [1.252, 0.377],
        [1.274, 0.324],
        [1.063, 0],
      ],
      21,
    ),
    patina,
  )
  for (const [y, r] of [
    [0.253, 0.272],
    [0.671, 0.171],
    [0.793, 0.231],
    [0.989, 0.243],
    [1.24, 0.374],
  ])
    w.add(a.gold, ring(r, 0.021, y, 28), gilt)
  const rng = random(42)
  for (let i = 0; i < 11; i++) {
    const angle = (tau * i) / 11
    w.add(
      a.deep,
      new T.CylinderGeometry(0.064, 0.047, 0.422, 7)
        .rotateX(1.02 + 0.33 * rng())
        .translate(0, 1.218, 0.109)
        .rotateY(angle),
      0x793926,
    )
  }
  return w.build('Oil brazier')
}
