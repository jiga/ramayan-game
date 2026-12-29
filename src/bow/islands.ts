import * as T from 'three'
import { broadleaf, coconut } from '../leap/forest'
import { random, vec, tau } from './art'
import { seaLevel } from './physics'
import type { Surfaces } from './surfaces'

// Low reefs behind the bridge separate the sea from the distant hazy coast.
// Each ridge has a back slope and a shore below the wave troughs.
export function islands(scene: T.Scene, surfaces: Surfaces, vapour: T.Data3DTexture) {
  const rnd = random(58133)
  const forward = vec(-0.654, 0, 0.757).normalize(),
    right = vec(-forward.z, 0, forward.x)
  const position: number[] = [],
    triangles: number[] = [],
    uv: number[] = []
  const shore = (along: number, across: number, height: number) => {
    position.push(forward.x * along + right.x * across, seaLevel + height, forward.z * along + right.z * across)
    uv.push(across * 0.105, along * 0.17)
  }
  const mountain = (x: number, r: number) => Math.exp(-(x * x) / (r * r))
  const sites: T.Vector3[] = []
  for (const [level, depth, thickness] of [
    [0, 199, 29],
    [1, 139, 21],
    [2, 91, 16],
    [3, 161, 34],
  ]) {
    if (level === 3) {
      // The south end of the causeway meets a low, forested shore.
      forward.set(0, 0, 1)
      right.set(-1, 0, 0)
    }
    const heightScale = level === 3 ? 1 : 0.72
    const m = level === 0 ? 368 : 271,
      n = level === 2 ? 23 : 31
    for (let i = 0; i <= m; i++) {
      const x = (i / m - 0.5) * depth * 1.24
      const y = x / depth
      const base =
        level === 3
          ? -3 + 10 * mountain(y, 0.24) + 4 * mountain(y + 0.252, 0.109) + 3 * mountain(y - 0.155, 0.132)
          : level === 0
            ? 3.1 +
              9.5 * mountain(y + 0.236, 0.112) +
              8 * mountain(y - 0.149, 0.105) +
              5 * mountain(y - 0.258, 0.062) +
              12 * mountain(y - 0.379, 0.079)
            : level === 1
              ? -2.7 +
                10 * mountain(y + 0.188, 0.115) +
                6.3 * mountain(y - 0.234, 0.082) +
                9 * mountain(y - 0.347, 0.093)
              : -4.9 + 9 * mountain(y + 0.162, 0.076) + 9.6 * mountain(y - 0.328, 0.087)
      const detail =
        Math.sin(x * 0.56 + level * 2) * 0.101 + Math.cos(x * 0.92 + 1.9) * 0.078 + Math.cos(x * 2.8 + level) * 0.037
      const peak = base * (0.954 + 0.63 * detail + 0.034 * (rnd() - 0.5))
      const center = depth + 2.31 * Math.sin(x * 0.133) + 0.57 * Math.cos(x * 0.49)
      for (let j = 0; j <= n; j++) {
        const t = (j / n) * 2 - 1
        const along = center + t * thickness * (0.84 + 0.11 * Math.sin(x * 0.52))
        const layer = 3.21 * Math.sin(t * 10 + x * 0.17) * 0.18 + Math.sin(x * 1.27 - t * 4) * 0.28
        const h = (peak + 4) * (1 - Math.abs(t) ** 1.24) - 4 + layer + rnd() * 0.46
        const start = position.length / 3
        // Taper both capes into the water at the mouth of the channel.
        const edge = level === 3 ? 1 : T.MathUtils.smoothstep(Math.abs(x / along + 0.161), 0.075, 0.18)
        const height = (h * heightScale + 3) * edge - 3
        shore(along, x, height)
        if (i < m && j < n) {
          const end = start + n + 1
          triangles.push(start, end, start + 1, end, end + 1, start + 1)
        }
        if (level > 0 && height > 1.42 && t > -0.36 && t < 0.18 && rnd() < (level === 2 ? 0.69 : 0.27)) {
          sites.push(vec(forward.x * along + right.x * x, seaLevel + height, forward.z * along + right.z * x))
        }
      }
    }
  }
  const geom = new T.BufferGeometry()
  geom.setIndex(triangles)
  geom.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geom.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geom.computeVertexNormals()
  const clock = { value: 0 }
  const terrain = new T.Mesh(
    geom,
    new T.ShaderMaterial({
      uniforms: { rock: { value: surfaces.basalt.map }, density: { value: vapour }, clock },
      vertexShader: `
      varying vec3 world,slope;
      varying vec2 uv0;
      void main(){
        world=position;
        slope=normal;
        uv0=uv;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }
    `,
      fragmentShader: `
      varying vec3 world,slope;
      varying vec2 uv0;
      uniform float clock;
      uniform sampler2D rock;
      uniform highp sampler3D density;
      void main(){
        float d=length(world-cameraPosition);
        float high=world.y+5.;
        vec3 n=normalize(slope);
        float diffuse=max(0.,dot(n,normalize(vec3(.51,.36,-1.))));
        vec3 stone=texture2D(rock,uv0).rgb*.61*vec3(.28,.59,1.);
        vec3 cliff=stone*(.24+.63*diffuse)+vec3(.0005,.0024,.008);
        vec3 p=world*.003+clock*vec3(.0016,0.,-.0004);
        float bank=.72*textureLod(density,p,0.).r+.28*textureLod(density,p.yzx*2.7,0.).r;
        float seaMist=clamp(.42+.41*bank,0.,1.)*exp(-max(0.,high)*.286);
        float air=1.-exp(-.000016*d*d);
        vec3 haze=mix(vec3(.005,.017,.044),vec3(.022,.048,.106),air);
        vec3 color=mix(cliff,haze,air);
        color=mix(color,vec3(.028,.066,.14),seaMist);
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
      side: T.DoubleSide,
    }),
  )
  terrain.name = 'Moonlit capes'
  scene.add(terrain)

  // Each crown grows from the sampled surface. Leaf sprays and palm fronds
  // use the same geometry as the approach to Lanka.
  function foliage(source: T.Mesh, points: T.Vector3[], palms: boolean) {
    const mat = new T.MeshBasicMaterial({
      map: palms ? null : surfaces.leaves,
      alphaTest: 0.46,
      alphaToCoverage: true,
      fog: false,
      side: T.DoubleSide,
    })
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.clock = clock
      shader.vertexShader =
        'uniform float clock; varying vec3 farPoint;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        vec3 at=instanceMatrix[3].xyz;
        transformed.x-=.025*position.y*position.y*sin(clock*1.65+at.x*.18);
        farPoint=(instanceMatrix*vec4(transformed,1.)).xyz;
      `,
        )
      shader.fragmentShader =
        'varying vec3 farPoint;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        float d=length(farPoint-cameraPosition);
        float mist=exp(-.25*max(0.,farPoint.y+5.));
        float air=1.-exp(-.000016*d*d);
        vec3 haze=mix(vec3(.005,.017,.044),vec3(.022,.048,.106),air);
        vec3 leaf=vec3(.001,.004,.011)+vec3(.011,.018,.035)*outgoingLight.g;
        outgoingLight=mix(mix(leaf,haze,air),vec3(.026,.063,.135),mist*.55);
        #include <opaque_fragment>
      `,
        )
    }
    source.material instanceof T.Material && source.material.dispose()
    const group = new T.InstancedMesh(source.geometry, mat, points.length)
    const plant = new T.Object3D()
    points.forEach((v, i) => {
      const scale = palms ? 1.4 + rnd() * 2.68 : 0.61 + rnd() * 1.34
      plant.position.copy(v)
      plant.position.y -= palms ? 0.18 : 0.086
      plant.scale.setScalar(scale)
      plant.rotation.y = rnd() * tau
      plant.updateMatrix()
      group.setMatrixAt(i, plant.matrix)
    })
    group.name = palms ? 'Distant palms' : 'Shore canopy'
    scene.add(group)
  }
  foliage(broadleaf(surfaces.leaves), sites, false)
  foliage(coconut(8192), sites.filter((p, i) => i % 31 === 6 && p.length() < 151).slice(0, 12), true)
  return (t: number) => {
    clock.value = t
  }
}

// Integrate low mist where wind draws spray off the crests. The ray enters at
// the box face and ends at its exit or at the water, whichever comes first.
export function seaMist(scene: T.Scene, volume: T.Data3DTexture) {
  const t = { value: 0 }
  const air = new T.Mesh(
    new T.BoxGeometry(201, 15, 68),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { clock: t, vapour: { value: volume } },
      vertexShader: `
      varying vec3 world;
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
      fragmentShader: `
      uniform float clock;
      uniform highp sampler3D vapour;
      varying vec3 world;
      void main(){
        vec3 d=normalize(world-cameraPosition);
        vec3 corner=mix(vec3(-100.5,-5.,8.),vec3(100.5,10.,76.),step(vec3(0.),d));
        vec3 dist=(corner-world)/d;
        float stepSize=min(min(dist.y,dist.z),dist.x)/18.;
        float rnd=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        float trans=1.;
        vec3 scatter=vec3(0.);
        for(int j=0;j<18;j++){
          vec3 q=world+d*((float(j)+rnd)*stepSize);
          float altitude=q.y+5.;
          vec3 uv=(q+vec3(1.25,0.,-.51)*clock)*vec3(.00274,.009,.00195);
          float f=.62*textureLod(vapour,uv,0.).r+.26*textureLod(vapour,uv.zxy*2.01,0.).r+
            .12*textureLod(vapour,uv.yzx*5.36,0.).r;
          float layer=smoothstep(.28,.74,f)*(1.-smoothstep(1.6,7.4,altitude));
          float plume=smoothstep(.46,.77,f)*(1.-smoothstep(5.4,13.,altitude));
          float light=textureLod(vapour,uv+vec3(-.006,.017,.003),0.).r;
          float highLight=smoothstep(.3,.53,f-.42*light)*smoothstep(3.,11.,altitude);
          float fade=smoothstep(11.,33.,q.z)*(1.-smoothstep(58.,76.,q.z));
          float edge=smoothstep(2.8,9.,abs(q.x))*(1.-smoothstep(76.,100.,abs(q.x)));
          float channel=smoothstep(.065,.21,abs(q.x / max(8.,q.z)+.58));
          float alpha=1.-exp(-(layer*.052+plume*.093)*stepSize*fade*edge*channel);
          vec3 color=mix(vec3(.006,.021,.072),vec3(.054,.121,.26),clamp(.13+.61*light+.26*plume,0.,1.));
          color+=vec3(.51,.429,.195)*highLight*highLight;
          scatter+=color*trans*alpha;
          trans*=1.-alpha;
        }
        gl_FragColor=vec4(scatter/max(.0001,1.-trans),1.-trans);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  )
  air.position.set(0, 2.5, 42)
  air.name = 'Sea spray'
  air.renderOrder = 1
  scene.add(air)
  return (time: number) => {
    t.value = time
  }
}
