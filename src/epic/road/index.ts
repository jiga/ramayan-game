import type { Game, Host } from '../../game'
import { Sky } from '../flight/sky'
import { artwork } from '../court/art'
import { crossing } from './ferry'
import { farewell } from './farewell'
import { roadHelp } from './levels'

export { roadHelp }
export type RoadId = keyof typeof roadHelp
export async function createRoad(host: Host, id: RoadId): Promise<Game> {
  const sky = new Sky(host)
  const art = await artwork()
  return sky.play(id, roadHelp[id], id === 'dasharatha' ? await farewell(sky, art) : await crossing(sky, art, id))
}
