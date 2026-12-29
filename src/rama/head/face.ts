import { imageMap } from '../../maps'
import { eyes } from './optics'
export { eyes }
import * as T from 'three'
import fit from '../fit.json'
import skinData from './sculpt.bin?url'
import detailData from './detail.bin?url'
import visibilityData from './visibility.bin?url'
import irisURL from './iris.webp'
import atlasURL from './portrait.webp'

export type Portrait = {
  rest: string
  locks: string
  visibility: string
  complexion?: string
  skin: (atlas: T.Texture) => T.MeshStandardMaterial
}

function shape(buffer: ArrayBuffer, rest?: ArrayBuffer) {
  const [n, count] = new Uint32Array(buffer, 0, 2)
  // FileLoader shares the source bytes across concurrent requests. Each character reshapes its own face.
  const position = new Float32Array(buffer, 8, 3 * n).slice()
  if (rest) {
    const points = new Int16Array(rest)
    if (points.length !== position.length) throw Error('Rebuild the neutral face for this mesh.')
    for (let i = 0; i < points.length; i++) position[i] = points[i] * 0.00001
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(position, 3))
  geometry.setIndex(new T.BufferAttribute(new Uint16Array(buffer, 8 + 36 * n, 3 * count), 1))
  geometry.computeVertexNormals()
  const uv = new Float32Array(2 * n)
  for (let i = 0; i < n; i++) {
    uv[2 * i] = 0.518 + (position[3 * i] - position[3 * i + 2] * 0.74) * 0.641
    uv[2 * i + 1] = 0.532 - position[3 * i + 1] * 0.67
  }
  geometry.setAttribute('uv', new T.BufferAttribute(uv, 2))
  const baseNormal = geometry.getAttribute('normal')
  geometry.morphTargetsRelative = true
  geometry.morphAttributes.position = []
  geometry.morphAttributes.normal = []
  for (const i of [1, 2]) {
    const delta = new Float32Array(buffer, 8 + i * 12 * n, 3 * n)
    const coords = new Float32Array(3 * n)
    for (let j = 0; j < coords.length; j++) coords[j] = position[j] + delta[j]
    const copy = new T.BufferGeometry()
    copy.setAttribute('position', new T.BufferAttribute(coords, 3))
    copy.setIndex(geometry.index)
    copy.computeVertexNormals()
    const normal = copy.getAttribute('normal')
    for (let j = 0; j < coords.length; j++) coords[j] = normal.array[j] - baseNormal.array[j]
    geometry.morphAttributes.position.push(new T.BufferAttribute(delta, 3))
    geometry.morphAttributes.normal.push(new T.BufferAttribute(coords, 3))
    copy.dispose()
  }
  return geometry
}

function skin(atlas: T.Texture) {
  atlas.colorSpace = T.SRGBColorSpace
  atlas.anisotropy = 8
  const material = new T.MeshStandardMaterial({ name: 'Rama face', color: 0x4c7abc, roughness: 0.48 })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.portrait = { value: atlas }
    shader.uniforms.eyeRise = { value: fit.eyeTilt[0] }
    shader.vertexShader =
      'attribute float cavity; varying float ambientAccess; varying vec3 facePosition;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      facePosition=position;ambientAccess=cavity;
    `,
      )
    shader.fragmentShader =
      'varying float ambientAccess; varying vec3 facePosition; uniform sampler2D portrait;uniform float eyeRise;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        vec3 p=facePosition;
        float x=abs(p.x);
        float socket=sign(p.x)*eyeRise*smoothstep(.003,.016,x)*(1.-smoothstep(.048,.065,x));
        float eyeY=p.y-socket;
        float lipLine=p.y+.05177+.0016*smoothstep(.009,.021,x)-.00073*exp(-pow(abs(x-.0065)/.006,2.));
        float lipZone=(1.-smoothstep(.017,.024,x))*(1.-smoothstep(.009,.015,abs(lipLine)))*(1.-smoothstep(.001,.008,p.z));
        float jaw=smoothstep(.038,.078,-p.y)*(1.-smoothstep(.026,.058,x));
        float nose=(1.-smoothstep(.004,.018,x))*exp(-pow(abs(p.y+.037)/.016,2.));
        float inkY=p.y-.0141*jaw+.0006*nose-socket*(1.-smoothstep(.011,.033,abs(eyeY)));
        vec2 front=vec2(416.-p.x*2615.,1024.-551.+inkY*2620.);
        vec2 mouthUV=vec2(418.-p.x*3650.,299.+(p.y+.05177)*3010.-3.*smoothstep(.008,.019,x));
        front=mix(front,mouthUV,lipZone);
        // Only the facial plane takes pigment from the portrait. The ear has its own relief.
        vec3 frontal=texture2D(portrait,front/vec2(1536.,1024.)).rgb;
        vec3 balance=frontal/vec3(.185,.266,.467);
        float region=(1.-smoothstep(.042,.064,x))*(1.-smoothstep(.018,.053,p.z))*
          smoothstep(-.097,-.076,p.y)*(1.-smoothstep(.067,.097,p.y));
        vec3 base=diffuseColor.rgb;
        float lips=lipZone*smoothstep(-.080,.001,frontal.r-frontal.b);
        float tilak=smoothstep(-.007,.006,p.y)*(1.-smoothstep(.015,.022,x));
        float brow=smoothstep(.002,.009,p.y)*(1.-smoothstep(.016,.024,p.y))*(1.-smoothstep(.052,.066,x));
        float orbital=(1.-smoothstep(.012,.023,abs(x-.032)))*(1.-smoothstep(.005,.015,abs(eyeY)));
        float hairline=1.-smoothstep(.06,.095,p.z);
        float cheek=exp(-dot((vec2(x,p.y)-vec2(.042,-.029))/vec2(.033,.04),
                              (vec2(x,p.y)-vec2(.042,-.029))/vec2(.033,.04)));
        vec3 reflectance=base*clamp(balance,.53,1.32)*vec3(1.205,1.072,.993);
        reflectance+=vec3(.009,.009,.014)*cheek;
        vec3 vermilion=frontal*vec3(.945,.8,.715);
        reflectance=mix(reflectance,vermilion,lips);
        reflectance=mix(reflectance,vec3(.066,.053,.044),orbital*.52);
        // A soft band of roots lies below individual brow hairs.
        float u=clamp((x-.0112)/.046,0.,1.);
        float ridge=.0057+.0045*u+.0091*exp(-pow(abs(u-.692)/.251,2.))-.0013*(u-.5)*(u-.5);
        float roots=1.-smoothstep(.00078,.0064-.0022*u,abs(eyeY-ridge));
        roots*=smoothstep(.0,.093,u)*(1.-smoothstep(.688,1.,u));
        reflectance=mix(reflectance,vec3(.012,.009,.011),.85*roots);
        // Shape the chalk arms and vermilion by distance over the forehead surface.
        float arc=smoothstep(.0094,.024,p.y);
        float powder=.00018*sin(p.y*2390.+24.*p.x)+.000076*sin(p.y*6937.+p.x*350.);
        float shaft=powder+.0122*sqrt(arc)+.0015*smoothstep(.03,.06,p.y);
        float chalk=1.-smoothstep(.00132,.00236,abs(x-shaft));
        chalk*=smoothstep(.0074,.0099,p.y);
        float redMark=(1.-smoothstep(.0025,.00345,x+.0036*(1.-smoothstep(.010,.019,p.y))))*smoothstep(.010,.014,p.y);
        vec3 pigmentBase=base*vec3(1.24,1.06,.97);
        vec3 paint=mix(pigmentBase,vec3(.92,.897,.812),chalk);
        paint=mix(paint,vec3(.29,.012,.004),redMark);
        reflectance=mix(reflectance,paint,tilak);
        float nostril=1.-smoothstep(.55,1.12,length(vec2((x-.0102)/.0065,(p.y+.0328-.034*x)/.00241)));
        reflectance*=1.-.74*nostril;
        float eyelid=exp(-pow(abs(eyeY+.0006-.10*(x-.032))/.0058,2.));
        float lidArch=.0071+.08*(x-.032)-.0037*pow(abs(x-.032)/.016,2.);
        float crease=exp(-pow(abs(eyeY-lidArch)/.00119,2.));
        float fold=exp(-pow(abs(eyeY-lidArch+.0032)/.0024,2.));
        reflectance=mix(reflectance,vec3(.127,.082,.066),orbital*fold*.63);
        reflectance*=1.-orbital*min(.8,.32*eyelid+.70*crease);
        float shadow=smoothstep(.034,.094,p.y);
        diffuseColor.rgb=mix(base,reflectance,region);

        diffuseColor.rgb*=1.-.22*shadow*hairline;
        float temple=smoothstep(.05,.078,p.z)*smoothstep(.042,.061,x)*(1.-smoothstep(.123,.144,p.z));
        diffuseColor.rgb*=mix(vec3(1.),vec3(.69,.574,.445),temple);

        #ifdef USE_MAP
          vec3 collar=texture2D(map,vMapUv).rgb;
          diffuseColor.rgb=mix(collar,diffuseColor.rgb,smoothstep(-.126,-.085,p.y));
        #endif
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        vec3 contourNormal=normal;
        #include <normal_fragment_maps>
        normal=normalize(mix(normal,contourNormal,smoothstep(-.137,-.057,p.y)*.55));
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        roughnessFactor+=region*(.021+.029*brow-.092*lips-.027*nose+.045*tilak);
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        // Use visibility from the sculpt to keep light out of the corners of the mouth, nose and ears.
        float access=clamp(ambientAccess,0.,1.);
        float cover=sqrt(access);
        float seam=1.-smoothstep(.0002,.0013,abs(lipLine));
        outgoingLight*=mix(.087,1.,mix(cover,access,.56));
        outgoingLight*=1.-.49*seam*lips;
        outgoingLight*=1.-.49*nostril;
        float jawLine=.09-.026*smoothstep(.0,.066,p.z);
        float hollow=smoothstep(jawLine-.018,jawLine+.008,-p.y)*(1.-smoothstep(.094,.126,-p.y));
        hollow*=1.-smoothstep(.062,.089,p.z);
        outgoingLight*=1.-.61*hollow;
        #include <opaque_fragment>
      `,
        )
  }
  return material
}

export async function face(root: T.Group, portrait?: Portrait) {
  const loader = new T.FileLoader().setResponseType('arraybuffer')
  const [surface, detail, visibility, atlas, eyeMap, rest] = await Promise.all([
    loader.loadAsync(skinData),
    loader.loadAsync(detailData),
    loader.loadAsync(portrait?.visibility ?? visibilityData),
    imageMap(portrait?.complexion ?? atlasURL),
    imageMap(irisURL),
    portrait && loader.loadAsync(portrait.rest),
  ])
  const head = new T.Mesh(
    shape(surface as ArrayBuffer, rest as ArrayBuffer | undefined),
    (portrait?.skin ?? skin)(atlas),
  )
  const shade = new Uint8Array(visibility as ArrayBuffer)
  if (shade.length !== head.geometry.getAttribute('position').count)
    throw new Error('Rebuild face lighting for the current model')
  head.geometry.setAttribute('cavity', new T.Uint8BufferAttribute(shade, 1, true))
  head.name = 'Rama · face and neck'
  const brows = new T.Mesh(
    shape(detail as ArrayBuffer),
    new T.MeshLambertMaterial({
      color: 0x2e2019,
      side: T.DoubleSide,
    }),
  )
  brows.name = 'Rama · brows and lashes'
  if (portrait) {
    // Remove the tilt of the two eye sockets in the archery pose from their attached hairs.
    const hairs = brows.geometry.getAttribute('position')
    for (let i = 0; i < hairs.count; i++) {
      const side = Math.sign(hairs.getX(i))
      hairs.setY(i, hairs.getY(i) - side * fit.eyeTilt[0])
      hairs.setZ(i, hairs.getZ(i) - side * fit.eyeTilt[1])
    }
  }
  brows.morphTargetInfluences = head.morphTargetInfluences
  root.add(head, brows)
  const geometry = new T.SphereGeometry(0.01413, 48, 30)
  const iris = eyes(eyeMap, !!portrait)
  const globes = [-1, 1].map((sign) => {
    const globe = new T.Mesh(geometry, iris)
    globe.name = 'Rama · eye ' + sign
    const tilt = portrait ? 0 : sign
    globe.position.set(sign * 0.03226, 0.001 + tilt * fit.eyeTilt[0], 0.01302 + tilt * fit.eyeTilt[1])
    root.add(globe)
    return globe
  })
  const forward = new T.Vector3(0, 0, -1),
    gaze = forward.clone(),
    eyeAim = forward.clone()
  function update(dt: number, t: number, draw: number, recoil: number, aim?: T.Vector3) {
    if (aim)
      eyeAim
        .set(T.MathUtils.clamp(aim.x, -0.34, 0.34), T.MathUtils.clamp(aim.y, -0.29, 0.32), Math.min(-0.48, aim.z))
        .normalize()
    else eyeAim.copy(forward)
    const scan = 0.0028 * Math.sin(t * 9.14) + 0.0015 * Math.sin(t * 19.73)
    eyeAim.x += scan * (1 - 0.63 * draw)
    eyeAim.y += 0.0018 * Math.sin(t * 7.33) - 0.031 * recoil
    gaze.lerp(eyeAim, 1 - Math.exp(-dt * 36)).normalize()
    for (const eye of globes) {
      eye.quaternion.setFromUnitVectors(forward, gaze)
      eye.rotateY(eye.position.x * 0.024 + 0.002 * Math.sin(t * 3.91))
      eye.rotateX(0.002 * Math.cos(t * 4.76))
    }
    // A lid closes faster than it opens. Leave a quiet interval before the next blink.
    const phase = (t + 1.379) % 11.794
    const beat = phase < 4.9 ? phase - 0.082 : phase < 9.28 ? phase - 5.473 : phase - 9.612
    const blink = 1 - T.MathUtils.smoothstep(Math.abs(beat), 0.009, beat < 0 ? 0.078 : 0.138)
    const weights = head.morphTargetInfluences!
    weights[0] = Math.max(0, Math.min(1, blink + recoil * 0.14))
    weights[1] = draw * (1 - weights[0])
  }
  function matchSkin(body: T.Object3D) {
    body.traverse((node) => {
      if (!(node instanceof T.Mesh) || node.material.name !== 'RamaSkin') return
      const source = node.material as T.MeshStandardMaterial
      const material = head.material
      // Copy the common edge. Both meshes use the same surface direction and skin tone.
      const collar: [number, number][] = body.getObjectByName('RamaBody')!.userData.collar
      const bodyAttributes = node.geometry.attributes
      const tones = bodyAttributes.color
      const attrs = head.geometry.attributes
      const color = new T.BufferAttribute(new Float32Array(attrs.position.count * 3).fill(1), 3)
      const rotation = new T.Matrix4().makeRotationY(-fit.turn)
      const normal = new T.Vector3()
      for (const [faceId, bodyId] of collar) {
        normal.fromBufferAttribute(bodyAttributes.normal, bodyId).transformDirection(rotation)
        attrs.normal.setXYZ(faceId, normal.x, normal.y, normal.z)
        color.setXYZ(faceId, tones.getX(bodyId), tones.getY(bodyId), tones.getZ(bodyId))
        attrs.uv.setXY(faceId, bodyAttributes.uv.getX(bodyId), bodyAttributes.uv.getY(bodyId))
      }
      head.geometry.setAttribute('color', color)
      material.vertexColors = true
      material.map = source.map
      material.roughnessMap = source.roughnessMap
      material.roughness = source.roughness
      material.normalMap = source.normalMap
      material.normalScale.copy(source.normalScale)
      material.needsUpdate = true
    })
  }
  return {
    head,
    update,
    matchSkin,
    dispose() {
      atlas.dispose()
      eyeMap.dispose()
    },
  }
}
