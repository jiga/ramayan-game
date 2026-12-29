import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { texture } from '../../setu/materials'
import waves from '../../setu/assets/swell.webp'
import { springs, type Field, columns, rows, stride, south, west, spacing } from './ground'

// Only wet cells enter the draw. Coverage and foam come from the same triangles as the bank.
export async function pools(
  scene: T.Scene,
  field: Field,
  clock: { value: number },
  player: T.Vector3,
  mobile: boolean,
) {
  const { water, height, region } = field
  const map = await texture(waves)
  const verts: number[] = [],
    depth: number[] = [],
    index: number[] = []
  const meshIndex = new Int32Array(height.length).fill(-1)
  const positions: T.Vector3[] = []
  const sea = region === 'shore',
    storm = region === 'lanka'
  const roughness = sea ? 1.34 : region === 'ayodhya' || region === 'sarayu' ? 0.53 : 0.37
  function add(i: number) {
    if (meshIndex[i] >= 0) return meshIndex[i]
    const x = west + spacing * (i % stride),
      z = south + spacing * Math.floor(i / stride)
    verts.push(x, -z, 0)
    depth.push(water - height[i])
    return (meshIndex[i] = depth.length - 1)
  }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < columns; i++) {
      const k = j * stride + i
      if (Math.min(height[k], height[k + 1], height[k + stride], height[k + stride + 1]) > water + 0.082) continue
      index.push(add(k), add(k + stride), add(k + 1), add(k + stride), add(k + stride + 1), add(k + 1))
      if (!(i % 5 || j % 5)) positions.push(new T.Vector3(west + spacing * i, water, south + spacing * j))
    }
  if (sea || region === 'ayodhya' || region === 'sarayu') {
    // Continue the sea beyond the walkable grid.
    const rectangle = (x0: number, z0: number, x1: number, z1: number) => {
      const k = depth.length
      verts.push(x0, -z0, 0, x0, -z1, 0, x1, -z0, 0, x1, -z1, 0)
      depth.push(12, 12, 12, 12)
      index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
    }
    rectangle(-455, -410, 455, south)
    rectangle(-455, 36, 455, 245)
    rectangle(-455, south, west, 36)
    rectangle(112, south, 455, 36)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  geometry.setAttribute('depthBelow', new T.Float32BufferAttribute(depth, 1))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  const mesh = new Reflector(geometry, {
    textureWidth: mobile ? 352 : sea ? 698 : 481,
    textureHeight: mobile ? 490 : sea ? 442 : 307,
    multisample: 0,
    clipBias: 0.00043,
  })
  mesh.name = 'Monsoon water'
  mesh.position.y = water
  mesh.rotation.x = -Math.PI / 2
  const mirror = mesh.material as T.ShaderMaterial
  const material = new T.MeshStandardMaterial({ roughness: sea ? 0.214 : 0.302 })
  const ripple = { value: new T.Vector3(0, 0, -33) }
  const reflection = { value: 0 }
  const tone = new T.Color(storm ? 0x3c2c25 : sea ? 0x087b86 : region === 'dandaka' ? 0x052434 : 0x165452)
  const site = springs[region]
  const cascade = site ? new T.Vector3(site.x, site.z + 1.353 * site.r, site.r) : new T.Vector3(900, 900, 1)
  // One mirror serves the river and the rain film. Do not sample the render target while writing to it.
  const polished = !mobile && (region === 'ayodhya' || region === 'dandaka')
  let prepared = false
  function reflectionCamera() {
    if (!prepared) {
      scene.traverse((n) => {
        if (
          n instanceof T.Light ||
          n instanceof T.Sprite ||
          (n instanceof T.Mesh && !(n instanceof T.InstancedMesh) && n.name !== 'Terrain' && n.name !== 'Ridges')
        )
          n.layers.enable(9)
      })
      prepared = true
    }
    mesh.camera.layers.set(reflection.value > 0 ? 0 : 9)
  }
  const wet = {
    picture: { value: map },
    projection: { value: new T.Matrix4() },
    plane: { value: water },
    strength: { value: 0 },
    clock,
  }
  const inverse = new T.Matrix4()
  const gate = mesh.onBeforeRender
  mesh.renderOrder = -70
  mesh.frustumCulled = false
  mesh.onBeforeRender = function (...args) {
    wet.strength.value = 0
    wet.picture.value = map
    if (!polished && reflection.value <= 0) return
    const y = reflection.value > 0 ? water : field.floor(player.x, player.z)
    if (args[2].position.y < y + 0.041) return
    reflectionCamera()
    mesh.matrixWorld.elements[13] = y
    inverse.copy(mesh.matrixWorld).invert()
    gate.apply(mesh, args)
    mesh.matrixWorld.elements[13] = water
    wet.projection.value.multiplyMatrices(mirror.uniforms.textureMatrix.value, inverse)
    wet.picture.value = mirror.uniforms.tDiffuse.value
    wet.plane.value = y
    wet.strength.value = polished ? 1 : 0
  }
  material.customProgramCacheKey = () => 'mountain-water'
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      wave: { value: map },
      clock,
      ripple,
      reflection,
      handle: { value: roughness },
      tone: { value: tone },
      cascade: { value: cascade },
      mirrorMap: mirror.uniforms.tDiffuse,
      matrix: mirror.uniforms.textureMatrix,
    })
    s.vertexShader =
      `
      uniform float handle,clock;
      uniform mat4 matrix;
      attribute float depthBelow;
      varying vec3 pool;
      varying float depthHere;
      varying vec4 viewCoord;
    ` +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float a=position.x*2.26+position.y*.754+clock*2.38*handle;
      float b=position.y*2.11-clock*3.38*handle;
      transformed.z+=handle*(sin(a)*.017+cos(b+a*.12)*.021)*smoothstep(-.004,.213,depthBelow);
      pool=(modelMatrix*vec4(transformed,1.)).xyz;
      depthHere=depthBelow;
      viewCoord=matrix*vec4(position,1.);
    `,
      )
    s.fragmentShader =
      `
      uniform sampler2D wave,mirrorMap;
      uniform float clock,handle,reflection;
      uniform vec3 tone,ripple,cascade;
      varying vec4 viewCoord;
      varying vec3 pool;
      varying float depthHere;
    ` +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      vec2 p=pool.xz;
      vec3 a=texture2D(wave,p*.116+clock*vec2(.034,-.054)*handle).rgb;
      vec3 b=texture2D(wave,p.yx*.493+clock*vec2(-.046,.16)*handle+a.xy*.048).rgb;
      vec2 slope=((a.xy-.5)*.25+(b.yx-.5)*.165)*handle;
      float d=length(p-ripple.xy);
      float age=max(0.,clock-ripple.z);
      float offset=d-1.44*age;
      float wake=exp(-offset*offset*16.-1.63*age);
      slope+=normalize(p-ripple.xy+vec2(.0001))*cos(21.*offset)*.212*wake;
      vec3 N=normalize(vec3(slope.x,1.,slope.y));
      vec3 view=normalize(cameraPosition-pool);
      float fresnel=.12+.842*pow(1.-abs(dot(view,N)),3.);
      vec3 refl=vec3(0.);
      if(reflection>0.){
        vec2 st=viewCoord.xy/viewCoord.w;
        refl=texture2D(mirrorMap,clamp(st+slope*vec2(.176,.218),.001,.999)).rgb;
      }
      float surf=smoothstep(.23,.828,a.z*.529+b.z*.471);
      float wash=1.-smoothstep(-.085,.135,depthHere+(.21-surf)*.058);
      float impact=length((p-cascade.xy)*vec2(.743,1.19))/cascade.z;
      float foam=surf*wash*handle*.93;
      foam+=(.84+.174*sin(impact*43.-clock*4.1)+surf*.31)*(1.-smoothstep(.14,.583,impact-.36*(surf-.38)));
      vec3 wet=mix(tone*vec3(2.18,1.73,1.16),tone*.53,smoothstep(.02,.94,depthHere));
      diffuseColor.rgb=wet*(.538+.46*surf)*(1.-fresnel*reflection);
    `,
        )
        .replace('#include <normal_fragment_maps>', 'normal=normalize(mat3(viewMatrix)*N);')
        .replace(
          '#include <opaque_fragment>',
          `
      outgoingLight*=1.-.44*min(1.,foam);
      outgoingLight+=refl*fresnel*reflection+vec3(.84,.95,1.)*(foam+.174*surf*wake);
      outgoingLight/=1.+max(0.,dot(outgoingLight,vec3(.22,.67,.11))-.62)*.37;
      #include <opaque_fragment>
    `,
        )
  }
  mesh.material = material
  mesh.receiveShadow = true
  scene.add(mesh)
  const last = new T.Vector3(999, 0, 999),
    footprint = new T.Vector3(),
    look = new T.Vector3(),
    previous = new T.Vector3()
  const projection = new T.Matrix4(),
    view = new T.Frustum()
  function canSee(eye: T.Vector3, p: T.Vector3) {
    for (let i = 1; i < 9; i++) {
      const t = i / 9
      const x = eye.x + t * (p.x - eye.x),
        z = eye.z + t * (p.z - eye.z)
      if (field.floor(x, z) > eye.y + t * (water - eye.y) + 0.29) return false
    }
    return true
  }
  return {
    wet,
    update(camera: T.Camera) {
      camera.getWorldDirection(look)
      if (last.distanceToSquared(camera.position) > 0.18 || previous.distanceToSquared(look) > 0.0014) {
        projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
        view.setFromProjectionMatrix(projection)
        const extent = mobile ? 17 : 26
        let nearest = extent * extent,
          coverage = 0
        for (let i = 0; i < positions.length; i++) {
          const p = positions[i],
            d = camera.position.distanceToSquared(p)
          if (d > extent * extent || !view.containsPoint(p) || !canSee(camera.position, p)) continue
          nearest = Math.min(nearest, d)
          coverage += (6.25 * (camera.position.y - water)) / Math.max(1, d * Math.sqrt(d))
        }
        const blend = T.MathUtils.smoothstep(coverage, mobile ? 0.019 : 0.012, 0.064)
        reflection.value = (1 - T.MathUtils.smoothstep(Math.sqrt(nearest), mobile ? 8 : 14, extent)) * blend
        last.copy(camera.position)
        previous.copy(look)
      }
      if (player.y < water + 0.081 && player.y > water - 0.72 && player.distanceToSquared(footprint) > 0.26) {
        footprint.copy(player)
        ripple.value.set(player.x, player.z, clock.value)
      }
    },
    dispose() {
      mirror.dispose()
      map.dispose()
      mesh.getRenderTarget().dispose()
    },
  }
}
