import assert from 'node:assert/strict'
import {createServer} from 'vite'

// The terrain sampler needs no browser, texture downloads or WebGL context.
const server=await createServer({
 configFile:false,server:{middlewareMode:true,hmr:false,watch:null},
 optimizeDeps:{noDiscovery:true},
 plugins:[{name:'terrain-test',load(id){
  if(id.endsWith('/src/scene/engine.ts'))return `
   import {MathUtils} from 'three'
   export const {clamp,lerp}=MathUtils,ramp=x=>clamp(x,0,1)
   export const normalSurfaces={},world={},loader={},prepare=()=>{}
   export const glow=()=>{},sheet=()=>{},texture=()=>{},wetness={},darkness={}
  `
 }}]
})
try{
 const load=name=>server.ssrLoadModule('/src/scene/'+name+'.ts')
 const {xiangan,land,campusLimit,roadGrade}=await load('xiangan')
 const {createLandform,polygonDistance}=await load('landform')
 const {gradeAt,elevation}=await load('terrain')
 const {level,cameraFloor,plan,terrainFloor,obstacle,gateSolids,bounds,restoreBikeHeading}=await load('site')
 // A load can arrive before or after props finish streaming. Only props that
 // implement their own recovery may defer collision until the next frame.
 for(const [x,z] of [[13.28,-33.2],[-12.75,-35]]){
  const drop=bounds(x-.48,x+.48,z-.48,z+.48,.45,'prop',{recoverOnLoad:true})
  assert.equal(restoreBikeHeading(x,z,1.75),1.75)
  for(const radius of [.39,.43]){
   assert.equal(obstacle(x,z,radius),'prop')
   assert.equal(obstacle(x,z,radius,0,'restore'),'')
   const wall=bounds(x-.1,x+.1,z-.1,z+.1)
   assert.equal(obstacle(x,z,radius,0,'restore'),'建筑')
   wall()
   assert.equal(obstacle(x,z,radius),'prop')
  }
  drop()
  assert.equal(obstacle(x,z,.43),'')
 }
 const {campusParcels}=await load('campus')
 // Do not accidentally reintroduce the original narrow playable rectangle.
 for(const {x,z} of [plan.spawn,plan.desk,plan.bike,plan.ring])
  assert.equal(campusLimit(x,z,.43),'')
 for(const [x,z] of [[NaN,0],[Infinity,20],[1400,-400],[0,-2410]])
  assert.equal(campusLimit(x,z),'校区边界')
 for(const [x,z] of [[10.84,-37],[9.35,-100],[-9.35,-180],[10.82,-71.6]])
  assert.ok(Math.abs(level(x,z)-gradeAt(z)-.14)<1e-6)
 for(let z=0;z>=-430;z-=.25)assert.equal(roadGrade(0,z),gradeAt(z))
 for(const [id,p] of Object.entries(campusParcels)){
  if(['OVAL','STAND'].includes(id))continue // future sunken playing surface
  assert.ok(Math.abs(level(...p.pad)-elevation(...p.pad)-.14)<1e-6,id)
 }
 for(const p of xiangan.pads){
  const [l,r,a,b]=p.bounds
  // A rotated pad leaves the corners of its bounding box on the slope.
  const corners=p.outline??[[l,a],[r,a],[r,b],[l,b]]
  const points=corners.flatMap(([x,z],i)=>{
   const [u,v]=corners[(i+1)%corners.length]
   return [[x,z],[(x+u)/2,(z+v)/2]]
  })
  const centre=[(l+r)/2,(a+b)/2]
  if(polygonDistance(...centre,corners)<=0)points.push(centre)
  for(const [x,z] of points)assert.ok(Math.abs(land.height(x,z)-p.height)<1e-6,p.id+' '+x+','+z)
  for(const [x,z] of corners)assert.ok(Math.abs(level(x,z)-p.height)<.001,p.id)
  if(p.outline){
   const original=createLandform({...xiangan,pads:xiangan.pads.filter(q=>q!==p)})
   for(const x of [l,r])for(const z of [a,b]){
    if(polygonDistance(x,z,corners)>p.transition)assert.equal(land.height(x,z),original.height(x,z),p.id)
   }
  }
 }
 for(let z=-320;z<=25;z++)for(let x=-31;x<=31;x++)
  assert.ok(terrainFloor(x,z)<=level(x,z))
 for(const z of [-81,-152,-235])
  assert.ok(Math.abs(level(-.001,z)-level(.001,z))<.0001,'junction centre')
 let length=0,maxSlope=0,bridges=0
 for(const {points,name,bridge} of xiangan.roads){
  let crosses=false
  for(let i=1;i<points.length;i++){
   const [x,z]=points[i-1],[u,v]=points[i]
   const d=Math.hypot(u-x,v-z),n=Math.ceil(d*4)
   length+=d
   let prev=level(x,z)
   for(let j=1;j<=n;j++){
    const X=x+(u-x)*j/n,Z=z+(v-z)*j/n
    const h=level(X,Z),slope=Math.abs(h-prev)*n/d
    assert.equal(obstacle(X,Z,.43),'',name+' '+X+','+Z)
    assert.ok(slope<.085,name+' '+X+','+Z+' grade '+slope)
    maxSlope=Math.max(maxSlope,slope)
    prev=h
    if(bridge)for(const water of land.waters)if(water.distance(X,Z,0)<0){
     assert.ok(h>=water.level+.8,name+' is submerged')
     crosses=true
    }
   }
  }
  assert.equal(crosses,Boolean(bridge))
  if(crosses)bridges++
 }
 assert.equal(bridges,5)
 for(const bridge of land.bridges){
  const [x,h,z]=bridge.point(bridge.length/2,0)
  const water=land.waters.find(w=>w.distance(x,z,0)<0)
  assert.ok(water)
  assert.ok(Math.abs(level(x,z)-h)<.005)
  assert.ok(terrainFloor(x,z)<water.level-.3)
  const [u,,v]=bridge.point(bridge.length/2,bridge.half)
  assert.equal(obstacle(u,v,.43),'桥栏')
  assert.equal(obstacle(u,v,.39,0,'restore'),'桥栏')
  for(const s of [-1,1]){
   const [post,deck,at]=bridge.point(bridge.length/2,s*bridge.half)
   assert.ok(cameraFloor(post,at)>=deck+1,'camera inside '+bridge.name+' railing')
   const [cx,,cz]=bridge.point(bridge.length/2,s*(bridge.half+2))
   if(water.distance(cx,cz,0)<=0)assert.ok(cameraFloor(cx,cz)>=water.level)
  }
 }
 gateSolids()
 // A laterally parked bicycle can have a clear centre and a wheel in a gate post.
 assert.equal(obstacle(9.90,0,.39),'')
 assert.ok(obstacle(9.35,0,.39))
 assert.equal(restoreBikeHeading(9.766,0,Math.PI/72),0)
 for(const heading of [Math.PI/2,-Math.PI/2]){
  const angle=restoreBikeHeading(9.90,0,heading)
  assert.ok(Number.isFinite(angle)&&Math.abs(angle-heading)<=Math.PI/2)
  for(const q of [-.55,.55])assert.equal(obstacle(9.90+q*Math.sin(angle),-q*Math.cos(angle),.39),'')
  assert.equal(restoreBikeHeading(9.90,0,angle),angle)
 }
 assert.equal(restoreBikeHeading(6.83,0,0),undefined)
 assert.equal(restoreBikeHeading(1400,-400,0),undefined)
 assert.equal(restoreBikeHeading(9.90,0,NaN),undefined)
 // No direction can fit both wheels inside a 90 cm square.
 const box=[bounds(-1,-.45,-41,-39),bounds(.45,1,-41,-39),
  bounds(-1,1,-41,-40.45),bounds(-1,1,-39.55,-39)]
 assert.equal(obstacle(0,-40,.39),'')
 assert.equal(restoreBikeHeading(0,-40,0),undefined)
 box.forEach(remove=>remove())
 assert.equal(obstacle(1400,-400,.39,0,'restore'),'校区边界')
 assert.equal(obstacle(6.83,0,.43,0,'restore'),'拱门墙体')
 assert.equal(obstacle(0,plan.ring.z,.39,0,'restore'),'环岛')
 assert.equal(obstacle(5.55,plan.ring.z,.05),'环岛')
 assert.ok(cameraFloor(0,plan.ring.z)>=gradeAt(plan.ring.z)+.28)
 assert.equal(obstacle(5,plan.ring.z+5,.43),'')
 assert.equal(obstacle(0,plan.ring.z,.2,1,false),'')
 assert.ok(length>15000)
 for(const w of land.waters){
  const xs=w.points.map(p=>p[0]),zs=w.points.map(p=>p[1])
  let bed=false
  for(let x=Math.min(...xs);!bed&&x<Math.max(...xs);x+=2)
   for(let z=Math.min(...zs);z<Math.max(...zs);z+=2){
    if(w.distance(x,z,0)>-1.5||land.roadDistance(x,z)<5)continue
    assert.equal(obstacle(x,z,.4),w.name)
    assert.equal(obstacle(x,z,.4,0,'restore'),w.name)
    assert.ok(land.height(x,z)<w.level-.3,w.name)
    bed=true
    break
   }
  assert.ok(bed,'no submerged bed in '+w.name)
 }
 assert.equal(land.waters.length,11)
 // GLO-30 heights are stored relative to the East Gate datum.
 const peak=(x0,x1,z0,z1)=>{
  let max=-Infinity
  for(let x=x0;x<x1;x+=30)for(let z=z0;z<z1;z+=30)
   max=Math.max(max,land.height(x,z)+15.52)
  return max
 }
 const north=peak(780,1200,-1620,-1260),west=peak(450,750,-2070,-1770)
 assert.ok(north>=85&&west>=60)
 const boundary=[[0,0],[0,50],[50,50],[50,0]]
 assert.equal(polygonDistance(10,20,boundary),-10)
 for(const id of ['siming','malaysia']){
  const other=createLandform({id,boundary,relief:()=>4,roadGrade:()=>2,roads:[],waters:[],
   pads:[{id:'test',bounds:[5,15,5,15],height:1,transition:4}]})
  assert.equal(other.height(15,10),1)
  assert.equal(other.height(17,10),2.5)
  assert.equal(other.height(19,10),4)
  assert.equal(other.blocked(0,25,.5),'校区边界')
 }
 console.log({length,maxSlope,bridges,north,west})
}finally{await server.close()}
