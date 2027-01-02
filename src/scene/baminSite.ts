import plan from './bamin.json'
import { rangePlan as range, stationApron, greenhousePaths, tunnelFootprint } from './baminPads'
import { polygonDistance } from './landform'

// The angled wings leave two walkable recesses. Include the brick piers
// and plinth, but keep the clear ground beneath the eaves accessible.
function inCourt(x:number,z:number,r:number){
 return x>1046-r&&x<1069+r&&z> -694-r&&z< -658+r&&
  polygonDistance(x,z,plan.court as [number,number][])<r+.25
}

function inStation(x:number,z:number,r:number){
 return x>808-r&&x<843+r&&z> -890-r&&z< -862+r&&
  polygonDistance(x,z,plan.station as [number,number][])<r+.25
}

const greenhouses=plan.greenhouses as [number,number][][]
function inGreenhouse(x:number,z:number,r:number,y=0){
 if(x>=910-r&&x<=921+r&&z>=-924-r&&z<=-893+r)
  return y<=4.7&&polygonDistance(x,z,tunnelFootprint)<r+.05
 if(x<862-r||x>916+r||z< -883-r||z> -859+r)return false
 return greenhouses.some((points,i)=>y<=(i===0?6.5:3.65)&&polygonDistance(x,z,points)<r+.05)
}

// Old saves can stand on the former lawn or in a new wing, but not
// inside the original rectangular hall.
export function inBaminExtension(x:number,z:number,r:number){
 return inGreenhouse(x,z,r)||inStation(x,z,r)||((x<1054||x>1060||z< -686.7||z> -665.3)&&inCourt(x,z,r))
}

let active=0
export function reserveBaminOutlines(){
 active++
 return ()=>{active--}
}

export function baminBlocked(x:number,z:number,r:number,y:number,restore:boolean){
 if(restore)return inBaminWall(x,z,r)
 return active>0&&(inGreenhouse(x,z,r,y)||(y<=5.7&&inCourt(x,z,r))||(y<=6.7&&inStation(x,z,r)))
}

export const baminWalls=plan.walls as [number,number,number,number,number][]
export function inBaminWall(x:number,z:number,r:number){
 if(x<570-r||x>1100+r||z> -645+r||z< -1206-r)return false
 return inCourt(x,z,r)||inStation(x,z,r)||inGreenhouse(x,z,r)||baminWalls.some(([l,h,a,b])=>{
  const dx=Math.max(l-x,0,x-h),dz=Math.max(a-z,0,z-b)
  return dx*dx+dz*dz<r*r
 })
}

// Invert the radial placement in driving_range, then test in the
// selected bay's local frame. The floor edges are straight chords.
export function rangeSurface(x:number,z:number,base:number){
 if(x<571||x>631||z< -1174||z> -1083)return
 const dx=range.x-x,dz=range.z-z
 const angle=Math.atan2(dz,dx)-range.start
 const i=Math.floor(angle/range.step)
 if(i<0||i>=range.count)return
 const delta=(i+.5)*range.step-angle,r=Math.hypot(dx,dz)
 const u=r*Math.sin(delta),v=range.radius-r*Math.cos(delta)
 if(v>range.front||v< -(i<range.deepCount?range.deepBack:range.back))return
 const mat=Math.abs(u-range.matX)<=range.matWidth/2&&Math.abs(v-range.matY)<=range.matDepth/2
 return base+(mat?range.matTop:range.deckTop)
}

export const baminPaths=[
  ...greenhousePaths,
  [[915.5,786],[916,780],[922,779],[938,775],[945,774],[935,767],[923,758],[917,757]],
  [[1048,680],[1029,675],[1021,675],[1010,680],[983,681],[964,693],[952,695],[941,697]],
  [[714,936],[695,905],[647,897],[603,932],[548,940]]
 ]

export function drawBaminPaths(c:CanvasRenderingContext2D){
 c.save()
 c.fillStyle='#0000eb'
 for(const [x,w,l,d] of [[711,891,87,121],[808,936,63,78],[1046,658,23,36],[907,777,9,18],
    [690,905,26,9],[712,1012,127,22],[793,944,17,36]]){
  c.fillRect(x,-w-d,l,d)
 }
 c.beginPath()
 for(const [x,z] of stationApron)c.lineTo(x,z)
 c.fill()
 // Narrow apron around the deck, including the deeper east end.
 c.beginPath()
 const edge=(i:number,r:number)=>{
  const a=range.start+i*range.step
  c.lineTo(range.x-r*Math.cos(a),range.z-r*Math.sin(a))
 }
 for(let i=0;i<=range.count;i++)edge(i,range.radius-range.front-1)
 for(let i=range.count;i>=range.deepCount;i--)edge(i,range.radius+range.back+1)
 for(let i=range.deepCount;i>=0;i--)edge(i,range.radius+range.deepBack+1)
 c.fill()
 c.strokeStyle=c.fillStyle
 for(const path of baminPaths){
  c.lineWidth=path===greenhousePaths[1]?2.24:greenhousePaths.includes(path)?1.08:3.1
  c.lineCap=greenhousePaths.includes(path)?'square':'butt'
  c.beginPath()
  for(const [x,w] of path)c.lineTo(x,-w)
  c.stroke()
 }
 c.restore()
}
