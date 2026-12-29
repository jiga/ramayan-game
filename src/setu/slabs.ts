import * as T from 'three'
import '@fontsource/noto-serif-devanagari/devanagari-700.css'
import { waterShader } from './ripples'
import { rigid } from './dynamics'
import { DECK, noise, PI, PITCH, seeded, smooth, TAU, v, type Materials } from './materials'

// Red marks the path. Green marks the bronze borders. Blue marks the recessed ornament.
function relief(bend: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const c = canvas.getContext('2d')!
  c.translate(512, 512)
  c.fillStyle = '#000'
  c.fillRect(-512, -512, 1024, 1024)
  c.beginPath()
  if (bend) c.arc(512, -512, 512, PI * 0.5, PI)
  else {
    c.moveTo(0, -513)
    c.lineTo(0, 513)
  }
  for (const [line, color] of [
    [319, '#0000ff'],
    [297, '#00ff00'],
    [274, '#0000ff'],
    [249, '#ff0000'],
  ] as const) {
    c.strokeStyle = color
    c.lineWidth = line
    c.stroke()
  }
  c.setLineDash([2, 15])
  c.lineWidth = 218
  c.strokeStyle = '#bf1304'
  c.stroke()
  c.setLineDash([])
  c.lineWidth = 165
  c.strokeStyle = '#ff0000'
  c.stroke()
  c.lineWidth = 8
  c.strokeStyle = '#be3700'
  c.stroke()
  c.fillStyle = '#00ff00'
  c.strokeStyle = '#00ff00'
  for (let i = 0; i < 4; i++) {
    c.save()
    c.rotate((i * PI) / 2)
    if (bend && i === 1) {
      c.restore()
      continue
    }
    c.translate(-244, -244)
    c.scale(0.78, 0.78)
    for (let j = 0; j < 16; j++) {
      c.beginPath()
      c.moveTo(0, 19)
      c.quadraticCurveTo(-29, 45, 0, j % 2 ? 78 : 93)
      c.quadraticCurveTo(29, 45, 0, 19)
      c.lineWidth = 6
      c.stroke()
      c.beginPath()
      c.arc(0, 106, 4, 0, TAU)
      c.fill()
      c.rotate(TAU / 16)
    }
    c.beginPath()
    c.arc(0, 0, 13, 0, TAU)
    c.fill()
    c.beginPath()
    c.arc(0, 0, 118, 0, TAU)
    c.stroke()
    c.lineWidth = 8
    c.beginPath()
    c.moveTo(-132, 86)
    c.lineTo(-132, -79)
    c.lineTo(-79, -132)
    c.lineTo(86, -132)
    c.stroke()
    c.restore()
  }
  const mask = new T.CanvasTexture(canvas)
  mask.flipY = false
  mask.anisotropy = 4
  return mask
}

export const nameOnStone = 'राम'
export const nameFont = '700 480px "Noto Serif Devanagari"'

// The red channel holds the raised gold. Green cuts a dark keyline through the existing path.
function inscription() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 640
  const c = canvas.getContext('2d')!
  c.font = nameFont
  c.fillStyle = '#000'
  c.fillRect(0, 0, canvas.width, canvas.height)
  const box = c.measureText(nameOnStone)
  c.translate(512, 320)
  c.scale(
    814 / (box.actualBoundingBoxLeft + box.actualBoundingBoxRight),
    418 / (box.actualBoundingBoxAscent + box.actualBoundingBoxDescent),
  )
  c.translate(
    (box.actualBoundingBoxLeft - box.actualBoundingBoxRight) * 0.5,
    (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) * 0.5,
  )
  c.lineJoin = 'round'
  c.shadowColor = '#00ff00'
  c.shadowBlur = 25
  c.strokeStyle = '#00ff00'
  c.lineWidth = 42
  c.strokeText(nameOnStone, 0, 0)
  c.shadowBlur = 0
  c.fillStyle = '#ff0000'
  c.fillText(nameOnStone, 0, 0)
  const map = new T.CanvasTexture(canvas)
  map.anisotropy = 8
  map.flipY = false
  return map
}

export interface Film {
  surfaceImage: T.IUniform<T.Texture | null>
  surfaceProject: T.IUniform<T.Matrix4>
  surfaceVisible: T.IUniform<boolean>
}

function basalt(
  asset: Materials,
  inlay: { value: T.Texture },
  illumination: { value: number },
  clock: { value: number },
  channel: T.Vector3,
  mark: T.Vector3,
  letters: T.Texture,
  wake: T.Texture,
  film: Film,
) {
  const material = new T.MeshStandardMaterial({
    ...asset.basalt,
    vertexColors: true,
    normalScale: new T.Vector2(1.5, 1.5),
    roughness: 0.78,
    metalness: 0,
    aoMapIntensity: 1.1,
  })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, film)
    shader.uniforms.inlay = inlay
    shader.uniforms.letters = { value: letters }
    shader.uniforms.mark = { value: mark }
    shader.uniforms.wakeMap = { value: wake }
    shader.uniforms.energized = illumination
    shader.uniforms.seconds = clock
    shader.uniforms.flow = { value: channel }
    shader.vertexShader =
      `
      ${waterShader}
      varying vec3 rockP; varying vec4 tide;
` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      rockP = position;
      vec3 location=(modelMatrix*vec4(position,1.)).xyz;
      tide=vec4(location,location.y-waterAt(location.xz).z);
      `,
      )
    shader.fragmentShader =
      'uniform sampler2D surfaceImage; uniform mat4 surfaceProject; uniform bool surfaceVisible;\n' +
      'uniform sampler2D letters; uniform vec3 mark; uniform sampler2D inlay; uniform float energized; uniform float seconds; uniform vec3 flow; varying vec3 rockP; varying vec4 tide;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        #include <map_fragment>
        vec3 relief=texture2D(inlay,rockP.xz/1.55+.5).rgb;
        float grain=texture2D(map,vMapUv*2.46+vec2(.17,.74)).r;
        float wear=clamp((diffuseColor.r+.058)*7.2,.28,1.);
        float seam=1.-smoothstep(.027,.061,grain*1.31+diffuseColor.r*.22);
        float polish=clamp(.65+.45*(wear-.65)+.24*grain-.31*seam,.08,.94);
        float r=length(rockP.xz);
        float carving=1.-smoothstep(.002,.009,abs(r-.655));
        float edge=clamp((r-.58)*7.3,0.,1.);
        float wet=1.-smoothstep(.029,.159,tide.w+.034*(wear-.52)-.041*seam);
        float damp=1.-smoothstep(.06,.28,tide.w-.026*seam-.036*flow.z);
        float gleam=pow(.5+.5*sin(11.*r-5.9*seconds+rockP.z*2.5),8.);
        diffuseColor.rgb*=mix(vec3(1.15,1.12,1.16),vec3(.63,.75,.79),damp);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.51,.68,.73),wet);
        diffuseColor.rgb+=vec3(.026,.022,.014)*edge*wear;
        float top=smoothstep(.06,.18,rockP.y);
        float road=relief.r*max(top,step(.705,max(abs(rockP.x),abs(rockP.z)))*.85);
        float track = flow.x > .5 ? atan(max(.0001,rockP.z+.775),max(.0001,.775-rockP.x))*.63661977 : rockP.z/1.55+.5;
        track=mix(track,1.-track,flow.y);
        float charge=smoothstep(track-.105,track+.105,energized*1.22-.107);
        float front=exp(-74.*pow(abs(track-energized*1.42+.22),2.))*smoothstep(.0,.12,energized);
        float filigree=max(relief.g,carving*.61*(1.-road))*wear*top;
        vec2 nameUV=mat2(mark.x,mark.y,-mark.y,mark.x)*rockP.xz / vec2(1.08,.79) + .5;
        vec2 printMask=texture2D(letters,nameUV).rg * mark.z * top;
        float ink=printMask.r;
        float etch=printMask.g;
        float seal=clamp(ink+etch,0.,1.);
        float bands=clamp(road+filigree+seal,0.,1.);
        diffuseColor.rgb=mix(diffuseColor.rgb*vec3(1.3,1.54,1.64),vec3(.026,.013,.008),relief.b*top);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.92,.519,.111)*polish,filigree);
        diffuseColor.rgb=mix(diffuseColor.rgb, mix(vec3(.178,.451,.423),vec3(.984,.491,.093),charge)*(.43+.65*polish)*wear,road);
        diffuseColor.rgb=diffuseColor.rgb*(1.-seal)+vec3(.029,.007,.003)*etch+vec3(1.,.52,.059)*ink;
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,mix(.56,.225,polish),bands);
        roughnessFactor=mix(roughnessFactor,mix(.269,.094,polish),wet);
      `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
        #include <metalnessmap_fragment>
        metalnessFactor = mix(min(.91,filigree*.83 + road*mix(.23,.69,charge)),.66*ink,seal);
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        vec3 flatNormal=normal;
        #include <normal_fragment_maps>
        // Hammered gold and shallow pools smooth the steepest rock pores.
        normal=normalize(mix(normal,flatNormal,min(.68, .57*bands+.35*wet)));
        float carvingHeight=.0018*filigree-.0031*relief.b*top-.00091*road+.004*ink-.0038*etch;
        vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
        vec3 tx=cross(sy,normal),ty=cross(normal,sx);
        float area=dot(sx,tx);
        vec3 gradient=(dFdx(carvingHeight)*tx+dFdy(carvingHeight)*ty)*sign(area)/max(abs(area),1.e-10);
        normal=normalize(normal-gradient/(1.+length(gradient)));
        `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
        #include <emissivemap_fragment>
        totalEmissiveRadiance += (road*wear) * mix(vec3(.019,.078,.089),vec3(1.09,.247,.009)*(.83+.33*polish+.41*gleam+front*1.86),charge)*(1.-seal);
        totalEmissiveRadiance += filigree*vec3(.202,.099,.021)*(.83+gleam*charge*2.86+flow.z*5.33)*(1.-seal);
        totalEmissiveRadiance += ink * vec3(1.42,.57,.075) * (.9+.26*polish+.27*charge);
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        // A thin film remains in the cuts after a wave passes. It reflects the nearby coast and the runners.
        if(surfaceVisible){
          vec3 N=inverseTransformDirection(normal,viewMatrix);
          vec3 V=normalize(cameraPosition-tide.xyz);
          float pools=smoothstep(.36,.92,N.y)*min(1.,.19+.88*seam+.37*relief.b);
          float coat=clamp(.92*wet+(.24+.52*damp)*pools,0.,1.);
          vec3 up=normalize(mix(N,vec3(0.,1.,0.),pools*.88));
          vec3 R=reflect(-V,up);
          vec3 hit=tide.xyz+R*mix(2.25,6.,pools);
          vec4 q=surfaceProject*vec4(hit.x,-hit.z,hit.y,1.);
          vec2 point=q.xy/max(q.w,.001);
          vec2 bounds=smoothstep(.001,.061,min(point,1.-point));
          float f=.022+.978*pow(1.-clamp(dot(V,up),0.,1.),5.);
          float amount=coat*f*bounds.x*bounds.y*smoothstep(-.05,.18,R.y);
          vec3 scene=textureLod(surfaceImage,point,mix(3.4,.76,pools)).rgb;
          outgoingLight=mix(outgoingLight,scene,amount);
        }
        #include <opaque_fragment>
          `,
        )
  }
  material.userData.ground = true
  material.customProgramCacheKey = () => 'hammered-inlay'
  return material
}

// A split slab has a worn crown, chipped corners and a narrow wet band at sea level.
function slab(index: number, bend: boolean) {
  const random = seeded(157 * index + 918)
  const side = 40
  const xyz: number[] = [],
    uv: number[] = [],
    colors: number[] = [],
    faces: number[] = []
  const u = random(),
    w = random(),
    seed = index * 13.71
  const width = 0.713
  function push(x: number, z: number, layer: number) {
    const sx = Math.sign(x),
      sz = Math.sign(z)
    const edge = smooth(Math.max(Math.abs(x), Math.abs(z)), 0.51, 0.71)
    const ripple = noise(x * 8.6 + seed, z * 8.9) * 0.054 + noise(x * 26, z * 28 + seed) * 0.036
    const drop = (0.014 + random() * 0.006) * layer + 0.017 * layer ** 2
    const theta = Math.atan2(z, x)
    // A circular swept envelope leaves clearance for two neighbors to rotate and pitch at the same time.
    const bevel = 0.017 * Math.abs(Math.sin(theta * 5 + seed)) + 0.025 * noise(x * 5, z * 5 + seed)
    const radius = 0.722 - edge * (0.009 + bevel) + 0.004 * layer
    const px0 = x * Math.sqrt(1 - 0.5 * (z / width) ** 2)
    const pz0 = z * Math.sqrt(1 - 0.5 * (x / width) ** 2)
    const scale = Math.min(0.726 / Math.max(0.0001, Math.hypot(px0, pz0)), radius / width)
    const px = px0 * scale,
      pz = pz0 * scale
    const distance = bend ? Math.abs(Math.hypot(px - PITCH / 2, pz + PITCH / 2) - PITCH / 2) : Math.abs(px)
    const groove = (1 - smooth(distance, 0.167, 0.246)) * 0.029
    const y = DECK + ripple * 0.53 + noise(x * 2 + seed, z * 2) * 0.028 - drop - groove - edge * (0.021 + bevel * 0.25)
    xyz.push(px, y, pz)
    const shade = (0.89 + noise(seed + px * 4, pz * 4) * 0.29) * (0.5 + 0.5 * smooth(y, 0, 0.15))
    colors.push(shade, shade, shade)
    uv.push(u + (px + sx * drop) * 0.72, w - (pz + sz * drop) * 0.72)
    return xyz.length / 3 - 1
  }
  const coord = (i: number) => width * ((2 * i) / side - 1)
  const n = side + 1
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const a = push(coord(j), coord(i), 0)
      if (i && j) faces.push(a - n - 1, a - 1, a, a - n - 1, a, a - n)
    }
  const perimeter: number[] = []
  for (let i = 0; i < side; i++) perimeter.push(i)
  for (let i = 0; i < side; i++) perimeter.push(i * n + side)
  for (let i = 0; i < side; i++) perimeter.push(side * n + side - i)
  for (let i = 0; i < side; i++) perimeter.push((side - i) * n)
  let previous = perimeter
  for (let layer = 1; layer < 6; layer++) {
    const next = perimeter.map((i) => push(coord(i % n), coord(Math.floor(i / n)), layer))
    for (let i = 0; i < next.length; i++) {
      const j = (i + 1) % next.length
      faces.push(previous[i], previous[j], next[j], previous[i], next[j], next[i])
    }
    previous = next
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(faces)
  geo.computeVertexNormals()
  return geo
}

export function blocks(asset: Materials, wake: T.Texture) {
  const film: Film = {
    surfaceImage: { value: null },
    surfaceProject: { value: new T.Matrix4() },
    surfaceVisible: { value: false },
  }
  const masks = [relief(false), relief(true)]
  const letters = inscription()
  const stones = Array.from({ length: 15 }, (_, index) => {
    const x = ((index % 5) - 2) * PITCH,
      z = (Math.floor(index / 5) - 1) * PITCH
    const forms = [slab(index, false), slab(index, true)]
    const inlay = { value: masks[0] },
      illumination = { value: 0 },
      clock = { value: 0 },
      channel = v(0, 0, 0),
      mark = v(1, 0, 0)
    const tile = new T.Mesh(forms[0], basalt(asset, inlay, illumination, clock, channel, mark, letters, wake, film))
    tile.name = 'Bridge ' + index
    tile.castShadow = tile.receiveShadow = true
    tile.position.set(x, 0, z)
    return {
      index,
      x,
      z,
      forms,
      tile,
      rotation: 0,
      bend: false,
      visible: false,
      gold: false,
      correct: false,
      mark,
      motion: rigid(0),
      inlay,
      illumination,
      clock,
      channel,
      power: 0,
    }
  })
  const focus = new T.Group()
  const gold = new T.MeshBasicMaterial({ color: new T.Color(3, 1.64, 0.4) })
  for (let i = 0; i < 4; i++) {
    const point = new T.Mesh(new T.TorusGeometry(0.744, 0.013, 6, 28, 0.56), gold)
    point.rotation.set(-PI * 0.5, 0, PI * 0.5 * i - 0.28)
    point.position.y = 0.03
    focus.add(point)
  }
  focus.visible = false
  return {
    stones,
    film,
    masks,
    focus,
    dispose() {
      letters.dispose()
      masks.forEach((m) => m.dispose())
      stones.forEach((s) => s.forms.forEach((g) => g.dispose()))
    },
  }
}

export type Stone = ReturnType<typeof blocks>['stones'][number]
