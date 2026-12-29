import { chromium } from 'playwright'
import { writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--use-angle=metal', '--mute-audio'],
})
try {
  const page = await browser.newPage()
  await page.routeWebSocket(/.*/, () => {})
  page.on('console', (m) => console.log(m.text().slice(0, 170)))
  await page.route('**/capture.html', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Light</title>' }),
  )
  await page.goto((process.env.BASE || 'http://127.0.0.1:5363/') + 'capture.html')
  const files = await page.evaluate(async () => (await import('/tools/bow/probes.ts')).probes())
  for (const [n, file] of Object.entries({ coast: 'src/landscape/coast.gzip', city: 'src/bow/lanka.gzip' })) {
    const raw = Buffer.from(files[n], 'base64')
    if (raw.length !== raw.readUInt16LE(0) * raw.readUInt16LE(2) * 8 + 4) throw Error('Bad size')
    const samples = new Uint16Array(raw.buffer, raw.byteOffset + 4, (raw.length - 4) / 2)
    const delta = Buffer.alloc(raw.length)
    raw.copy(delta, 0, 0, 4)
    for (let i = 0; i < samples.length; i++) {
      const value = samples[i] - (i < 4 ? 0 : samples[i - 4])
      const j = 4 + ((i % 4) * samples.length) / 4 + Math.floor(i / 4)
      delta[j] = value
      delta[j + samples.length] = value >> 8
    }
    const packed = gzipSync(delta, { level: 9 })
    writeFileSync(file, packed)
    console.log(n, raw.length, packed.length)
  }
} finally {
  await browser.close()
}
