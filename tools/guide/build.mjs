import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const dir = fileURLToPath(new URL('.', import.meta.url))
const base = resolve(dir, '../..')
const read = (name) => readFileSync(resolve(dir, name), 'utf8')
const entries = [],
  names = new Set(),
  topics = new Set()
for (const collection of ['game', 'reference']) {
  let topic, credit, source, scene, pass, file
  for (const line of read(collection + '.txt').split(/\r?\n/)) {
    if (!line.trim()) continue
    const values = line.split('|').map((v) => v.trim())
    assert.equal(values.length, 3, line)
    if (line[0] === '@') {
      ;[topic, credit, source] = line.slice(1).split('|')
      assert(source.startsWith('https://'))
      topics.add(topic)
      file = scene = pass = undefined
    } else if (line[0] === '>') {
      ;[scene, pass, file] = line.slice(1).split('|')
      assert(existsSync(resolve(base, file)), file)
      assert(['leap', 'bow', 'setu'].includes(scene), scene)
      assert(['scene', 'ao', 'light', 'bloom', 'motion', 'normals', 'depth'].includes(pass), pass)
    } else {
      const [term, definition, example] = values
      assert(term && definition && example && topic)
      assert(!names.has(term.toLowerCase()), term)
      names.add(term.toLowerCase())
      assert((collection === 'game') === !!file, term)
      entries.push({ term, definition, example, topic, credit, source, scene, pass, file })
    }
  }
}
const images = Object.fromEntries(
  ['scene', 'depth', 'normals', 'light', 'bloom', 'ao'].map((key) => [
    key,
    'data:image/webp;base64,' + readFileSync(resolve(dir, 'images/' + key + '.webp')).toString('base64'),
  ]),
)
const html = read('template.html').replace('/* data */', () =>
  JSON.stringify({ entries, images }).replaceAll('<', '\\u003c'),
)
writeFileSync(resolve(base, 'public/3D-Guide.html'), html)
console.log({
  total: entries.length,
  inGame: entries.filter((e) => e.scene).length,
  topics: topics.size,
  files: new Set(entries.map((e) => e.file).filter(Boolean)).size,
  sources: new Set(entries.map((e) => e.source)).size,
})
