import plan from './northCore.json'
import {polygonDistance,type Pad,type Point} from './landform'

export function northPads(grade:(x:number,z:number)=>number):Pad[]{
 return [
  {id:'AQ',bounds:[348,489,-992,-891],height:grade(408,-942),transition:20},
  {id:'SWIM',bounds:[327,484,-829,-747],height:grade(397,-786),transition:6},
  {id:'AIR',bounds:[58,125,-938,-832],height:grade(92,-885),transition:8},
  // Stop before the northern dorm ramps and keep the road grade at the bend.
  {id:'CAN',bounds:[372,465,-1137,-1049],height:grade(425,-1080),transition:16,roadBlend:4},
  {id:'EXP',bounds:[290,346,-1215,-1189],height:grade(320,-1203),transition:12},
  {id:'LA1',bounds:[89,155,-1270,-1186],height:grade(126,-1224),transition:10},
  {id:'LA2',bounds:[174,237,-1216,-1171],height:grade(205,-1196),transition:12},
  {id:'CLUB',bounds:[-97,-41,-1079,-1023.7],height:grade(-66,-1056),transition:8},
 ]
}

export type Zone={id:string;x:number;y:number;w:number;d:number;c:number;s:number;h:number}
export function zone(record:(string|number)[]):Zone{
 const [x,y,w,d,a,h]=record.slice(1) as number[]
 return {id:record[0] as string,x,y,w:w/2,d:d/2,c:Math.cos(a),s:Math.sin(a),h}
}
export function intersects(q:Zone,x:number,z:number,r:number){
 const u=x-q.x,v=-z-q.y
 const du=Math.max(0,Math.abs(u*q.c+v*q.s)-q.w)
 const dv=Math.max(0,Math.abs(v*q.c-u*q.s)-q.d)
 return du*du+dv*dv<=r*r
}

// Keep the recess behind the piers open, including when loading an old save.
const annex=plan.annex.outline.map<Point>(([x,west])=>[x,-west])
const piers=plan.annex.piers.map(zone)
export function inSiyuanAnnex(x:number,z:number,r:number){
 if(x<370-r||x>462+r||z< -1138-r||z> -1096+r)return false
 return polygonDistance(x,z,annex)<=r+.25||piers.some(q=>intersects(q,x,z,r))
}
export const siyuanCourt:Point[]=[
 [371,-1070],[367,-1081],[366,-1095],[369,-1110],[373,-1119],
 [385,-1131],[405,-1132],[419,-1140],[433,-1140],[452,-1139],
 [462,-1131],[465,-1124],[465,-1107],[475,-1096],[475,-1085],
 [456,-1080],[418,-1080],[396,-1070]
]
const buckets=new Map<number,Zone[]>()
const cell=(x:number)=>Math.floor(x/12)
for(const q of plan.walls.map(zone)){
 const span=Math.abs(q.c)*q.w+Math.abs(q.s)*q.d
 for(let i=cell(q.x-span);i<=cell(q.x+span);i++){
  if(!buckets.has(i))buckets.set(i,[])
  buckets.get(i)!.push(q)
 }
}
let active=0
export function reserveNorthCore(){
 active++
 return ()=>{active--}
}
export function northCoreBlocked(x:number,z:number,r:number,above=0,restore=false){
 if((!active&&!restore)||x>490+r||x< -98-r||z> -746+r||z< -1272-r)return false
 if(above<=3.97&&inSiyuanAnnex(x,z,r))return true
 for(let i=cell(x-r);i<=cell(x+r);i++){
  if(buckets.get(i)?.some(q=>q.h>=above&&intersects(q,x,z,r)))return true
 }
 return false
}

export function drawNorthPaths(c:CanvasRenderingContext2D){
 const path=(pts:number[][],width:number)=>{
  c.beginPath()
  for(const [x,z] of pts)c.lineTo(x,z)
  c.strokeStyle='#0000ef'
  c.lineWidth=width
  c.stroke()
 }
 for(const [,x,y,w,,angle] of plan.entries){
  const a=+angle
  path([[+x,+y*-1],[+x+Math.sin(a)*20,-y+Math.cos(a)*20]],+w+2)
 }
 for(const pts of [
  [[302,-942],[342,-942],[355,-942]],
  [[309,-785],[330,-785],[339,-785]],
  [[330,-709],[322,-725],[320,-787]],
  [[357,-735],[357,-842],[331,-868],[330,-1020],[373,-1034]],
  [[489,-723],[489,-994],[470,-1015],[444,-1034]],
  [[43,-886],[63,-886],[72,-886]],
  [[94,-834],[94,-806],[55,-806],[44,-818]],
  [[203,-1071],[203,-1181]],
  [[373,-1201],[352,-1201],[344,-1181],[283,-1176],[232,-1155],[120,-1165],[78,-1200],[76,-1261]],
  [[366,-1170],[349,-1149],[299,-1150],[294,-1185],[331,-1187],[353,-1187]],
  [[399,-1080],[374,-1080],[365,-1066],[344,-1061]],
  [[-91,-1050],[-99,-1050],[-107,-1062],[-108,-1142]],
 ])path(pts,5)
 // Reuse the northwest paving mask so the plaza and arcade floor follow
 // the terrain triangles all the way to the existing restaurant steps.
 c.save()
 c.beginPath()
 for(const [x,z] of siyuanCourt)c.lineTo(x,z)
 c.closePath()
 c.fillStyle='#0000e9'
 c.fill()
 c.globalCompositeOperation='destination-out'
 c.globalAlpha=.5
 c.fill()
 c.restore()
}
