// After building, run via tools/slot: node tests/stream-turn.mjs [bamin|west]
import assert from 'node:assert/strict'
import {preview} from 'vite'
import {enterSolo,launchBrowser,loadingGone} from './arrivalBrowser.mjs'

const route=process.argv[2]??'bamin'
assert.ok(['bamin','west'].includes(route),'Expected bamin or west')
const [x,z,yaw,seconds,district]={
 bamin:[1025,-675.1,Math.PI/2-.196,11.5,'xa-bamin-hill'],
 west:[-114.55,-1902.97,-22*Math.PI/180,10.5,'informatics-west']
}[route]
const server=await preview({preview:{host:'127.0.0.1',open:false}})
let browser
try{
 browser=await launchBrowser()
 const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1})
 const k=page.keyboard,errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{
  if(m.type()==='error'||/Failed to load|marked for update|WebGL: INVALID/i.test(m.text()))errors.push(m.text())
 })
 await page.addInitScript(id=>{
  const devtools=window.__THREE_DEVTOOLS__=new EventTarget()
  devtools.addEventListener('observe',({detail})=>{
   if(detail.isWebGLRenderer)window.stats=detail.info.render
   if(detail.isScene)detail.addEventListener('childadded',({child})=>{
    if(child.name===id)window.mounted=performance.now()
   })
  })
 },district)
 await page.goto(server.resolvedUrls.local[0])
 await enterSolo(page)
 await page.waitForFunction(()=>document.querySelector('footer')?.innerText.includes('WASD'),null,{timeout:90000})
 await loadingGone(page)
 // Use the normal save and follow camera. The display and stream budget run in real time.
 await k.press('k')
 await k.press('h')
 await page.evaluate(({x,z,yaw})=>{
  const s=JSON.parse(localStorage.jingxian1)
  localStorage.jingxian1=JSON.stringify({...s,x,z,lx:x,lz:z,yaw,heading:yaw,status:3,ride:false,mode:0,helper:-1})
  const marks=window.marks={},frames=window.framesSeen=[]
  addEventListener('keydown',e=>{marks[e.code]=performance.now()},true)
  let last
  requestAnimationFrame(function sample(t){
   if(last!=null)frames.push({t,dt:t-last,calls:window.stats.calls,tris:window.stats.triangles})
   last=t
   requestAnimationFrame(sample)
  })
 },{x,z,yaw})
 await k.press('l')
 assert.match(await page.locator('#toast').textContent(),/已回到/)
 await page.waitForFunction(()=>window.mounted,null,{timeout:20000})
 await page.waitForTimeout(3500)
 await k.down('w')
 await page.waitForTimeout(seconds*1000)
 await k.press('k')
 const mid=await page.evaluate(()=>JSON.parse(localStorage.jingxian1))
 const walked=Math.hypot(mid.x-x,mid.z-z)
 assert.ok(walked>1,'Did not walk the approach')
 await k.press('b')
 await page.waitForTimeout(seconds*1000)
 await k.up('w')
 await k.press('k')
 const {frames,marks,mounted,size,end}=await page.evaluate(()=>{
  const c=document.querySelector('canvas'),{x,z,yaw}=JSON.parse(localStorage.jingxian1)
  return {frames:window.framesSeen,marks:window.marks,mounted:window.mounted,size:[c.width,c.height],end:[x,z,yaw]}
 })
 assert.deepEqual(size,[1920,1080])
 assert.deepEqual(errors,[])
 const {KeyL:start,KeyW:go,KeyB:turn}=marks
 assert.ok(mounted<go&&start<go&&go<turn)
 assert.ok(Math.cos(mid.yaw-end[2])<-.99,'The camera did not turn around')
 // The GPU can keep the next frame waiting even after the turn has drawn.
 const during=(a,b)=>frames.filter(f=>f.t>=a&&f.t<b)
 const walk=during(go,Infinity),windowFrames=during(turn,turn+1200)
 // On a very slow device the first frame can span the entire window.
 if(!windowFrames.length)windowFrames.push(walk.find(f=>f.t>=turn))
 assert.ok(windowFrames[0],'No frames after the turn')
 const worst=rows=>rows.reduce((a,b)=>a.dt>b.dt?a:b)
 assert.ok(walk.every(f=>f.calls>0&&f.tris>0))
 const sorted=walk.map(f=>f.dt).sort((a,b)=>a-b)
 const low=sorted.slice(-Math.ceil(sorted.length*.01))
 const report={route,size,browser:browser.version(),errors,walked,returnError:Math.hypot(end[0]-x,end[1]-z),
  mountMs:mounted<start?null:mounted-start,
  warmupWorstMs:worst(during(start,go)).dt,approachWorstMs:worst(during(go,turn)).dt,
  turnWorstMs:worst(windowFrames).dt,turnSlowMs:windowFrames.filter(f=>f.dt>50).map(f=>f.dt),
  peakCalls:Math.max(...walk.map(f=>f.calls)),peakTris:Math.max(...walk.map(f=>f.tris)),
  fps:1000*walk.length/sorted.reduce((a,b)=>a+b,0),p95Ms:sorted[Math.ceil(.95*sorted.length)-1],
  low1Fps:1000*low.length/low.reduce((a,b)=>a+b,0),worstMs:worst(walk).dt}
 const format=(_,v)=>typeof v==='number'?+v.toFixed(2):v
 console.log(JSON.stringify(report,format))
}finally{
 await browser?.close()
 await server.close()
}
