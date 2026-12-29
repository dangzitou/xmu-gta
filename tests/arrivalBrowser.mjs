// Test-only fixed clock for the production build. Native keyboard events remain
// under Playwright's control. No game globals, routes or query flags are shipped.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

export function launchBrowser() {
  const executablePath = process.env.CHROMIUM_PATH
  const channel = executablePath ? undefined : process.env.BROWSER_CHANNEL ||
    (process.platform === 'win32' ? 'msedge' : 'chrome')
  return chromium.launch({ executablePath, channel, args: process.env.ARRIVAL_SOFTWARE === '1' ? ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] : ['--enable-gpu'] })
}

// Software rendering thousands of intermediate frames is optional. This mode
// still executes the production loop and draw traversal. Never use for timing.
export function sampleFrames() {
  const proto = WebGL2RenderingContext.prototype
  window.renderSample = false
  for (const fn of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced','clear','blitFramebuffer']) {
    const draw = proto[fn]
    proto[fn] = function(...args) {
      if (window.renderSample) return draw.apply(this, args)
    }
  }
}

export function fixedClock(hz) {
  let now, id = 0
  const callbacks = new Map()
  window.requestAnimationFrame = cb => {
    callbacks.set(++id,cb)
    return id
  }
  window.cancelAnimationFrame = id => callbacks.delete(id)
  window.readyForFrame = () => callbacks.size > 0
  window.advance = count => {
    now ??= performance.now()
    for (let i=0; i<count; i++) {
      now += 1000/hz
      const queue = [...callbacks.values()]
      if (!queue.length) throw Error('Game frame loop stopped')
      callbacks.clear()
      for (const cb of queue) cb(now)
    }
  }
}

// The production launcher gates the game chunk behind a click. Scripts must
// enter through the solo button, mirroring what a player does. Reused so every
// test fixes the entry in one place (see issue #104, fixed in stream-bench
// by #101).
export async function enterGame(page, url, wait = {}) {
  await page.goto(url)
  const solo = page.locator('#xl-solo')
  if (await solo.count()) {
    await solo.click()
  } else {
    // Campus deep links (?campus=) start without a launcher.
    await page.waitForFunction(() => !document.querySelector('#xmu-launcher'), null, {timeout: 10000}).catch(() => {})
  }
  if (wait.readyForFrame) {
    await page.waitForFunction(() => window.readyForFrame?.(), null, {polling: 50, timeout: 40000})
  } else {
    await page.waitForFunction(() => document.querySelector('footer')?.innerText.includes('WASD'), null, {timeout: 90000})
  }
}

export async function withArrival(test, options = {}) {
  const server = await preview({preview:{host:'127.0.0.1',open:false,port:0},build:{outDir:options.dist || 'dist'}})
  let browser
  try {
    browser = await launchBrowser()
    const errors = []
    const page = await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1})
    page.on('pageerror', e => { errors.push(e.message); console.error(e.message) })
    page.on('console', entry => {
      if (entry.type()==='error' && /shader error|VALIDATE_STATUS|program not valid/i.test(entry.text()))
        errors.push(entry.text())
    })
    if (process.env.ARRIVAL_FAST === '1') await page.addInitScript(sampleFrames)
    await page.addInitScript(fixedClock,options.hz || 60)
    if (options.setup) await options.setup(page)
    const k = page.keyboard
    const tick = n => page.evaluate(n=>window.advance(n), n)
    const stored = () => page.evaluate(()=>JSON.parse(localStorage.getItem('jingxian1')))
    async function save() { await k.press('k'); return stored() }
    const prompt = () => page.evaluate(()=>document.querySelector('footer').textContent)
    async function until(check, label, limit=450, stride=4) {
      for (let i=0;i<=limit;i+=stride) {
        if (await check()) return i
        if (i+stride<=limit) await tick(stride)
      }
      throw Error(label+' timed out: '+await prompt()+' '+JSON.stringify(await save()))
    }
    async function open() {
      await enterGame(page, server.resolvedUrls.local[0], {readyForFrame: true})
      await tick(2)
      assert.match(await prompt(), /WASD/)
    }
    async function restore(state) {
      await page.evaluate(s=>localStorage.setItem('jingxian1',JSON.stringify(s)),state)
      await k.press('l')
      await tick(2)
      const p = await save()
      assert.deepEqual([p.x,p.z,p.status,p.helper],[state.x,state.z,state.status,state.helper])
    }
    await open()
    await test({page,k,tick,save,stored,open,restore,prompt,until})
    assert.deepEqual(errors,[])
  } finally {
    await browser?.close()
    await server.close()
  }
}
