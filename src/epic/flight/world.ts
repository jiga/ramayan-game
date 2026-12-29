import { imageMap } from '../../maps'
import * as T from 'three'
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'
import dawn from '../../landscape/flight-sky.webp'
import dusk from '../../landscape/bow-sky.webp'
import canopy from '../../landscape/canopy.webp'
import { random, vec, tau } from '../../bow/art'
import { patch } from '../../bow/shape'
import { texture } from '../../setu/materials'
import { broadleaf } from '../../leap/forest'
import { cliffs, cliffSurface } from '../../leap/terrain'
import { Flight } from '../../leap/flight'
import { horizon } from '../../leap/horizon'
import { makeHanuman, preloadHanuman } from '../../leap/hanuman'
import { type Sky, smoothstep } from './sky'

export async function hanuman(sky: Sky, plain = false) {
  await preloadHanuman()
  const { hero, animate } = makeHanuman(plain)
  const body = new T.Group()
  body.add(hero)
  sky.scene.add(body)
  return { body, hero, animate }
}

// Only weather and position drive the coastal light. These journeys do not use the gate course.
class Weather extends Flight {
  cover = 0
  drift = 0
  get storm() {
    return this.cover
  }
  get crosswind() {
    return this.drift
  }
  get rise() {
    return 0
  }
}

export async function sea(sky: Sky, hero: T.Group) {
  const [ocean, rocks, leaves] = await Promise.all([horizon(sky.scene), cliffs(), texture(canopy, true)])
  sky.restoreGraphics = ocean.restoreGraphics
  const shrub = broadleaf(leaves)
  const air = new Weather(
    () => 0,
    () => {},
  )
  const rnd = random(273)
  const landscape = new T.Group()
  const forest = new T.InstancedMesh(shrub.geometry, shrub.material, 960)
  forest.count = 0
  landscape.add(forest)
  sky.scene.add(landscape)
  const ground = rocks.map(cliffSurface)
  function island(x: number, z: number, w: number, h: number, depth = w, plants = 20) {
    const shape = Math.floor(rnd() * rocks.length)
    const mesh = rocks[shape].clone()
    mesh.position.set(x, -1, z)
    mesh.scale.set(w, (h + 1) / 0.97, depth)
    mesh.receiveShadow = mesh.castShadow = true
    mesh.rotation.y = rnd() * 0.45 - 0.225
    mesh.layers.enable(3)
    mesh.updateMatrixWorld()
    landscape.add(mesh)
    for (let i = 0; i < plants; i++) {
      const px = x + (rnd() - 0.5) * 0.6 * w
      const pz = z + (rnd() - 0.5) * 0.6 * depth
      const level = ground[shape](px, pz, h + 4, mesh.matrixWorld)
      if (level < 0.5 || forest.count >= forest.instanceMatrix.count) continue
      const size = Math.min(8, w * (0.07 + 0.17 * rnd()))
      forest.setMatrixAt(
        forest.count++,
        new T.Matrix4()
          .makeRotationY(tau * rnd())
          .scale(vec(size, size * 0.73, size))
          .setPosition(px, level - 0.21 * size, pz),
      )
    }
  }
  return {
    air,
    island,
    illuminate() {
      ocean.atmosphere(hero, rocks[0].material.map!)
    },
    update() {
      sky.wind.speed = air.speed
      sky.wind.bank = air.bank
      sky.wind.wet = air.storm
      sky.scene.userData.sunVisibility = 1 - air.storm
      ocean.update(sky.time, sky.camera, air)
    },
    dispose: ocean.dispose,
  }
}

export async function sunlight(sky: Sky, evening = false, radius = 12) {
  const { scene } = sky
  // A valley may override the sky haze. The order of image downloads must not choose its colour.
  scene.fog = new T.FogExp2(evening ? 0xc99077 : 0xc9b5a4, 0.009)
  const map = await imageMap(evening ? dusk : dawn)
  map.colorSpace = T.SRGBColorSpace
  const dir = vec(evening ? 0.36 : 0.31, evening ? 0.13 : 0.215, -1).normalize()
  const dome = new T.Mesh(
    new T.SphereGeometry(620, 48, 24),
    new T.ShaderMaterial({
      uniforms: { sky: { value: map }, sun: { value: dir } },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=(projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.)).xyww;
      }`,
      fragmentShader: `
      varying vec3 ray;
      uniform sampler2D sky;
      uniform vec3 sun;
      void main(){
        vec3 d=normalize(ray);
        float a=atan(d.x,-d.z), h=asin(d.y);
        vec2 uv=${evening ? 'vec2(.7007+(a-.35)/1.56,.438+h)' : 'vec2(.5+a/2.52,.158+.89*h)'};
        float edge=smoothstep(0.,.11,min(uv.x,1.-uv.x));
        vec3 low=texture2D(sky,vec2(.24+.21*sin(a*2.),uv.y)).rgb;
        vec3 c=mix(low,texture2D(sky,uv).rgb,edge);
        c=mix(c,vec3(.056,.108,.234),smoothstep(.84,1.09,uv.y));
        float disc=distance(d,sun);
        c=c*(1.+1.1*c.r*c.r)+vec3(4.,2.,.85)*exp(-disc*82.);
        c=mix(c,vec3(.45,.357,.32),1.-smoothstep(-.235,.056,h));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  )
  dome.frustumCulled = false
  dome.renderOrder = 100
  const key = new T.DirectionalLight(evening ? 0xffbb76 : 0xffe3ad, evening ? 4.2 : 4.8)
  key.castShadow = true
  key.shadow.mapSize.set(1536, 1536)
  key.shadow.normalBias = radius * 0.0008
  key.shadow.bias = -0.00018
  Object.assign(key.shadow.camera, { left: -radius, bottom: -radius, right: radius, top: radius, near: 0.2, far: 165 })
  key.shadow.camera.updateProjectionMatrix()
  const fill = new T.DirectionalLight(0xffd19b, evening ? 1.23 : 1.56)
  fill.position.set(-5, 9, 4)
  scene.add(dome, key, key.target, fill, new T.HemisphereLight(0xc3e5ff, 0xac6b4c, evening ? 0.56 : 0.75))
  scene.userData.sunDirection = dir
  scene.environmentIntensity = evening ? 0.252 : 0.444
  return {
    follow(p: T.Vector3) {
      key.target.position.copy(p)
      key.position.copy(p).addScaledVector(dir, 74)
    },
    dispose() {
      map.dispose()
    },
  }
}

// The ridges and the tree line stay fixed as the camera crosses the valley.
export async function valley(sky: Sky, alpine = false) {
  const rnd = random(alpine ? 712 : 863)
  const noise = new ImprovedNoise()
  const [stacks, leaves] = await Promise.all([cliffs(), texture(canopy, true)])
  const surface = stacks[0].material
  const ground = new T.Group()
  sky.scene.add(ground)
  const tree = broadleaf(leaves)
  const trees = alpine ? 1152 : 2080
  const forest = new T.InstancedMesh(tree.geometry, tree.material, trees)
  ground.add(forest)
  forest.count = 0
  if (alpine) {
    sky.scene.fog = new T.FogExp2(0xb3cbe2, 0.0067)
    sky.scene.add(new T.HemisphereLight(0xd8f3ff, 0x88674a, 1.17))
    surface.normalScale.setScalar(1.427)
  } else {
    surface.emissive.setHex(0x0d1d13)
    surface.normalScale.setScalar(0.51)
  }
  for (let j = 0; j < 4; j++) {
    const center = [0, -24, -55, -105][j]
    const extent = [68, 94, 142, 198][j]
    const width = [18, 21, 32, 51][j]
    const profile = (x: number, z: number) => {
      const u = (z - center) / width
      const a = x / (11 + j * 6.17),
        b = z / (12 + j * 5.48)
      const bend = noise.noise(a * 0.72, b * 0.41, 17.521)
      const split = noise.noise(a * 1.82 + bend * 0.4, b * 1.27, 22.01)
      const gully = noise.noise(a * 5.99 + split, b * 2.74, 4.78)
      const crag = noise.noise(a * 18.67 + gully * 0.42, b * 10.24, 12.36)
      if (!alpine) {
        const soil = 1.17 * bend + 0.386 * split + 0.119 * gully + 0.042 * crag
        return [-11, -7, -4, 0.7][j] + [5.4, 6.8, 7, 11][j] * soil - 12.4 * u * u
      }
      const exposure = 1 - Math.sqrt(0.034 + (split + 0.126 * gully) ** 2)
      const spur = noise.noise(0.41 * a, 0.523 * b, 27.45)
      const formation = 0.898 + 0.47 * bend + 0.357 * exposure ** 2 + 0.066 * gully + 0.024 * crag + 0.362 * spur
      const snowShelf = 0.41 * Math.sin(4.32 * formation + 2.37 * b)
      return -18.7 + [8, 19, 30, 44][j] * formation + snowShelf - 31.1 * u * u
    }
    const shape = patch(alpine ? 483 : 209, alpine ? 58 : 31, (u, v) => {
      const x = (2 * u - 1) * extent,
        z = center + (0.5 - v) * width * 2
      return vec(x, profile(x, z), z)
    })
    const { position: p, uv, normal } = shape.attributes
    const colors = new T.BufferAttribute(new Float32Array(p.count * 3), 3)
    const base = new T.Color(alpine ? 0x758899 : 0x819948)
    const snow = new T.Color(10.3, 11.3, 12.18)
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i),
        y = p.getY(i)
      const wear = noise.noise(x * 0.633, 1.348, z * 0.97)
      const slope = normal.getY(i)
      const tint = base.clone().multiplyScalar(0.784 + 0.311 * wear + 0.207 * slope)
      if (alpine) {
        const cold = smoothstep(y + wear * 4 + 2.1 * noise.noise(x, 0.183, z), 8, 17)
        const ice = cold * smoothstep(slope + 0.214 * wear, 0.348, 0.743)
        tint.lerp(snow, ice)
      } else tint.multiplyScalar(0.723 + 0.572 * rnd())
      colors.setXYZ(i, tint.r, tint.g, tint.b)
      uv.setXY(i, x * 0.143, (z - y * 0.82) * 0.122)
    }
    shape.setAttribute('color', colors)
    const mountain = new T.Mesh(shape, surface)
    mountain.receiveShadow = true
    ground.add(mountain)
    if (j > 1) continue
    for (let i = 0; i < trees / 2; i++) {
      const vertex = Math.floor(rnd() * p.count)
      if (normal.getY(vertex) < 0.61) continue
      const x = p.getX(vertex),
        y = p.getY(vertex),
        z = p.getZ(vertex)
      if (alpine && y > 0.13) continue
      const size = alpine ? 0.73 + rnd() * 1.17 : (2.183 + rnd() * 5.62) * (1 + j * 0.26)
      forest.setMatrixAt(
        forest.count++,
        new T.Matrix4()
          .makeRotationY(tau * rnd())
          .scale(vec(size, size * 0.79, size))
          .setPosition(x, y - 0.257 * size, z),
      )
    }
  }
  return ground
}
