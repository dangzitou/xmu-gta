import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createServer} from 'vite'
import {Raycaster,Vector3} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js'

// Only the browser renderer is stubbed. Decode the actual meshopt file, then
// use the production streaming, transforms, instancing and collision registry.
const server=await createServer({
 configFile:false,server:{middlewareMode:true,hmr:false,watch:null},
 optimizeDeps:{noDiscovery:true},
 plugins:[{name:'sports-test',load(id){
  if(id.endsWith('/src/scene/engine.ts'))return `
   import {MathUtils,Scene,Texture} from 'three'
   export const {clamp,lerp}=MathUtils,ramp=x=>clamp(x,0,1)
   export const world=new Scene(),cam={},loader={},normalSurfaces={},prepare=x=>x
   export const renderer={compileAsync:async()=>{}}
   export const glow=()=>{},sheet=()=>new Texture(),texture=()=>new Texture(),wetness={},darkness={}
  `
 }}]
})
try{
 const load=name=>server.ssrLoadModule('/src/scene/'+name+'.ts')
 const {world,loader,renderer}=await load('engine')
 const {level,obstacle,walls}=await load('site')
 const {streamCampus}=await load('campus')
 const {sportsMounted,sportsWalls}=await load('sportsSite')
 const plan=JSON.parse(await readFile('src/scene/sports.json','utf8'))
 const parser=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
 const bytes=await readFile('public/SportsPhase1.glb')
 let pending,loads=0,warmups=0,reflections=0,sourceMeshes=0,batches=0
 loader.loadAsync=url=>{
  assert.equal(url,'/SportsPhase1.glb')
  loads++
  pending=parser.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
   .then(asset=>{
    sourceMeshes=0
    asset.scene.traverse(o=>{if(o.isMesh)sourceMeshes++})
    return asset
   })
  return pending
 }
 renderer.extensions={has:name=>name==='KHR_parallel_shader_compile'}
 renderer.compileAsync=async scene=>{
  assert.equal(scene.name,'sports-phase1')
  assert.equal(sportsMounted.value,0)
  warmups++
  renderer.info={programs:[{isReady:()=>true,getUniforms(){
   assert.equal(sportsMounted.value,0)
   assert.equal(world.getObjectByName('sports-phase1'),undefined)
   reflections++
  }}]}
 }
 const update=streamCampus()
 const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.8)
 const gates=[[26,260.5],[120,260.5],[73,216],[73,305],
              [155,260.5],[225,260.5],[190,216],[190,305]]
 const blocked=[[94.8,56],[138,46],[100,42],[240.2,105.4],[240.2,118.6],
                [44,216],[225,247],[59.25,249.5],[106,271.5],[207.5,293.5],
                [83.5,112],[199,133],[26,164.93],[250,27.03]]
 const baseline=[[138,-100],[92.1,-55],[24,-166.9],[44,-250],[190,-221]]
  .map(([x,z])=>[x,z,level(x,z)])
 const restore=(x,w)=>obstacle(x,-w,.43,0,'restore')
 const free=(x,w)=>assert.equal(obstacle(x,-w,.43),'','blocked at '+x+', '+w)
 function absent(reserved=false){
  assert.equal(sportsMounted.value,0)
  assert.equal(world.getObjectByName('sports-phase1'),undefined)
  assert.equal(walls.length,reserved?sportsWalls.length:0)
  for(const [x,z,y] of baseline)assert.equal(level(x,z),y,'stale sports floor')
  for(const [x,w] of blocked){
   if(reserved)assert.equal(obstacle(x,-w,.43),'一期运动场')
   else free(x,w)
   assert.equal(restore(x,w),'一期运动场','unsafe restore at '+x+', '+w)
  }
  for(const [x,w] of gates)assert.equal(restore(x,w),'')
 }
 absent()
 let samples=0,seams=0,risers=0,maxError=0
 for(let cycle=0;cycle<2;cycle++){
  update(138,-100)
  update(138,-100)
  assert.equal(loads,cycle+1)
  absent(true)
  await pending
  await new Promise(resolve=>setImmediate(resolve))
  world.updateMatrixWorld(true)
  const scene=world.getObjectByName('sports-phase1')
  assert.ok(scene,'missing stadium')
  assert.equal(warmups,cycle+1)
  assert.equal(reflections,cycle+1)
  assert.equal(sportsMounted.value,1)
  assert.equal(walls.length,sportsWalls.length)
  const meshes=[],resources=new Set()
  scene.traverse(o=>{
   if(!o.isMesh)return
   meshes.push(o)
   resources.add(o.geometry)
   resources.add(o.material)
   if(o.isInstancedMesh)resources.add(o)
  })
  const released=new Set()
  for(const resource of resources)resource.addEventListener('dispose',()=>released.add(resource))
  batches=meshes.length
  assert.ok(batches*2<sourceMeshes,'linked seating was not batched')
  assert.equal(meshes.reduce((sum,o)=>sum+(o.isInstancedMesh?o.count:1),0),sourceMeshes)
  const surfaces=(...names)=>meshes.filter(o=>names.includes(o.material.name))
  const stairs=surfaces('CampusPearl'),ramps=surfaces('Driveway')
  const bank=surfaces('SeatAzure','TierAqua').filter(o=>!o.isInstancedMesh)
  const track=surfaces('FieldRubber','FieldApron','FieldTurf','FieldDeepTurf')
  const courts=surfaces('FieldBlue','CourtSage','FieldApron','FieldRim')
  const drains=surfaces('CampusCut')
  // The track and stand arcs have different subdivisions. A narrow return
  // keeps the sky out of the joint, even after meshopt quantization.
  const seamMeshes=[...track,...bank,...drains,...stairs]
  for(const side of [-1,1])for(const r of [50.996,50.998])for(let i=0;i<200;i++){
   const t=Math.PI*(i+.231)/200
   const x=138+side*(42.195+r*Math.sin(t)),z=-112+r*Math.cos(t)
   ray.ray.origin.set(x,level(x,z)+.4,z)
   assert.ok(ray.intersectObjects(seamMeshes,false).length,'open apron at '+x+', '+z)
   seams++
  }
  // A chord midpoint 2 mm inside its nominal radius already lies on the
  // upper tread. Skip the 11.2 m open North Entrance Portal wedge.
  for(const side of [-1,1])for(let row=0;row<10;row++){
   const edge=51+.9*row,start=Math.asin(6.405/edge)
   for(const segment of [14,59,103]){
    const angle=start+(segment+.5)*(Math.PI-start)/120
    const x=138+side*(42.195+(edge-.002)*Math.sin(angle))
    const z=-112+(edge-.002)*Math.cos(angle)
    if(side>0&&Math.abs(z+112)<5.8)continue
    const top=level(x,z)
    ray.ray.origin.set(x,top+.4,z)
    const hit=ray.intersectObjects(bank,false)[0]
    assert.ok(hit&&Math.abs(hit.point.y-top)<.002,'misaligned terrace at '+x+', '+z)
    risers++
   }
  }
  function check(x,w,objects){
   free(x,w)
   const top=level(x,-w)
   ray.ray.origin.set(x,top+.4,-w)
   const hit=ray.intersectObjects(objects,false)[0]
   assert.ok(hit,'missing mesh under '+x+', '+w)
   const error=Math.abs(hit.point.y-top)
   assert.ok(error<.002,'floor mismatch '+error+' at '+x+', '+w)
   maxError=Math.max(maxError,error)
   samples++
  }
  // Sample centres and both sides of all 360 inner treads (descending +3.0 -> 0.0).
  for(let i=0;i<18;i++){
   const x=92.1+i*5.4
   for(let k=0;k<20;k++)for(const delta of [-.39,0,.39])
    check(x+delta,52.2+k*.4,stairs)
   check(x,46.5,drains)
   check(x,60.52,drains)
   assert.equal(restore(x,55),'')
  }
  // Two exterior east access stairs climbing Z = 0.0 -> +3.0 m.
  for(const cx of plan.eastStairs){
   for(let k=0;k<20;k++)for(const delta of [-2.0,0,2.0])
    check(cx+delta,34.2+k*.4,stairs)
  }
  for(const x of [89.55,186.45])check(x,61.1,drains)
  // North Entrance Portal flush stone apron straight onto the red track.
  for(const x of [232,239,245])for(const w of [108,112,116])check(x,w,stairs)
  // Four OSM underground parking garage ramps (P1-P4, 15% descending slope).
  for(const [label,mx,my,dx] of plan.portals){
   for(const delta of [-1.0,0,1.0])for(let j=0;j<=14;j++)
    check(mx+dx*j,my+delta,ramps)
   assert.equal(obstacle(mx+dx*6,-(my+1.97),.43),'一期运动场',label+' side wall missing')
   assert.equal(obstacle(mx+dx*14.9,-my,.43),'一期运动场',label+' shutter wall missing')
  }
  // Curved terraces (skip open North Entrance Portal at x > 220, w = 112).
  // Outer rows sit close to the r = 60.0 chorded parapet wall AABBs, so test mesh height directly there.
  for(let row=0;row<10;row++){
   const r=51.45+.9*row
   const checkRow=(x,w,freeLimit=9)=>{
    if(row<freeLimit)return check(x,w,bank)
    const top=level(x,-w)
    ray.ray.origin.set(x,top+.4,-w)
    const hit=ray.intersectObjects(bank,false)[0]
    assert.ok(hit&&Math.abs(hit.point.y-top)<.002,'missing top terrace under '+x+', '+w)
    samples++
   }
   checkRow(95.805-r,112)
   checkRow(138,112+r)
   checkRow(180.195+r*Math.sin(1.2),112-r*Math.cos(1.2),8)
  }
  for(let lane=0;lane<8;lane++){
   const r=36.5+1.22*(lane+.5)
   check(138,112-r,track)
   check(138,112+r,track)
   for(const s of [-1,1])for(let i=-5;i<=5;i++){
    const angle=i*Math.PI/12
    check(138+s*(42.195+r*Math.cos(angle)),112+r*Math.sin(angle),track)
   }
  }
  for(const x of [90,118,156,184])check(x,113,track)
  for(const x of [44,78,106,172.5,207.5])
   for(const w of [227.5,249.5,271.5,293.5])check(x+3.5,w+1,courts)
  for(const [x,w] of gates)free(x,w)
  for(const [x,w] of blocked)assert.equal(obstacle(x,-w,.43),'一期运动场')
  update(860,-82)
  absent()
  assert.equal(released.size,resources.size,'leaked geometry, material or instance buffer')
 }
 console.log({sportsSamples:samples,seams,risers,loads,sourceMeshes,batches,maxError})
}finally{await server.close()}
