import { FacadeDetails } from './facadeDetails'
import * as T from 'three'
import { clockTime, glow, texture } from './engine'
import { bounds, addWalkSurface } from './site'
import type { District } from './stream'
import { buildingPads } from './xiangan'
import { bays, towerFaces } from './bamin.json'
import { baminWalls, inBaminWall, rangeSurface, reserveBaminOutlines } from './baminSite'

const pads=Object.fromEntries(buildingPads.map(p=>[p.id,p.height]))
function reserve(){
 const release=baminWalls.map(([l,r,a,b,h])=>bounds(l,r,a,b,h,'八闽园'))
 const outlines=reserveBaminOutlines()
 return ()=>{outlines();release.forEach(detach=>detach())}
}
export const baminDistrict:District={
 id:'xa-bamin-hill',url:'/XA_BaminHill.glb?v=bamin-tunnel',
 bounds:[[711,872,-1013,-890],[820,1100,-937,-646],[570,865,-1204,-1045],[808,843,-890,-862]],
 loadRadius:158,unloadRadius:205,reserve,
 canRetry:(x,z)=>!inBaminWall(x,z,.94),
 collisions(){
  const remove=reserve()
  const detach=addWalkSurface((x,z)=>{
   // Keep the deck and the collision queries in the same datum even
   // where the ground below the ramp changes LOD.
   if(x>=793&&x<=797&&z>=-976&&z<=-945)
    return T.MathUtils.lerp(pads.Engineering,pads.CompositeLab,(-z-945)/31)
   if(x>=793&&x<=807.91&&z>=-980&&z<=-976)return pads.CompositeLab
   if(x>907&&x<916&&z>=-794&&z<=-778){
    const d=Math.abs(x-911.5),u=Math.abs(z+786)
    if(d<=2.54&&u<=7.415)return pads.Lakeside+.4655
    if(u<=2.005&&d<=3.46)return pads.Lakeside+(d<=3?.31:.155)
   }
   return rangeSurface(x,z,pads.Golf)
  })
  return ()=>{detach();remove()}
 }
}

// Shared geometry for the four birds, each following its own short arc.
// The update is driven by the render traversal and ceases on unload.
class Swans extends T.LOD{
 private birds:{node:T.Object3D,x:number,z:number,angle:number}[]=[]
 addBird(node:T.Object3D){
  const {x,z}=node.position
  this.birds.push({node,x,z,angle:node.rotation.y})
 }
 override update(){
  for(const [i,{node,x,z,angle}] of this.birds.entries()){
   const phase=clockTime.value*.37+i*1.7
   node.position.x=x+Math.cos(phase)*.29
   node.position.z=z+Math.sin(phase)*.23
   node.rotation.y=angle+.21*Math.sin(phase)
   node.updateMatrixWorld()
  }
 }
}

// The shoreline masters are linked. Keep their surveyed contact points
// but vary exposed stone and reed height before their matrices are batched.
// Quantised GLB origins are above the roots, so scale about the waterline.
function pondProfile(scene:T.Group){
 const water=pads.Lakeside-.24
 for(const node of scene.children){
  const stone=node.name.startsWith('ShoreStone')
  if(!stone&&!node.name.startsWith('Reeds'))continue
  const {x,y,z}=node.position
  const phase=.5+.5*Math.sin(x*.68+z*.84)
  const detail=.5+.5*Math.sin(x*7.48-z*13.64)
  const height=stone?.48+.31*phase+.21*detail:.57+.38*phase+.20*detail
  const width=stone?.7+.29*detail:.76+.23*phase
  node.scale.multiply(new T.Vector3(width,height,.89+.11*phase))
  node.position.y=water+(y-water)*height-(stone?.085*(1-phase):0)
  node.rotateY((phase-detail)*.44)
 }
}

export function prepareBamin(scene:T.Group,glazing:(m:T.MeshStandardMaterial)=>void){
 const groups=new Map<T.BufferGeometry,T.Mesh[]>()
 const materials=new Set<T.Material>()
 const flock=new Swans()
 flock.name='Swan Pond'
 pondProfile(scene)
 scene.updateMatrixWorld(true)
 for(const root of scene.children){
  const bird=root.name.startsWith('Swan')
  if(bird)flock.addBird(root)
  root.traverse(o=>{
   if(!(o instanceof T.Mesh)||Array.isArray(o.material))return
   const m=o.material as T.MeshStandardMaterial
   if(!materials.has(m)){
    if(m.name==='CampusGlass')glazing(m)
    if(m.name==='CampusLamp')glow(m,0xffd795,2.8)
    if(m.name==='GardenGlass'||m.name==='GardenFilm'){
     m.transparent=true
     m.depthWrite=false
    }
    if(m.name==='Wake'){
     m.transparent=true
     m.opacity=.47
     m.depthWrite=false
    }
    materials.add(m)
   }
   if(['Wake','CampusGlass','CampusLamp','GardenGlass','GardenFilm'].includes(m.name))o.castShadow=false
   if(bird)return
   if(!groups.has(o.geometry))groups.set(o.geometry,[])
   groups.get(o.geometry)!.push(o)
  })
 }
 scene.add(flock)
 for(const [geometry,nodes] of groups){
  if(nodes.length<2)continue
  const base=nodes[0]
  const mesh=new T.InstancedMesh(geometry,base.material,nodes.length)
  mesh.name='Bamin_'+base.name
  mesh.castShadow=base.castShadow
  mesh.receiveShadow=base.receiveShadow
  nodes.forEach((node,i)=>{
   mesh.setMatrixAt(i,node.matrixWorld)
   node.removeFromParent()
  })
  mesh.computeBoundingSphere()
  scene.add(mesh)
 }
 engineeringTrim(scene)
}

// Meter offsets follow engineering_floor and the open porte-cochere.
// Both faces of the laboratory get the same bronze shade assembly.
let engineeringName:T.Texture|undefined
function engineeringTrim(scene:T.Group){
 const trim=new FacadeDetails(112),box=trim.box.bind(trim)
 const stone=0x928472,bronze=0x6e5440,anodised=0x394e55
 for(const side of [-1,1]){
  trim.section(towerFaces[side<0?0:1],pads.Engineering,-951,side*Math.PI/2)
  for(const s of [-1,1]){
   for(const {center,width,panes} of bays){
    const x=s*center
    for(let i=0;i<9;i++){
     const h=7+4.38*i
     // Projecting cap and lower drip edge. The shade has a dark soffit.
     box(x,h+3.385,.52,width+.03,.091,.94,anodised)
     box(x,h+3.451,.953,width+.04,.134,.15,0xbd9c72)
     box(x,h+.82,.896,width+.14,.116,.157,stone)
     for(let k=1;k<panes;k++)
      box(x+width*(k/panes-.5),h+2.1,.312,.087,2.439,.478,bronze,0,s*.235)
    }
   }
   // Shadow lines under the red gable coping.
   for(let i=0;i<8;i++){
    const h=7.27+4.38*i
    for(const x of [47.78,52.91]){
     box(s*x,h,.891,4.252,.081,.122,bronze)
     box(s*x,h+.073,.956,4.252,.088,.2,0xc88861)
    }
    box(s*50.42,h+1.93,.548,.084,4.38,.971,anodised)
   }
   for(let i=0;i<9;i++){
    const h=9.27+i*4.38
    // Smaller blades subdivide the timber screens between stone piers.
    for(const x of [2.863,5.63,7.15])
     box(s*x,h,.663,.102,3.72,.476,bronze)
   }
  }
  box(0,46.209,1.252,111.3,.219,.422,anodised)
  box(0,46.343,1.496,112.5,.078,.131,0xb48b62)
  // The north ground floor belongs to the projecting glazed podium.
  if(side>0)continue
  for(let k=-6;k<=6;k++){
   const x=k*8.23
   box(x,5.897,.522,6.76,.115,.624,anodised)
   for(const s of [-1,1])box(x+s*3.32,3.349,.397,.17,5.925,.499,stone)
   if(k===0&&side===-1){
    for(const s of [-1,1]){
     box(s*1.687,1.529,.32,3.28,.138,.077,0xb59b70)
     box(s*.174,1.347,.426,.083,1.269,.086,0xcea976)
    }
   }
  }
 }
 trim.section(715.12,pads.Engineering,-951)
 box(0,6.87,.12,17.2,1.335,.306,anodised)
 for(const s of [-1,1]){
  box(0,6.87+s*.65,.294,17.2,.069,.132,0xcda36e)
  box(s*13.72,6.44,.027,10.24,.134,.213,bronze)
  for(const x of [9.62,17.91]){
   box(s*x,.558,-1.277,1.36,1.131,1.647,stone)
   box(s*x,1.115,-1.277,1.422,.138,1.7,bronze)
   box(s*x,5.872,-1.277,1.464,.506,1.706,stone)
  }
 }
 trim.finish(scene,'Engineering solar shades and portico')
 if(!engineeringName)engineeringName=texture(1024,96,c=>{
  c.fillStyle='#293b40'
  c.fillRect(0,0,1024,96)
  c.textBaseline='middle'
  c.textAlign='center'
  c.fillStyle='#f1d3a1'
  c.font='bold 73px "PingFang SC","Noto Sans CJK SC",sans-serif'
  c.fillText('新 工 科 大 楼',512,48)
  for(const x of [47,748]){
   c.fillRect(x,47,229,2)
   c.fillRect(x+40,55,149,2)
  }
 })
 const m=new T.MeshStandardMaterial({map:engineeringName,emissiveMap:engineeringName})
 glow(m,0xffd399,1.05)
 const sign=new T.Mesh(new T.PlaneGeometry(16.94,1.196),m)
 sign.rotation.y=-Math.PI/2
 sign.position.set(714.83,pads.Engineering+6.87,-951)
 scene.add(sign)
}
