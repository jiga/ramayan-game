import type { Game, Host } from '../game'
import { stories } from '../menu'
import { battleHelp } from './battle/missions'
import { flightHelp } from './flight/levels'
import { trailHelp } from './trail/route'
import { courtHelp } from './court/levels'
import { roadHelp } from './road/levels'
import type { LevelId } from './books'

const urgent = new Set<LevelId>(['jatayu', 'surasa', 'simhika', 'burn', 'garuda', 'mountain', 'nikumbhila'])
export function theme(id?: LevelId) {
  if (!id) return 'journey'
  if (id in battleHelp || urgent.has(id)) return 'duel'
  if (id in courtHelp || id in roadHelp || id === 'ashoka' || id === 'shabari') return 'dawn'
  return 'journey'
}

type Activity = { help: string; create: (host: Host) => Promise<Game> }
function group<I extends LevelId>(help: Record<I, string>, factory: (host: Host, id: I) => Promise<Game>) {
  const result = {} as Record<I, Activity>
  for (const id of Object.keys(help) as I[]) result[id] = { help: help[id], create: (host) => factory(host, id) }
  return result
}

export const activities: Record<LevelId, Activity> = {
  bow: { help: stories.bow.help, create: async (host) => (await import('../bow')).createGame(host) },
  leap: { help: stories.leap.help, create: async (host) => (await import('../leap')).createGame(host) },
  setu: { help: stories.setu.help, create: async (host) => (await import('../setu')).createGame(host) },
  ...group(battleHelp, async (host, id) => (await import('./battle')).createBattle(host, id)),
  ...group(flightHelp, async (host, id) => (await import('./flight')).createFlight(host, id)),
  ...group(trailHelp, async (host, id) => (await import('./trail')).createTrail(host, id)),
  ...group(courtHelp, async (host, id) => (await import('./court')).createCourt(host, id)),
  ...group(roadHelp, async (host, id) => (await import('./road')).createRoad(host, id)),
}
