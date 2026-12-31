import * as T from 'three'
import { texture, glow, darkness, wetness } from './engine'
import { fieldFinish, fieldNoise } from './fieldFinish'
import { FacadeDetails } from './facadeDetails'
import { dormMatrices } from './linkedDorms'
import { furnishBoxue, plantBoxue } from './boxue'
import { addWalkSurface } from './site'
import { buildingPads } from './xiangan'
import type { District } from './stream'
import { diningPortal, northwestBlocked, reserveNorthwest } from './northwestSite'
import plan from './northwest.json'

const pads=buildingPads.filter(p=>p.id.startsWith('NW_'))
const heights=new Map(pads.map(p=>[p.id.slice(3),p.height]))
const towers=plan.towers.map(([name,x,w])=>({name:String(name),x:Number(x),z:-Number(w)}))
const platforms=new Set(towers.map(p=>p.name))

function floor(key:string){
 const base=heights.get(key)
 if(base===undefined)throw Error('No NW pad for '+key)
 return base+(platforms.has(key)?1.44:0)
}
export const northwestDistrict:District={
 id:'xa-dorms-nw',url:'/XA_DormsNW.glb',
 bounds:pads.map(p=>[...p.bounds]),loadRadius:157,unloadRadius:206,reserve:reserveNorthwest,
 canRetry:(x,z)=>!northwestBlocked(x,z,.94,0,true),
 collisions(){
  const release=reserveNorthwest()
  const stop=addWalkSurface((x,z)=>{
   if(x>=412&&x<=557&&z<=-1517&&z>=-1650){
    for(const t of towers){
     const d=Math.abs(t.x-x),side=Math.abs(t.z-z)
     if(d<=21.785&&side<=25)return floor(t.name)+(d>=21.295?0:-.008)
     if(d<=24.745&&side<=4.23){
      const step=Math.min(8,Math.max(1,Math.ceil((d-21.865)/.36)))
      return floor(t.name)+.0095-.16*step
     }
    }
   }
   const u=Math.abs(x-185),v=Math.abs(z+1736)
   if(u<=53.1&&v<=33.5)return floor('Track')+.0235
   const r=Math.hypot(Math.max(0,u-44),v)
   if(r>=35.6&&r<=45.36)return floor('Track')+.024
  })
  return ()=>{stop();release()}
 }
}

// Distance is evaluated against the local origin of each linked section.
// Stair towers, floor slabs, galleries and the complete roof mass stay
// visible. Fine metalwork, individual plants and glazing bars are compacted.
class HillsideTrim extends T.LOD{
 // A single linked geometry can span almost a kilometre. Its aggregate
 // sphere alone would submit every building in the district. Compact
 // off-screen instances while retaining nearby off-camera casters.
 private readonly frustum=new T.Frustum()
 private readonly viewProjection=new T.Matrix4()
 private readonly sphere=new T.Sphere()
 readonly groups:{batch:T.InstancedMesh,matrices:T.Matrix4[],visible:boolean[],radius:number}[]=[]
 override update(camera:T.Camera){
  const {x,y,z}=camera.position
  this.frustum.setFromProjectionMatrix(this.viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  for(const {batch,matrices,visible,radius} of this.groups){
   let dirty=false
   for(let i=0;i<matrices.length;i++){
    const p=matrices[i].elements
    const limit=radius+(visible[i]?13:0)
    const distance=(p[12]-x)**2+(p[13]-y)**2+(p[14]-z)**2
    const active=distance<limit**2&&((batch.castShadow&&distance<120**2)||
     this.frustum.intersectsSphere(this.sphere.copy(batch.geometry.boundingSphere!).applyMatrix4(matrices[i])))
    if(visible[i]!==active){dirty=true;visible[i]=active}
   }
   if(!dirty)continue
   let index=0
   for(let i=0;i<matrices.length;i++)if(visible[i])batch.setMatrixAt(index++,matrices[i])
   batch.count=index
   batch.visible=index>0
   batch.instanceMatrix.needsUpdate=true
  }
 }
}

const names:Record<string,string>={X:'映雪',B:'博学',L:'凌云',D:'笃行',G:'国光',F:'丰庭',Y:'毓秀',Z:'至善'}
const keys=Object.keys(plan.pads).filter(k=>!k.startsWith('Turn'))
let atlas:T.Texture|undefined
function boards(){
 if(!atlas)atlas=texture(2048,1024,c=>{
  c.textAlign='center'
  c.textBaseline='middle'
  for(const [i,key] of keys.entries()){
   const x=(i%8)*256,y=Math.floor(i/8)*112
   const text=key==='Track'?'二期运动场':key==='Dining'?'丰庭餐厅':names[key[0]]+' '+key.slice(1)+' 号'
   c.fillStyle='BZG'.includes(key[0])?'#822f1d':'#174255'
   c.fillRect(x,y,256,112)
   c.lineWidth=3
   c.strokeStyle='#e9c18b'
   c.strokeRect(x+8,y+9,240,94)
   c.fillStyle='#ffefce'
   c.font='bold 42px "PingFang SC","Noto Sans CJK SC",sans-serif'
   c.fillText(text,x+128,y+58,224)
  }
 })
 return atlas
}

function entrances(scene:T.Group){
 const trim=new FacadeDetails(76),box=trim.box.bind(trim)
 const positions:number[]=[],uv:number[]=[]
 function plate(key:string,x:number,y:number,z:number,yaw:number,w:number,h:number){
  const i=keys.indexOf(key)
  for(const [u,v] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
   const dx=(u-.5)*w
   positions.push(x+Math.cos(yaw)*dx,y+(v-.5)*h,z-Math.sin(yaw)*dx)
   uv.push((i%8*256+2+252*u)/2048,1-(Math.floor(i/8)*112+110-108*v)/1024)
  }
 }
 for(const [name,l,r,a] of plan.doors){
  const key=String(name),x=Number(l),z=Number(r),yaw=Number(a),y=floor(key)
  const c=Math.cos(yaw),s=Math.sin(yaw)
  plate(key,x+2.52*c+.055*s,y+1.82,z-2.52*s+.055*c,yaw,.78,.371)
  trim.section(x,y,z,yaw)
  box(2.52,1.82,.021,.83,.416,.054,0x876139)
  box(2.381,1.244,.063,.253,.379,.134,0x33414b)
  box(2.381,1.31,.142,.186,.126,.029,0x81c5ae)
  // Weathered bronze canopy edging, safety glass and a small parcel locker.
  box(0,2.957,1.747,7.079,.137,.079,0x426264)
  box(-2.534,1.163,.151,.711,1.612,.316,0x344e59)
  for(let j=0;j<6;j++){
   box(-2.534,.539+j*.254,.324,.655,.22,.06,0xc9b38f)
   box(-2.398,.551+j*.254,.369,.178,.031,.038,0x594f42)
  }
  for(const s of [-1,1]){
   box(.13*s,1.16,.205,.062,.564,.082,0xdaab6d)
   box(1.06*s,.24,.074,1.971,.167,.059,0x40545a)
   for(const q of [.54,1.55])box(q*s,1.47,.067,.907,.081,.032,0x95bdbf)
   for(let j=0;j<5;j++){
    const y=3.4+j*3.15
    box(2.86*s,y+1.55,.116,.108,2.855,.195,0xb19a75)
    box(1.45*s,y+.098,.193,2.909,.073,.182,0x415c5c)
   }
  }
 }
 for(const {name,x,z} of towers){
  const y=floor(name)
  for(const side of [-1,1]){
   const yaw=side*Math.PI/2
   plate(name,x+side*15.521,y+4.134,z,yaw,2.38,.51)
   trim.section(x,y,z,yaw)
   box(0,4.132,15.431,2.49,.59,.154,0x755b3f)
   for(const s of [-1,1]){
    box(1.95*s,1.728,12.575,.188,.406,.142,0xad8b54)
    box(1.95*s,1.734,12.661,.12,.25,.053,0xffdb8c)
    for(let row=0;row<12;row++){
     for(const x of [6.54,15.26]){
      box(x*s,5.86+row*3.06,14.84,4.23,.084,.12,0x2d615e)
     }
    }
   }
  }
 }
 plate('Dining',-9.17,floor('Dining')+4.438,diningPortal.z,-Math.PI/2,6.01,.996)
 plate('Track',185,floor('Track')+6.476,-1689.025,Math.PI,6.8,1.04)
 trim.finish(scene,'Northwest entrance hardware')
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.computeVertexNormals()
 const m=new T.MeshStandardMaterial({map:boards(),emissiveMap:boards()})
 glow(m,0xffe2b3,1.25)
 const labels=new T.Mesh(g,m)
 labels.name='Northwest addresses'
 scene.add(labels)
}

// The packed sill projects to X = -5.617. Place the new glazing in
// front, with full-depth jambs back to the existing piers. This assembly
// must remain when the other close-up hardware leaves the view.
function diningEntrance(scene:T.Group,glazing:(m:T.MeshStandardMaterial)=>void){
 const {x,z,width,height}=diningPortal,y=floor('Dining')
 const frame=new FacadeDetails(Infinity),box=frame.box.bind(frame)
 const bronze=0xb88b4c,brass=0xf2ca79,metal=0x233638
 frame.section(x,y,z)
 // Full-depth jambs and lintel tie the separate door assembly into the
 // original piers. Recess the bronze threshold within the closed frontage.
 box(0,height-.12,-.5,width,.24,1,metal)
 box(0,height-.19,.008,width-.12,.04,.016,bronze)
 box(0,.02,-.14,width-.44,.04,.28,bronze)
 box(0,2.56,-.064,width-.44,.15,.12,metal)
 box(0,2.58,.004,width-.44,.029,.016,brass)
 box(0,1.27,-.057,.098,2.47,.108,metal)
 box(0,3.065,-.066,.063,.86,.104,metal)
 for(const s of [-1,1]){
  const u=s*(width/2-.11)
  box(u,height/2-.12,-.5,.22,height-.24,1,0x475c5c)
  box(u,1.75,.009,.045,3.46,.018,bronze)
  box(s*1.22,1.75,-.066,.109,3.48,.115,metal)
  // Fixed sidelights, kick plates and two contrasting safety bands.
  for(const a of [.61,1.815]){
   const w=a<1?1.13:1.09
   box(a*s,.145,-.048,w,.21,.08,metal)
   box(a*s,.22,-.003,w,.026,.01,bronze)
   box(a*s,1.36,-.05,w-.07,.069,.027,0xa9c5bc)
   box(a*s,1.426,-.05,w-.07,.018,.027,0xf8db8a)
  }
  for(const h of [.78,1.49])box(.15*s,h,.007,.073,.066,.139,bronze)
  box(.15*s,1.135,.079,.05,.85,.055,brass)
 }
 frame.finish(scene,'Fengting entry frame')
 const glass=new T.MeshStandardMaterial({color:0x405766})
 glazing(glass)
 glow(glass,0xffd692,.14)
 const geometry=new T.BoxGeometry(.22,height-.25,width-.4)
 // Campus glazing expects the glTF convention (v=0 at the head).
 const uv=geometry.getAttribute('uv')
 for(let i=0;i<uv.count;i++)uv.setY(i,1-uv.getY(i))
 const pane=new T.Mesh(geometry,glass)
 pane.name='Fengting entrance glazing'
 pane.position.set(x+.17,y+(height-.25)/2+.024,z)
 pane.receiveShadow=true
 scene.add(pane)
}

// The west oval has longer straights than the east one. Share its turf
// shader, but evaluate the worn rubber bands against the local lane arcs.
function fieldSurface(m:T.MeshStandardMaterial){
 const rubber=m.name==='Track'
 m.customProgramCacheKey=()=>rubber?'nw-track-v1':'nw-grass-v1'
 m.onBeforeCompile=s=>{
  s.uniforms.fieldNight=darkness
  s.uniforms.fieldRain=wetness
  s.vertexShader='varying vec2 courtXZ;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   courtXZ=(modelMatrix*vec4(transformed,1.)).xz;
  `)
  s.fragmentShader='varying vec2 courtXZ; uniform float fieldNight,fieldRain;\n'+fieldNoise+s.fragmentShader
   .replace('#include <color_fragment>',`
    #include <color_fragment>
    ${rubber?`
     vec2 p=abs(courtXZ-vec2(185.,-1736.));
     float lane=length(vec2(max(0.,p.x-44.),p.y))-35.6;
     float wear=1.-smoothstep(.1,.43,abs(fract(lane/1.22)-.47));
     float grain=fieldNoise(floor(courtXZ*55.))-.5;
     float footprint=max(length(dFdx(courtXZ)),length(dFdy(courtXZ)));
     diffuseColor.rgb*=.92+.105*wear+.55*grain*(1.-smoothstep(.008,.053,footprint));
    `:fieldFinish('FieldTurf')}
    diffuseColor.rgb*=1.-fieldRain*.22;
   `)
   .replace('#include <emissivemap_fragment>',`
    #include <emissivemap_fragment>
    vec2 lamp=(abs(courtXZ-vec2(185.,-1736.))-vec2(55.,44.8))/48.;
    totalEmissiveRadiance+=diffuseColor.rgb*fieldNight*(.11+.26*(1.-smoothstep(0.,1.,dot(lamp,lamp))));
   `)
 }
}

export function prepareNorthwest(scene:T.Group,glazing:(m:T.MeshStandardMaterial)=>void){
 plantBoxue(scene,floor('B1'))
 const groups=new Map<T.BufferGeometry,{nodes:T.Mesh[],radius:number}>()
 // The free-standing courtyard planting casts onto the paths. Share
 // meshes with the terrace plants, but keep their caster budgets separate.
 const gardenGroups:typeof groups=new Map()
 const linked=new Map<T.Mesh,T.Matrix4[]>()
 const seen=new Set<T.Material>()
 for(const root of scene.children){
  const [key,part]=root.name.split('_')
  const garden=key==='B1'&&(part==='FanPalm'||part==='Flowerbed')
  const batches=garden?gardenGroups:groups
  const matrices=dormMatrices(root,floor)
  root.position.y+=floor(key)
  root.traverse(o=>{
   if(!(o instanceof T.Mesh)||Array.isArray(o.material))return
   if(matrices)linked.set(o,matrices)
   const m=o.material as T.MeshStandardMaterial
   if(!seen.has(m)){
    if(m.name==='CampusGlass')glazing(m)
    if(m.name==='TurfA'||m.name==='TurfB'||m.name==='Track')fieldSurface(m)
    if(m.name==='CampusLamp')glow(m,0xffdcac,2.34)
    seen.add(m)
   }
   // Keep the structural gables out to the district boundary and
   // suppress only the small, repetitive pieces of the linked towers.
   const radius=part.startsWith('Trim')?72:
    part.startsWith('Flowerbed')?54:part.startsWith('FanPalm')?109:
    part.startsWith('Rooms')&&['CampusAlu','CampusVent','CampusLamp','CampusCut'].includes(m.name)?89:
    part.startsWith('Gable')&&['CampusAlu','CampusCut'].includes(m.name)?115:
    part.startsWith('Gallery')&&m.name==='CampusAlu'?135:Infinity
   o.castShadow=garden||(radius===Infinity&&m.name!=='CampusGlass'&&m.name!=='CampusLamp')
   let group=batches.get(o.geometry)
   if(!group)batches.set(o.geometry,group={nodes:[],radius})
   group.nodes.push(o)
  })
 }
 scene.updateMatrixWorld(true)
 const trim=new HillsideTrim()
 trim.name='Northwest facade trim'
 for(const [geometry,{nodes,radius}] of [...groups,...gardenGroups]){
  const matrices=nodes.flatMap(node=>linked.get(node)??node.matrixWorld)
  if(matrices.length<2)continue
  const head=nodes[0]
  const batch=new T.InstancedMesh(geometry,head.material,matrices.length)
  batch.name='NW_'+head.name
  batch.castShadow=head.castShadow
  batch.receiveShadow=head.receiveShadow
  matrices.forEach((matrix,i)=>batch.setMatrixAt(i,matrix))
  nodes.forEach(node=>node.removeFromParent())
  batch.computeBoundingSphere()
  trim.groups.push({batch,matrices,visible:matrices.map(()=>true),radius})
  trim.add(batch)
 }
 scene.add(trim)
 entrances(scene)
 diningEntrance(scene,glazing)
 furnishBoxue(scene)
}
