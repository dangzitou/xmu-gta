// Run after npm run build via tools/slot. E.g. node tests/stream-bench.mjs msedge --draws
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {preview} from 'vite'
import {westWindow} from './stream-bench-window.mjs'

const server=await preview({preview:{host:'127.0.0.1',open:false}})
let browser
try{
 const draws=process.argv.includes('--draws')
 browser=await chromium.launch({channel:process.argv.slice(2).find(a=>a!=='--draws')||'chrome',args:['--enable-gpu']})
 const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1})
 // Observe Three's existing per-frame counters, including shadow passes, without
 // wrapping individual draw calls or exposing a debug API in the game.
 if(draws)await page.addInitScript(()=>{
  const devtools=window.__THREE_DEVTOOLS__=new EventTarget()
  devtools.addEventListener('observe',({detail})=>{
   if(detail.isWebGLRenderer)window.renderStats=detail.info.render
  })
 })
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{
  if(m.type()==='error'||m.text().includes('Failed to load district'))errors.push(m.text())
 })
 const start=Date.now()
 await page.goto(server.resolvedUrls.local[0])
 // Record early district requests during startup as well as during the walk.
 await page.evaluate(()=>performance.setResourceTimingBufferSize(1000))
 await page.locator('#xl-solo').click()
 await page.waitForFunction(()=>document.querySelector('footer')?.innerText.includes('WASD'),null,{timeout:90000})
 const readyMs=Date.now()-start
 await page.waitForTimeout(3500)
 await page.evaluate(()=>{
  window.walk=new Promise((resolve,reject)=>{
   const timeout=setTimeout(()=>reject(Error('Walk did not complete within 90 seconds')),90000)
   const frames=[]
   const aside=document.querySelector('aside')
   requestAnimationFrame(first=>{
    let last=first
    requestAnimationFrame(function tick(now){
     const stats=window.renderStats
     frames.push({dt:now-last,end:now-first,hud:aside.innerText,calls:stats?.calls,tris:stats?.triangles})
     last=now
     if(now-first<60500)return requestAnimationFrame(tick)
     clearTimeout(timeout)
     const west=performance.getEntriesByType('resource').find(e=>e.name.endsWith('/CampusWest.glb'))
     const canvas=document.querySelector('canvas')
     resolve({frames,size:[canvas.width,canvas.height],west:west&&west.startTime-first})
    })
   })
  })
 })
 const k=page.keyboard
 await k.down('w')
 await page.waitForTimeout(4400)
 await k.press('q')
 const {frames,size,west}=await page.evaluate(()=>window.walk)
 await k.up('w')
 assert.deepEqual(errors,[])
 assert.deepEqual(size,[1920,1080])
 const elapsedMs=frames.at(-1).end
 assert.ok(frames.some(f=>f.hud!==frames[0].hud),'Distance to the registration desk never changed')
 const sorted=frames.toSorted((a,b)=>a.dt-b.dt)
 const slow=sorted.slice(-Math.ceil(frames.length/100))
 if(draws)assert.ok(frames.every(f=>f.calls>0&&f.tris>0),'Missing WebGLRenderer frame counters')
 console.log(JSON.stringify({
  browser:browser.version(),size,readyMs,elapsedMs,frames:frames.length,
  fps:1000*frames.length/elapsedMs,p95Ms:sorted[Math.ceil(.95*frames.length)-1].dt,
  low1Fps:1000*slow.length/slow.reduce((sum,f)=>sum+f.dt,0),
  over22:frames.filter(f=>f.dt>22).length,worst:sorted.at(-1),
  ...(draws&&{
   avgCalls:frames.reduce((sum,f)=>sum+f.calls,0)/frames.length,
   peakCalls:Math.max(...frames.map(f=>f.calls)),peakTris:Math.max(...frames.map(f=>f.tris)),
  }),
  ...westWindow(frames,west),
 },(_,v)=>typeof v==='number'?Math.round(v*100)/100:v,2))
}finally{
 await browser?.close()
 await server.close()
}
