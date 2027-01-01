import {northwestBlocked} from './northwestSite'
import { sportsBlockedOnLoad, sportsFloor } from './sportsSite'
import {inResidenceWall} from './nanguangSite'
import {shuttleBlocked} from './shuttle'
import {furongBlocked} from './furongSite'
import {oceanBlocked} from './oceanSite'
import {inNortheastWall} from './northeastSite'
import {baminBlocked,inBaminExtension} from './baminSite'
import {medBlocked} from './medSite'
import {inSiyuanAnnex,northCoreBlocked} from './northCoreSite'
import {stageBlocked,stageGround} from './lakeStageSite'
// Metropolitan survey. Origin projects to the middle arch. One world unit = one metre.
import {gradeAt} from './terrain'
import {land,campusLimit} from './xiangan'
import {mix,smooth} from './landform'
import {clamp,lerp,ramp} from './engine'

export const plan={
 entrance:{x:10.84,z:0},spawn:{x:10.84,z:26.35},
 desk:{x:11.35,z:-37},bike:{x:10.82,z:-71.6},ring:{x:0,z:-332,radius:5.65},
 roadHalfWidth:6.18,sidewalk:13.8,building:{x:-35,z:-30}
}
// Top heights matter to the trailing camera. A kerbstone and a wall of a building should not block it equally.
// Opt in only if the owner can resolve a saved overlap before the next draw.
type Recovery={recoverOnLoad?:boolean}
export type Wall=Recovery & {l:number;r:number;a:number;b:number;height:number;tag:string}
export const walls:Wall[]=[]
const cells=new Map<number,Wall[]>(),cell=8
export function bounds(l:number,r:number,a:number,b:number,height=6,tag='建筑',
 {recoverOnLoad=false}:Recovery={}){
 const q={l,r,a,b,height,tag,recoverOnLoad};walls.push(q)
 const keys:number[]=[]
 for(let i=Math.floor(l/cell);i<=Math.floor(r/cell);i++){
  for(let j=Math.floor(a/cell);j<=Math.floor(b/cell);j++){
   const k=1000*i+j
   let c=cells.get(k);if(!c){c=[];cells.set(k,c)}
   c.push(q)
   keys.push(k)
  }
 }
 return ()=>{
  const index=walls.indexOf(q)
  if(index<0)return
  walls.splice(index,1)
  for(const k of keys){
   const bucket=cells.get(k)!
   bucket.splice(bucket.indexOf(q),1)
   if(!bucket.length)cells.delete(k)
  }
 }
}
export function solid(x:number,z:number,w:number,d:number,height=6,tag='设施'){bounds(x-w*.5,x+w*.5,z-d*.5,z+d*.5,height,tag)}
let ringBuilt=false
export function obstacle(x:number,z:number,r:number,y=0,checkLimit:boolean|'restore'=true){
 if(checkLimit!=='restore'&&stageBlocked(x,z,r,y))return '俊海浩韵学生广场'
 if(northwestBlocked(x,z,r,y,checkLimit==='restore'))return '西北宿舍区'
 if(checkLimit!=='restore'&&shuttleBlocked(x,z,r,y))return '校园接驳车'
 if(furongBlocked(x,z,r,y,checkLimit==='restore'))return '芙蓉生活区'
 if(oceanBlocked(x,z,r,y,checkLimit==='restore'))return '东园溪学院区'
 if(medBlocked(x,z,r,y,checkLimit==='restore'))return '医药学部'
 if(northCoreBlocked(x,z,r,y,checkLimit==='restore'))return '北区场馆'
 if(checkLimit==='restore'&&(sportsBlockedOnLoad(x,z,r)||inResidenceWall(x,z,r)||inNortheastWall(x,z,r)))return sportsBlockedOnLoad(x,z,r)?'一期运动场':inResidenceWall(x,z,r)?'南光生活区':'东北宿舍区'
 if(baminBlocked(x,z,r,y,checkLimit==='restore'))return '八闽园'
 const ring=plan.ring
 if(ringBuilt&&y<=.28&&(x-ring.x)**2+(z-ring.z)**2<(ring.radius+r)**2)return '环岛'
 if(checkLimit){
  const limit=campusLimit(x,z,r)
  if(limit)return limit
 }
 for(let i=Math.floor((x-r)/cell);i<=Math.floor((x+r)/cell);i++)for(let j=Math.floor((z-r)/cell);j<=Math.floor((z+r)/cell);j++){
  const c=cells.get(i*1000+j)
  if(!c)continue
  for(let k=0;k<c.length;k++){
   const q=c[k]
   if(q.height<y||(checkLimit==='restore'&&q.recoverOnLoad))continue
   let u=x-clamp(x,q.l,q.r),v=z-clamp(z,q.a,q.b)
   if(u*u+v*v<r*r)return q.tag
  }
 }
 return ''
}
export function clearLine(x:number,z:number,X:number,Z:number,r:number,y=0){
 let n=Math.ceil(Math.hypot(x-X,z-Z)/.22)
 for(let i=1;i<=n;i++)if(obstacle(lerp(x,X,i/n),lerp(z,Z,i/n),r,y,false))return false
 return true
}
export const roadJunctions=[-12,-81,-152,-235,-332]
// Signed distance along the walking path from an opening. Eastern transverse lane,
// the two southern service drives and the roundabout do not share the same width.
export function junction(side:number,z:number){
 return Math.min(Math.abs(z+12)-3.85,side<0?Math.min(Math.abs(z+81)-3.7,Math.abs(z+152)-4.6):Math.abs(z+235)-5,Math.abs(z+332)-12.2,31-z)
}
export function roadEdge(s:number,z:number){
 let base=plan.roadHalfWidth
 if(z>=-4&&z<30)base+=1.48*ramp((z+4)/10)+1.17*ramp((z-16)/12)**2
 const j=junction(s,z)
 return base+(j>0?Math.max(0,2.2-j)**2*.42:0)
}
export function section(s:number,z:number){
 const j=junction(s,z)
 const top=ramp(j/2.4)
 return {edge:roadEdge(s,z),top}
}
function crossfall(x:number,z:number){
 const ax=Math.abs(x),e=roadEdge(x,z),j=junction(x,z)
 let flat=ramp(j/2.4)
 // The two strips share the centre vertex, including at one-sided junctions.
 const crown=.047*(1-ramp(ax/e))*ramp(Math.min(junction(-1,z),junction(1,z))/3.1)
 if(ax<=e)return crown
 if(j<=0)return 0
 // Broken curb face in front of the gate and at crossings.
 const access=Math.max(ramp(1-Math.abs(z-16)/3),ramp(1-Math.abs(z+53)/3))
 const gutter=ramp((ax-e)/.085)*(.14-.123*access)
 return flat*(gutter+.123*access*ramp((ax-e)/1.75))
}
export function gateSolids(){
 for(const s of [-1,1]){
  solid(6.83*s,0,4.59,2.21,13,'拱门墙体')
  solid(13.77*s,0,2.5,2.2,10,'侧门墙体')
  for(const x of [6.01,8.26,13.98]){
   solid(x*s,0,2.23,5.07,2.33,'柱脚')
   solid(x*s,0,1.48,4.32,x>12?10:13,'门柱')
  }
  solid(s*24.18,0,10.62,8.69,5,'门卫室')
 }
 ringBuilt=true
}
export function entrySolids(){
 bounds(0.90,3.77,1.30,6.28,3.13,'岗亭')
 bounds(-1.30,0.02,0.64,14.78,0.60,'花箱')
 bounds(12.54,13.24,-42.49,-35.29,0.90,'报到台')
 solid(12.41,-30.63,0.84,0.62,1.94,'指引牌')
 for(const s of [-1,1]){
  solid(s*4.36,6.73,0.36,0.38,1.15,'道闸')
  for(const [i,x] of [9.608,12.087,15.534,17.043,18.523].entries()){
   solid(s*x,i<2?-0.13:0.26,0.34,1.52,1.25,'闸机')
  }
  for(let j=0;j<8;j++){
   solid(s*(6.92+0.64*Math.min(1,j*0.23)),4.5+j*1.6,0.36,0.36,0.59,'石柱')
  }
 }
}
// Keep the hand-built kerbs and tactile paving at full detail. Fade their
// cross-section into the survey at the two verges and the roundabout.
function streetHeight(x:number,z:number){
 // Blend out before the first foundation on each side of the street.
 const limit=x<0?31:32-8*smooth((-z-190)/24)
 const t=smooth(Math.max((Math.abs(x)-13.8)/(limit-13.8),(-316-z)/4))
 const y=(gradeAt(z)+crossfall(x,z))*smooth((28-z)/3)
 return t?mix(y,land.height(x,z)*smooth((28-z)/23),t):y
}
const streetInset=(x:number,z:number)=>Math.min(32-Math.abs(x),320+z,29-z)
const cityInset=(x:number,z:number)=>Math.min(150-Math.abs(x),z-29,69-z)
export function terrainFloor(x:number,z:number){
 const inset=streetInset(x,z)
 if(inset>=0)return streetHeight(x,z)-.255*smooth(inset/2)
 const city=cityInset(x,z)
 if(city>=0)return -.025*smooth(city)
 const y=stageGround(x,z,land.height(x,z,true))
 return city<=-24?y:y*smooth((-city-1)/23)
}
let sample=terrainFloor,paving=streetHeight
export function setPavingSampler(fn:typeof paving){paving=fn}
export function setTerrainSampler(fn:typeof sample){sample=fn}
// District steps and decks are present only while their model is loaded.
// Keep them out of the raw paving sampler used to build the street mesh.
type WalkSurface=(x:number,z:number)=>number|undefined
const surfaces=new Set<WalkSurface>()
export function addWalkSurface(fn:WalkSurface){
 surfaces.add(fn)
 return ()=>{surfaces.delete(fn)}
}
export function level(x:number,z:number){
 let y=groundLevel(x,z)
 for(const fn of surfaces){
  const top=fn(x,z)
  if(top!==undefined)y=Math.max(y,top)
 }
 return y
}
function groundLevel(x:number,z:number){
 const sports=sportsFloor(x,z)
 if(sports!==undefined)return sports
 if(streetInset(x,z)>=0)return paving(x,z)
 if(cityInset(x,z)>=0)return 0
 const ground=sample(x,z)
 return Math.max(ground,land.deckHeight(x,z)??ground)
}
// Older saves recorded a turn even if a wheel swung into a post. Keep the
// centre fixed and try the smallest changes first. The two ends are symmetric.
export function restoreBikeHeading(x:number,z:number,heading:number){
 if(!Number.isFinite(heading)||obstacle(x,z,.39,0,'restore'))return
 function clear(angle:number){
  const dx=.55*Math.sin(angle),dz=.55*Math.cos(angle)
  return !obstacle(x+dx,z-dz,.39,0,'restore')&&!obstacle(x-dx,z+dz,.39,0,'restore')
 }
 if(clear(heading))return heading
 for(let i=1;i<=18;i++){
  const turn=i*Math.PI/36
  if(clear(heading+turn))return heading+turn
  if(clear(heading-turn))return heading-turn
 }
 // A narrow gap beside a straight wall may only fit a parallel bicycle.
 for(const axis of [0,Math.PI/2]){
  const parallel=axis+Math.round((heading-axis)/Math.PI)*Math.PI
  if(Number.isFinite(parallel)&&clear(parallel))return parallel
 }
}
// The new Siyuan annex and Bamin wings cover previously walkable ground.
// Consult the static footprints before rejecting old saves, even when
// neither district has streamed in yet.
function inExtension(x:number,z:number,r:number){
 return inSiyuanAnnex(x,z,r)||inBaminExtension(x,z,r)
}
export function restoreExpandedBuildings(p:{
 x:number,z:number,bx:number,bz:number,ba:number,ride:boolean,lx:number,lz:number,
 helper:number,people:number[][],path:number[][]
},carrying=false){
 function nearby(x:number,z:number,r:number,clearance=r+.18){
  if(!inExtension(x,z,r))return
  for(let d=.5;d<=24;d+=.5)for(let i=0;i<16;i++){
   const u=x+d*Math.cos(i*Math.PI/8),v=z+d*Math.sin(i*Math.PI/8)
   if(!obstacle(u,v,clearance,0,'restore'))return {x:u,z:v}
  }
 }
 // Try rotating in place first. A wheel can still clip a curved wall
 // even when the centre is clear, so allow for the full wheelbase.
 const reach=.55+.39
 const bike=inExtension(p.bx,p.bz,reach)&&restoreBikeHeading(p.bx,p.bz,p.ba)===undefined
  ?nearby(p.bx,p.bz,reach,reach):undefined
 if(bike){p.bx=bike.x;p.bz=bike.z}
 const person=p.ride?bike:nearby(p.x,p.z,.43)
 if(person){p.x=person.x;p.z=person.z}
 let moved=!!person
 if(p.helper>=0){
  const [x,z]=p.people[p.helper]
  if(person||inExtension(x,z,.25)||p.path.some(([u,v])=>inExtension(u,v,.25))){
   p.people[p.helper]=[p.x,p.z]
   p.path=[]
   moved=true
  }
 }
 // Keep an attached case with its carrier. The nearest free point
 // for a dropped case may be on the other side of the same wall.
 if(carrying&&(moved||inExtension(p.lx,p.lz,.245))){
  const [x,z]=p.helper<0?[p.x,p.z]:p.people[p.helper]
  p.lx=x
  p.lz=z
 }else{
  const luggage=nearby(p.lx,p.lz,.245)
  if(luggage){p.lx=luggage.x;p.lz=luggage.z}
 }
}

// A boom looking down from the bridge can cross open water outside its rail.
export function cameraFloor(x:number,z:number){
 let floor=level(x,z)
 const ring=plan.ring
 if(ringBuilt&&(x-ring.x)**2+(z-ring.z)**2<=ring.radius**2)
  floor=Math.max(floor,gradeAt(ring.z)+.28)
 // Camera rays step by 11.5 cm. Include the post half-width and a half
 // step on either side so a ray cannot slip between successive probes.
 for(const b of land.bridges){
  const t=b.along(x,z),r=b.across(x,z)
  if(t<-.18||t>b.length+.18||Math.abs(Math.abs(r)-b.half)>.18)continue
  const [,rail]=b.point(clamp(t,0,b.length),Math.sign(r)*b.half)
  floor=Math.max(floor,rail+1.05)
 }
 for(const w of land.waters)if(w.level>floor&&w.distance(x,z,0)<=0)floor=w.level
 return floor
}
