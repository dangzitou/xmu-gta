import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createServer} from 'vite'
import {Raycaster,Vector3} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js'

// Read the packed district instead of deriving expected tread heights from
// the collision table. No canvas, network requests or rendering are needed.
const server=await createServer({
 configFile:false,server:{middlewareMode:true,hmr:false,watch:null},
 optimizeDeps:{noDiscovery:true},
 plugins:[{name:'north-core-test',load(id){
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
 const {level,obstacle,restoreBikeHeading}=await load('site')
 const {land,xiangan,roadGrade}=await load('xiangan')
 const {default:plan}=await server.ssrLoadModule('/src/scene/northCore.json')
 const {restoreSiyuan}=await load('northCore')
 const {streamCampus,districts}=await load('campus')
 const grade=id=>xiangan.pads.find(p=>p.id===id).height
 const local=(x,y,a,u,v)=>[x+Math.cos(a)*u-Math.sin(a)*v,-y-Math.sin(a)*u-Math.cos(a)*v]
 const centre=[419,-944]
 assert.equal(plan.steps.filter(([id,,,w,d])=>id==='AQ'&&d<.39).length,54)
 let minRoad=Infinity
 for(const [x,w] of plan.annex.outline){
  minRoad=Math.min(minRoad,land.roadDistance(x,-w))
  assert.ok(Math.abs(land.height(x,-w)-grade('CAN'))<.001,'annex outside pad')
 }
 for(const [id,x,y,w,d,a,h] of [...plan.walls,...plan.steps,...plan.annex.piers]){
  for(const u of [-w/2,0,w/2])for(const v of [-d/2,0,d/2]){
   const [X,Z]=local(x,y,a,u,v)
   minRoad=Math.min(minRoad,land.roadDistance(X,Z))
   assert.ok(Math.abs(land.height(X,Z)-grade(id))<.001,'off terrace '+id+' '+X+','+Z)
  }
 }
 assert.ok(minRoad>5)
 const parser=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
 const pending=[]
 loader.loadAsync=url=>{
  assert.equal(url,'/XA_NorthCore.glb')
  const promise=readFile('public/XA_NorthCore.glb').then(data=>
   parser.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),''))
  pending.push(promise)
  return promise
 }
 // The cold-load fixture supplies only this asset. A neighbouring district
 // may legitimately request the same position on an integrated campus.
 const target=districts.find(d=>d.url==='/XA_NorthCore.glb')
 assert.ok(target)
 const registry=districts.splice(0,districts.length,target)
 const update=streamCampus()
 districts.splice(0,1,...registry)
 const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,3)
 const inside=[[382,-1110],[423,-1127],[450,-1124]]
 const route=[[406,-1103],[409,-1108.6],[409,-1112],[418,-1115],[424,-1116],
  [434,-1116],[434,-1109],[449,-1105]]
 function checkSiyuan(plot){
  const annex=plot.getObjectByName('CAN_Annex')
  assert.ok(annex)
  // The packed roofs distinguish the two halls from the low garden deck.
  const cast=new Raycaster(new Vector3(),new Vector3(0,-1,0))
  for(const [x,z,h] of [[382,-1110,8.61],[423,-1127,4.48],[450,-1124,8.77]]){
   cast.ray.origin.set(x,grade('CAN')+12,z)
   const [hit]=cast.intersectObject(annex)
   assert.ok(hit&&Math.abs(hit.point.y-grade('CAN')-h)<.02,'roof '+x+','+z)
  }
  // Look up under the bridge and the arcade. The walking surface stays at grade.
  cast.ray.direction.y=1
  for(const [x,z] of [[410.5,-1105.5],[418,-1115],[430,-1116]]){
   cast.ray.origin.set(x,grade('CAN')+1,z)
   const [hit]=cast.intersectObject(annex)
   assert.ok(hit&&hit.distance>2.7&&hit.distance<3,'missing soffit '+x+','+z)
  }
  for(const [,x,w] of plan.annex.piers)assert.equal(obstacle(x,-w,.43),'北区场馆')
  for(let j=1;j<route.length;j++){
   const [x,z]=route[j-1],[u,v]=route[j]
   const n=Math.ceil(Math.hypot(u-x,v-z)*5)
   for(let k=0;k<=n;k++){
    const a=x+(u-x)*k/n,b=z+(v-z)*k/n
    assert.equal(obstacle(a,b,.43),'','blocked arcade '+a+','+b)
    assert.ok(Math.abs(level(a,b)-grade('CAN'))<.001)
   }
  }
 }
 let samples=0,maxError=0,draws=0,instances=0,triangles=0,unbatched=0,maxLanding=0
 for(let i=0;i<2;i++){
  for(const [x,z] of inside){
   assert.equal(obstacle(x,z,.43),'')
   assert.equal(obstacle(x,z,.43,0,'restore'),'北区场馆')
   assert.equal(target.canRetry(x,z),false)
  }
  assert.ok(target.canRetry(415,-1114))
  const save={x:423,z:-1127,bx:382,bz:-1110,ba:.21,ride:false,lx:423,lz:-1127,
   people:[[422,-1127]],helper:0,path:[[422,-1127],[423,-1127]]}
  const rider={...save,x:save.bx,z:save.bz,ride:true,helper:-1}
  const wall={...rider,x:373.75,z:-1104.85,bx:373.75,bz:-1104.85,ba:1.75}
  assert.equal(obstacle(wall.x,wall.z,.39,0,'restore'),'')
  assert.equal(restoreBikeHeading(wall.bx,wall.bz,wall.ba),undefined)
  for(const p of [save,rider,wall]){
   restoreSiyuan(p)
   assert.equal(obstacle(p.x,p.z,.43,0,'restore'),'')
   assert.equal(obstacle(p.lx,p.lz,.245,0,'restore'),'')
   assert.equal(restoreBikeHeading(p.bx,p.bz,p.ba),p.ba)
   if(p.ride)assert.deepEqual([p.x,p.z],[p.bx,p.bz])
  }
  assert.equal(obstacle(...save.people[0],.25,0,'restore'),'')
  assert.deepEqual(save.path,[])
  const clear={...save,x:418,z:-1115,bx:434,bz:-1116}
  const unchanged=structuredClone(clear)
  restoreSiyuan(clear)
  assert.deepEqual(clear,unchanged)
  assert.equal(obstacle(...centre,.43),'')
  assert.equal(obstacle(...centre,.43,0,'restore'),'北区场馆')
  assert.equal(restoreBikeHeading(...centre,.21),undefined)
  update(407,-935)
  for(const [x,z] of inside)assert.equal(obstacle(x,z,.43),'北区场馆')
  assert.equal(obstacle(...centre,.43),'北区场馆')
  await Promise.all(pending.splice(0))
  await new Promise(resolve=>setImmediate(resolve))
  world.updateMatrixWorld(true)
  const plot=world.getObjectByName('xa-north-core')
  assert.ok(plot)
  checkSiyuan(plot)
  let disposed=0
  draws=triangles=instances=unbatched=0
  plot.traverse(o=>{
   if(!o.isMesh)return
   draws++
   triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3*(o.count??1)
   unbatched+=o.count??1
   if(o.isInstancedMesh){
    instances++
    o.addEventListener('dispose',()=>disposed++)
   }
  })
  assert.ok(draws<unbatched&&instances>10)
  for(const [id,x,y,w,d,a,h] of plan.steps){
   if(d>.39)continue
   for(const u of (id==='CAN'?[-2.1,1.6,2.2]:[-.85,0,.85]))for(const v of [-.119,0,.119]){
    const [X,Z]=local(x,y,a,u,v)
    assert.equal(obstacle(X,Z,.43),'')
    const expect=grade(id)+h
    ray.ray.origin.set(X,expect+.43,Z)
    const [hit]=ray.intersectObject(plot)
    assert.ok(hit,id+' missing step '+h)
    const error=Math.abs(level(X,Z)-hit.point.y)
    maxError=Math.max(maxError,error)
    assert.ok(error<.0025,id+' step '+h+' error '+error)
    assert.ok(Math.abs(level(X,Z)-expect)<.00001)
    samples++
   }
  }
  for(const [id,x,y,w,d,a,h] of plan.entries){
   const u=id==='CAN'?2.1:0
   for(let step=0;step<25;step++){
    const [X,Z]=local(x,y,a,u,-1-(d+2.65)*step/24)
    assert.equal(obstacle(X,Z,.43),'',id+' centre aisle at '+X+','+Z)
   }
   assert.equal(obstacle(...local(x,y,a,u,2),.43),'北区场馆')
   const [X,Z]=local(x,y,a,u,-1.35)
   maxLanding=Math.max(maxLanding,Math.abs(level(X,Z)-grade(id)-h))
  }
  assert.ok(maxLanding<.001)
  for(const road of xiangan.roads.filter(r=>['群贤北路','凌云路','南强北路'].includes(r.name))){
   for(let j=1;j<road.points.length;j++){
    const [x,z]=road.points[j-1],[u,v]=road.points[j]
    const d=Math.hypot(u-x,v-z),n=Math.ceil(d)
    for(let k=0;k<=n;k++)for(const t of [-.5,0,.5]){
     const a=x+(u-x)*k/n+t*road.width*(v-z)/d,b=z+(v-z)*k/n-t*road.width*(u-x)/d
     if(b> -740||b< -1272||a<75||a>520)continue
     assert.equal(obstacle(a,b,.43),'',road.name+' occupied')
     assert.ok(Math.abs(land.height(a,b)-roadGrade(a,b))<.001,'grade '+a+','+b)
    }
   }
  }
  update(800,-800)
  assert.equal(disposed,instances)
  assert.equal(world.getObjectByName('xa-north-core'),undefined)
 }
 console.log({samples,maxError,maxLanding,minRoad,draws,instances,unbatched,triangles})
}finally{await server.close()}
