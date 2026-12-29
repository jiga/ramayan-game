import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import groomURL from './groom.glb?url'

// Shadow maps attenuate both the narrow reflection and the softer light that passes through the hair.
const highlights = `
  varying vec2 fiber;
  varying vec3 strand, crown;
  varying float fray, fine, fringe;
  vec3 sheen = vec3(0.);
  vec3 glow = vec3(0.);

  void reflectHair(const in IncidentLight light, const in vec3 P, const in vec3 N,
    const in vec3 V, const in vec3 coat, const in PhysicalMaterial hair,
    inout ReflectedLight reflected) {
    vec3 L = light.direction;
    vec3 T = strand / max(length(strand), 1.e-8);
    float nl = clamp(dot(N, L), 0., 1.);
    reflected.directDiffuse += BRDF_Lambert(hair.diffuseColor) * light.color * nl;
    vec3 H = normalize(L + V);
    float th = dot(T, H) + .014 * sin(fiber.x * 12. + fiber.y * 5.);
    float facing = clamp(dot(normalize(crown), V), 0., 1.);
    float edge = pow(1. - facing, 2.6);
    float rim = pow(1. - clamp(dot(N, V), 0., 1.), 2.);
    float through = pow(max(.0, -dot(V, L)), 4.);
    float narrow = pow(max(.0, 1. - (th + .09)*(th + .09)), 31.);
    float broad = pow(max(.0, 1. - (th - .14)*(th - .14)), 14.);
    sheen += light.color * (.14 + .86 * nl) *
      (vec3(.019, .018, .017) * narrow + vec3(.0152, .0091, .0057) * broad);
    float transmission = (.13 + .87*edge) * (rim*.65 + mix(.016,.149,fray)) +
      fine * (.026 + .47*edge + .105*fray) * (.2 + .8*narrow);
    glow += light.color * through * transmission * vec3(.229, .136, .076);
  }

  #undef RE_Direct
  #define RE_Direct reflectHair
`

// The second texture coordinate runs from the root to the tip of each lock.
export async function hair(root: T.Group, neck: T.Group, relaxed?: string) {
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(relaxed ?? groomURL)
  const locks = scene.children[0] as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  const material = new T.MeshStandardMaterial({
    color: 0x211713,
    vertexColors: true,
    roughness: 0.71,
    metalness: 0.014,
    side: T.DoubleSide,
  })
  const motion = { value: new T.Vector4() }
  const arm = { value: [0, 1, 2].map(() => new T.Vector3(0, -2, 0)) }
  const nape = { value: new T.Vector3() }
  const toChest = { value: new T.Quaternion() }
  const caseFrame = { value: new T.Matrix4() }
  let quiver: T.Object3D | undefined
  function drapeOver(sleeve?: T.Object3D) {
    quiver = sleeve
    // No sleeve means no outward displacement of the hair.
    if (!sleeve) caseFrame.value.makeScale(0, 0, 0)
    root.worldToLocal(neck.parent!.getWorldPosition(nape.value))
  }
  let source: T.Vector3[] = []
  const followArm = (joints: T.Vector3[]) => {
    source = joints
  }
  root.updateMatrix()
  const intoHair = root.matrix.clone().invert()
  const deform = (surface: T.Material) => {
    if (relaxed) surface.customProgramCacheKey = () => 'hair-over-shoulder'
    surface.onBeforeCompile = (shader) => {
      shader.uniforms.motion = motion
      shader.uniforms.arm = arm
      shader.uniforms.nape = nape
      shader.uniforms.toChest = toChest
      shader.uniforms.caseFrame = caseFrame
      shader.vertexShader =
        (relaxed ? '#define JOURNEY_LOCKS\n' : '') +
        `
          uniform vec4 motion;
          varying vec2 fiber;
          varying vec3 strand;
          varying vec3 crown;
          varying float fray;
          varying float fine, fringe;
          uniform vec3 arm[3];
          #ifdef JOURNEY_LOCKS
            uniform vec3 nape;
            uniform vec4 toChest;
            uniform mat4 caseFrame;
            vec3 followTurn(vec3 d, vec4 q) {
              return d + 2. * cross(q.xyz, cross(q.xyz, d) + q.w * d);
            }
          #endif
          // The upper envelope of rounded segments lifts windblown hair
          // over the arm. Use the same solver in the shadow pass.
          float clearance(vec3 p, vec3 a, vec3 b, float radius){
            vec3 segment=b-a;
            float x=dot(p.xz-a.xz,segment.xz)+radius*segment.y;
            float u=clamp(x/max(.0001,dot(segment.xz,segment.xz)),0.,1.);
            vec3 d=p-mix(a,b,u);
            return radius-.5*dot(d.xz,d.xz)/radius-d.y;
          }
        ` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        float freeLock=step(15.,mod(uv.x,32.));
        fine=step(31.,uv.x);
        fiber=vec2(mod(uv.x,16.),uv.y);
        fray=max(freeLock*uv.y, max(smoothstep(.171,.242,position.z),smoothstep(.071,.111,abs(position.x))));
        float bun=smoothstep(.10,.154,position.y)*(1.-smoothstep(.158,.222,position.z));
        vec3 shell=position-mix(vec3(0.,.005,.09),vec3(0.,.149,.124),bun);
        crown=normalMatrix*shell;
        // Backlight can cross the outer locks above the ears. The lower hair is denser.
        fringe = smoothstep(.013,.059,position.y) * (1.-smoothstep(.092,.122,position.y))
          * smoothstep(.071,.112,position.z) * (1.-smoothstep(.15,.216,position.z));
        #ifdef USE_COLOR
          strand=normalMatrix*(color.xyz*2.-1.);
        #else
          strand=vec3(0.,0.,1.);
        #endif
        float trailing=smoothstep(.14,.417,position.z);
        float lengthMask=(trailing+.27*smoothstep(.0,.162,-position.y)*smoothstep(.108,.168,position.z))*(1.-freeLock);
        float phase=motion.x*4.2+position.x*19.-position.z*23.1+position.y*4.;
        // The two sets of locks are disjoint. Their anchored roots need neither wave.
        if(lengthMask>0.){
          float ripple=sin(phase)+.38*sin(phase*2.55+position.z*12.);
          transformed.y+=lengthMask*(motion.y+.012*ripple);
          transformed.x+=lengthMask*(motion.z+.007*cos(phase*.94+position.z*6.));
          transformed.z+=lengthMask*(motion.w+.009*sin(phase*.7));
        }else if(freeLock>0. && uv.y!=0.){
          float tip=uv.y*uv.y*(1.+.12*fine);
          float billow=phase-uv.y*3.44+position.y*14.;
          transformed.x+=tip*(.24*motion.z-.004+.006*cos(billow));
          transformed.y+=tip*(.19*motion.y-.006+.008*sin(billow*.81));
          transformed.z+=tip*(.20*motion.w+.008*sin(billow*.71));
        }
        #ifdef JOURNEY_LOCKS
        // The roots turn with the skull. The tips rest on the back as the draw shoulder rises.
        if(position.y<-.012 && position.z>.071){
          float weight=smoothstep(.034,.241,-position.y)*smoothstep(.09,.164,position.z);
          vec4 turn=normalize(mix(vec4(0.,0.,0.,1.),toChest,weight));
          transformed=nape+followTurn(transformed-nape,turn);
          transformed+=.022*smoothstep(.12,.265,-position.y)*followTurn(vec3(0.,0.,1.),toChest);
          // Follow the rounded leather sleeve instead of cutting across the quiver.
          vec3 local=(transformed-caseFrame[3].xyz)*mat3(caseFrame);
          float radius=.081+.026*(1.-smoothstep(.065,.173,abs(local.y)));
          float push=radius-.5*local.z*local.z/radius-local.x;
          float loose=smoothstep(.012,.06,-position.y)*smoothstep(.071,.089,position.z);
          transformed+=caseFrame[0].xyz*(.5*(push+sqrt(push*push+.000361))*loose);
          #ifdef USE_COLOR
            strand=normalMatrix*followTurn(color.xyz*2.-1.,turn);
            #ifndef FLAT_SHADED
              vNormal=normalize(normalMatrix*followTurn(normal,turn));
            #endif
          #endif
          crown=normalMatrix*followTurn(shell,turn);
        }
        #else
        if(position.z>.119){
          float push=max(clearance(transformed,arm[0],arm[1],.095),clearance(transformed,arm[1],arm[2],.078));
          transformed.y+=.5*(push+sqrt(push*push+.0001))*smoothstep(.119,.207,position.z);
        }
        #endif
      `,
        )
      if (surface === material)
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <lights_physical_pars_fragment>',
            '#include <lights_physical_pars_fragment>\n' + highlights,
          )
          .replace('#include <color_fragment>', '')
          .replace(
            '#include <opaque_fragment>',
            `
        // Broad locks carry smaller fibres. Resolve the detail that falls inside this pixel.
        float u = fiber.x*47.4 + sin(fiber.y*11.3 + fiber.x*3.31);
        float stripe = cos(u + sin(2.17*u)*.61) * (1. - smoothstep(.87, 4.3, fwidth(u)));
        float strandUV = fiber.x * 15. + .36*sin(fiber.y*20.+fiber.x*3.13);
        float strandID=floor(strandUV);
        float randomHair=fract(34.7656*fract(strandID*.618031));
        float breakup=sin(strandUV*6.2832+2.63*randomHair+1.1*sin(strandUV*.174+fiber.y*11.39));
        float narrow=(breakup*.21+.51*(randomHair-.5))*(1.-smoothstep(.15,1.4,fwidth(strandUV)));
        float shade=(.93+.24*stripe+narrow)*clamp(length(strand),.36,1.);
        vec3 V = normalize(vViewPosition);
        float along = dot(strand, V) / max(length(strand), 1.e-8);
        float luster = pow(max(0., 1. - along*along), 6.);
        vec3 tone = (totalDiffuse*.32 + sheen + reflectedLight.indirectSpecular*.015)*shade;
        tone += vec3(.0044, .0034, .0028) * luster * shade;
        float root = 1. - smoothstep(.0, .16, fiber.y);
        tone += vec3(.004,.003,.0026) * root * shade;
        // Light spreads between fibres at the thin outline, including the shadowed side.
        vec3 C = normalize(crown);
        float grazing = max(0.,1. - abs(dot(C, V)));
        float scatter = mix(.005, .016, fray) * pow(grazing, 4.6);
        float spread = .29 * fringe * pow(grazing, 3.46);
        float feather = (scatter + spread) * (.72 + .77*fine) * shade;
        #if NUM_DIR_LIGHTS>0
          for(int i=0;i<NUM_DIR_LIGHTS;i++){
            vec3 L=directionalLights[i].direction;
            float back=pow(max(0.,-dot(V,L)),5.);
            glow += directionalLights[i].color * back * feather * vec3(1., .65, .26);
          }
        #endif
        float silver=smoothstep(.09,.30,diffuseColor.r);
        float salt=.77+.27*sin(fiber.x*2.17+fiber.y*3.9)+.073*sin(u*.315);
        vec3 hairLight=totalDiffuse*shade*salt*.64+(.22*sheen+.09*reflectedLight.indirectSpecular)*shade;
        hairLight+=.54*glow+.011*shade;
        vec3 ebony=tone/(1.+tone*2.8)+vec3(.0026,.0022,.002)*shade+glow;
        outgoingLight=mix(ebony,hairLight,silver);
        #include <opaque_fragment>
      `,
          )
    }
  }
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide })
  deform(material)
  deform(depth)
  locks.material.dispose()
  locks.material = material
  locks.customDepthMaterial = depth
  locks.name = 'Rama · swept hair and topknot'
  locks.frustumCulled = false
  root.add(locks)
  let lift = 0.022,
    sway = 0,
    extension = 0,
    vy = 0,
    vx = 0,
    vz = 0
  let lastPitch = 0,
    lastYaw = 0,
    pitchSpeed = 0,
    yawSpeed = 0
  const center = new T.Vector3(),
    axis = new T.Vector3(),
    across = new T.Vector3(),
    away = new T.Vector3()
  function update(dt: number, t: number, draw: number, recoil: number) {
    if (relaxed) toChest.value.copy(neck.parent!.quaternion).invert()
    if (quiver) {
      root.updateWorldMatrix(true, false)
      quiver.updateWorldMatrix(false, false)
      intoHair.copy(root.matrixWorld).invert().multiply(quiver.matrixWorld)
      center.setFromMatrixPosition(intoHair)
      axis.set(0.444, 0.887, -0.108).transformDirection(intoHair)
      away.set(0, 0, 1).applyQuaternion(toChest.value).cross(axis).normalize()
      across.crossVectors(axis, away)
      caseFrame.value.makeBasis(away, axis, across).setPosition(center)
    }
    for (let i = 0; i < source.length; i++) arm.value[i].copy(source[i]).applyMatrix4(intoHair)
    const pitch = neck.rotation.x,
      yaw = neck.parent?.rotation.y ?? 0
    if (dt > 0) {
      // Angular acceleration pulls the loose ends behind the turn.
      const newPitch = T.MathUtils.clamp((pitch - lastPitch) / dt, -4.9, 4.9)
      const newYaw = T.MathUtils.clamp((yaw - lastYaw) / dt, -5.8, 5.8)
      vx -= 0.143 * (newYaw - yawSpeed)
      vy += 0.115 * (newPitch - pitchSpeed)
      pitchSpeed = newPitch
      yawSpeed = newYaw
    }
    lastPitch = pitch
    lastYaw = yaw
    const wind = 0.63 + 0.18 * Math.sin(t * 2.1) + 0.22 * Math.cos(t * 0.86)
    vy += dt * (127 * (0.046 * wind + 0.023 * recoil + 0.008 * draw - lift) - 12 * vy)
    vx += dt * (96 * (0.024 * Math.cos(1.45 * t) + 0.021 * wind + 0.016 * recoil - sway) - 9 * vx)
    vz += dt * (128 * (0.019 * wind - 0.013 * recoil - extension) - 12 * vz)
    lift += vy * dt
    sway = T.MathUtils.clamp(sway + vx * dt, -0.118, 0.048)
    extension += vz * dt
    if (relaxed) motion.value.set(t * 0.64, lift * 0.32, sway * 0.44, extension * 0.52)
    else motion.value.set(t, lift, sway, extension)
  }
  return { update, followArm, drapeOver, dispose: () => depth.dispose() }
}
