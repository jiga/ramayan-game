// Rebuild the phone copies with Xcode. Keep original dimensions and all levels down to one texel.
// Leave portraits and sky gradients in their original files.
import { execFileSync } from 'node:child_process'
import { statSync, readFileSync } from 'node:fs'

const command = execFileSync('xcrun', ['--find', 'TextureConverter'], { encoding: 'utf8' }).trim()
const maps = [
  'landscape/sandstone',
  'epic/assets/silk',
  'rpg/foes/weave',
  'epic/assets/lotus-stone',
  'rpg/assets/bands',
  'leap/hero/undercoat',
  'setu/assets/swell',
  'bow/assets/brown_leather-arm',
  'bow/assets/relief',
  'rpg/terrain/maps/soil-normal',
  'landscape/basalt-nor_gl',
  'epic/assets/enamel',
  'rpg/terrain/maps/stone',
  'landscape/basalt-Diffuse',
  'landscape/canopy',
  'bow/assets/red_sandstone_wall-nor_gl',
  'bow/assets/brown_leather-nor_gl',
  'setu/assets/coast_sand_02-normal',
  'setu/assets/coast_sand_02-color',
  'bow/assets/brown_leather-Diffuse',
  'setu/assets/aerial_grass_rock-color',
  'setu/assets/old_sandstone_02-normal',
  'setu/assets/dark_rock_02-normal',
  'rpg/terrain/maps/soil',
  'rpg/terrain/maps/stone-normal',
]
let raw = 0,
  total = 0,
  original = 0
for (const map of maps) {
  const path = 'src/' + map,
    src = path + '.webp',
    target = path + '.ktx'
  const block = /soil$|\/stone$|rock-color|sand_02-color|leather-Diffuse|basalt-Diffuse|leather-arm/.test(map) ? 8 : 6
  const output = execFileSync(
    command,
    [
      '--compression_format=ASTC' + block + 'x' + block,
      '--compression_quality=Production',
      '--mipmap_filter=Box',
      '--flip_y',
      '--disable_annotation',
      '--metrics',
      '--wrap_mode=Repeat',
      '--channel_weighting=Linear',
      '--alpha_mode=Preserve',
      '--output=' + target,
      src,
    ],
    { encoding: 'utf8' },
  )
  const image = readFileSync(target)
  const width = image.readUInt32LE(36),
    height = image.readUInt32LE(40)
  const srcBytes = statSync(src).size
  const levels = Math.floor(Math.log2(Math.max(width, height))) + 1
  if (image.readUInt32LE(56) !== levels || image.readUInt32LE(28) !== (block === 8 ? 0x93b7 : 0x93b4))
    throw Error('Bad mip chain for ' + map)
  total += image.length
  raw += (width * height * 16) / 3
  original += srcBytes
  console.log(map, width, height, srcBytes, image.length, output.match(/PSNR: [\d.]+/)?.[0])
}
console.log({ total, original, raw })
