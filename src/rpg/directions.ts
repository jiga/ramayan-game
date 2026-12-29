import { dist, v, type Space } from './physics'
import type { Layout } from './contract'
import type { Vector3 } from 'three'

// The map keeps the destination. In the world, show the next visible bend if a wall blocks the way.
export function directions(layout: Layout, space: Space) {
  const stops = [...new Set(layout.paths.flat())]
  const nodes = stops.map((p) => v(p.x, space.floor(p.x, p.z), p.z))
  const cost = nodes.map((_, i) => nodes.map((_, j) => (i === j ? 0 : Infinity)))
  for (const path of layout.paths) {
    for (let i = 1; i < path.length; i++) {
      const a = stops.indexOf(path[i - 1]),
        b = stops.indexOf(path[i])
      cost[a][b] = cost[b][a] = dist(nodes[a], nodes[b])
    }
  }
  // All pairs of distances fit in a small table. The road network stays fixed in each region.
  for (let k = 0; k < nodes.length; k++)
    for (let i = 0; i < nodes.length; i++)
      for (let j = 0; j < nodes.length; j++) cost[i][j] = Math.min(cost[i][j], cost[i][k] + cost[k][j])

  const source = v(),
    end = v(),
    previous = v(Infinity),
    destination = v()
  let via: Vector3 | undefined
  return (player: Vector3, goal: Vector3) => {
    if (dist(player, previous) < 0.32 && dist(goal, destination) < 0.24) return via ?? goal
    previous.copy(player)
    destination.copy(goal)
    via = undefined
    const gap = dist(player, goal)
    if (gap < 5) return goal
    source.copy(player).y += 1.55
    end.copy(goal).y += 1.55
    // Stop short of the destination. The altar itself can block the final metres.
    if (space.ray(source, end, 0.415, true, true) * gap >= gap - 2.3) return goal
    const last = nodes.reduce((best, p, i) => (dist(goal, p) < dist(goal, nodes[best]) ? i : best), 0)
    let least = Infinity
    for (const [i, node] of nodes.entries()) {
      const leg = dist(player, node)
      const length = leg + cost[i][last]
      if (leg < 2.6 || length >= least || dist(node, goal) >= gap) continue
      end.copy(node).y += 1.55
      if (space.ray(source, end, 0.415, true, true) < 1) continue
      least = length
      via = node
    }
    return via ?? goal
  }
}
