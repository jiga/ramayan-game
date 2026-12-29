import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export function ternFlock() {
  const pieces: T.BufferGeometry[] = []
  function part(geometry: T.BufferGeometry, color: number) {
    const mesh = geometry.index ? geometry.toNonIndexed() : geometry
    mesh.deleteAttribute('uv')
    const t = new T.Color(color)
    const attr = new Float32Array(mesh.getAttribute('position').count * 3)
    for (let i = 0; i < attr.length; i += 3) t.toArray(attr, i)
    mesh.setAttribute('color', new T.BufferAttribute(attr, 3))
    pieces.push(mesh)
  }
  part(new T.SphereGeometry(1, 10, 8).scale(0.064, 0.058, 0.234), 0xe6e7df)
  part(new T.SphereGeometry(0.059, 10, 7).translate(0, 0.034, -0.17), 0xf5f2ea)
  part(new T.SphereGeometry(0.061, 10, 5, 0, Math.PI * 2, 0, 1.35).translate(0, 0.035, -0.17), 0x272826)
  part(new T.ConeGeometry(0.019, 0.13, 7).rotateX(-Math.PI / 2).translate(0, 0.024, -0.273), 0xc95830)
  for (const side of [-1, 1]) {
    const wing = [
      [0, 0.02, -0.11, 0.101],
      [0.18, 0.103, -0.14, 0.071],
      [0.33, 0.135, -0.134, 0.04],
      [0.47, 0.136, -0.09, 0.02],
      [0.63, 0.1, -0.01, 0.052],
      [0.74, 0.062, 0.085, 0.085],
    ]
    for (let j = 1; j < wing.length; j++) {
      const [x, y, z, a] = wing[j - 1],
        [l, h, k, b] = wing[j]
      const g = new T.BufferGeometry()
      g.setAttribute(
        'position',
        new T.Float32BufferAttribute([x * side, y, z, x * side, y, a, l * side, h, k, l * side, h, b], 3),
      )
      g.setIndex([0, 1, 2, 2, 1, 3])
      g.computeVertexNormals()
      part(g, j > 4 ? 0x24303c : 0xc4cbd0)
    }
    part(
      new T.SphereGeometry(0.052, 6, 5)
        .scale(1, 0.235, 3.6)
        .rotateY(side * 0.36)
        .translate(side * 0.058, 0.02, 0.195),
      0xf7f1e4,
    )
  }
  const mat = new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, roughness: 0.77 })
  const clock = { value: 0 }
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.birdTime = clock
    shader.vertexShader =
      'uniform float birdTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float beat=birdTime*12.+float(gl_InstanceID)*1.7;
      float span=abs(position.x);
      if(span>.08){
        float lift=sin(beat-span*1.24)*.61*(.52+.48*sin(.29*beat));
        transformed.x*=cos(lift);
        transformed.y+=sin(lift)*span;
      }
    `,
      )
  }
  const birds = new T.InstancedMesh(mergeGeometries(pieces), mat, 12)
  birds.frustumCulled = false
  return { birds, clock }
}

// Coastal terns glide low over the water. When Hanuman approaches, the flock parts and climbs.
export function terns(scene: T.Scene) {
  const { birds, clock } = ternFlock()
  scene.add(birds)
  const pose = new T.Object3D()
  return (time: number, distance: number) => {
    clock.value = time
    let count = 0
    for (const d of [55, 295, 650, 879, 1063]) {
      const gap = d - distance
      if (gap > 112 || gap < -35) continue
      for (let i = 0; i < 6; i++) {
        const side = i % 2 ? 1 : -1
        const phase = i * 9.73 + d
        const alarm = T.MathUtils.smoothstep(35 - gap - i, 0, 55)
        const scale = 0.74 + 0.2 * Math.sin(i * 53)
        pose.position.set(
          side * (2 + i * 1.3 + alarm * 14) + 3 * Math.sin(time * 0.78 + phase),
          2.16 + i * 0.37 + alarm * (5.5 + i) + 0.61 * Math.sin(time * 2.3 + phase),
          -d + Math.sin(phase) * 5 - alarm * 6,
        )
        pose.rotation.set(0.35 * alarm, -side * (0.39 + alarm), -0.31 * Math.sin(time * 2 + phase))
        pose.scale.setScalar(scale)
        pose.updateMatrix()
        birds.setMatrixAt(count++, pose.matrix)
      }
    }
    birds.count = count
    birds.visible = count > 0
    birds.instanceMatrix.needsUpdate = true
  }
}
