import * as T from 'three'
import { arrowLength, strokeTime } from './physics'

// First two lateral modes of a free beam. Subtract the tip offset so the
// collision point and the rendered arrowhead stay together at all times.
function bendingMode(beta: number, x: number) {
  const t = beta * x
  const k = (Math.cosh(beta) - Math.cos(beta)) / (Math.sinh(beta) - Math.sin(beta))
  return (Math.cosh(t) + Math.cos(t) - k * (Math.sinh(t) + Math.sin(t))) * 0.5
}

export function elasticShaft(geometry: T.BufferGeometry) {
  const position = geometry.getAttribute('position')
  geometry.morphTargetsRelative = true
  geometry.morphAttributes.position = [4.73004074486, 7.8532046241].map((beta) => {
    const delta = new Float32Array(3 * position.count)
    const point = bendingMode(beta, 1)
    for (let i = 0; i < position.count; i++) {
      const x = T.MathUtils.clamp(position.getY(i) / arrowLength, 0, 1)
      delta[3 * i] = bendingMode(beta, x) - point
    }
    return new T.BufferAttribute(delta, 3)
  })
}

// A finger release excites lateral flex. Only the symmetric mode moves while
// the nock touches the string. The second mode starts as the shaft separates.
export function flexShaft(arrow: T.Group, age: number, charge: number) {
  const dt = Math.max(0, age - strokeTime)
  const amplitude = (0.0014 + 0.0011 * charge) * Math.exp(-5.1 * dt)
  const primary =
    amplitude * (age < strokeTime ? T.MathUtils.smoothstep(age, 0, strokeTime) : Math.cos(2 * Math.PI * 41 * dt))
  const secondary = amplitude * 0.23 * Math.sin(2 * Math.PI * 113 * dt)
  for (const part of arrow.children) {
    if (!(part instanceof T.Mesh) || !part.morphTargetInfluences) continue
    part.morphTargetInfluences[0] = primary
    part.morphTargetInfluences[1] = secondary
  }
}
