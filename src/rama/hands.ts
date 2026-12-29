import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { nockTime } from '../bow/physics'
import gripURL from './hands/grip.glb?url'
import hookURL from './hands/hook.glb?url'

const leftSocket = new T.Vector3(-0.044, -0.008, 0.099)
const rightSocket = new T.Vector3(0.035, -0.026, 0.133)

const varyings = `
  varying vec4 finger;
  varying float nail;
  varying float exposure;
`

// The distances follow the original finger segments through all six blend shapes.
const jointDetail = `
  float longitudinal = finger.x * 4. - .5;
  float side = (finger.y - .5) * 2.6;
  float dorsal = smoothstep(.28,.76,finger.z);
  float activeSkin = finger.w * (1. - smoothstep(2.33,2.49,longitudinal));
  float joint = floor(longitudinal + .5);
  float along = (longitudinal - joint) * (30. - 4.2 * joint);
  float phase = joint * 1.5;
  #ifdef USE_MAP
    phase += dot(vMapUv,vec2(108.7,117.2));
  #endif
  float distal=smoothstep(.33,.9,longitudinal);
  float arc=along+(.61+.84*dorsal)*side*side+.42*sin(4.6*side+phase)+.135*cos(7.8*side-phase);
  float width = fwidth(longitudinal) * (30. - 4.2 * joint);
  float folds = fold(arc,.5,width)
      + (.49+.26*sin(phase+3.*side))*fold(arc + 1.71 - .67*side,.34,width)
      + (.38+.21*cos(phase-5.*side))*fold(arc - 1.49 - .31*sin(6.*side),.35,width);
  folds *= activeSkin * (1. - smoothstep(.64,1.10,abs(side))) * mix(.36,1.,distal)*(1.-dorsal*(1.-distal));
  float knuckle = activeSkin * exp(-.046*arc*arc) * dorsal;
  float valley=activeSkin*exp(-.081*arc*arc)*(1.-dorsal)*distal;
  // The lateral folds wrap around the nail bed. Leave a soft pad beyond the free edge.
  vec2 bed=vec2(side/.52,(longitudinal-2.59)/.316);
  bed.y+=.117*bed.x*bed.x;
  vec2 absBed=min(abs(bed),vec2(3.));
  float radius=dot(absBed*absBed,absBed);
  float aa=clamp(.65*fwidth(radius),.09,.61);
  float bedMask=smoothstep(.52,.686,finger.z)*smoothstep(.011,.64,nail);
  float plate = (1.-smoothstep(.91-aa,1.05+aa,radius))*bedMask;
  float cuticle = (1.-smoothstep(.02,.33+aa,abs(radius-.97)))*bedMask;
  float edge = smoothstep(.63,.91,bed.y)*plate;
  float relief = .00092*knuckle - .00021*folds - .00019*valley + .00027*plate - .00012*cuticle;
  diffuseColor.rgb *= vec3(.94,.94,.96) * (.89+.11*exposure) * (1.-.211*folds-.16*valley);
  diffuseColor.rgb *= mix(vec3(1.),vec3(1.25,1.026,.978),knuckle);
  diffuseColor.rgb *= 1.-.28*cuticle;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(.97,.78,.68)+vec3(.108,.064,.066),plate);
  diffuseColor.rgb+=edge*vec3(.072,.067,.054);
  float halfMoon=plate*(1.-smoothstep(2.36,2.49,longitudinal+.27*side*side));
  diffuseColor.rgb+=vec3(.026,.022,.025)*halfMoon;
`

// Use the local surface gradient to create fine creases. World-space height is in metres.
const creaseNormal = `
  vec3 dx=dFdx(-vViewPosition), dy=dFdy(-vViewPosition);
  vec3 tx=cross(dy,normal), ty=cross(normal,dx);
  float det=dot(dx,tx);
  vec3 gradient = (dFdx(relief)*tx + dFdy(relief)*ty) * sign(det) / max(1.e-13,abs(det));
  normal=normalize(normal - gradient / (1.+length(gradient)));
`

export async function createHands() {
  const loader = new GLTFLoader()
  const group = new T.Group()
  group.name = 'Rama • hands'
  const skin = new T.MeshStandardMaterial({ color: 0x4b79bb, vertexColors: true, roughness: 0.48 })
  const release = { value: 0 }
  skin.onBeforeCompile = (shader) => {
    shader.uniforms.handRelease = release
    shader.vertexShader =
      varyings +
      `
      attribute float _nail;
      attribute vec4 _finger;
      attribute vec2 _contact;
      uniform float handRelease;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      nail=_nail;
      finger=_finger;
      exposure=mix(_contact.x,_contact.y,handRelease);
    `,
      )
    shader.fragmentShader =
      varyings +
      `
      float fold(float x,float radius,float span) {
        float variance=radius*radius+.22*span*span;
        return radius*inversesqrt(variance)*exp(-x*x/variance);
      }
    ` +
      shader.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + jointDetail)
        .replace(
          '#include <roughnessmap_fragment>',
          `
          #include <roughnessmap_fragment>
          roughnessFactor=mix(roughnessFactor+.032*folds+.025,.42,plate);
        `,
        )
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + creaseNormal)
        .replace(
          '#include <aomap_fragment>',
          `
          #include <aomap_fragment>
          reflectedLight.indirectDiffuse *= exposure;
          reflectedLight.indirectSpecular *= exposure;
          reflectedLight.directDiffuse *= .54 + .46*exposure;
          reflectedLight.directSpecular *= exposure;
        `,
        )
  }
  const [left, right] = await Promise.all(
    [gripURL, hookURL].map(async (url) => {
      const model = (await loader.loadAsync(url)).scene
      const mesh = model.children[0] as T.Mesh
      mesh.material = skin
      mesh.frustumCulled = false
      mesh.castShadow = mesh.receiveShadow = true
      group.add(mesh)
      return mesh
    }),
  )
  const leftWrist = new T.Vector3(),
    rightWrist = new T.Vector3()
  const poses = right.morphTargetInfluences!
  const unhook = 0.0015
  let loadedSlope = 0.655,
    anchorTilt = 0
  function pose(
    q: T.Quaternion,
    gripWorld: T.Vector3,
    anchorWorld: T.Vector3,
    sinceRelease = -1,
    slope = 0.655,
    tilt = 0,
    hookPitch = 0,
  ) {
    left.position.copy(gripWorld)
    right.position.copy(anchorWorld)
    // Turn the palm around the grip to keep the inside of the arm clear of the string.
    left.quaternion.copy(q)
    left.rotateX(tilt)
    left.rotateY(-0.062)
    if (sinceRelease < 0) anchorTilt = hookPitch
    right.quaternion.copy(q)
    right.rotateX(
      sinceRelease < 0
        ? hookPitch
        : anchorTilt * (1 - T.MathUtils.smoothstep(sinceRelease, 0, 0.11)) +
            hookPitch * T.MathUtils.smoothstep(sinceRelease, nockTime - 0.07, nockTime),
    )
    leftWrist.copy(leftSocket).applyQuaternion(left.quaternion).add(gripWorld)
    rightWrist.copy(rightSocket).applyQuaternion(right.quaternion).add(anchorWorld)

    // The string angle changes with draw. On release the fingertips yield before the hand follows the jaw.
    const t = Math.max(0, sinceRelease)
    if (sinceRelease < 0) loadedSlope = slope
    const reset = T.MathUtils.smoothstep(t, nockTime - 0.07, nockTime)
    // The hand approaches from the side. The fingers close once they clear the strand.
    const angle = T.MathUtils.lerp(loadedSlope, slope, reset * reset)
    const yieldHook = T.MathUtils.smoothstep(t, 0, unhook)
    const open = T.MathUtils.smoothstep(t, unhook, 0.045)
    const settle = T.MathUtils.smoothstep(t, 0.045, 0.23)
    const pressure = 1 - yieldHook + reset
    const straight = T.MathUtils.clamp(1 - angle / 0.31, 0, 1)
    poses[0] = pressure * (T.MathUtils.clamp((0.655 - angle) / 0.345, 0, 1) - straight)
    poses[1] = pressure * T.MathUtils.clamp((angle - 0.655) / 0.285, 0, 1)
    poses[2] = yieldHook - open
    poses[3] = open - settle
    poses[4] = settle * (1 - reset)
    poses[5] = pressure * straight
    release.value = T.MathUtils.clamp(0.52 * poses[2] + poses[3] + 0.76 * poses[4], 0, 1)
  }
  function matchSkin(body: T.Object3D) {
    body.traverse((node) => {
      if (!(node instanceof T.Mesh)) return
      const source = node.material
      if (!(source instanceof T.MeshStandardMaterial) || source.name !== 'RamaSkin') return
      const coat = skin.onBeforeCompile
      skin.copy(source)
      skin.onBeforeCompile = coat
      skin.name = 'Rama hands'
      // The hand scan and the body share their base material. Keep a warmer tone around the joints.
      skin.color.setRGB(1.59, 1.075, 0.742)
      skin.vertexColors = true
      skin.needsUpdate = true
    })
  }
  return { group, pose, leftWrist, rightWrist, skin, matchSkin }
}
