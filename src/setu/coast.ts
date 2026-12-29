import * as T from 'three'
import { broadleaf } from '../leap/forest'
import { noise, PI, seeded, smooth, TAU, v, type Materials } from './materials'

export function lightWorld(scene: T.Scene, asset: Materials, mobile: boolean) {
  const direction = v(0.831, 0.301, -0.472).normalize()
  scene.userData.sunDirection = direction
  const sun = new T.DirectionalLight(0xffd199, 4.06)
  sun.position.copy(direction).multiplyScalar(15.2)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(mobile ? 1536 : 2048)
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.5, far: 31 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.00016
  sun.shadow.normalBias = 0.005
  sun.shadow.intensity = 0.94
  scene.environmentIntensity = 0.78
  scene.fog = new T.Fog(0xbad5d0, 11.5, 51)
  scene.add(sun, new T.HemisphereLight(0xfff0d7, 0x598b95, 0.83))
  const sky = new T.Mesh(
    new T.SphereGeometry(118, 48, 24),
    new T.ShaderMaterial({
      uniforms: { horizon: { value: asset.skyline }, sunDirection: { value: direction } },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `
      varying vec3 dir;
      void main(){
        dir=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec3 dir;
      uniform sampler2D horizon;
      uniform vec3 sunDirection;
      void main(){
        vec3 p=normalize(dir);
        vec2 uv=vec2(.70+atan(p.z,p.x)*.16,.18+clamp(p.y,0.,1.)*.487);
        vec3 sky=texture2D(horizon,uv).rgb;
        vec3 cloud=mix(vec3(.55,.73,.76),sky*vec3(1.,1.14,1.07),smoothstep(-.03,.21,p.y));
        float glow=max(dot(p,sunDirection),0.);
        float disc=smoothstep(.99963,.99985,glow);
        cloud+=vec3(1.,.52,.154)*(pow(glow,31.)*.69+pow(glow,410.)*1.66+disc*11.);
        gl_FragColor=vec4(cloud,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  )
  sky.renderOrder = 100
  scene.add(sky)
  return sun.position
}

export const islands = [
  [-7.4, -0.21, 3.18, 3.38, 0.47],
  [9.37, -0.08, 4.87, 6.12, 1.63],
  [-1.85, -8.54, 2.33, 1.66, 1.31],
  [4.08, -12.49, 3.63, 3.32, 2.35],
  [1.94, 7.85, 1.51, 1.84, 0.92],
  [10.21, 10.61, 4.16, 3.77, 2.82],
  [-8.99, -12.83, 3.47, 3.28, 1.37],
  [-12.03, 1.61, 3.12, 4.22, 2.28],
]

export function height(x: number, z: number) {
  let h = -1.65
  for (let i = 0; i < islands.length; i++) {
    const [cx, cz, rx, rz, high] = islands[i]
    const r = Math.hypot((x - cx) / rx, (z - cz) / rz)
    if (r > 1.94) continue
    const rough = noise(x * 0.87, z * 0.87) * 0.26 + noise(x * 2.87, z * 2.68) * 0.103 + noise(x * 5, z * 6) * 0.062
    const d = 1 - r + rough
    const peak = i < 2 ? high * smooth(d, -0.04, 0.46) : high * Math.max(0, d) ** 0.68
    h = Math.max(h, peak + Math.min(0, d) * 1.92 + rough * 0.76)
  }
  if (x < 0) h = Math.min(h, 0.226 + 0.17 * smooth(Math.abs(z), 0.69, 1.33) + Math.max(0, -x - 5.72) * 0.27)
  if (x > 4 && x < 6.73 && Math.abs(z) < 0.885) h = Math.min(h, 0.15 + Math.max(x - 5.02, 0) * 0.853)
  return h
}

export function coast(asset: Materials) {
  const land = new T.Group(),
    rand = seeded(9487)
  function place(model: T.Object3D, x: number, y: number, z: number, w: number, h: number, d: number, yaw: number) {
    const group = new T.Group(),
      copy = model.clone()
    const bounds = new T.Box3().setFromObject(copy)
    const size = bounds.getSize(new T.Vector3())
    copy.position.sub(bounds.getCenter(new T.Vector3()))
    group.add(copy)
    group.scale.set(w / size.x, h / size.y, d / size.z)
    group.position.set(x, y, z)
    group.rotation.y = yaw
    land.add(group)
  }
  const bed = new T.PlaneGeometry(34, 36, 196, 206).rotateX(-PI / 2)
  const pos = bed.getAttribute('position'),
    uv = bed.getAttribute('uv'),
    tint: number[] = []
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i)
    const h = height(x, z)
    pos.setY(i, h)
    uv.setXY(i, x * 0.29, z * 0.29)
    const wet = 0.55 + 0.5 * smooth(h, 0.04, 0.28)
    const growth = smooth(h + noise(x * 1.5, z * 1.5) * 0.38, 0.24, 0.59)
    tint.push(wet * (1.41 - growth * 1.15), wet * (1.28 - growth * 0.93), wet * (1.17 - growth * 0.94))
  }
  bed.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
  bed.computeVertexNormals()
  const sand = new T.Mesh(bed, new T.MeshStandardMaterial({ ...asset.sand, vertexColors: true }))
  sand.material.onBeforeCompile = (shader) => {
    shader.uniforms.highland = { value: asset.forest }
    shader.vertexShader =
      'varying float elevation;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nelevation=position.y;')
    shader.fragmentShader =
      'uniform sampler2D highland; varying float elevation;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      vec3 moss=texture2D(highland,vMapUv*.59).rgb;
      diffuseColor.rgb*=mix(vec3(1.),moss*vec3(3.5,7.,6.),smoothstep(.25,.49,elevation));
    `,
      )
  }
  sand.material.userData.ground = true
  sand.receiveShadow = true
  sand.castShadow = true
  land.add(sand)
  place(asset.coast, -7.32, 0.003, -0.71, 4.89, 0.63, 6.28, 0.24)
  place(asset.boulder, -5.09, -0.038, -1.51, 1.74, 0.94, 1.75, -0.35)
  place(asset.boulder, -4.99, -0.07, 1.47, 1.47, 0.68, 1.56, 1.17)
  place(asset.wall, 6.87, 0.63, -0.27, 8.75, 1.93, 2.04, -PI * 0.5)
  place(asset.boulder, 5.81, 0.207, 2.98, 2.88, 1.78, 2.58, -0.66)
  place(asset.boulder, 4.95, -0.034, 1.32, 1.67, 0.76, 1.29, 0.56)
  place(asset.stones, 4.81, -0.05, -1.07, 2.22, 0.65, 1.54, 0.7)
  place(asset.boulder, -1.63, 0.26, -7.9, 3.64, 1.65, 2.61, -0.33)

  const chunks: T.Mesh[] = []
  asset.stones.traverse((node) => {
    if (node instanceof T.Mesh) chunks.push(node)
  })
  for (const [i, chunk] of chunks.entries()) {
    const parts: T.Matrix4[] = []
    for (const [j, [cx, cz, rx, rz, h]] of islands.entries()) {
      const count = j === 1 ? 5 : j === 0 ? 4 : j < 4 ? 2 : 1
      for (let k = 0; k < count; k++) {
        const a = (TAU * (k + i / chunks.length + rand() * 0.44)) / count
        const x = cx + Math.cos(a) * rx * (0.81 + rand() * 0.32),
          z = cz + Math.sin(a) * rz * (0.79 + rand() * 0.27)
        if (Math.abs(z) < 0.93 && Math.abs(x) < 6.7) continue
        const size = (0.25 + 0.52 * rand()) * (j === 1 ? 1.59 : 1)
        const y = Math.max(height(x, z), -0.091) - size * 0.091
        const q = new T.Quaternion().setFromEuler(new T.Euler(rand() - 0.51, a, rand() - 0.45))
        parts.push(new T.Matrix4().compose(v(x, y, z), q, v(size * 1.29, size * (0.84 + h * 0.55), size)))
      }
    }
    const rock = new T.InstancedMesh(chunk.geometry.clone().center(), chunk.material, parts.length)
    parts.forEach((matrix, j) => rock.setMatrixAt(j, matrix))
    rock.castShadow = rock.receiveShadow = true
    land.add(rock)
  }

  const mountains = new T.Group()
  // Two ranges with different crest lines leave inlets between the hills.
  const slopes = new T.CylinderGeometry(52, 18, 1, 724, 94, true)
  const verts = slopes.getAttribute('position'),
    tc = slopes.getAttribute('uv')
  for (let i = 0; i < verts.count; i++) {
    const x = verts.getX(i),
      z = verts.getZ(i),
      r = Math.hypot(x, z)
    const fold = noise(0.14 * x, 0.14 * z)
    const hill = noise(x * 0.091 + fold * 0.21, z * 0.091 - fold * 0.13)
    const crown = noise(x * 0.43 + 0.47 * fold, z * 0.48 + 0.76 * hill)
    const spur = noise(x * 1.05 + crown, z * 1.32 + hill)
    const close = (r - 26 + hill * 5.7 + fold * 2.4) / 4.92
    const far = (r - 43 + fold * 2.2 - hill * 7.42) / 7.25
    const weather = hill * 4.18 + fold * 2.12 + crown * 2.33 + spur * 0.76 + noise(x * 2.77, z * 3.13) * 0.38
    const h = Math.max((4.08 + weather) * Math.exp(-close * close), (8.1 + weather) * Math.exp(-far * far))
    verts.setY(i, h * smooth(r, 18, 21.7) - 0.713)
    tc.setXY(i, x * 0.139, z * 0.139)
  }
  slopes.computeVertexNormals()
  const backdrop = new T.MeshStandardMaterial({
    map: asset.forest,
    side: T.DoubleSide,
    roughness: 0.92,
    fog: false,
  })
  // Anchor each crown to a slope vertex. The same haze covers the foliage and the ridge below.
  const crown = broadleaf(asset.trees)
  // A distant crown needs just four groups of branches, from the lower fringe to the highest leaves.
  const panels = crown.geometry.index!.array
  crown.geometry.setIndex([1, 5, 10, 15].flatMap((panel) => Array.from(panels.slice(panel * 24, panel * 24 + 24))))
  const sectors = Array.from({ length: 12 }, () => [] as number[])
  const normal = slopes.getAttribute('normal')
  for (let i = 0; i < verts.count; i++) {
    const x = verts.getX(i),
      z = verts.getZ(i)
    const cover = 0.54 + noise(x * 0.42, z * 0.39)
    const woodland = 1 - smooth(Math.hypot(x, z), 25.8, 33)
    const steep = Math.abs(normal.getY(i))
    if (verts.getY(i) > 0.11 && steep > 0.41 && rand() < woodland * cover * 1.27) {
      const sector = Math.floor((Math.atan2(x, z) / TAU + 1) * sectors.length) % sectors.length
      sectors[sector].push(i)
    }
  }
  const tree = new T.Object3D()
  // Let each camera reject the parts of the ridge outside its view.
  for (const sites of sectors) {
    const forest = new T.InstancedMesh(crown.geometry, crown.material, sites.length)
    sites.forEach((i, j) => {
      const span = 0.21 + rand() * 0.42
      tree.position.fromBufferAttribute(verts, i)
      tree.position.y -= span * 0.25
      tree.rotation.y = rand() * TAU
      tree.scale.set(span * 1.19, span * (0.72 + rand() * 0.53), span * 1.19)
      tree.updateMatrix()
      forest.setMatrixAt(j, tree.matrix)
      forest.setColorAt(j, new T.Color(0.81, 1, 0.93).multiplyScalar(0.31 + rand() * 0.61))
    })
    mountains.add(forest)
  }
  crown.material.fog = false
  for (const surface of [backdrop, crown.material]) {
    surface.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec3 peak;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        #ifdef USE_INSTANCING
          peak=(instanceMatrix*vec4(position,1.)).xyz;
        #else
          peak=position;
        #endif
        `,
        )
      shader.fragmentShader =
        'varying vec3 peak;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        float farSlope=smoothstep(20.,46.,length(peak.xz));
        float sunward=pow(max(dot(normalize(peak.xz),vec2(.87,-.494)),0.),5.);
        float valley=1.-smoothstep(-.3,5.8,peak.y);
        vec3 mist=vec3(.246,.343,.395)+sunward*vec3(.419,.23,.091);
        float air=.056+.304*farSlope+(.145+.29*farSlope)*valley;
        outgoingLight=mix(outgoingLight,mist,clamp(air,0.,.82));
        #include <opaque_fragment>
        `,
        )
      if (surface === backdrop) {
        shader.uniforms.cliff = { value: asset.basalt.map }
        shader.fragmentShader =
          'uniform sampler2D cliff;\n' +
          shader.fragmentShader.replace(
            '#include <map_fragment>',
            `
          vec3 slope=abs(inverseTransformDirection(normalize(vNormal),viewMatrix));
          vec2 relief=vec2(dot(peak.xz,vec2(.81,-.59)),peak.y)*.22;
          vec3 foliage=texture2D(map,vMapUv).rgb*texture2D(map,relief*.34).rgb;
          vec3 rock=mix(texture2D(cliff,vec2(peak.x,-peak.y)*.19).rgb,
                 texture2D(cliff,vec2(peak.z,-peak.y)*.19).rgb,slope.x);
          vec3 canopy=vec3(.013,.035,.027)+foliage*vec3(1.37,3.82,4.1);
          float stone=1.-smoothstep(.22,.69,slope.y);
          diffuseColor.rgb=mix(canopy,rock*vec3(1.57,1.67,1.66),stone);
        `,
          )
      }
    }
  }
  const range = new T.Mesh(slopes, backdrop)
  mountains.add(range)
  return { land, mountains }
}
