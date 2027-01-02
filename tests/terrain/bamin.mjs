import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'vite'
import { Box3, Matrix4, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { checkEngineeringFootprint, checkPodium } from './engineering.mjs'
import { glasshouseCenters, glasshouseContacts } from './glasshouses.mjs'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

// Fixed probes in the southern and western wings, the east hall and
// the recesses beside them. Include a spot in the former rectangular wall.
const insideCourt=[[1053,-683],[1062.5,-687.5],[1056,-666],[1057,-676]]
const aroundCourt=[[1053,-676],[1056,-689],[1063,-681],[1059.5,-665],[1048,-680]]
const insideHalls=[...insideCourt,[812,-867],[825,-876],[839,-885],...glasshouseCenters]
const aroundHalls=[...aroundCourt,[825,-868],[822,-880],[915.55,-892.5]]
const {court,station,greenhouses}=JSON.parse(await readFile('src/scene/bamin.json','utf8'))
function checkBaminSaves(site){
 // An old save near the centre can resolve the carrier and the case
 // to opposite sides of the new glasshouse if snapped independently.
 for(const helper of [-1,0]){
  const p={x:909.6,z:-871.4,bx:884,bz:-875.4,ba:0,ride:false,helper,
   lx:909.186,lz:-871.08,people:[[909.87,-872.1]],path:[]}
  const dropped=structuredClone(p)
  site.restoreExpandedBuildings(p,true)
  site.restoreExpandedBuildings(dropped,false)
  assert.deepEqual([p.lx,p.lz],[p.x,p.z])
  assert.ok(Math.hypot(p.x-dropped.lx,p.z-dropped.lz)>10)
  assert.equal(site.obstacle(dropped.lx,dropped.lz,.245,0,'restore'),'')
 }
 // Old saves can occupy the former open ground in each new footprint.
 checkRecovery(site,
  {x:1053,z:-683,bx:1062.5,bz:-687.5,lx:1052,lz:-684,people:[[1052.5,-684]],path:[[1053,-683]]},
  {x:1053,z:-676,bx:1048,bz:-683,lx:1056,lz:-689,people:[[1048,-683]],path:[[1048,-682]]})
 checkRecovery(site,
  {x:820,z:-872,bx:832,bz:-880,lx:825,lz:-876,people:[[818,-871]],path:[[820,-872]]},
  {x:825,z:-868,bx:822,bz:-880,lx:820,lz:-878,people:[[831,-872]],path:[[825,-868]]})
 checkRecovery(site,
  {x:910,z:-870,bx:898,bz:-879,lx:865,lz:-864,people:[[889,-871]],path:[[881,-871]]},
  {x:878,z:-875.4,bx:884,bz:-875.4,lx:876,lz:-875.4,people:[[875,-875.4]],path:[[876,-875.4]]})
 checkRecovery(site,
  {x:915,z:-908,bx:916,bz:-920,lx:916,lz:-896,people:[[916,-908]],path:[[915,-909]]},
  {x:909,z:-908,bx:909,bz:-920,lx:909,lz:-896,people:[[909,-907]],path:[[909,-906]]})
}

function checkRecovery({obstacle,restoreBikeHeading,restoreExpandedBuildings},inside,outside){
 const foot={...inside,ba:0,ride:false,helper:0}
 const rider={...structuredClone(foot),ride:true,x:foot.bx,z:foot.bz,helper:-1}
 const clear={...foot,...outside}
 const trail={...structuredClone(clear),path:[[foot.x,foot.z]]}
 for(const p of [foot,rider,trail]){
  restoreExpandedBuildings(p)
  assert.equal(obstacle(p.x,p.z,.43,0,'restore'),'')
  assert.equal(obstacle(p.lx,p.lz,.245,0,'restore'),'')
  assert.equal(restoreBikeHeading(p.bx,p.bz,p.ba),p.ba)
  if(p.ride)assert.deepEqual([p.x,p.z],[p.bx,p.bz])
  else{
   assert.deepEqual(p.people[0],[p.x,p.z])
   assert.deepEqual(p.path,[])
  }
 }
 for(const p of [clear,{...clear,x:1057,z:-676}]){
  // Keep clear ground and the already invalid old hall unchanged.
  const original=structuredClone(p)
  restoreExpandedBuildings(p)
  assert.deepEqual(p,original)
 }
}

function checkCourt(plot,base,obstacle,level){
 const hall=plot.getObjectByName('Courtyard')
 const roof=plot.getObjectByName('CourtyardRoof')
 const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,9)
 // Probe both sides of every wall, including the short concave returns.
 // The collision margin is 25 cm beyond the plaster plus the player radius.
 for(const [i,[x,z]] of court.entries()){
  const [u,v]=court[(i+1)%court.length],length=Math.hypot(u-x,v-z)
  const point=d=>[(x+u)/2+(z-v)*d/length,(z+v)/2+(u-x)*d/length]
  for(const d of [-.05,.05]){
   const [a,b]=point(d)
   ray.ray.origin.set(a,base+8,b)
   const wall=ray.intersectObject(hall,true).find(hit=>hit.object.material.name==='CampusPale')
   assert.equal(!!wall,d<0,'plaster edge '+i)
  }
  assert.ok(obstacle(...point(.61),.43),'court plinth '+i)
  assert.equal(obstacle(...point(.92),.43),'','walkable return '+i)
 }
 for(const [solid,points] of [[true,insideCourt],[false,aroundCourt]]){
  for(const [x,z] of points){
   ray.ray.origin.set(x,base+8,z)
   assert.equal(!!ray.intersectObject(hall,true).length,solid,'court shell '+[x,z])
   assert.equal(!!ray.intersectObject(roof,true).length,solid,'court roof '+[x,z])
   assert.equal(!!obstacle(x,z,.43),solid,'court wall '+[x,z])
   assert.ok(Math.abs(level(x,z)-base)<.001,'court grade '+[x,z])
  }
 }
}

// A flat survey at the wall does not guarantee contact with distant
// terrain. Coarse cells span the lower hillside beyond the apron.
async function checkFoundations(plot,load,height,contacts){
 const {createTerrainMesh}=await load('terrainMesh')
 const mat=new MeshBasicMaterial(),terrain=createTerrainMesh(height,mat)
 const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
 const bottom=new Box3().setFromObject(plot.getObjectByName('SupplyHall'),true).min.y
 const samples=[...station.map(([x,z])=>[x,z,bottom]),...contacts]
 try{
  for(const eye of [825,638,495,245]){
   terrain.update(eye,-876)
   for(const [x,z,foot] of samples){
    ray.ray.origin.set(x,30,z)
    const hit=ray.intersectObject(terrain.root,true)[0]
    assert.ok(hit&&foot<=hit.point.y,'floating foundation at '+[x,z]+' from '+eye)
   }
  }
 }finally{terrain.dispose();mat.dispose()}
}

function checkStation(plot,base,obstacle,level){
 const hall=plot.getObjectByName('SupplyHall'),roof=plot.getObjectByName('SupplyRoof')
 assert.ok(hall&&roof,'missing supply station')
 const bounds=new Box3()
 assert.ok(bounds.setFromObject(hall,true).min.y<=base,'floating station')
 assert.ok(Math.abs(bounds.setFromObject(roof,true).max.y-base-6.7)<.02,'station ridge')
 // OSM way 1503330499 (© OpenStreetMap contributors, ODbL). The long
 // edge runs 29.55 m north and 19.9 m west. Test the eaves independently
 // of the smaller 34 × 6.35 m wall footprint.
 const a=Math.atan2(19.9,29.55),c=Math.cos(a),s=Math.sin(a)
 const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,9)
 for(const end of [false,true])for(const side of [-1,1])for(const t of [-.9,0,.9]){
  const eave=end?.82:.875
  function point(d){
   const u=end?side*(17+d):17*t,v=end?3.175*t:side*(3.175+d)
   return [825.475+c*u-s*v,-875.9-s*u-c*v]
  }
  for(const d of [-.08,.08,eave-.08,eave+.08]){
   const [x,z]=point(d)
   ray.ray.origin.set(x,base+8,z)
   const shell=ray.intersectObject(hall,true).some(hit=>hit.object.material.name==='CampusPale')
   assert.equal(shell,d<0,'station wall '+[x,z])
   assert.equal(!!ray.intersectObject(roof,true).length,d<eave,'station roof '+[x,z])
   if(d<eave)assert.ok(Math.abs(level(x,z)-base)<.001,'station grade '+[x,z])
  }
  assert.ok(obstacle(...point(.61),.43),'station plinth')
  assert.equal(obstacle(...point(.74),.43),'','walk beneath station eaves')
 }
}

function checkRange(plot,base,plan,land,obstacle,walk){
 // Independent cross-sections of way 1472969115 (© OpenStreetMap
 // contributors, ODbL). Probe both eaves, including the deeper east end.
 const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,3)
 function roof(x,z){
  ray.ray.origin.set(x,base+6,z)
  return ray.intersectObject(plot,true).length>0
 }
 for(const [x,z,u,v] of [
  [584.7,-1092.1,574.3,-1095.5],[587,-1103,576.6,-1106.4],
  [594.6,-1123.8,589.4,-1128.2],[606,-1142.9,600.8,-1147.2],
  [620.8,-1159.4,615.5,-1163.7]
 ]){
  for(const t of [-.15,.15,.85,1.15])
   assert.equal(roof(x+(u-x)*t,z+(v-z)*t),t>0&&t<1,'range outline '+[x,z,t])
 }
 assert.equal(roof(621.2,-1096),false)
 assert.equal(obstacle(623.84,-1053.44,.43),'','old post')
 assert.equal(plan.count,30)
 for(let i=0;i<plan.count;i++){
  const a=plan.start+(i+.5)*plan.step,c=Math.cos(a),s=Math.sin(a)
  const local=(u,v)=>[plan.x-(plan.radius-v)*c-u*s,plan.z-(plan.radius-v)*s+u*c]
  const back=i<plan.deepCount?plan.deepBack:plan.back
  for(const [u,v] of [[0,-back+.6],[0,-.7],[plan.matX,plan.matY],[0,3]]){
   const [x,z]=local(u,v)
   assert.ok(Math.abs(land.height(x,z)-base)<.001,'range pad '+[i,u,v])
   walk(x,z)
  }
  for(const v of [.2,1.33,2.46])assert.ok(obstacle(...local(-1.39,v),.05),'screen '+i)
  assert.ok(obstacle(...local(-1.36,-1.84),.05),'post '+i)
  if(i<plan.deepCount)assert.ok(obstacle(...local(-1.43,-6.85),.05),'rear post '+i)
 }
}

// Probe the actual meshopt output together with the near-camera trims.
// A colour check on the nearest hit alone misses coincident brick and plaster.
function checkEndBays(plot,fixture,base){
 const surfaces=[fixture]
 plot.traverse(node=>{
  if(node.isMesh&&['CampusRed','CampusPale','CampusGlass'].includes(node.material.name))
   surfaces.push(node)
 })
 const ray=new Raycaster(new Vector3(),new Vector3(),0,2.2)
 let probes=0
 for(const side of [-1,1])for(const wing of [-1,1])for(let floor=0;floor<9;floor++){
  const y=base+7+floor*4.38
  ray.ray.direction.set(-side,0,0)
  const probe=(offset,h,expected)=>{
   ray.ray.origin.set(side<0?723:767,y+h,-951+wing*offset)
   const hits=ray.intersectObjects(surfaces,false)
   const names=hits.map(hit=>hit.object===fixture?'trim':hit.object.material.name)
   const at=JSON.stringify({side,wing,floor,offset,h,names})
   assert.equal(names[0],expected,at)
   if(expected==='CampusRed')assert.ok(!names.includes('CampusPale'),at)
   if(expected==='CampusGlass')assert.equal(names.filter(n=>n==='CampusGlass').length,1,at)
   probes++
  }
  if(floor===8){
   // The crown switches from the two brick panels to a wider window.
   probe(44.56,1.8,'CampusGlass')
   probe(46.53,1.8,'CampusGlass')
   continue
  }
  probe(43.05,.55,'CampusPale')
  probe(43.05,1.8,'CampusGlass')
  probe(43.05,.82,'trim')
  probe(47.74,.27,'trim')
  for(const offset of [45.57,46.4,47.74,48.93,49.8]){
   probe(offset,.55,'CampusRed')
   probe(offset,.82,'CampusRed')
   probe(offset,3.45,'CampusRed')
  }
 }
 console.log({endBayProbes:probes})
}

const server=await createServer({
 configFile:false,server:{middlewareMode:true,hmr:false,watch:null},
 optimizeDeps:{noDiscovery:true},
 plugins:[{name:'bamin-test',load(id){
  if(id.endsWith('/src/scene/engine.ts'))return `
   import {MathUtils,Scene,Texture} from 'three'
   export const {clamp,lerp}=MathUtils,ramp=x=>clamp(x,0,1)
   export const clockTime={value:0},world=new Scene(),cam={},renderer={compileAsync:async()=>{}},loader={},normalSurfaces={},prepare=x=>x
   export const glow=()=>{},sheet=()=>new Texture(),texture=()=>new Texture(),wetness={},darkness={}
  `
 }}]
})
try{
 const load=name=>server.ssrLoadModule('/src/scene/'+name+'.ts')
 const {world,loader,clockTime}=await load('engine')
 const site=await load('site')
 const {level,obstacle,walls}=site
 checkBaminSaves(site)
 const {streamCampus,districts}=await load('campus')
 const {baminDistrict}=await load('bamin')
 const {rangePlan,tunnelFootprint}=await load('baminPads')
 // Isolate the asset's lifecycle even when adjoining plots also stream.
 districts.splice(0,districts.length,baminDistrict)
 const {xiangan,land,roadGrade}=await load('xiangan')
 // Check the whole width. A pad may leave the centreline intact and
 // still tilt the outer traffic lane sharply beside the bend.
 let roadSamples=0
 for(const {points,width,name} of xiangan.roads.filter(r=>['凌云路','八闽园支路','南强北路'].includes(r.name))){
  for(let i=1;i<points.length;i++){
   const [x,z]=points[i-1],[u,v]=points[i],d=Math.hypot(x-u,z-v)
   const n=Math.ceil(d*4)
   for(let j=0;j<=n;j++)for(let y=-width/2;y<=width/2;y+=.5){
    const a=x+j/n*(u-x)+y*(v-z)/d,b=z+j/n*(v-z)-y*(u-x)/d
    if(name==='南强北路'&&(b< -1200||b> -1030))continue
    assert.ok(Math.abs(land.height(a,b)-roadGrade(a,b))<.001,'pad over road '+a+','+b)
    roadSamples++
   }
  }
 }
 assert.ok(roadSamples>25000)
 const {baminWalls,baminPaths,inBaminWall}=await load('baminSite')
 for(const path of baminPaths)for(let i=1;i<path.length;i++){
  const [x,w]=path[i-1],[u,v]=path[i],distance=Math.hypot(x-u,w-v)
  const n=Math.ceil(distance*4)
  let h=land.height(x,-w)
  for(let j=0;j<=n;j++){
   const a=x+(u-x)*j/n,b=-w-(v-w)*j/n
   assert.ok(!inBaminWall(a,b,.43)&&!land.blocked(a,b,.43),'blocked path '+a+','+b)
   const y=land.height(a,b)
   assert.ok(Math.abs(y-h)*n/distance<.21,'steep path '+a+','+b)
   h=y
  }
 }
 const pads=Object.fromEntries(xiangan.pads.map(p=>[p.id,p.height]))
 const pond=land.waters.find(w=>w.name==='天鹅池')
 assert.ok(Math.abs(pond.level+.24-pads.Lakeside)<1e-6)
 for(const [l,r,a,b] of baminWalls){
  assert.ok(land.roadDistance((l+r)*.5,(a+b)*.5)>0,'wall in road '+l+','+a)
 }
 const source=await readFile('public/XA_BaminHill.glb')
 const parser=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
 let promise,unbatched=0
 loader.loadAsync=url=>{
  assert.equal(url,'/XA_BaminHill.glb?v=bamin-tunnel')
  const data=source.buffer.slice(source.byteOffset,source.byteOffset+source.byteLength)
  promise=parser.parseAsync(data,'').then(asset=>{
   const {scene}=asset
   checkEngineeringFootprint(scene)
   unbatched=0
   scene.traverse(node=>{if(node.isMesh)unbatched++})
   return asset
  })
  return promise
 }
 const update=streamCampus()
 for(let cycle=0;cycle<2;cycle++){
  for(const [x,z] of insideHalls){
   assert.equal(obstacle(x,z,.43),'')
   assert.ok(obstacle(x,z,.43,0,'restore'),'hall restore '+[x,z])
   assert.equal(baminDistrict.canRetry(x,z),false)
  }
  for(const [x,z] of aroundHalls)assert.equal(obstacle(x,z,.43,0,'restore'),'')
  assert.equal(obstacle(788,-906,.43),'')
  assert.ok(obstacle(788,-906,.43,0,'restore'))
  assert.equal(obstacle(754,-951,.43),'')
  assert.ok(obstacle(754,-951,.43,0,'restore'))
  assert.equal(obstacle(579.2,-1088.94,.43),'')
  assert.ok(obstacle(579.2,-1088.94,.43,0,'restore'))
  if(cycle===0)update(703,-951)
  else update(430,-1090) // Approach the new east end from the south.
  for(const [x,z] of insideHalls)assert.ok(obstacle(x,z,.43),'hall reservation '+[x,z])
  assert.ok(obstacle(754,-951,.43))
  assert.ok(obstacle(579.2,-1088.94,.43))
  await promise
  await new Promise(resolve=>setImmediate(resolve))
  world.updateMatrixWorld(true)
  const plot=world.getObjectByName('xa-bamin-hill')
  assert.ok(plot)
  for(const [x,z] of insideHalls)assert.ok(obstacle(x,z,.43),'loaded hall '+[x,z])
  const details=plot.getObjectByName('Engineering solar shades and portico')
  const close={position:new Vector3(653,25,-920)}
  details.update(close)
  const fixture=details.children[0],active=fixture.count
  assert.ok(active>0&&fixture.visible)
  details.update({position:new Vector3(1600,70,-1550)})
  assert.equal(fixture.count,0)
  assert.equal(fixture.visible,false)
  details.update(close)
  // The north face starts inside the hysteresis band and only returns at 112 m.
  assert.ok(fixture.count>0&&fixture.count<active)
  console.log({fixtures:active,total:fixture.instanceMatrix.count})
  details.update({position:new Vector3(754,pads.Engineering+2,-951)})
  checkEndBays(plot,fixture,pads.Engineering)
  checkPodium(plot,pads.Engineering,obstacle)
  const stones=plot.children.find(n=>n.isInstancedMesh&&n.name.startsWith('Bamin_ShoreStone'))
  assert.equal(stones.count,303)
  const frame=new Matrix4(),tip=new Vector3(),heights=[]
  for(let i=0;i<stones.count;i++){
   stones.getMatrixAt(i,frame)
   let low=Infinity,high=-Infinity
   const pos=stones.geometry.getAttribute('position')
   for(let j=0;j<pos.count;j++){
    const y=tip.fromBufferAttribute(pos,j).applyMatrix4(frame).y
    low=Math.min(low,y)
    high=Math.max(high,y)
   }
   assert.ok(low<pond.level&&high>pond.level,'uncoupled bank stone')
   heights.push(high-pond.level)
  }
  assert.ok(Math.max(...heights)-Math.min(...heights)>.18)
  const flock=plot.getObjectByName('Swan Pond')
  assert.equal(plot.children.filter(n=>n.name.startsWith('Swan')&&n!==flock).length,4)
  for(const tick of [0,1.6,3.2]){
   clockTime.value=tick
   flock.update()
   for(const node of plot.children.filter(n=>n.name.startsWith('Swan')&&n!==flock)){
    const {x,z}=node.position
    assert.ok(pond.distance(x,z,100)< -1.5)
    assert.ok(land.height(x,z)<pond.level-.36)
   }
  }
  let draws=0,instances=0,disposals=0,triangles=0
  plot.traverse(node=>{
   if(!node.isMesh)return
   draws++
   triangles+=(node.geometry.index?.count??node.geometry.attributes.position.count)/3*(node.count??1)
   if(node.isInstancedMesh){
    instances++
    node.addEventListener('dispose',()=>disposals++)
   }
  })
  assert.ok(instances>16&&draws<175&&draws<unbatched*.34)
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.99)
  let maxError=0,samples=0
  function walk(x,z){
   assert.equal(obstacle(x,z,.43),'','path at '+x+','+z)
   const y=level(x,z)
   ray.ray.origin.set(x,y+.68,z)
   const hit=ray.intersectObject(plot,true)[0]
   assert.ok(hit,'missing walking surface at '+x+','+z)
   const error=Math.abs(hit.point.y-y)
   assert.ok(error<.003,'contact mismatch '+x+','+z+' '+error)
   maxError=Math.max(maxError,error)
   samples++
  }
  for(let w=945.25;w<979;w+=.5)walk(795,-w)
  for(let x=795;x<=807.75;x+=.5)walk(x,-978)
  for(let x=908.2;x<=914.84;x+=.2)walk(x,-786)
  checkRange(plot,pads.Golf,rangePlan,land,obstacle,walk)
  assert.ok(obstacle(913.64,-792.5,.43))
  assert.ok(obstacle(840,-953,.43))
  checkCourt(plot,pads.BaminYuan,obstacle,level)
  checkStation(plot,pads.SupplyStation,obstacle,level)
  if(!cycle){
   const contacts=glasshouseContacts(plot,[...greenhouses,tunnelFootprint],pads,site)
   await checkFoundations(plot,load,site.terrainFloor,contacts)
  }
  checkBaminSaves(site)
  for(let x=710;x<723;x+=.5)assert.equal(obstacle(x,-951,.43),'')
  update(90,-1710)
  for(const [x,z] of insideHalls)assert.equal(obstacle(x,z,.43),'','unloaded hall '+[x,z])
  assert.equal(walls.length,0)
  assert.equal(disposals,instances)
  assert.equal(world.children.length,0)
  assert.equal(level(795,-966),land.height(795,-966))
  console.log({roadSamples,unbatched,draws,instances,triangles,samples,maxError})
 }
}finally{await server.close()}
