// Run under tools/slot. Arguments: [game URL or /tests/terrain.html URL] [seconds] [--swiftshader]
import { chromium } from 'playwright-core'
import { enterSolo } from '../arrivalBrowser.mjs'

const args = process.argv.slice(2)
const [address = 'http://127.0.0.1:5187/', duration = '60'] = args.filter(a => a !== '--swiftshader')
const url = new URL(address), seconds = Number(duration)
if (!Number.isFinite(seconds) || seconds <= 0) throw Error('Expected a positive duration in seconds')
const preview = url.pathname.endsWith('/tests/terrain.html')
const browser = await chromium.launch({
  ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : { channel: 'chrome' }),
  args: ['--enable-gpu', ...(args.includes('--swiftshader') ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [])],
})
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })
  const errors = []
  const failed = new Promise((_, reject) => {
    const fail = message => { errors.push(message); reject(Error(message)) }
    page.on('pageerror', e => fail(e.message))
    page.on('console', m => {
      if (m.type() === 'error' || /Failed to load district|Campus parcel /.test(m.text())) fail(m.text())
    })
    page.on('response', r => { if (r.status() >= 400) fail(r.status() + ' ' + r.url()) })
    page.on('requestfailed', r => fail(r.failure()?.errorText + ' ' + r.url()))
  })
  async function run() {
    await page.goto(url.href, { timeout: 90000 })
    if (!preview) await enterSolo(page)
    await page.waitForFunction(preview => preview ? typeof window.captureTerrain === 'function'
      : document.querySelector('footer')?.textContent.includes('WASD'), preview, { timeout: 90000 })

    // The stills page has no animation loop. Drive its existing scene directly,
    // excluding PNG capture. It has both parcels, no actors and no traffic.
    if (preview) await page.evaluate(async () => {
      const { cam, world, renderer, light, level, plan } = await import('/src/world.ts')
      const { updateTerrain } = await import('/src/scene/landscape.ts')
      let { x, z } = plan.spawn, last = performance.now(), walking = false
      addEventListener('keydown', e => { if (e.code === 'KeyW') walking = true })
      function frame(now) {
        if (walking) z -= 1.72 * Math.min(.05, (now - last) / 1000)
        last = now
        updateTerrain(x, z)
        cam.position.set(x, level(x, z) + 1.61, z + 5.04)
        cam.rotation.set(.123, 0, 0)
        light(0, now / 1000)
        renderer.render(world, cam)
        requestAnimationFrame(frame)
      }
      requestAnimationFrame(frame)
    })
    const device = await page.evaluate(async () => {
      const canvas = document.querySelector('canvas'), gl = canvas.getContext('webgl2')
      const ext = gl.getExtension('WEBGL_debug_renderer_info')
      const renderer = gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)
      const pixels = [gl.drawingBufferWidth, gl.drawingBufferHeight]
      if (pixels[0] !== 1920 || pixels[1] !== 1080 || devicePixelRatio !== 1)
        throw Error('Unexpected drawing buffer: ' + pixels + ' @ ' + devicePixelRatio)
      const readyMs = performance.now()
      do { await new Promise(requestAnimationFrame) } while (performance.now() - readyMs < 3500)
      return { renderer, pixels, readyMs, warmupMs: performance.now() - readyMs }
    })
    await page.keyboard.down('w')
    const stats = await page.evaluate(async seconds => {
      const gl = document.querySelector('canvas').getContext('webgl2')
      // A ticking RAF on a blank canvas must never count as a game frame.
      const draw = gl.drawElements
      let rendered = false
      gl.drawElements = function (...a) { rendered = true; return draw.apply(this, a) }
      let simulatedMs = 0
      const intervals = [], start = await new Promise(requestAnimationFrame)
      let last = start, worstAtMs = 0, worstMs = 0
      do {
        rendered = false
        const now = await new Promise(requestAnimationFrame)
        if (!rendered || gl.isContextLost() || document.hidden) throw Error('Missing visible WebGL frame')
        const dt = now - last
        if (dt > worstMs) { worstMs = dt; worstAtMs = now - start }
        simulatedMs += Math.min(dt, 50)
        intervals.push(dt)
        last = now
      } while (last - start < seconds * 1000)
      gl.drawElements = draw
      const n = intervals.length, elapsedMs = last - start
      intervals.sort((a, b) => a - b)
      const slow = intervals.slice(-Math.ceil(n / 100))
      return { elapsedMs, simulatedMs, intervals: n, fps: 1000 * n / elapsedMs,
        p95Ms: n >= 20 ? intervals[Math.ceil(.95 * n) - 1] : null,
        low1Fps: n >= 100 ? 1000 * slow.length / slow.reduce((a, b) => a + b) : null,
        worstMs, worstAtMs }
    }, seconds)
    await page.keyboard.up('w')
    return { scope: preview ? 'terrain preview, static parcels, no actors or traffic' : 'game, W from East Gate',
      url: url.href, chromium: browser.version(), ...device, ...stats, errors }
  }
  console.log(JSON.stringify(await Promise.race([run(), failed]), null, 2))
} finally {
  await browser.close()
}
