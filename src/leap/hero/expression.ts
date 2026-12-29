import { imageMap } from '../../maps'
import * as T from 'three'
import { vertexNormals } from '../../bow/shape'
import { muzzle } from './portrait'
import { eyes } from '../../rama/head/face'
import iris from '../../rama/head/iris.webp?url'

const smooth = T.MathUtils.smoothstep
const x = 0.0348,
  y = 0.1602,
  z = -0.1029,
  radius = 0.01758
export const eyeMap = () => imageMap(iris)
export const flightTilt = T.MathUtils.degToRad(-11)

// The globe and the lid use the same centre in the upright head frame.
export function expression(g: T.BufferGeometry, toUpright?: T.Matrix4) {
  muzzle(g, toUpright)
  const p = g.attributes.position
  const eyelid = new Float32Array(3 * p.count)
  const voice = toUpright ? undefined : new Float32Array(3 * p.count)
  const a = new T.Vector3(),
    offset = new T.Vector3()
  const tilt = new T.Matrix3().setFromMatrix4(toUpright ?? new T.Matrix4()).transpose()
  for (let i = 0; i < p.count; i++) {
    a.fromBufferAttribute(p, i)
    if (toUpright) a.applyMatrix4(toUpright)
    const side = Math.abs(a.x)
    const dx = side - x,
      dy = a.y - y
    // The upper lid travels farther. Match the opening of the sculpt at each horizontal position.
    const span = (side - 0.0362) / 0.01466
    const arch = Math.sqrt(Math.max(0, 1 - span * span))
    const mid = -0.00101 - 0.00141 * (1 - arch) - 0.00134 * (1 - smooth(side, 0.021, 0.029))
    const half = 0.00645 * arch
    const fold = Math.max(0, Math.abs(dy - mid) - half - 0.00072)
    const lid =
      (1 - smooth(Math.abs(span), 0.921, 1.08)) * (1 - smooth(fold, 0.0018, 0.0088)) * (1 - smooth(a.z, -0.108, -0.094))
    if (lid) {
      const close = -0.0026 - 0.00096 * arch + 0.00061 * span
      const newY = T.MathUtils.lerp(dy, close + 0.75 * Math.sign(dy - mid) * fold, lid)
      const near = z - Math.sqrt(Math.max(0, (radius + 0.00085) ** 2 - dx * dx - newY * newY))
      const depth = Math.min(near - a.z, 0) * lid
      // Keep the lids just over the upper rim of the iris at rest.
      offset.set(0, newY - dy, depth).applyMatrix3(tilt)
      p.setXYZ(i, p.getX(i) + 0.143 * offset.x, p.getY(i) + 0.143 * offset.y, p.getZ(i) + 0.143 * offset.z)
      offset.multiplyScalar(0.857).toArray(eyelid, 3 * i)
    }
    if (voice) {
      const lip = 0.089 + 0.0036 * smooth(side, 0.02, 0.042)
      const jaw =
        (1 - smooth(a.y, lip - 0.005, lip + 0.003)) *
        smooth(a.y, 0.021, 0.062) *
        (1 - smooth(side, 0.016, 0.069)) *
        (1 - smooth(a.z, -0.138, -0.086))
      voice[3 * i + 1] = -0.0058 * jaw
      voice[3 * i + 2] = 0.002 * jaw
    }
  }
  // Preserve the shared neck normals while the eye opening changes.
  const open = new T.BufferGeometry().setIndex(g.getIndex()).setAttribute('position', p)
  vertexNormals(open)
  const normalsAtRest = g.attributes.normal
  for (let i = 0; i < p.count; i++) {
    if (eyelid[i * 3 + 1]) {
      a.fromBufferAttribute(open.attributes.normal, i)
      normalsAtRest.setXYZ(i, a.x, a.y, a.z)
    }
  }
  open.dispose()
  g.morphTargetsRelative = true
  const shapes = (g.morphAttributes.position ??= [])
  const normals = (g.morphAttributes.normal ??= [])
  for (const d of voice ? [eyelid, voice] : [eyelid]) {
    shapes.push(new T.BufferAttribute(d, 3))
    const posed = new T.BufferGeometry().setIndex(g.getIndex())
    const position = new Float32Array(d.length)
    for (let j = 0; j < position.length; j++) position[j] = p.array[j] + d[j]
    posed.setAttribute('position', new T.BufferAttribute(position, 3))
    vertexNormals(posed)
    const change = posed.attributes.normal.array
    for (let j = 0; j < change.length; j++)
      change[j] = d[j - (j % 3) + 1] ? change[j] - g.attributes.normal.array[j] : 0
    normals.push(new T.BufferAttribute(change, 3))
    posed.dispose()
  }
}

export function gaze(holder: T.Object3D, map: T.Texture, weights: number[], flying = false) {
  const globe = new T.SphereGeometry(radius, 32, 20)
  const material = eyes(map, true)
  material.addEventListener('dispose', () => map.dispose())
  // Keep a brown limbal ring. Amber fibres catch the light around the dark pupil.
  const original = material.onBeforeCompile.bind(material)
  material.customProgramCacheKey = () => 'vanara-iris'
  material.onBeforeCompile = (shader, renderer) => {
    original(shader, renderer)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_physical_fragment>',
      `
      diffuseColor.rgb*=mix(vec3(1.),vec3(.34,.25,.21),smoothstep(.402,.559,radial));
      float amber=smoothstep(.129,.214,radial)*(1.-smoothstep(.346,.445,radial));
      diffuseColor.rgb*=mix(vec3(1.),vec3(1.68,1.44,.86),amber);
      diffuseColor.rgb+=vec3(.039,.015,.0023)*amber*shade;
      #include <lights_physical_fragment>
    `,
    )
  }
  const pivot = new T.Group()
  holder.add(pivot)
  if (flying) pivot.rotation.x = flightTilt
  const pair = [-1, 1].map((side) => {
    const mesh = new T.Mesh(globe, material)
    mesh.name = 'Hanuman · eye ' + side
    mesh.position.set(x * side, y, z)
    mesh.receiveShadow = true
    pivot.add(mesh)
    return mesh
  })
  const focus = new T.Vector3()
  const aim = new T.Vector3()
  const front = new T.Vector3(0, 0, -1)
  return (time: number, talk: number, impact = 0, listener?: T.Vector3) => {
    const blink = ((time + 1.847) % 4.057) - 0.093
    const closed = 1 - smooth(Math.abs(blink), 0.014, blink < 0 ? 0.081 : 0.126)
    weights[flying ? weights.length - 1 : 0] = Math.max(0.014 + 0.014 * Math.sin(time * 1.42), closed, impact * 0.67)
    if (!flying)
      weights[1] =
        talk * (0.486 + 0.217 * Math.sin(17.8 * time) + 0.159 * Math.cos(12.3 * time) + 0.11 * Math.cos(26.74 * time))
    const fixate = (flying ? 0.043 : 0.024) * Math.tanh(4.8 * Math.sin(1.79 * time))
    if (listener) pivot.worldToLocal(focus.copy(listener))
    for (const eye of pair) {
      if (listener) {
        aim.subVectors(focus, eye.position).normalize()
        // Let attention follow Rama until he moves behind the shoulder.
        const visible = smooth(-aim.z, 0.37, 0.82)
        aim.x = T.MathUtils.clamp(aim.x, -0.31, 0.31) * visible
        aim.y = T.MathUtils.clamp(aim.y, -0.212, 0.175) * visible
        aim.z = Math.min(-0.72, aim.z)
      } else aim.set(-Math.sign(eye.position.x) * 0.017, flying ? 0.038 : -0.035, -1)
      aim.x -= fixate * (1 - 0.63 * talk)
      aim.y += 0.012 * Math.sin(0.817 * time) - 0.022 * closed
      eye.quaternion.setFromUnitVectors(front, aim.normalize())
    }
  }
}
