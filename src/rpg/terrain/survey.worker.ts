import { fields } from './ground'
import type { Layout } from '../contract'

onmessage = ({ data }: MessageEvent<Layout>) => {
  const surface = fields(data)
  const transfer = Object.values(surface).flatMap((v) => (v instanceof Float32Array ? [v.buffer] : []))
  postMessage(surface, { transfer })
}
