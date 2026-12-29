// Optional real GPU check: python3 tools/slot --budget 3900,2100,340 node tests/studentLife.mjs
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { enterSolo } from './arrivalBrowser.mjs'
const server = await createServer({ server: { host: '127.0.0.1', open: false } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    args: ['--enable-gpu'],
  })
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  // An accessory must never try to clone a person while the rig is still loading.
  await page.route('**/Cast.glb', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1200))
    await route.continue()
  })
  await page.goto(server.resolvedUrls.local[0])
  await enterSolo(page)
  await page.waitForFunction(() => document.querySelector('footer')?.innerText.includes('WASD'))
  const report = await page.evaluate(async () => {
    const { world, obstacle } = await import('/src/world.ts')
    const { lanes, road, track } = await import('/src/scene/studentRoutes.ts')
    const { sportsMounted } = await import('/src/scene/sportsSite.ts')
    const frame = () => new Promise(requestAnimationFrame)
    function press(code) {
      for (const type of ['keydown', 'keyup'])
        window.dispatchEvent(new KeyboardEvent(type, { code: 'Key' + code }))
    }
    function save() {
      press('K')
      return JSON.parse(localStorage.jingxian1)
    }
    const base = save()
    async function spawn(x, z, ride = false) {
      localStorage.jingxian1 = JSON.stringify({
        ...base,
        x,
        z,
        bx: ride ? x : base.bx,
        bz: ride ? z : base.bz,
        ride,
        status: 3,
        lx: x - 0.4,
        lz: z,
      })
      press('L')
      if (!document.querySelector('#toast').textContent.includes('已回到'))
        throw Error('Rejected test save at ' + [x, z])
      await frame()
    }
    // A student at (12.64,21.15) stands on the first proposed dismount side.
    await spawn(11.72, 21.15, true)
    press('B')
    for (let i = 0; i < 6; i++) await frame()
    const pivotBlocked = Math.abs(save().heading - base.heading) < 0.001
    press('F')
    const landed = save()
    await spawn(11.68, 21.15)
    press('E')
    const reply = document.querySelector('#toast').textContent
    press('T')
    await frame()
    const rain = world.getObjectByName('Campus umbrellas')
    const umbrellas = rain.count
    let lowest = Infinity
    for (let i = 0; i < rain.count; i++)
      lowest = Math.min(lowest, rain.instanceMatrix.array[16 * i + 13])
    press('T')
    await frame()
    const packedAway = !rain.visible
    const clashes = new Set()
    function inspect(path, r) {
      for (let i = 0; i < path.length; i += 0.2) {
        const { x, z } = path.at(i),
          hit = obstacle(x, z, r)
        if (hit) clashes.add(hit + ' ' + x.toFixed(1) + ' ' + z.toFixed())
      }
    }
    await spawn(10.82, -57)
    await new Promise((resolve) => setTimeout(resolve, 1000))
    for (const path of lanes) inspect(path, 0.32)
    inspect(road, 0.42)
    await spawn(138, -73)
    for (let i = 0; !sportsMounted.value && i < 500; i++) await frame()
    await frame()
    const athletes = () => world.children.filter((o) => o.name.startsWith('Track')).length
    const count = athletes()
    for (const i of [0, 2, 4, 6]) inspect(track(i), 0.32)
    // At the highest view budget the stadium stays mounted for 150 * 12 m.
    // The southwest corner is over 1,850 m from its nearest bounds.
    await spawn(-600, -2050)
    await frame()
    const unloaded = !sportsMounted.value && athletes() === 0
    await spawn(10.84, 26.35)
    for (let i = 0; !sportsMounted.value && i < 500; i++) await frame()
    await frame()
    return {
      pivotBlocked,
      ride: landed.ride,
      x: landed.x,
      reply,
      umbrellas,
      lowest,
      packedAway,
      count,
      unloaded,
      returned: athletes(),
      clashes: [...clashes].slice(0, 15),
    }
  })
  console.log(report)
  assert.deepEqual(errors, [])
  assert.ok(report.pivotBlocked)
  assert.equal(report.ride, false)
  assert.ok(Math.abs(report.x - 10.8) < 0.001)
  assert.match(report.reply, /。|！|？/)
  assert.ok(report.umbrellas > 10 && report.lowest > 0.7 && report.packedAway)
  assert.ok(
    report.count >= 24 && report.unloaded && report.returned > 0 && report.returned < report.count,
  )
  assert.deepEqual(report.clashes, [])
} finally {
  await browser?.close()
  await server.close()
}
