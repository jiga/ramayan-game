import type { Layout, Point, Region } from './contract'

export const regions: Region[] = ['hermitage', 'ayodhya', 'dandaka', 'kishkindha', 'shore', 'lanka', 'sarayu']
export const bounds = { left: -85, right: 85, near: 23, far: -194 }

// Coordinates are plan views. The main road runs from the camp to the far shrine.
// The branch on either side crosses the road at a different place in each valley.
const tracks: Record<Region, number[]> = {
  hermitage: [0, 0, 3, 12, 5, -9, -2, 6, 6, 6],
  ayodhya: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  dandaka: [0, 0, -9, -23, -21, -14, 4, 16, 14, 14],
  kishkindha: [0, 1, 15, 26, 24, 14, 7, -8, -19, -19],
  shore: [0, 0, -10, -18, -15, -21, -14, 0, 0, 0],
  lanka: [0, 0, 0, 0, 9, 18, 16, 10, 10, 10],
  sarayu: [0, 1, 4, 4, -4, -8, -6, 0, 0, 0],
}
const lengths = [0, 16, 35, 57, 77, 94, 114, 132, 157, 185]

export function route(region: Region) {
  const stops = tracks[region].map((x, i) => ({ x, z: -lengths[i] }))
  const [camp, arch, approach, fork, altar, rest, court, gate, arena, end] = stops
  const leftPass = region === 'kishkindha' ? -22 : region === 'dandaka' ? -46 : -32
  const rightPass = region === 'shore' ? 23 : region === 'lanka' ? 46 : 32
  const west = { x: leftPass, z: -49 },
    east = { x: rightPass, z: -76 }
  const cave = { x: leftPass - 19, z: -83 },
    grove = { x: rightPass + 18, z: -104 }
  const bastion = { x: region === 'kishkindha' ? -48 : -36, z: -121 }
  const overlook = { x: rightPass + 12, z: -32 }
  // Meet the side roads in the open courts on either side of each narrow gate.
  const city = region === 'ayodhya' || region === 'lanka'
  const outside = { x: approach.x, z: approach.z + 5.25 }
  const inside = { x: approach.x, z: approach.z - 6.4 }
  const westTurn = { x: arch.x + 0.3 * (approach.x - arch.x), z: arch.z - 5.7 }
  const beforeGate = { x: gate.x, z: gate.z + 7.2 }
  const afterGate = { x: gate.x, z: gate.z - 5.9 }
  const road = [
    camp,
    arch,
    ...(city ? [outside, approach, inside] : [westTurn, approach]),
    fork,
    altar,
    rest,
    court,
    beforeGate,
    gate,
    afterGate,
    arena,
    end,
  ]
  const paths: Point[][] = [
    road,
    [city ? inside : westTurn, west, cave, bastion, beforeGate],
    [west, fork],
    [cave, rest],
    [bastion, court],
    [city ? outside : approach, overlook, east, grove, beforeGate],
    [east, altar],
    [grove, court],
  ]
  const clear = [
    ...stops.map((point, i) => ({ ...point, r: [10, 6.9, 10, 11, 9, 8, 12, 8, 20, 8][i] })),
    ...[west, east, cave, grove, bastion, overlook].map((point) => ({ ...point, r: 7.4 })),
  ]
  const layout: Layout = { region, paths, clear, portals: [city ? approach : arch, gate] }
  return {
    layout,
    road,
    camp,
    arch,
    approach,
    fork,
    altar,
    rest,
    court,
    gate,
    arena,
    end,
    west,
    east,
    cave,
    grove,
    bastion,
    overlook,
  }
}
export type Route = ReturnType<typeof route>

export function onRoad(layout: Layout, p: Point, radius: number) {
  return layout.paths.some((path) =>
    path.some((a, i) => {
      const b = path[i + 1]
      if (!b) return false
      const x = b.x - a.x,
        z = b.z - a.z
      const t = Math.min(1, Math.max(0, ((p.x - a.x) * x + (p.z - a.z) * z) / (x * x + z * z)))
      return Math.hypot(p.x - a.x - x * t, p.z - a.z - z * t) < radius
    }),
  )
}
