import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh,MeshStandardMaterial,Texture} from 'three'
import {finishDistrictWarmup} from '../src/scene/districtWarmup.ts'
import {streamDistricts} from '../src/scene/stream.ts'
import {westWindow} from './stream-bench-window.mjs'

test('west benchmark reports only the part of a startup request observed on the walk',()=>{
 const frames=[{dt:20,end:20},{dt:690,end:710},{dt:1290,end:2000}]
 assert.deepEqual(westWindow(frames,-300),{westRequestMs:-300,westSampleMs:700,westWorst:frames[1]})
 for(const start of [-3500,-1000])
  assert.deepEqual(westWindow(frames,start),{westRequestMs:start,westSampleMs:0,westWorst:null})
})

test('west benchmark includes straddling frames but not neighbours outside the window',()=>{
 const frames=[{dt:1200,end:1200},{dt:300,end:1500},{dt:700,end:2200},{dt:1400,end:3600}]
 assert.deepEqual(westWindow(frames,1200),{westRequestMs:1200,westSampleMs:1000,westWorst:frames[2]})
 assert.equal(westWindow(frames,0).westWorst,frames[0])
 assert.equal(westWindow(frames,2600).westWorst,frames[3])
 for(const start of [undefined,null,NaN,Infinity,-Infinity])
  assert.throws(()=>westWindow(frames,start),/Missing CampusWest/)
 assert.throws(()=>westWindow(frames,2601),/Walk ended/)
})

test('district warmup reflects ready variants without waiting for other districts',()=>{
 const calls=[]
 const renderer={
  extensions:{has:name=>name==='KHR_parallel_shader_compile'},
  info:{programs:[
   {isReady:()=>true,getUniforms(){calls.push('ordinary')}},
   {isReady:()=>false,getUniforms(){assert.fail('still linking')}},
   {getUniforms(){assert.fail('unknown readiness')}},
   {isReady:()=>true,getUniforms(){calls.push('instanced')}}
  ]}
 }
 finishDistrictWarmup(renderer,new Group())
 assert.deepEqual(calls,['ordinary','instanced'])
 renderer.extensions.has=()=>false
 finishDistrictWarmup(renderer,new Group())
 assert.equal(calls.length,2)
})

test('district warmup shares decoded maps and leaves pending images for later',()=>{
 const loaded=image=>{
  const t=new Texture(image)
  t.needsUpdate=true
  return t
 }
 const color=loaded({width:4,height:4,complete:true}),normal=loaded({width:2,height:2})
 const lamp=loaded({width:1,height:1}),pending=loaded({width:4,height:4,complete:false})
 const day=new MeshStandardMaterial({map:color,normalMap:normal})
 const night=new MeshStandardMaterial({map:color,emissiveMap:lamp})
 const wait=new MeshStandardMaterial({map:pending,normalMap:loaded(null),emissiveMap:loaded({width:0,height:0})})
 const scene=new Group()
 scene.add(new Mesh(undefined,day),new Mesh(undefined,[night,wait]))
 const uploads=[]
 const renderer={info:{programs:[]},extensions:{has:()=>false},initTexture:t=>uploads.push(t)}
 finishDistrictWarmup(renderer,scene)
 assert.deepEqual(uploads,[color,normal,lamp])
 assert.equal(color.version,1)
 assert.equal(day.map,night.map)
 pending.image.complete=true
 uploads.length=0
 finishDistrictWarmup(renderer,scene)
 assert.deepEqual(uploads,[color,normal,lamp,pending])
})

const district={
 id:'test',url:'/test.glb',bounds:[[0,10,0,10],[100,110,100,110]],
 loadRadius:5,unloadRadius:8,
}

test('failed reservations wait for the player to clear the vacant footprint',async t=>{
 t.mock.method(console,'warn',()=>{})
 const clock=t.mock.method(performance,'now',()=>10)
 let attempts=0,reserved=0,mounts=0
 const update=streamDistricts([{
  ...district,
  canRetry:x=>x>3,
  reserve(){reserved++;return ()=>reserved--},
 }],async()=>{
  if(++attempts===1)throw Error('offline')
  return 1
 },()=>mounts++,()=>{})
 update(1,1)
 await Promise.resolve()
 clock.mock.mockImplementation(()=>5010)
 update(1,1)
 assert.deepEqual([attempts,reserved,mounts],[1,0,0])
 update(4,1)
 assert.equal(reserved,1)
 await Promise.resolve()
 assert.deepEqual([attempts,reserved,mounts],[2,0,1])
 update(50,50)
 update(1,1)
 await Promise.resolve()
 assert.deepEqual([attempts,reserved,mounts],[3,0,2])
})

test('nearest footprint, hysteresis and collision lifetime',async()=>{
 const events=[]
 const update=streamDistricts([{
  ...district,
  collisions(){events.push('walls');return ()=>events.push('remove')},
 }],async d=>{events.push(d.url);return 1},()=>events.push('mount'),()=>events.push('release'))
 update(50,50)
 update(-4,-4)
 assert.deepEqual(events,[])
 update(-3,-4)
 update(0,0)
 await Promise.resolve()
 update(18,10)
 assert.deepEqual(events,['/test.glb','mount','walls'])
 update(18.01,10)
 update(20,10)
 assert.deepEqual(events.slice(3),['remove','release'])
 update(101,103)
 await Promise.resolve()
 assert.deepEqual(events.slice(5),['/test.glb','mount','walls'])
})

test('moving away during decode releases the asset without mounting it',async()=>{
 const events=[]
 const update=streamDistricts([district],async()=>1,()=>events.push('mounted'),()=>events.push('released'),
  async()=>{events.push('warmup')})
 update(1,1)
 update(50,50)
 await Promise.resolve()
 assert.deepEqual(events,['released'])
})

function pendingWarmup(){
 const events=[]
 const ready=Promise.withResolvers()
 let attempts=0
 const update=streamDistricts([{
  ...district,
  collisions(){events.push('walls');return ()=>events.push('remove')},
 }],async()=>{events.push('load');return 1},()=>events.push('mount'),()=>events.push('release'),
  ()=>{events.push('warmup');return ++attempts===1?ready.promise:Promise.resolve()})
 return {events,ready,update}
}

test('leaving during shader warmup releases the scene without adding walls',async()=>{
 const {events,ready,update}=pendingWarmup()
 update(1,1)
 await Promise.resolve()
 assert.deepEqual(events,['load','warmup'])
 update(50,50)
 ready.resolve()
 await Promise.resolve()
 assert.deepEqual(events,['load','warmup','release'])
})

test('re-entering during warmup mounts the same scene and walls together',async()=>{
 const {events,ready,update}=pendingWarmup()
 update(1,1)
 await Promise.resolve()
 update(50,50)
 update(1,1)
 assert.deepEqual(events,['load','warmup'])
 ready.resolve()
 await Promise.resolve()
 update(50,50)
 assert.deepEqual(events,['load','warmup','mount','walls','remove','release'])
})

test('a failed warmup releases the detached scene and backs off before reloading',async t=>{
 t.mock.method(console,'warn',()=>{})
 const clock=t.mock.method(performance,'now',()=>100)
 const {events,ready,update}=pendingWarmup()
 update(1,1)
 await Promise.resolve()
 ready.reject(Error('compile failed'))
 await Promise.resolve()
 update(1,1)
 assert.deepEqual(events,['load','warmup','release'])
 clock.mock.mockImplementation(()=>5100)
 update(1,1)
 await Promise.resolve()
 await Promise.resolve()
 assert.deepEqual(events,['load','warmup','release','load','warmup','mount','walls'])
})

test('re-entering before completion reuses the pending load',async()=>{
 let loads=0,mounts=0
 const update=streamDistricts([district],async()=>++loads,()=>mounts++,()=>{})
 update(1,1)
 update(50,50)
 update(1,1)
 await Promise.resolve()
 assert.equal(loads,1)
 assert.equal(mounts,1)
})

test('a failed request backs off and retries without interrupting the frame loop',async t=>{
 const warn=t.mock.method(console,'warn',()=>{})
 const clock=t.mock.method(performance,'now',()=>100)
 let attempts=0,mounts=0
 const update=streamDistricts([district],async()=>{
  if(++attempts===1)throw Error('offline')
  return 1
 },()=>mounts++,()=>{})
 update(1,1)
 await Promise.resolve()
 update(1,1)
 assert.equal(attempts,1)
 assert.equal(warn.mock.callCount(),1)
 clock.mock.mockImplementation(()=>5100)
 update(1,1)
 await Promise.resolve()
 assert.equal(mounts,1)
})

test('temporary entrance reservations are released on cancel, failure and handover',async()=>{
 for(const result of ['cancel','failure','mount']){
  const data=Promise.withResolvers(),events=[]
  const tick=streamDistricts([{
   ...district,
   reserve(){events.push('reserve');return ()=>events.push('free')},
   collisions(){events.push('walls');return ()=>events.push('remove')},
  }],()=>data.promise,()=>events.push('mount'),()=>events.push('release'))
  tick(0,0);tick(1,1)
  assert.deepEqual(events,['reserve'])
  if(result==='cancel')tick(40,40)
  const warn=console.warn
  try{
   if(result==='failure'){
    console.warn=()=>events.push('error')
    data.reject(Error('decode'))
   }else data.resolve(1)
   await new Promise(resolve=>setImmediate(resolve))
  }finally{console.warn=warn}
  tick(40,40)
  assert.deepEqual(events,result==='cancel'?['reserve','release','free']:
   result==='failure'?['reserve','error','free']:['reserve','mount','walls','free','remove','release'])
 }
})
