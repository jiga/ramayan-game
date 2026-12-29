// STILLS=1 runs the same 70 levels and saves both sides of each playable event.
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { episodes } from '../../src/epic/books.ts'
import assert from 'node:assert/strict'
const source = process.env.SAVE || 'output/epic/stills'
const endings = new Set([
  'birth',
  'wedding',
  'sandals',
  'pact',
  'kingship',
  'wind',
  'ashoka',
  'token',
  'agni',
  'crown',
  'twins',
  'recital',
  'earth',
  'sarayu',
])
const choices = episodes.map(({ id }) => [id, source + '/' + id + (endings.has(id) ? '-won.jpg' : '-start.jpg')])
const passed = choices.every(([, path]) => existsSync(path))
assert(passed, 'Run STILLS=1 SAVE=' + source + ' node --experimental-strip-types tests/epic-tour.mjs first.')
for (const [id, path] of choices) {
  execFileSync('cwebp', ['-q', '82', '-quiet', path, '-o', 'src/epic/covers/' + id + '.webp'])
}
console.log(choices.length, 'in-game covers from', source)
