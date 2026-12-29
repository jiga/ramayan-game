import { KTXLoader } from 'three/addons/loaders/KTXLoader.js'

const originals = import.meta.glob<string>('./**/*.webp', { query: '?url', import: 'default', eager: true })
const packed = import.meta.glob<string>('./**/*.ktx', { query: '?url', import: 'default', eager: true })
const urls = new Map(Object.entries(packed).map(([path, url]) => [originals[path.replace(/\.ktx$/, '.webp')], url]))
const loader = new KTXLoader()

export function deviceMap(src: string) {
  const file = urls.get(src)
  return file ? loader.loadAsync(file).catch(() => undefined) : undefined
}
