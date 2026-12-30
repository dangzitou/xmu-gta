import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createServer} from 'vite'
import {MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import {checkWestSlope} from './informaticsWest.mjs'

// Read the packed building instead of deriving expected tread heights from
// the collision table. No canvas, network requests or rendering are needed.
const server=await createServer({
 configFile:false,server:{middlewareMode:true,hmr:false,watch:null},
 optimizeDeps:{noDiscovery:true},
 plugins:[{name:'entrance-test',load(id){
  if(id.endsWith('/src/scene/engine.ts'))return `
   import {MathUtils,Scene,Texture} from 'three'
   export const {clamp,lerp}=MathUtils,ramp=x=>clamp(x,0,1)
   export const world=new Scene(),cam={},renderer={compileAsync:async()=>{}},loader={},normalSurfaces={},prepare=x=>x
   export const glow=()=>{},sheet=()=>new Texture(),texture=()=>new Texture(),wetness={},darkness={}
  `
 }}]
})
try{
 const load=name=>server.ssrLoadModule('/src/scene/'+name+'.ts')
 const {world,loader}=await load('engine')
 const site=await load('site')
 const {level,obstacle,walls,setTerrainSampler,terrainFloor}=site
 const {streamCampus,campusParcels,eastSteps}=await load('campus')
 const parser=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
 const pending=[]
 loader.loadAsync=url=>{
  const [path]=url.split('?')
  assert.ok(['/Campus.glb','/SportsPhase1.glb','/EastOuter.glb','/InformaticsWest.glb'].includes(path))
  const promise=readFile('public'+path).then(data=>
   parser.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),''))
  pending.push(promise)
  return promise
 }
 const update=streamCampus()
 const enter=async(x,z,name)=>{
  update(x,z)
  await Promise.all(pending.splice(0))
  await new Promise(resolve=>setImmediate(resolve))
  world.updateMatrixWorld(true)
  const plot=world.getObjectByName(name)
  assert.ok(plot,'missing '+name)
  return plot
 }
 const [back,front]=campusParcels.E05.bounds
 const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,1)
 const points=[]
 for(const side of [1,-1])for(const s of eastSteps){
  const edge=side>0?s.x:back+front-s.x
  for(let i=0;i<s.count;i++)for(const t of [.3,.5,.7])for(const lateral of [-2,0,2]){
   const x=edge-side*s.run*(i+t),z=s.z+lateral
   points.push({x,z,ground:level(x,z)})
  }
 }
 assert.equal(points.length,216)
 let maxError=0
 for(let cycle=0;cycle<2;cycle++){
  // Campus and the stadium share this sight line. CampusWest remains out of range.
  const plot=await enter(70,-82,'Jingxian_E05')
  for(const {x,z,ground} of points){
   assert.equal(obstacle(x,z,.43),'','blocked step '+x+','+z)
   ray.ray.origin.set(x,ground+.7,z)
   const hit=ray.intersectObject(plot,true)[0]
   assert.ok(hit&&hit.point.y>ground+.1,'missing tread '+x+','+z)
   const error=Math.abs(level(x,z)-hit.point.y)
   assert.ok(error<.002,'foot error '+error+' at '+x+','+z)
   maxError=Math.max(maxError,error)
  }
  for(const s of eastSteps)for(const side of [1,-1]){
   const edge=side>0?s.x:back+front-s.x
   for(const dir of [-1,1])assert.equal(obstacle(edge,s.z+dir*s.width/2,.43),'建筑')
   assert.equal(obstacle(side>0?front:back,s.z,.43),'建筑')
   assert.equal(obstacle(edge+side*.5,s.z,.43),'')
  }
  update(860,-82)
  assert.equal(walls.length,0)
  assert.equal(world.getObjectByName('Jingxian_E05'),undefined)
  for(const p of points)assert.equal(level(p.x,p.z),p.ground,'stale step')
 }
 console.log({treadSamples:points.length,maxError})

 const west=await enter(-340,-1932,'informatics-west')
 const {createTerrainMesh}=await load('terrainMesh')
 const material=new MeshBasicMaterial()
 const terrain=createTerrainMesh(terrainFloor,material)
 setTerrainSampler(terrain.sample)
 try{
  const probes=checkWestSlope(west,terrain,site)
  update(860,-82)
  assert.equal(world.getObjectByName('informatics-west'),undefined)
  assert.equal(walls.length,0)
  for(const {x,z,id} of probes){
   terrain.update(x,z)
   assert.equal(level(x,z),terrain.sample(x,z),id+' stale paving')
  }
 }finally{
  setTerrainSampler(terrainFloor)
  terrain.dispose()
  material.dispose()
 }
}finally{await server.close()}

// Run the courtyard and Hemu checks with fresh scene state after E05 unload.
await import('./south.mjs')
