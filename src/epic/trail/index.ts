import type { Game, Host } from '../../game'
import { Route, type TrailId, type Act } from './route'
import { landscape, type Land } from './land'
import { forest } from './grove'
import { hunt } from './run'
import { tracking } from './track'
import { build } from './hut'
import { escort } from './ride'
import { departure } from './chariot'
import { stealth } from './watch'
import { ascent } from './cliff'
import { memory } from './cave'
import { gathering } from './orchard'
import { crossing } from './wade'

export { trailHelp, type TrailId } from './route'

const levels: Record<TrailId, (route: Route, art: Land) => Act | Promise<Act>> = {
  exile: departure,
  chitrakuta: crossing,
  bharata: tracking,
  panchavati: build,
  deer: hunt,
  trail: tracking,
  shabari: gathering,
  pampa: crossing,
  search: memory,
  sampati: ascent,
  lanka: stealth,
  ashoka: stealth,
  nikumbhila: stealth,
  horse: escort,
}

export async function createTrail(host: Host, id: TrailId): Promise<Game> {
  const route = new Route(host, id)
  const art = await landscape(route)
  if (art.leaves) forest(route, art)
  return route.bind(await levels[id](route, art))
}
