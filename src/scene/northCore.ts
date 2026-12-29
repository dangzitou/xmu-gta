import {facadeTrim} from './facadeTrim'
import * as T from 'three'
import {addWalkSurface,obstacle,restoreBikeHeading} from './site'
import {buildingPads} from './xiangan'
import {zone,intersects,inSiyuanAnnex,northCoreBlocked,reserveNorthCore} from './northCoreSite'
import type {District} from './stream'
import plan from './northCore.json'

const pads=new Map(buildingPads.map(p=>[p.id,p.height]))
const decks=plan.steps.map(v=>{
 const q=zone(v)
 q.h+=pads.get(q.id)!
 return q
})
export const northCoreDistrict:District={
 id:'xa-north-core',url:'/XA_NorthCore.glb',
 bounds:[...buildingPads.filter(p=>['AQ','SWIM','AIR','CAN','EXP','LA1','LA2','CLUB'].includes(p.id))
  .map(({bounds:[l,r,a,b]}):[number,number,number,number]=>[l,r,a,b])],
 loadRadius:123,unloadRadius:167,reserve:reserveNorthCore,
 canRetry:(x,z)=>!northCoreBlocked(x,z,.94,0,true),
 collisions(){
  const release=reserveNorthCore()
  const detach=addWalkSurface((x,z)=>{
   if(x>490||x< -98||z> -746||z< -1272)return
   let top:number|undefined
   for(const q of decks)if(intersects(q,x,z,0))top=Math.max(top??-Infinity,q.h)
   return top
  })
  return ()=>{release();detach()}
 }
}

// The two old pavilions left a walkable lawn where the new service wing
// stands. Test the static plan even before the district finishes loading.
export function restoreSiyuan(p:{
 x:number,z:number,bx:number,bz:number,ba:number,ride:boolean,lx:number,lz:number,
 helper:number,people:number[][],path:number[][]
}){
 function nearby(x:number,z:number,r:number,clearance=r+.18){
  if(!inSiyuanAnnex(x,z,r))return
  for(let d=.5;d<=24;d+=.5)for(let i=0;i<16;i++){
   const u=x+d*Math.cos(i*Math.PI/8),v=z+d*Math.sin(i*Math.PI/8)
   if(!obstacle(u,v,clearance,0,'restore'))return {x:u,z:v}
  }
 }
 // Try rotating in place first. A wheel can still clip a curved wall
 // even when the centre is clear, so allow for the full wheelbase.
 const reach=.55+.39
 const bike=inSiyuanAnnex(p.bx,p.bz,reach)&&restoreBikeHeading(p.bx,p.bz,p.ba)===undefined
  ?nearby(p.bx,p.bz,reach,reach):undefined
 if(bike){p.bx=bike.x;p.bz=bike.z}
 const person=p.ride?bike:nearby(p.x,p.z,.43)
 if(person){p.x=person.x;p.z=person.z}
 const luggage=nearby(p.lx,p.lz,.245)
 if(luggage){p.lx=luggage.x;p.lz=luggage.z}
 if(p.helper>=0){
  const [x,z]=p.people[p.helper]
  if(person||inSiyuanAnnex(x,z,.25)||p.path.some(([u,v])=>inSiyuanAnnex(u,v,.25))){
   p.people[p.helper]=[p.x,p.z]
   p.path=[]
  }
 }
}

export function prepareNorthCore(scene:T.Group){
 for(const child of scene.children){
  const id=child.name.split('_')[0]
  const h=pads.get(id)
  if(h===undefined)throw Error('Unexpected north campus building '+child.name)
  child.position.y+=h
 }
 scene.updateMatrixWorld(true)
 const batches=new Map<T.BufferGeometry,Map<T.Material,T.Mesh[]>>()
 scene.traverse(node=>{
  if(!(node instanceof T.Mesh)||Array.isArray(node.material))return
  let group=batches.get(node.geometry)
  if(!group)batches.set(node.geometry,group=new Map())
  let parts=group.get(node.material)
  if(!parts)group.set(node.material,parts=[])
  parts.push(node)
 })
 for(const group of batches.values())for(const pieces of group.values()){
  if(pieces.length<2)continue
  const first=pieces[0]
  const batch=new T.InstancedMesh(first.geometry,first.material,pieces.length)
  batch.name='North_Floors_'+first.name
  batch.castShadow=first.castShadow
  batch.receiveShadow=first.receiveShadow
  pieces.forEach((part,i)=>{
   batch.setMatrixAt(i,part.matrixWorld)
   part.removeFromParent()
  })
  batch.computeBoundingSphere()
  scene.add(batch)
 }
 // Multi-material storeys are exported as wrapper nodes. Once all
 // primitives are instanced, omit the empty wrappers from scene traversal.
 for(const node of [...scene.children]){
  if(node.name.includes('_Floor')&&!(node instanceof T.Mesh)&&!node.children.length)
   node.removeFromParent()
 }

 for(const [key,x,y,width,depth,height,steps] of [
  ['AQ',367.5,941.6,92,104,17.6,27],
  ['SWIM',340,788,74,134,13.67,8]
 ] as const){
  const pool=key==='SWIM'
  for(const side of [0,1]){
   facadeTrim(scene,key+' portal '+side,x+side*depth,y,pads.get(key)!,
    side?Math.PI/2:-Math.PI/2,92,box=>{
     const ivory=0xe5dbca,bronze=0xbc8a4b,steel=0x334552,blue=0x366875
     const base=steps*.14
     // The nosing sits on the vertical riser, never above the tread.
     for(let j=0;j<steps;j++){
      const v=-4.32-.38*(steps-j)-.008
      box(0x8d8274,0,v,.14*(j+1)-.044,27.96,.021,.036)
      if(j===0||j===steps-1){
       for(let i=-3;i<=3;i++)box(bronze,i*3.96,v-.011,.14*(j+1)-.099,3.61,.024,.048)
      }
     }
     for(let j=0;j<=7;j++){
      const u=(.5-j/7)*27.73
      for(const k of [0,steps-1])
       box(steel,u,-4.32-.38*(steps-k-.5),.14*(k+1)+.04,.197,.209,.082)
     }
     // Bronze bands and an upper transom articulate the glass lobby.
     for(let i=-5;i<=5;i++){
      const u=i*2.5
      box(steel,u,-.212,base+2.045,.136,.279,4.08)
      if(Math.abs(i)<4){
       for(const s of [-1,1])box(bronze,u+s*.149,-.172,base+1.282,.056,.134,.82)
      }
     }
     for(const h of [base+.19,base+2.651,base+4.04])
      box(steel,0,-.213,h,29.97,.297,.142)
     box(bronze,0,-.234,base+1.088,29.93,.053,.069)
     box(steel,0,-1.821,base+4.341,17.06,.102,.185)
     for(const sign of [-1,1]){
      box(steel,sign*8.27,-1.19,base+.283,.527,.862,.559)
      box(bronze,sign*8.27,-1.19,base+.609,.552,.867,.076)
     }
     // Alternating radial brickwork on the gym and projecting sun fins
     // on the pool. Both stand forward of the continuous ventilation band.
     const count=Math.round(width/5.27)
     for(let j=0;j<count;j++){
      const u=(j+.5)*width/count-width/2
      if(Math.abs(u)<16)continue
      if(pool||j%3===1){
       const bottom=pool?2.96:4.137
       const top=bottom+height-(pool?7.98:9.19)
       for(const s of [-1,1])box(ivory,u+s*1.8,-.276,(top+bottom)/2,.172,.597,top-bottom+.387)
       box(steel,u,-.339,top+.074,3.76,.806,.158)
       box(ivory,u,-.226,bottom-.093,3.749,.578,.196)
       if(pool)for(let i=0;i<3;i++)box(blue,u,-.427,top-.38-i*.294,3.373,.459,.091)
      }else{
       for(let i=0;i<17;i++){
        const a=(i+.5)*Math.PI/17
        box(i===8?ivory:i%2?0x95422c:0xbc6849,u+1.507*Math.cos(a),
         -.182,10.46+1.507*Math.sin(a),.251,.348,i===8?.369:.201,a-Math.PI/2)
       }
       for(let i=1;i<6;i++){
        const a=i*Math.PI/6
        box(steel,u+.614*Math.cos(a),-.241,10.46+.614*Math.sin(a),1.217,.068,.07,a)
       }
       for(const z of [6.73,8.581])box(steel,u,-.192,z,2.488,.11,.095)
       for(const s of [-1,1])box(ivory,u+s*.96,-.215,4.522,.247,.468,.369)
      }
     }
     // Bearing seats and a dark lower chord behind the white roof truss.
     box(steel,0,-.493,height-.659,width+.16,.687,.332)
     for(let i=-10;i<=10;i++){
      box(pool?blue:0x957553,i*width/22,-.434,height-.781,.581,1.113,.554)
      box(ivory,i*width/22,-.921,height-.778,.706,.276,.239)
     }
    })
  }
 }
 facadeTrim(scene,'Siyuan oval',427.3,1080.1,pads.get('CAN')!,0,86,box=>{
  for(let i=0;i<44;i++){
   const a=i*Math.PI/22,b=(i+1)*Math.PI/22
   const x=32.2*Math.cos(a),v=25.3*Math.sin(a)
   const dx=32.2*Math.cos(b)-x,dv=25.3*Math.sin(b)-v
   const angle=Math.atan2(dv,dx)
   for(const h of [4.38,8.47,11.93]){
    box(0x896d49,x+dx/2+.256*Math.sin(angle),v+dv/2-.256*Math.cos(angle),
     h,Math.hypot(dx,dv)+.082,.419,.126,0,angle)
   }
  }
 })
}
