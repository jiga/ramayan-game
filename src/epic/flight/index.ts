import type { Game, Host } from '../../game'
import { Sky, type Level } from './sky'
import { jatayu, garuda } from './rescue'
import { surasa, simhika } from './strait'
import { burn, homecoming } from './lanka'
import { mountain, pushpaka } from './journey'
import { jewels, vibhishana } from './passage'
import { flightHelp } from './levels'

export { flightHelp }
export type FlightId = keyof typeof flightHelp
const levels: Record<FlightId, (sky: Sky) => Promise<Level>> = {
  jatayu,
  jewels,
  surasa,
  simhika,
  burn,
  return: homecoming,
  vibhishana,
  garuda,
  mountain,
  pushpaka,
}

export async function createFlight(host: Host, id: FlightId): Promise<Game> {
  const sky = new Sky(host)
  const level = await levels[id](sky)
  return sky.play(id, flightHelp[id], level)
}
