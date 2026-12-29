import type { Game, Host } from '../../game'
import { artwork } from './art'
import { garden, gardenLevels } from './garden'
import { Hall, type Finale } from './hall'
import { couple, wedding } from './ceremony'
import { earth, grove, wind, witness } from './ending'
import { nursery } from './nursery'
import { recital, succession } from './throne'
import { mithila } from './shiva'
import { paths, slide, type PassageId } from './passage'
import { memory, isPairs, signal, isSignal } from './seals'
import { align, patterns, type DialId } from './dials'
import { lightCircle } from './lamps'
import type { CourtId } from './levels'
import '@fontsource/noto-serif-devanagari/devanagari-700.css'
export { courtHelp, type CourtId } from './levels'
const endings: Partial<Record<CourtId, (hall: Hall) => Promise<Finale>>> = {
  birth: nursery,
  sandals: succession,
  pact: witness,
  kingship: succession,
  wind,
  ring: grove,
  token: grove,
  agni: witness,
  crown: (h) => couple(h, true),
  twins: nursery,
  recital,
  earth,
}

const isPath = (id: CourtId): id is PassageId => id in paths
const isDial = (id: CourtId): id is DialId => id in patterns
export async function createCourt(host: Host, id: CourtId): Promise<Game> {
  const [art] = await Promise.all([artwork(), document.fonts.load('700 172px "Noto Serif Devanagari"', 'राम श्री')])
  const hall = new Hall(host, id, art)
  if (gardenLevels.has(id)) await garden(hall)
  if (id === 'wedding') return wedding(hall)
  const ending = endings[id]
  if (ending) hall.onVictory(await ending(hall))
  if (id === 'shiva') return mithila(hall)
  if (isPath(id)) return slide(hall, id)
  if (isPairs(id)) return memory(hall, id)
  if (isSignal(id)) return signal(hall, id)
  if (isDial(id)) return align(hall, id)
  if (id === 'birth' || id === 'agni' || id === 'pact') return lightCircle(hall)
  const unknown: never = id
  throw new Error('Unknown ceremony ' + unknown)
}
