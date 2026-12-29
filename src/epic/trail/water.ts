import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import swellMap from '../../setu/assets/swell.webp'
import { texture } from '../../setu/materials'
import { vec } from '../../bow/art'
import type { Route } from './route'

// The mirror sees the actual banks and stones. Two ripples alter its normal at different scales.
export async function water(route: Route, stones: T.Vector3[] = []) {
  const { host, scene, id } = route
  const bank = id === 'exile',
    lake = id === 'pampa',
    quiet = lake || id === 'panchavati',
    sea = id === 'sampati'
  const width = sea ? 188 : bank ? 52 : 34
  const mesh = new Reflector(new T.PlaneGeometry(width, sea ? 212 : bank ? 18 : route.end + 18, 70, 128), {
    textureWidth: host.touch ? 391 : 742,
    textureHeight: host.touch ? 734 : 460,
    multisample: 0,
    clipBias: 0.0007,
  })
  mesh.rotation.x = -Math.PI / 2
  mesh.position.set(
    0,
    sea ? -3.1 : id === 'panchavati' ? -0.145 : bank ? -0.095 : 0,
    bank ? -route.end - 11.4 : -route.end * 0.5,
  )
  if (bank) route.animations.push(() => (mesh.visible = -route.camera.position.z > 66))
  const mirror = mesh.material as T.ShaderMaterial
  const shader = new T.MeshStandardMaterial({ roughness: 0.21 })
  const wave = await texture(swellMap)
  const impact = vec(0, 0, -30)
  const clock = { value: 0 }
  const sites = Array.from({ length: 24 }, (_, i) => stones[i] ?? vec(900, 0, 0))
  shader.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      trailWave: { value: wave },
      clock,
      impact: { value: impact },
      current: { value: quiet ? 0.33 : sea ? 1.35 : 1 },
      stones: { value: sites },
      riverColor: { value: new T.Color(lake ? 0x247d7e : sea ? 0x264051 : 0x318fa2) },
      mirrorMap: mirror.uniforms.tDiffuse,
      reflectMatrix: mirror.uniforms.textureMatrix,
    })
    s.vertexShader =
      `
      uniform mat4 reflectMatrix;
      uniform float clock,current;
      varying vec3 trailWater;
      varying vec4 refUV;
    ` +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float u=position.x*2.61+position.y*.74+clock*2.3*current;
      float v=position.y*2.64-clock*3.59*current;
      transformed.z+=current*(sin(u)*.023+cos(v+u*.12)*.017);
      trailWater=(modelMatrix*vec4(transformed,1.)).xyz;
      refUV=reflectMatrix*vec4(position,1.);
    `,
      )
    s.fragmentShader =
      `
      uniform sampler2D trailWave,mirrorMap;
      uniform vec3 impact,stones[24],riverColor;
      uniform float clock,current;
      varying vec3 trailWater;
      varying vec4 refUV;
    ` +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      vec2 p=trailWater.xz;
      vec3 a=texture2D(trailWave,p*.146+clock*vec2(.14,-.047)*current).rgb;
      vec3 b=texture2D(trailWave,p.yx*.51+clock*vec2(-.076,.31)*current+a.xy*.043).rgb;
      vec2 slope=((a.xy-.5)*.34+(b.yx-.5)*.216)*current;
      float edge=40.;
      for(int i=0;i<24;i++){
        edge=min(edge,length(p-stones[i].xz)-.75+max(-stones[i].y,0.));
      }
      float dist=length(p-impact.xy);
      float age=max(clock-impact.z,0.);
      float pressure=dist-1.76*age;
      float wake=exp(-pressure*pressure*13.-1.42*age);
      slope+=normalize(p-impact.xy+vec2(.0001))*sin(pressure*22.)*.21*wake;
      vec3 face=normalize(vec3(slope.x,1.,slope.y));
      vec3 sight=normalize(cameraPosition-trailWater);
      float fresnel=.204+.74*pow(1.-abs(dot(sight,face)),3.);
      vec2 uv=refUV.xy/refUV.w;
      vec3 reflected=texture2D(mirrorMap,clamp(uv+slope*vec2(.16,.22),.001,.999)).rgb;
      float foam=(1.-smoothstep(-.05,.32,edge-.16*(a.z-.5)))*current;
      float surf=smoothstep(.23,.79,a.z*.37+b.z*.63);
      vec3 body=riverColor*(.48+.56*surf);
      diffuseColor.rgb=body*(1.-fresnel);
      vec3 scatter=vec3(.74,.95,.96)*surf*(foam+.61*wake);
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      normal=normalize(mat3(viewMatrix)*face);
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      outgoingLight+=reflected*fresnel+scatter;
      #include <opaque_fragment>
    `,
        )
  }
  mesh.material = shader
  mesh.receiveShadow = true
  scene.add(mesh)
  route.animations.push((t) => (clock.value = t))
  route.teardown.push(() => {
    wave.dispose()
    mirror.dispose()
    mesh.getRenderTarget().dispose()
  })
  return (position: T.Vector3) => impact.set(position.x, position.z, route.time)
}
