// Render the real bow, cloth, hands and shot.
// The offline capture streams raw pixels to the local encoder. The game needs no capture server.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { once } from 'node:events'
import { spawn, execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const base = 'http://127.0.0.1:5374',
  out = 'src/credits/'
const logs = 'output/sixty/animation/'
const rate = 60,
  length = 365,
  overlap = 18,
  loose = 138,
  redraw = 241
mkdirSync(logs, { recursive: true })
let ingest
const server = await createServer({
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 5374, strictPort: true, hmr: false },
  plugins: [
    {
      name: 'credits-take',
      configureServer(app) {
        app.middlewares.use((req, res, next) => {
          if (req.url === '/credits-stage') {
            res.writeHead(200, { 'content-type': 'text/html' })
            res.end('<!doctype html><meta name="viewport" content="width=device-width"><body></body>')
            return
          }
          if (req.url === '/frame' && ingest) return ingest(req, res)
          next()
        })
      },
    },
  ],
})
await server.listen()
const browser = await chromium.launch({
  channel: 'chrome',
  args: [
    '--enable-gpu',
    '--use-angle=metal',
    '--mute-audio',
    '--disk-cache-size=1048576',
    '--disable-gpu-shader-disk-cache',
  ],
})
async function render(label, width, height, ratio, w, h) {
  const errors = []
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 3,
  })
  await page.routeWebSocket(/.*/, () => {})
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 182)))
  page.on('requestfailed', (r) => console.log('Failed', r.url().slice(0, 100), r.failure()))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 180))
  })
  await page.goto(base + '/credits-stage')
  await page.evaluate(
    async (options) => {
      const { take } = await import('/tools/bow/credits-camera.ts')
      window.shot = await take(options)
    },
    { width, height, ratio, lead: 92, loose, redraw },
  )
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 188))
  })
  const movie = out + label + '.mp4'
  // Overlap only the matching full-draw holds. The arrow travels forward once in each take.
  const filter =
    '[0:v]vflip,scale=out_color_matrix=bt709:out_range=tv,format=yuv444p,split=2[head][main];' +
    '[head]trim=end_frame=' +
    overlap +
    ',setpts=PTS-STARTPTS[start];' +
    '[main]trim=start_frame=' +
    overlap +
    ',setpts=PTS-STARTPTS[body];' +
    '[body][start]xfade=transition=fade:duration=' +
    overlap / rate +
    ':offset=' +
    (length - overlap) / rate +
    ',format=yuv420p[film]'
  const ff = spawn(
    'ffmpeg',
    [
      '-loglevel',
      'error',
      '-y',
      '-f',
      'rawvideo',
      '-pixel_format',
      'rgba',
      '-video_size',
      w + 'x' + h,
      '-framerate',
      '' + rate,
      '-i',
      'pipe:0',
      '-filter_complex_threads',
      '3',
      '-filter_complex',
      filter,
      '-map',
      '[film]',
      '-an',
      '-c:v',
      'libx264',
      '-threads',
      '6',
      '-crf',
      '18',
      '-maxrate',
      width > 500 ? '8800k' : '7100k',
      '-bufsize',
      width > 500 ? '9600k' : '8000k',
      '-profile:v',
      'high',
      '-level:v',
      '4.2',
      '-preset',
      'slow',
      '-g',
      '120',
      '-frames:v',
      '' + length,
      '-color_range',
      'tv',
      '-colorspace',
      'bt709',
      '-color_primaries',
      'bt709',
      '-color_trc',
      'bt709',
      '-movflags',
      '+faststart',
      movie,
    ],
    { stdio: ['pipe', 'ignore', 'inherit'] },
  )
  const finished = once(ff, 'close')
  let frames = 0
  ingest = async (req, res) => {
    if (
      req.headers.origin !== base ||
      req.url !== '/frame' ||
      req.method !== 'POST' ||
      Number(req.headers['content-length']) !== 4 * w * h
    ) {
      console.log('Bad request', req.headers.origin, req.url, req.method, req.headers['content-length'])
      res.writeHead(400)
      res.end()
      return
    }
    try {
      let bytes = 0
      for await (const data of req) {
        bytes += data.length
        if (!ff.stdin.write(data)) await once(ff.stdin, 'drain')
      }
      assert.equal(bytes, w * h * 4)
      frames++
      if (frames % 30 === 0) console.log(label, frames, new Date().toISOString())
      res.writeHead(204)
      res.end()
    } catch (e) {
      console.log(e.message)
      res.destroy()
      errors.push(e.message)
    }
  }
  try {
    const poses = await page.evaluate(
      async ({ w, h, count }) => {
        const gl = document.querySelector('canvas').getContext('webgl2')
        const data = new Uint8Array(w * h * 4)
        const marks = []
        for (let i = 0; i < count; i++) {
          const { state: s } = shot(true, 'raw')
          if (gl.isContextLost()) throw Error('Lost frame ' + i)
          gl.readPixels(0, gl.drawingBufferHeight - h, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data)
          const reply = await fetch('/frame', { method: 'POST', body: data })
          if (!reply.ok) throw Error('Encoder stopped at ' + i)
          marks.push({
            i,
            shots: s.shots,
            clock: s.wallTime,
            charge: s.charge,
            loaded: s.bow.loaded,
            arrows: s.arrows.length,
            nock: s.bow.nock,
            grip: s.bow.grip,
            eye: s.bow.eye,
            bearing: s.bow.direction,
            speed: s.lastLaunch?.speed,
          })
        }
        return marks
      },
      { w, h, count: length + overlap },
    )
    ff.stdin.end()
    assert.equal((await finished)[0], 0)
    assert.deepEqual(errors, [])
    assert.equal(frames, poses.length)
    assert.equal(poses[0].charge, 1)
    assert.equal(poses.at(-1).charge, 1)
    assert.equal(poses.at(-1).shots, 1)
    assert(poses.some((p) => !p.loaded && p.arrows > 0))
    assert(poses.some((p) => p.loaded && p.shots === 1 && p.charge > 0 && p.charge < 1))
    const match = (a, b) => Math.hypot(...['grip', 'nock', 'eye'].flatMap((key) => a[key].map((x, i) => x - b[key][i])))
    const worst = Math.max(...poses.slice(0, overlap).map((a, i) => match(a, poses[i + length])))
    writeFileSync(
      logs + label + '-take.json',
      JSON.stringify({ width: w, height: h, rate, length, overlap, worst, poses }),
    )
    console.log(label, 'anchor match in mm', worst * 1000)
    assert(worst < 0.005)
    const poster = execFileSync(
      'ffmpeg',
      ['-loglevel', 'error', '-i', movie, '-frames:v', '1', '-c:v', 'png', '-f', 'image2pipe', '-'],
      { maxBuffer: 16 * 1024 * 1024 },
    )
    execFileSync('cwebp', ['-quiet', '-q', '95', '-o', out + label + '.webp', '--', '-'], { input: poster })
  } finally {
    if (!ff.stdin.writableEnded) ff.kill()
    ingest = undefined
    await page.close()
  }
}
try {
  if (!process.env.WIDE) await render('draw', 393, 793, 3, 1178, 1584)
  if (!process.env.TALL) await render('draw-wide', 800, 664, 2, 1600, 1328)
} finally {
  await browser.close()
  await server.close()
}
