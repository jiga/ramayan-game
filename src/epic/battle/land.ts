import * as T from 'three'
import { random, tau, vec } from '../../bow/art'
import { Batch, patch } from '../../bow/shape'
import { deckHeight } from '../../bow/physics'
import { broadleaf } from '../../leap/forest'
import { texture } from '../../setu/materials'
import grass from '../../setu/assets/aerial_grass_rock-color.webp'
import bark from '../../setu/assets/palm_bark-color.webp'
import grain from '../../setu/assets/palm_bark-normal.webp'
import type { Range } from './range'

export function instances(scene: T.Scene, source: T.Mesh, sites: number[][], shadow = true) {
  const mesh = new T.InstancedMesh(source.geometry, source.material, sites.length)
  const point = new T.Object3D()
  for (const [i, [x, y, z, w, h, d, yaw]] of sites.entries()) {
    point.position.set(x, y, z)
    point.scale.set(w, h, d)
    point.rotation.y = yaw
    point.updateMatrix()
    mesh.setMatrixAt(i, point.matrix)
  }
  mesh.castShadow = shadow
  mesh.receiveShadow = true
  scene.add(mesh)
  return mesh
}

export function meshes(group: T.Object3D) {
  const meshes: T.Mesh[] = []
  group.traverse((node) => {
    if (node instanceof T.Mesh) meshes.push(node)
  })
  return meshes
}

// The opening in the canopy and the low sun share a direction.
export function sunlight(range: Range, war: boolean) {
  const { scene, s } = range
  const dusk = ['tataka', 'yajna', 'indrajit', 'kabandha'].includes(range.id)
  const direction = vec(0.28, 0.186, -1).normalize()
  const tint = dusk
    ? new T.Color(0.32, 0.47, 0.87)
    : war
      ? new T.Color(1.31, 0.81, 0.69)
      : new T.Color(1.12, 1.47, 1.15)
  scene.userData.sunDirection = direction
  scene.environmentIntensity = dusk ? 0.25 : 0.53
  scene.fog = new T.FogExp2(dusk ? 0x444964 : war ? 0xa04f37 : 0xd3aa78, war ? 0.008 : 0.023)
  const key = new T.DirectionalLight(dusk ? 0xbbd6ff : 0xffcb89, dusk ? 3.1 : 5.4)
  key.target.position.set(0, -1, -11)
  key.position.set(15, 28, -33)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.bias = -0.00024
  key.shadow.normalBias = 0.011
  Object.assign(key.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 83 })
  key.shadow.camera.updateProjectionMatrix()
  const fill = new T.DirectionalLight(dusk ? 0xffac68 : 0xffe2b6, dusk ? 1.17 : 1.79)
  fill.position.set(-6, 5, 9)
  const rim = new T.DirectionalLight(0x9dbbff, dusk ? 1.57 : 1.06)
  rim.position.set(-8, 3, -6)
  scene.add(key, key.target, rim, fill, new T.HemisphereLight(0xa9ceff, 0xbc6f48, dusk ? 0.51 : 0.83))
  if (range.id === 'samudra') return
  const sky = new T.Mesh(
    new T.SphereGeometry(220, 48, 24),
    new T.ShaderMaterial({
      depthWrite: false,
      side: T.BackSide,
      uniforms: { clouds: { value: s.sky }, sun: { value: direction }, tint: { value: tint } },
      vertexShader: `
      varying vec3 ray;
      void main() {
        ray=position;
        gl_Position=(projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.)).xyww;
      }`,
      fragmentShader: `
      varying vec3 ray;
      uniform vec3 sun,tint;
      uniform sampler2D clouds;
      void main() {
        vec3 n=normalize(ray);
        float d=length(n-sun);
        vec2 uv=vec2(.701+(atan(n.x,-n.z)-atan(sun.x,-sun.z))*.494,.427+n.y*.953);
        vec3 cloud=texture2D(clouds,clamp(uv,.001,.999)).rgb*tint;
        cloud=mix(cloud,vec3(.05,.105,.196),smoothstep(.37,.62,n.y));
        vec3 light=cloud+vec3(4.9,3.7,1.7)*tint*exp(-55.*d);
        gl_FragColor=vec4(light,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  )
  sky.renderOrder = 100
  sky.frustumCulled = false
  sky.material.addEventListener('dispose', () => s.sky.dispose())
  scene.add(sky)
}

// Each sal trunk grows from broad buttresses. Its lower section stays straight through the line of aim.
function sal(material: T.Material) {
  const work = new Batch()
  const rng = random(332)
  work.add(
    material,
    patch(40, 38, (u, v) => {
      const a = tau * u
      const r =
        (0.45 - 0.23 * v + 0.48 * Math.exp(-22 * v) * (0.6 + 0.4 * Math.sin(7 * a + v))) *
        (1 + 0.087 * Math.sin(4 * a + v) + 0.027 * Math.cos(16 * a + v * 3))
      return vec(r * Math.sin(a) + v ** 3 * 0.64, v * 11, r * Math.cos(a) + 0.27 * v ** 2)
    }),
    0xbba086,
    1.3,
    4.5,
  )
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4
    const h = 3.7 + rng() * 6.1
    const reach = 2.5 + rng() * 1.35
    const branch = (f: number) => vec(Math.sin(a) * reach * f, h + 1.9 * f + 1.2 * f ** 2, Math.cos(a) * reach * f)
    work.add(
      material,
      patch(10, 14, (u, v) => {
        const r = 0.18 * (1.1 - v) * (1 + 0.09 * Math.cos(6 * tau * u))
        return branch(v).add(vec(Math.sin(a + tau * u) * r, -0.74 * r * Math.cos(tau * u), Math.cos(a + tau * u) * r))
      }),
      0xa89079,
      0.72,
      2.5,
    )
    work.wire(
      material,
      0x94816d,
      [branch(0.45), branch(0.68).add(vec(0.8, 0, 0)), branch(0.87).add(vec(1.8, 0.5, -0.8))],
      0.037,
      7,
    )
  }
  return work.build('Sal').children[0] as T.Mesh
}

export async function grove(range: Range, row: T.Vector3[] = [], pit?: T.Vector3) {
  const { s, scene } = range
  const [ground, map, normalMap] = await Promise.all([texture(grass, true), texture(bark, true), texture(grain)])
  const rng = random(771 + range.id.length)
  const litter = s.basalt.clone()
  litter.map = ground
  litter.normalScale.setScalar(0.54)
  const earth = new Batch()
  earth.add(
    litter,
    patch(100, 100, (u, v) => {
      const x = (u - 0.5) * 90,
        z = 7 - v * 76
      const edge = T.MathUtils.smoothstep(Math.abs(x), 6, 16)
      const y = edge * (0.67 + 0.56 * Math.sin(x * 0.73 + z * 0.77) + 2 * Math.sin(z * 0.23) ** 2)
      const hole = pit ? 7.43 * (1 - T.MathUtils.smoothstep(Math.hypot(x - pit.x, z - pit.z), 1.32, 2.16)) : 0
      return vec(x, deckHeight + y - rng() * 0.027 - hole, z)
    }),
    0xcfad8a,
    8,
    7,
  )
  scene.add(earth.build('Forest floor'))
  const trunk = sal(new T.MeshStandardMaterial({ map, normalMap, vertexColors: true, roughness: 0.95 }))
  const trees: number[][] = [],
    crowns: number[][] = [],
    stones: number[][] = [],
    shrubs: number[][] = []
  function plant(x: number, y: number, z: number, size: number) {
    trees.push([x, y, z, size, size, size, tau * rng()])
    for (let j = 0; j < 5; j++) {
      const w = size * (4.2 + 3.8 * rng())
      const a = tau * rng()
      crowns.push([
        x + 3 * Math.sin(a) * size,
        y + size * (5.2 + rng() * 3.5),
        z + 3 * Math.cos(a) * size,
        w,
        w * 0.63,
        w,
        a,
      ])
    }
  }
  row.forEach((p) => plant(p.x, deckHeight, p.z, 1))
  for (let j = 0; j < 127; j++) {
    const z = -rng() * 51
    const x = (j % 2 ? -1 : 1) * (rng() * 31 + (z > -24 ? 6.4 : 0))
    plant(x, deckHeight - 0.7, z, 0.64 + rng())
  }
  for (let j = 0; j < 137; j++) {
    const side = j % 2 ? -1 : 1,
      z = 1 - 36 * rng()
    const x = side * (6.12 + rng() * 11)
    const h = (0.51 + 1.5 * rng()) * (0.84 + Math.abs(x) / 16)
    stones.push([x, deckHeight - 0.12, z, h, h * 0.86, h, rng() * tau])
    shrubs.push([x - side * rng(), deckHeight, z + 0.86, h * 1.1, h, h, tau * rng()])
  }
  for (const p of row) {
    for (let i = 0; i < 4; i++) {
      const size = 0.2 + rng() * 0.49
      shrubs.push([p.x + rng() * 1.5 - 0.75, deckHeight, p.z + rng() - 0.5, size, size, size, tau * rng()])
    }
  }
  instances(scene, trunk, trees)
  const canopy = broadleaf(s.leaves)
  const wind = { value: 0 }
  const base = canopy.material.onBeforeCompile.bind(canopy.material)
  canopy.material.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer)
    shader.uniforms.wind = wind
    shader.vertexShader =
      'uniform float wind;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      float a=wind+dot(instanceMatrix[3].xz,vec2(.27,.19));
      transformed.x+=.016*position.y*(sin(a)+.43*cos(a*2.3+position.z));
      transformed.y+=.012*sin(a*1.91+position.x*7.)*position.y;`,
      )
  }
  const leaves = instances(scene, canopy, crowns)
  leaves.onBeforeRender = () => {
    wind.value = range.wall * 1.6
  }
  meshes(s.brush).forEach((m, i, all) =>
    instances(
      scene,
      m,
      shrubs.filter((_, k) => k % all.length === i),
      false,
    ),
  )
  meshes(s.boulders).forEach((m, i, all) =>
    instances(
      scene,
      m,
      stones.filter((_, k) => k % all.length === i),
    ),
  )
  instances(scene, meshes(s.headland)[0], [
    [-18, -2, -53, 5, 3.76, 6, 0.2],
    [21, -2, -61, 7, 4.2, 6, 0.5],
  ])
  return trunk.material as T.MeshStandardMaterial
}
