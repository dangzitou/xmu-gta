// From the repository root, use tools/slot. No production hooks or browser profiles.
// node tests/arrivalTrace.mjs                  automatic gate / cancel / retry
// node tests/arrivalTrace.mjs --record 30      isolated interactive window, 1–120 s
// node tests/arrivalTrace.mjs --replay auto    replay auto or manual, verify every frame
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { enterSolo, launchBrowser, sampleFrames } from './arrivalBrowser.mjs'

const [, , mode = '--auto', arg] = process.argv
const manual = mode === '--record', replay = mode === '--replay'
const seconds = Number(arg ?? 30)
const source = replay ? arg ?? 'auto' : manual ? 'manual' : 'auto'
assert.ok(['--auto','--record','--replay'].includes(mode) && ['auto','manual'].includes(source))
if (manual) assert.ok(Number.isInteger(seconds) && seconds >= 1 && seconds <= 120)
const file = '.work/arrival-trace-' + source + '.json'
const recording = replay ? JSON.parse(await readFile(file,'utf8')) : undefined
if (replay) {
  assert.equal(recording.version,1)
  assert.ok(Array.isArray(recording.frames) && recording.frames.length > 0 && recording.frames.length <= 18000)
}

// This function is injected into the dev module, so it sees the actual scene.
// Record only controls accepted by the game, never general text or pointer positions.
function probe(live) {
  const allowed = /^(Key[WASDEQFGVHTKLRBM]|Arrow(Left|Right|Up|Down)|ShiftLeft|Space|Escape)$/
  const frames = [], pending = []
  const nodes = [root,...helpers.map(h => h.root)]
  const palms = nodes.map(n => n.getObjectByName('PalmGrip'))
  const bones = root.getObjectsByProperty('isBone',true)
  const feet = ['L','R'].map(side => bones.find(b => b.name.endsWith('_Foot'+side)))
  const point = new T.Vector3()
  const assets = {arrival:!!root.getObjectByName('Arrival_Near'),zhi:!!nodes[1].getObjectByName('Zhi_Near')}
  const round = n => {
    if (!Number.isFinite(n)) throw Error('Non-finite arrival sample')
    return Math.round(n*1e6)/1e6 + 0 // JSON normalizes negative zero
  }
  const pos = n => n.position.toArray().map(round)
  // Estimate sole support from the heel and toe profile used by cast.ts.
  // This is a live diagnostic, not the skinned-vertex contact regression.
  function support(foot) {
    if (!foot || p.ride) return null
    foot.updateWorldMatrix(true,false)
    return [[-.074,.0863],[.143,.088],[.2,.079]].some(([z,h]) => {
      point.set(0,-h,z).applyMatrix4(foot.matrixWorld)
      return point.y-level(point.x,point.z)<.008
    })
  }
  function grip(hand) {
    if (!hand) return null
    const v = luggage.grip.worldToLocal(hand.getWorldPosition(point))
    const gap = Math.hypot(Math.max(0,Math.abs(v.x)-.068),v.y,v.z)
    return {closed:hand.userData.grasped===true,gap:round(gap)}
  }
  function event(...args) {
    if (frames.length >= 18000) return
    if (pending.length >= 2048) throw Error('Too many controls in one frame')
    pending.push(args)
  }
  function key(type,code) {
    if (allowed.test(code)) event(type,code)
  }
  function capture(dt,footSpeed,onRack) {
    if (frames.length >= 18000) return
    frames.push({
      frameId:frames.length+1, simTime:round(t), gapMs:trace.gapMs, dt:round(dt), input:pending.splice(0),
      player:pos(root), heading:round(p.heading), speed:round(p.ride ? speed : footSpeed), ride:p.ride,
      camera:[round(p.yaw),round(pitch),first], helpers:helpers.map(h=>pos(h.root)), box:pos(caseObj),
      supportApproxLR:feet.map(support), grip:palms.map(grip), status:p.status, owner:p.helper,
      mount:onRack?'rack':caseOnGround?'ground':'hand', transferId,
      phase:exchange?.phase ?? (request>=0?'requested':'idle'), partner:exchange?.index ?? request,
    })
  }
  function step(ms, input=[]) {
    if (live || !Number.isFinite(ms) || ms<0 || !Array.isArray(input)) throw Error('Invalid trace step')
    for (const [type,a,b] of input) {
      if (type==='blur') window.dispatchEvent(new Event('blur'))
      else if (type==='look' && Number.isFinite(a) && Number.isFinite(b))
        window.dispatchEvent(new MouseEvent('mousemove',{buttons:1,movementX:a,movementY:b}))
      else if ((type==='keydown'||type==='keyup') && typeof a==='string' && allowed.test(a))
        window.dispatchEvent(new KeyboardEvent(type,{code:a}))
      else throw Error('Unrecognised arrival control')
    }
    // Replay the observed gap, including any time dropped by the physics clamp.
    last=0
    run(ms)
    return frames.at(-1)
  }
  return {live,assets,frames,event,key,capture,step}
}

function instrument(code, id) {
  if (!id.endsWith('/src/game.ts')) return
  const edit = (needle, replacement, n=1) => {
    assert.equal(code.split(needle).length-1,n,'game.ts instrumentation point changed: '+needle)
    code=code.replaceAll(needle,()=>replacement)
  }
  edit('keys.add(e.code);',"keys.add(e.code); trace.key('keydown',e.code);")
  edit('window.onkeyup = (e) => keys.delete(e.code);',
    "window.onkeyup = e => { if (keys.delete(e.code)) trace.key('keyup',e.code) };")
  edit('window.onblur = () => {',"window.onblur = () => { trace.event('blur');")
  edit('if (document.pointerLockElement || e.buttons) {',
    "if (document.pointerLockElement || e.buttons) { trace.event('look',e.movementX,e.movementY);")
  edit('renderer.render(world, cam);','trace.capture(dt,footSpeed,onRack); renderer.render(world,cam);')
  edit('function run(now: number) {',
    'const trace = window.arrivalTrace = ('+probe.toString()+')('+manual+');\n'+
    'function run(now: number) { trace.gapMs=Math.max(0,now-last);')
  // Initial frame, paused loop and running loop must all yield to replay.
  edit('requestAnimationFrame(run);','if (trace.live) requestAnimationFrame(run);',3)
  return code
}

async function automatic(page) {
  const until = target => page.evaluate(target=>{
    for (let i=0;i<140;i++) {
      const f=window.arrivalTrace.step(1000/30)
      if ((target==='approach' && f.player[2]<20.9) ||
          (target==='stop' && f.speed<.001) ||
          (target==='cancel' && f.phase==='present') ||
          (target==='retry' && f.phase==='idle' && f.status===0) ||
          (target==='done' && f.phase==='idle' && f.status===1)) return f
    }
    throw Error('Arrival trace timed out at '+target+' '+JSON.stringify(window.arrivalTrace.frames.at(-1)))
  },target)
  const k=page.keyboard
  await k.down('Shift')
  await k.down('w')
  await until('approach')
  await k.up('w')
  await k.up('Shift')
  await until('stop')
  await k.press('v')
  await k.press('e')
  await until('cancel')
  await k.press('q')
  assert.equal((await until('retry')).transferId,0)
  await k.press('v')
  await k.press('e')
  const end=await until('done')
  assert.deepEqual([end.transferId,end.owner],[1,0])
}

const server=await createServer({
  configFile:false, envDir:false, plugins:[{name:'arrival-trace',apply:'serve',enforce:'pre',transform:instrument}],
  server:{host:'127.0.0.1',port:0,open:false,hmr:false,watch:null,cors:false},
})
let browser
try {
  await server.listen()
  const executablePath=process.env.CHROMIUM_PATH
  browser=manual ? await chromium.launch({headless:false, executablePath,
    channel:executablePath?undefined:process.env.BROWSER_CHANNEL || (process.platform==='win32'?'msedge':'chrome')
  }) : await launchBrowser()
  const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1})
  const errors=[]
  page.on('pageerror',e=>{ errors.push(e.message); console.error(e.message) })
  if (!manual && process.env.ARRIVAL_FAST==='1') await page.addInitScript(sampleFrames)
  await page.goto(server.resolvedUrls.local[0])
  await enterSolo(page)
  await page.waitForFunction(()=>!!window.arrivalTrace,null,{timeout:45000})
  if (manual) {
    console.log('请在游戏窗口中操作，'+seconds+' 秒后结束采集。仅记录游戏操作和场景状态。')
    await page.waitForTimeout(seconds*1000)
  } else if (replay) {
    for (let i=0;i<recording.frames.length;i+=60)
      await page.evaluate(batch=>{
        for (const {gapMs,input} of batch) window.arrivalTrace.step(gapMs,input)
      }, recording.frames.slice(i,i+60).map(({gapMs,input})=>({gapMs,input})))
  } else await automatic(page)
  assert.deepEqual(errors,[])
  const data=await page.evaluate(()=>{
    const {assets,frames}=window.arrivalTrace
    return {version:1,assets,frames}
  })
  assert.ok(data.frames.length)
  if (replay) {
    assert.deepEqual(data.assets,recording.assets,'Loaded rigs changed')
    assert.equal(data.frames.length,recording.frames.length)
    data.frames.forEach((f,i)=>assert.deepEqual(f,recording.frames[i],'First divergent frame '+f.frameId))
  } else {
    await mkdir('.work',{recursive:true})
    await writeFile(file,JSON.stringify(data)+'\n')
  }
  console.log(replay?'Verified':'Saved',file,data.frames.length,'frames',data.assets)
} finally {
  await browser?.close()
  await server.close()
}
