import * as T from 'three'

export const rows = 35,
  columns = 13
const count = rows * columns
const length = 1.095
export const step = length / (rows - 1)
const smooth = T.MathUtils.smoothstep

/** One distance constraint per warp, weft, diagonal and bend link. */
function weave(position: T.Vector3[], inverseMass: Float32Array, seamWidth: number) {
  const links: {
    x: T.Vector3
    y: T.Vector3
    wa: number
    wb: number
    size: number
    softness: number
    stage: number
    weight: number
  }[] = []
  const ready = new Uint32Array(position.length)
  const width = (f: number) => T.MathUtils.lerp(seamWidth, 0.324, smooth(f, 0, 0.32)) * (1 - 0.42 * smooth(f, 0.47, 1))
  const bias = (u: number) => 1 + 0.02 * u * u + 0.024 * u + 0.016 * Math.cos(7.1 * (u + 0.24))
  function link(i: number, j: number, size: number, softness: number) {
    // Links may run together only if they share no endpoint. Keep each point's original update order.
    const stage = Math.max(ready[i], ready[j])
    ready[i] = ready[j] = stage + 1
    links.push({
      x: position[i],
      y: position[j],
      wa: inverseMass[i],
      wb: inverseMass[j],
      size,
      softness,
      stage,
      weight: 0,
    })
  }
  for (let i = columns; i < count; i++) {
    const col = i % columns,
      row = (i / columns) | 0
    const f = row / (rows - 1),
      u = (col / (columns - 1)) * 2 - 1
    // Shorter stitches gather the outer border so the gold band rolls with the wind.
    const fold = smooth(f, 0.035, 0.28) * smooth(u, 0.39, 0.77)
    const span = (width(f) / (columns - 1)) * (1 - 0.57 * fold),
      dy = step * (bias(u) - 0.021 * fold)
    const edge = col === 0 || col === columns - 1
    // The gold borders are heavier than the middle and resist bending.
    inverseMass[i] = (edge ? 0.58 : 0.82) * (row === rows - 1 ? 0.85 : 1)
    link(i - columns, i, dy, 0.00027)
    if (col) {
      link(i - 1, i, span, 0.00029)
      const hyp = Math.hypot(span, dy)
      link(i - columns - 1, i, hyp, 0.055)
      link(i - columns, i - 1, hyp, 0.055)
    }
    // Soft links across the folds let the gathered silk widen after it clears the waist.
    const half = (columns - 1) / 2
    if (col === half || col === columns - 1) {
      const gathering = smooth(f, 0.016, 0.19) * (1 - 0.42 * smooth(f, 0.61, 1))
      if (col === columns - 1) link(i - columns + 1, i, width(f) * (0.82 - 0.3 * gathering), 0.061)
      link(i - half, i, width(f) * (0.46 - 0.122 * gathering), 0.04)
    }
    // Three soft links across the width hold the longer pleats together.
    if (col > 0 && col < columns - 1 && col % 3 === 0) {
      const gather = 0.43 * smooth(f, 0.035, 0.23) * (1 - 0.42 * smooth(f, 0.67, 1))
      link(i - 3, i, span * (3 - gather), 0.044)
    }
    if (row >= 2) link(i - columns * 2, i, dy * 1.988, edge ? 0.038 : 0.075)
    if (col >= 2) link(i - 2, i, span * (1.956 + 0.027 * Math.cos(9 * u + 0.7)), 0.181)
  }
  links.sort((a, b) => a.stage - b.stage)
  const reverse = links.slice().reverse()
  return (dt: number) => {
    // Use 52 milligrams as the mass unit. The heavier border and its seam have lower inverse mass.
    const alpha = 0.000052 / (dt * dt)
    for (let pass = 0; pass < 5; pass++) {
      const sequence = pass % 2 ? reverse : links
      for (let j = 0; j < sequence.length; j++) {
        const link = sequence[j]
        const { x, y, wa, wb, size, softness } = link
        if (!pass) link.weight = 0
        const dx = y.x - x.x,
          dy = y.y - x.y,
          dz = y.z - x.z
        const distance = Math.sqrt(dx * dx + dy * dy + dz * dz)
        if (distance < 1e-9) continue
        const stiffness = softness * alpha
        const dl = (distance - size - stiffness * link.weight) / (wa + wb + stiffness)
        // Match the original Float32 constraint accumulator. Keep the positions in double precision.
        link.weight = Math.fround(link.weight + dl)
        const qa = (wa * dl) / distance,
          qb = wa === wb ? qa : (wb * dl) / distance
        x.x += dx * qa
        x.y += dy * qa
        x.z += dz * qa
        y.x -= dx * qb
        y.y -= dy * qb
        y.z -= dz * qb
      }
    }
  }
}

const list = () => Array.from({ length: count }, () => new T.Vector3())
export type Collision = (point: T.Vector3, last: T.Vector3) => void

export function silkDynamics(width: number) {
  const position = list(),
    previous = list(),
    velocity = list()
  const inverseMass = new Float32Array(count)
  const relax = weave(position, inverseMass, width)
  const contacts = Array.from({ length: rows }, () => new T.Box3())
  const crease = new Float32Array(count)
  function gather() {
    // The pleats retain some curvature where the tailor gathered the broad fabric at the shoulder.
    for (let i = columns; i < count - columns; i++) {
      const c = i % columns
      if (!c || c === columns - 1) continue
      const a = position[i - 1],
        p = position[i],
        b = position[i + 1]
      along.subVectors(position[i + columns], position[i - columns])
      across.subVectors(a, b)
      normal.crossVectors(along, across).normalize()
      wind.copy(p).addScaledVector(a, -0.5).addScaledVector(b, -0.5)
      const drape = (crease[i] - wind.dot(normal)) * 0.31
      p.addScaledVector(normal, drape)
      a.addScaledVector(normal, -drape * 0.5)
      b.addScaledVector(normal, -drape * 0.5)
    }
  }
  const gap = 0.0318
  function separate() {
    // Only nonadjacent yarns can cross. Row bounds reject most pairs.
    for (let row = 0; row < rows; row++) {
      const box = contacts[row].makeEmpty()
      for (let j = 0; j < columns; j++) box.expandByPoint(position[row * columns + j])
      box.expandByScalar(gap * 0.5)
    }
    for (let a = 0; a < rows; a++)
      for (let b = a; b < rows; b++) {
        if (!contacts[a].intersectsBox(contacts[b])) continue
        for (let i = a * columns; i < (a + 1) * columns; i++) {
          const p = position[i]
          for (let j = a === b ? i + 3 : b * columns; j < (b + 1) * columns; j++) {
            if (b === a + 1 && Math.abs(i + columns - j) <= 2) continue
            const q = position[j]
            const dx = p.x - q.x,
              dy = p.y - q.y,
              dz = p.z - q.z
            const d2 = dx * dx + dy * dy + dz * dz
            if (d2 >= gap * gap || d2 < 1e-12) continue
            const w = inverseMass[i] + inverseMass[j]
            if (w === 0) continue
            const scale = (0.89 * (gap / Math.sqrt(d2) - 1)) / w
            const pi = scale * inverseMass[i],
              pj = scale * inverseMass[j]
            p.x += dx * pi
            p.y += dy * pi
            p.z += dz * pi
            q.x -= dx * pj
            q.y -= dy * pj
            q.z -= dz * pj
          }
        }
      }
  }
  const along = new T.Vector3(),
    across = along.clone(),
    normal = along.clone(),
    wind = along.clone()
  const air = Array.from({ length: count }, (_, i) => {
    const col = i % columns,
      distance = ((i / columns) | 0) / (rows - 1)
    const free = smooth(distance, 0.126, 0.375)
    return {
      free,
      edge: free * (col / (columns - 1) - 0.5),
      down: 2.71 * smooth(distance, 0.32, 0.73),
      cross: (1.54 + (0.74 * col) / (columns - 1)) * (1 - free),
      kick: 0.74 * Math.max(0, 1 - distance * 2.51),
    }
  })
  let previousRelease = -1

  function seed(seam: T.Vector3[], heading: T.Vector3) {
    // Carry the width across the falling arc. A sideways start can otherwise fold the fabric through itself.
    const middle = (columns - 1) / 2
    const edge = seam[columns - 1].clone().sub(seam[0])
    const bend = new T.Quaternion()
    const direction = new T.Vector3()
    const root = new T.Vector3()
    for (let row = 0; row < rows; row++) {
      const f = row / (rows - 1),
        spread = smooth(f, 0, 0.22)
      const arc = 0.49 * f + 0.144 * Math.sin(f * 3.06)
      const reach = Math.sqrt(Math.max(0, f * f - arc * arc))
      const slope = 0.49 + 0.144 * 3.06 * Math.cos(f * 3.06)
      const drift = reach > 0 ? (f - arc * slope) / reach : Math.sqrt(1 - slope * slope)
      direction.copy(heading).multiplyScalar(drift)
      direction.y -= slope
      direction.normalize()
      if (row === 0) root.copy(direction)
      bend.setFromUnitVectors(root, direction)
      across.copy(edge).addScaledVector(root, -root.dot(edge)).normalize().applyQuaternion(bend)
      normal.crossVectors(direction, across).normalize()
      for (let col = 0; col < columns; col++) {
        const i = row * columns + col
        const q = col / (columns - 1)
        const fullness = 0.017 * (1 - 0.42 * smooth(f, 0.28, 1))
        crease[i] =
          fullness *
          (Math.sin(18.3 * q - 2.32 * f - 0.87 * Math.sin(11 * f - 1.9 * q)) +
            0.46 * Math.sin(27.3 * q + 2.3 * f - 0.44))
        crease[i] += 0.017 * Math.exp(-Math.pow((q - 0.833) / 0.091, 2)) * smooth(f, 0.04, 0.31)
        const point = position[i].copy(seam[col]).lerp(seam[middle], spread)
        point.addScaledVector(across, spread * (q - 0.5) * 0.24)
        point.addScaledVector(normal, spread * crease[i])
        point.y -= length * arc
        point.addScaledVector(heading, length * reach)
        previous[i].copy(point)
        velocity[i].setScalar(0)
      }
    }
  }

  function move(from: T.Vector3, to: T.Vector3, rotation: T.Quaternion) {
    for (const p of position) p.sub(from).applyQuaternion(rotation).add(to)
    for (const v of velocity) v.applyQuaternion(rotation)
  }

  // Pressure uses the relative airflow and the normal of each patch. A gust travels downwind.
  function stepSheet(
    dt: number,
    time: number,
    since: number,
    pins: T.Vector3[],
    tangents: T.Vector3[],
    collision: Collision,
  ) {
    const release = since >= 0 && previousRelease < 0
    previousRelease = since
    for (let i = 0; i < columns; i++) position[i].copy(pins[i])
    for (let i = columns; i < count; i++) {
      const col = i % columns
      const p = position[i],
        speed = velocity[i]
      along.subVectors(position[i + columns < count ? i + columns : i], position[i - columns])
      across.subVectors(position[col === columns - 1 ? i : i + 1], position[col === 0 ? i : i - 1])
      normal.crossVectors(along, across).normalize()
      const { free, edge, down, cross, kick } = air[i]
      // The torso turns the air down. The outer cloth catches the stronger crosswind.
      const gust = time + 1.415
      const phase = 3.49 * gust + 4.81 * p.x - 0.98 * p.z
      const eddy = 6.71 * gust + 8.77 * p.x + 3.7 * p.z
      const breeze = 0.72 * Math.cos(1.61 * gust + 0.85 * p.z) + 0.64 * Math.sin(phase)
      const curl = Math.cos(5.56 * gust + 6.13 * p.x + 10.4 * p.z - 4.1 * p.y)
      const wx = (-4.43 - breeze) * (0.22 + 0.78 * free)
      const wy = -3.28 + free * (5.51 + 0.79 * Math.sin(phase + 1.1) + 0.54 * Math.sin(eddy) + 0.45 * curl)
      const wz = 2.18 + cross + 0.85 * Math.cos(phase + 0.81) + 0.34 * Math.sin(eddy * 0.78) + 0.42 * curl
      // The outer edge feels more of the rising air. Small eddies roll the free silk.
      const roll = 0.18 + 1.43 * Math.sin(eddy)
      const wake = free * Math.sin(11.5 * gust + 16.9 * p.x - 4.4 * p.y + 7.5 * p.z)
      const flutter = -1.22 * Math.cos(17.22 * gust + 24.3 * p.x - 12.6 * p.z + 4.4 * p.y)
      const lift = wy - down + roll * edge + free * flutter + wake
      wind.set(wx, lift, wz + flutter * edge + 0.6 * wake).sub(speed)
      const airspeed = Math.min(8, wind.length())
      const pressure = clamp(5.78 * airspeed * wind.dot(normal), -123, 123)
      const patch = inverseMass[i]
      speed.y -= 9.81 * dt
      speed.addScaledVector(wind, dt * 0.509 * airspeed * patch)
      speed.addScaledVector(normal, dt * pressure * patch)
      if (release) speed.addScaledVector(normal, kick)
      speed.multiplyScalar(1 / (1 + dt * 1.19)).clampLength(0, 7.52)
      previous[i].copy(p)
    }
    for (let i = columns; i < count; i++) {
      const p = position[i]
      p.addScaledVector(velocity[i], dt)
      if (i < 2 * columns) {
        const c = i - columns
        along.copy(pins[c]).addScaledVector(tangents[c], step)
        p.lerp(along, 0.47)
      }
    }
    gather()
    relax(dt)
    separate()
    for (let i = columns; i < count; i++) {
      const p = position[i]
      collision(p, previous[i])
      velocity[i].subVectors(p, previous[i]).divideScalar(dt).clampLength(0, 7.5)
    }
  }
  return { position, seed, move, stepSheet }
}
const clamp = T.MathUtils.clamp
