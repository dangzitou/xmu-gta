// After building, run via tools/slot. An optional directory selects a second
// build for comparison. Use the same browser, machine and viewport for both.
import assert from 'node:assert/strict'
import { preview } from 'vite'
import { launchBrowser, loadingGone } from './arrivalBrowser.mjs'

const server = await preview({
  preview: { host: '127.0.0.1', open: false, port: 0 },
  build: { outDir: process.argv[2] || 'dist' },
})
let browser
try {
  browser = await launchBrowser()
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  // Like stream-bench, read Three's counters after the main pass and its
  // shadows. A separate lake reflection pass resets its own counters.
  await page.addInitScript(() => {
    const events = window.__THREE_DEVTOOLS__ = new EventTarget()
    window.scenes = []
    events.addEventListener('observe', ({ detail }) => {
      if (detail.isScene) window.scenes.push(detail)
      if (detail.isWebGLRenderer) window.counters = detail.info.render
    })
    window.nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve))
  })
  const start = Date.now()
  await page.goto(server.resolvedUrls.local[0] + '?campus=malaysia')
  await page.waitForFunction(() => document.querySelector('main nav button') && window.counters?.calls > 0,
    null, { timeout: 120000 })
  const readyMs = Date.now() - start
  const size = await page.evaluate(async () => {
    for (let i = 0; i < 5; i++) await window.nextFrame()
    const canvas = document.querySelector('body > canvas')
    return [canvas.width, canvas.height]
  })
  assert.deepEqual(size, [1920, 1080])
  assert.equal(await page.locator('main nav [aria-pressed=true]').textContent(), '正门')
  assert.match(await page.locator('#weather').textContent(), /晴天/)

  // Follow the main path toward A3. Straight north the player will
  // run into the tree bed before a hardware-accelerated minute is up.
  await loadingGone(page)
  assert.equal(await page.evaluate(() => document.elementFromPoint(960, 510)?.tagName), 'CANVAS')
  await page.mouse.move(960, 510)
  await page.mouse.down()
  await page.mouse.move(934, 510)
  await page.mouse.up()
  await page.keyboard.down('w')
  const { frames, dx, dz } = await page.evaluate(async () => {
    const player = window.scenes.flatMap(s => s.children).find(m => m.name === 'Player')
    const frames = []
    const first = await window.nextFrame()
    const from = player.position.clone()
    let last = first
    do {
      const now = await window.nextFrame()
      const { calls, triangles } = window.counters
      frames.push({ end: now - first, dt: now - last, calls, triangles,
        x: player.position.x, z: player.position.z })
      last = now
    } while (last - first < 60500)
    return { frames, dx: player.position.x - from.x, dz: player.position.z - from.z }
  })
  await page.keyboard.up('w')

  // The game caps simulation time at 100 ms for a slow frame. Check
  // actual displacement against that budget, including the turn above.
  const distance = frames.reduce((d, f) => d + Math.min(f.dt, 100) * 0.00235, 0)
  assert(distance > 0 && Math.hypot(dx - distance * Math.cos(.104), dz + distance * Math.sin(.104)) < .1,
    'unexpected movement or obstruction on the walk to A3')

  // Keep the preset survey out of the walk timings. Allow the first frame
  // after each jump to populate the reflection cache and select near detail.
  const stops = await page.evaluate(async () => {
    const views = []
    for (const button of document.querySelectorAll('main nav button')) {
      button.click()
      await window.nextFrame()
      await window.nextFrame()
      const { calls, triangles } = window.counters
      views.push({ name: button.textContent, calls, triangles })
    }
    return views
  })
  assert.deepEqual(errors, [])
  assert(stops.length && [...frames, ...stops].every(f => f.calls > 0 && f.triangles > 0))
  const elapsedMs = frames.at(-1).end
  const sorted = frames.toSorted((a, b) => a.dt - b.dt)
  const slow = sorted.slice(-Math.ceil(frames.length / 100))
  console.log(JSON.stringify({
    browser: browser.version(), size, readyMs, elapsedMs, metres: Math.hypot(dx, dz), frames: frames.length,
    fps: 1000 * frames.length / elapsedMs, p95Ms: sorted[Math.ceil(.95 * frames.length) - 1].dt,
    low1Fps: 1000 * slow.length / slow.reduce((sum, f) => sum + f.dt, 0),
    over22: frames.filter(f => f.dt > 22).length, worst: sorted.at(-1),
    peakCalls: Math.max(...frames.map(f => f.calls)), peakTris: Math.max(...frames.map(f => f.triangles)),
    stops,
  }, (_, v) => typeof v === 'number' ? Math.round(v * 100) / 100 : v, 2))
} finally {
  await browser?.close()
  await server.close()
}
