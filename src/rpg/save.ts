import { regions } from './routes.ts'
import type { Region } from './contract'
export const upgrades = ['vitality', 'strength', 'focus'] as const
export type Upgrade = (typeof upgrades)[number]
const maxLevel = 12
const health = (level: number) => 120 + 22 * level
const energy = (level: number) => 108 + 13 * level
const power = (level: number) => 1 + 0.135 * level
const values = { vitality: health, strength: (n: number) => Math.round(100 * power(n)) + '%', focus: energy }
const key = 'ramayan.pilgrimage.v1'
type Progress = {
  region: Region
  level: Record<Upgrade, number>
  done: string[]
  merit: number
  started: boolean
  shrine: 'camp' | 'rest'
}
function initial(): Progress {
  return {
    region: regions[0],
    level: { vitality: 0, strength: 0, focus: 0 },
    done: [],
    merit: 0,
    started: false,
    shrine: 'camp',
  }
}
const whole = (n: unknown, limit = 999999) =>
  typeof n === 'number' && Number.isSafeInteger(n) ? Math.max(0, Math.min(n, limit)) : 0
export function journey(storage?: Pick<Storage, 'getItem' | 'setItem'>) {
  let durable = Boolean(storage)
  let progress = initial()
  const done = new Set<string>()
  let last: string | null = null
  function read() {
    if (!durable) return null
    try {
      return storage?.getItem(key) ?? null
    } catch {
      durable = false
      return null
    }
  }
  function reload() {
    if (!durable) return
    const raw = read()
    if (!durable) return
    last = raw
    progress = initial()
    done.clear()
    if (raw) {
      let p
      try {
        p = JSON.parse(raw)
      } catch {
        return
      }
      if (Array.isArray(p?.done)) for (const n of p.done) if (typeof n === 'string' && n.length < 64) done.add(n)
      for (const id of upgrades) progress.level[id] = whole(p?.level?.[id], maxLevel)
      progress.merit = whole(p?.merit)
      progress.started = p?.started === true
      if (p?.shrine === 'rest') progress.shrine = 'rest'
      if (regions.includes(p?.region) && available(p.region)) progress.region = p.region
    }
  }
  // Never let an older tab spend merit or replace the current checkpoint.
  function changed() {
    const latest = read()
    return durable && latest !== last
  }
  function write() {
    if (!durable) return
    const next = JSON.stringify({ ...progress, done: [...done] })
    if (next === last) return
    try {
      storage?.setItem(key, next)
      last = next
    } catch {
      durable = false
    }
  }
  const rank = () => 1 + upgrades.reduce((s, id) => s + progress.level[id], 0)
  const cost = () => 28 + (rank() - 1) * 9
  const canUpgrade = (id: Upgrade) => progress.level[id] < maxLevel && progress.merit >= cost()
  const has = (id: string, r = progress.region) => done.has(r + '/' + id)
  const available = (region: Region) => region === 'hermitage' || has('crossed', regions[regions.indexOf(region) - 1])
  const travel = (region: Region) => {
    if (!available(region) || changed()) return false
    if (progress.region !== region) progress.shrine = 'camp'
    progress.region = region
    progress.started = true
    write()
    return true
  }
  reload()
  return {
    get persistent() {
      return durable
    },
    get current() {
      return progress.region
    },
    get shrine() {
      return progress.shrine
    },
    rest(id: 'camp' | 'rest') {
      if (changed()) return
      progress.shrine = id
      write()
    },
    get started() {
      return progress.started
    },
    get merit() {
      return progress.merit
    },
    get complete() {
      return has('crossed', 'sarayu')
    },
    get hp() {
      return health(progress.level.vitality)
    },
    get stamina() {
      return energy(progress.level.focus)
    },
    get damage() {
      return power(progress.level.strength)
    },
    get flasks() {
      return 3 + Math.min(3, Math.floor(regions.filter((r) => has('spring', r)).length / 2))
    },
    rank,
    cost,
    has,
    travel,
    available,
    changed,
    reload,
    finish(id: string, value = 0) {
      const name = progress.region + '/' + id
      if (done.has(name) || changed()) return false
      done.add(name)
      progress.merit += whole(value)
      write()
      return true
    },
    preview(id: Upgrade) {
      const n = progress.level[id],
        value = values[id]
      return value(n) + (n >= maxLevel ? ' · Max' : ' → ' + value(n + 1))
    },
    canUpgrade,
    upgrade(id: Upgrade) {
      if (!canUpgrade(id) || changed()) return false
      progress.merit -= cost()
      progress.level[id]++
      write()
      return true
    },
    state() {
      return { ...progress, done: Array.from(done), rank: rank(), cost: cost() }
    },
  }
}
export type Journey = ReturnType<typeof journey>
