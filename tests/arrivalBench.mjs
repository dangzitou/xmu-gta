// Production RAF timing only. No manual clock, no draw filtering. A cold
// sample means a fresh browser context, not a cold OS or graphics driver.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {preview} from 'vite'
import {enterSolo,launchBrowser} from './arrivalBrowser.mjs'

function timings(deltas) {
  const a = [...deltas].sort((x,y)=>x-y)
  assert.ok(a.length && a.every(x=>x>0 && Number.isFinite(x)))
  const p = q => a[Math.ceil(a.length*q)-1]
  const tail = a.slice(-Math.ceil(a.length/100))
  return {frames:a.length,p50:p(.5),p95:p(.95),p99:p(.99),max:a.at(-1),
    low1FPS:1000*tail.length/tail.reduce((x,y)=>x+y)}
}
assert.deepEqual(timings(Array.from({length:100},(_,i)=>i+1)),
  {frames:100,p50:50,p95:95,p99:99,max:100,low1FPS:10})

async function sample(page, url, run, warm) {
  const start = page.waitForResponse(r=>r.url().endsWith('/char/Welcome.glb') && r.ok())
  await page.goto(url)
  await enterSolo(page)
  await start
  await page.waitForFunction(()=>document.querySelector('footer')?.textContent.includes('WASD'),
    null,{polling:60,timeout:90000})
  const meta = await page.evaluate(()=>{
    const canvas = document.querySelector('canvas'), gl = canvas.getContext('webgl2')
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    return {readyMs:performance.now(),size:[canvas.width,canvas.height],
      device:ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null}
  })
  assert.deepEqual(meta.size,[1920,1080])
  if (!meta.device || /swiftshader|llvmpipe|software|softpipe|lavapipe/i.test(meta.device))
    throw Error('Hardware renderer unavailable or unknown. No GPU result. '+meta.device)
  const k=page.keyboard
  await page.evaluate(()=>{
    const samples=window.samples=[]
    let start, last
    function frame(t) {
      start ??= t
      if (t>last) samples.push([t-start,t-last])
      last=t
      if (t-start<60000) requestAnimationFrame(frame)
      else window.sampleComplete=true
    }
    requestAnimationFrame(frame)
  })
  // Read the real prompt at the east gate. The walk stops before E. Require
  // the actual owner change, then continue down Jingxian Road at walking pace.
  await k.down('w')
  await page.waitForFunction(()=>document.querySelector('footer').textContent.includes('阿芷'),null,{timeout:12000})
  await k.up('w')
  await k.press('e')
  await page.waitForFunction(()=>document.querySelector('aside').textContent.includes('同伴'),null,{timeout:15000})
  await k.down('w')
  await page.waitForFunction(()=>window.sampleComplete,null,{timeout:80000})
  await k.up('w')
  await k.press('k')
  const {samples,arrival} = await page.evaluate(()=>{
    const {status,helper,z,arrival} = JSON.parse(localStorage.getItem('jingxian1'))
    return {samples:window.samples,arrival:{status,helper,z,transfer:arrival.transferId}}
  })
  assert.ok(arrival.status===1 && arrival.helper===0 && arrival.transfer===1 && arrival.z < -37,
    'Invalid benchmark route '+JSON.stringify(arrival))
  const result = {run,warm,...meta,arrival,...timings(samples.map(x=>x[1]))}
  console.log(result)
  await writeFile('.work/arrival-bench/'+run+(warm?'-warm':'-cold')+'.json',
    JSON.stringify({result,samples})+'\n')
}

if (!process.argv.includes('--self-test')) {
  if (process.env.ARRIVAL_FAST==='1' || process.env.ARRIVAL_SOFTWARE==='1')
    throw Error('Use normal hardware drawing for this benchmark')
  await mkdir('.work/arrival-bench',{recursive:true})
  const server=await preview({preview:{host:'127.0.0.1',port:0,open:false}})
  let browser
  try {
    browser=await launchBrowser()
    for (let run=1; run<=3; run++) {
      const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1})
      const errors=[]
      page.on('pageerror',err=>errors.push(err.message))
      const url=server.resolvedUrls.local[0]
      for (const warm of [false,true]) await sample(page,url,run,warm)
      assert.deepEqual(errors,[])
      await page.close()
    }
  } finally {
    await browser?.close()
    await server.close()
  }
}
