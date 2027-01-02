import * as T from 'three'
import { loader } from './engine'
import {
  createRealBikeVisual,
  createRealScooterVisual,
  hideLegacyMeshes,
  loadRealTwoWheelers,
  updateRealScooterLights,
  type Livery,
} from './realVehicles2w'

export interface VehicleState {
  /** Metres rolled, radians of steering and crank rotation. */
  distance:number
  steer:number
  crank:number
  brake:boolean
  night:boolean
  /** Left +1, right -1, hazard 2, idle 0. */
  signal:number
  /** Controls the bicycle kickstand when the rider stops. */
  mounted?:boolean
}
export interface Vehicle {
  g:T.Group
  update(o:VehicleState):void
}
type Pair = [T.Object3D,T.Object3D]
export const cycleWheelbase = 1.10
export const cycleRadius = .338

// Keep one mesh per moving assembly. Decode meshopt transforms into the local
// pivot once, retaining Blender's material properties as vertex attributes.
type Draw = T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
const lamps: Record<string,number> = { MainLight:1, Running:2, RearLight:3, TurnLeft:4, TurnRight:5, PlateGreen:6, PlateYellow:7, PlateBlue:8, EVPlate:9 }
export function joinVehicleParts(parts:Draw[],anchor:T.Object3D) {
  let count=0,indices=0
  for (const {geometry:g} of parts) {
    count+=g.attributes.position.count
    indices+=g.index?.count ?? g.attributes.position.count
  }
  const positions=new Float32Array(3*count), normals=new Float32Array(3*count)
  const colors=new Float32Array(3*count), coatings=new Uint8Array(4*count)
  const tags=new Uint16Array(count*2)
  const triangles=count>65535?new Uint32Array(indices):new Uint16Array(indices)
  const point=new T.Vector3(), normal=new T.Vector3(), inv=anchor.matrixWorld.clone().invert()
  let start=0,offset=0
  for (const mesh of parts) {
    const {geometry:g,material:m}=mesh
    const local=new T.Matrix4().multiplyMatrices(inv,mesh.matrixWorld)
    const basis=new T.Matrix3().getNormalMatrix(local)
    const {position:p,normal:n,color:c}=g.attributes
    const enamel=m.name==='Body'||m.name==='Roof'
    const base=enamel?new T.Color(m.name==='Body'?0xffffff:0xd7d7d7):m.color
    const paint=Math.round(m.roughness*255),metal=Math.round(m.metalness*255)
    const lamp=lamps[m.name]??0
    for (let i=0;i<p.count;i++){
      const v=i+start
      point.fromBufferAttribute(p,i).applyMatrix4(local).toArray(positions,v*3)
      normal.fromBufferAttribute(n,i).applyNormalMatrix(basis).toArray(normals,v*3)
      colors[3*v]=base.r*(c?.getX(i)??1)
      colors[3*v+1]=base.g*(c?.getY(i)??1)
      colors[3*v+2]=base.b*(c?.getZ(i)??1)
      if(lamp>=6&&g.attributes.uv){
        tags[v*2]=Math.round(g.attributes.uv.getX(i)*65535)
        tags[v*2+1]=Math.round(g.attributes.uv.getY(i)*65535)
      }
      coatings[4*v]=paint
      coatings[4*v+1]=metal
      coatings[4*v+2]=lamp
      coatings[4*v+3]=enamel?255:0
    }
    for (let i=0,k=g.index?.count??p.count;i<k;i++)triangles[offset++]=start+(g.index?.getX(i)??i)
    start+=p.count
  }
  const g=new T.BufferGeometry()
  g.setIndex(new T.BufferAttribute(triangles,1))
  g.setAttribute('position',new T.BufferAttribute(positions,3))
  g.setAttribute('normal',new T.BufferAttribute(normals,3))
  g.setAttribute('color',new T.BufferAttribute(colors,3))
  g.setAttribute('finish',new T.BufferAttribute(coatings,4,true))
  g.setAttribute('plateUv',new T.BufferAttribute(tags,2,true))
  g.computeBoundingSphere()
  return g
}

const glass = new T.MeshStandardMaterial({
  color:0x344e61,metalness:.29,roughness:.094,envMapIntensity:1.72,
  transparent:true,opacity:.52,depthWrite:false,side:T.DoubleSide
})
glass.name='CabinGlazing'
const unpainted = new T.MeshStandardMaterial()

function rig(source:T.Object3D,pivots:string[]) {
  const anchors=new Set(pivots)
  source.updateWorldMatrix(true,true)
  function group(anchor:T.Object3D,outer?:T.Object3D) {
    const g=new T.Group()
    g.name=anchor.name
    if (outer) {
      outer.matrixWorld.clone().invert().multiply(anchor.matrixWorld).decompose(g.position,g.quaternion,g.scale)
    }
    const opaque:Draw[]=[], transparent:Draw[]=[]
    function walk(o:T.Object3D){
      if (o!==anchor&&anchors.has(o.name)) {
        g.add(group(o,anchor))
        return
      }
      if (o instanceof T.Mesh) {
        (o.material.name==='TintGlass'?transparent:opaque).push(o)
      }
      o.children.forEach(walk)
    }
    walk(anchor)
    if (opaque.length){
      const mesh=new T.Mesh(joinVehicleParts(opaque,anchor),unpainted)
      mesh.name=anchor.name+'Surface'
      mesh.castShadow=mesh.receiveShadow=true
      g.add(mesh)
    }
    if (transparent.length) g.add(new T.Mesh(joinVehicleParts(transparent,anchor),glass))
    return g
  }
  return group(source)
}

// Vehicle colour and brake state are per vehicle. Only the enamel responds to
// paint or instance colour, leaving the seat, mirrors, lettering and tyres intact.
let placards:T.CanvasTexture|undefined
function labelSheet() {
  if(placards)return placards
  // Fictional plates, drawn once. Each instance samples a separate row.
  const plate=document.createElement('canvas')
  plate.width=plate.height=1024
  const ctx=plate.getContext('2d')!
  for (let i=0;i<16;i++)for (let t=0;t<4;t++) {
    ctx.save()
    ctx.translate(256*t,64*i)
    const id=(15307+5381*i)%100000
    const digits=String(id).padStart(5,'0')
    const gradient=ctx.createLinearGradient(0,0,0,64)
    gradient.addColorStop(0,'#eef4f5')
    gradient.addColorStop(.27,'#dbf0d8')
    gradient.addColorStop(1,'#60cf7a')
    ctx.fillStyle=t===3?gradient:['#279578','#f8b62e','#2055a2'][t]
    ctx.fillRect(0,0,256,64)
    ctx.fillStyle=ctx.strokeStyle=t===3||t===1?'#151a21':'#fafbf4'
    ctx.lineWidth=1.4
    ctx.strokeRect(4,2,248,60)
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    if (t<2) {
      ctx.translate(128,0)
      ctx.scale(1.91,1)
      ctx.font=t===0?'bold 14px sans-serif':'bold 22px sans-serif'
      ctx.fillText(t===0?'厦门·电动自行车':'闽 · D',0,15,108)
      ctx.font='900 32px Arial'
      ctx.fillText((t===0?'M':'')+digits.split('').join(' '),0,44,114)
    } else {
      ctx.font='bold 37px sans-serif'
      ctx.fillText('闽',28,34)
      ctx.font='bold 42px Arial'
      ctx.fillText('D·'+(t===3?'D':'')+digits,144,35,197)
    }
    ctx.restore()
  }
  placards=new T.CanvasTexture(plate)
  placards.colorSpace=T.SRGBColorSpace
  placards.flipY=false
  placards.anisotropy=4
  return placards
}

function finish(paint:number,serial=0) {
  const state = new T.Vector4()
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:1,metalness:1,envMapIntensity:1.32})
  material.name='VehicleFinish'
  material.onBeforeCompile=s=>{
    s.uniforms.vehiclePaint={value:new T.Color(paint)}
    s.uniforms.lightsState={value:state}
    s.uniforms.plateSerial={value:serial}
    s.uniforms.plateSheet={value:labelSheet()}
    s.vertexShader=s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 finish; varying vec3 vTrim; uniform vec3 vehiclePaint; attribute vec2 plateUv; varying vec2 vPlate; uniform float plateSerial;')
      .replace('#include <color_vertex>',`
        vTrim=finish.xyz;
        float serial=plateSerial;
        #ifdef USE_INSTANCING
          serial+=float(gl_InstanceID);
        #endif
        vPlate=(vec2(floor(finish.z*255.+.5)-6.,mod(serial,16.))+mix(vec2(.005),vec2(.995),plateUv))/vec2(4.,16.);
        #ifdef USE_INSTANCING_COLOR
          vec3 pigment=instanceColor.rgb;
        #else
          vec3 pigment=vehiclePaint;
        #endif
        vColor=vec4(color*mix(vec3(1.),pigment,finish.w),1.);
      `)
    s.fragmentShader=s.fragmentShader
      .replace('#include <common>','#include <common>\nvarying vec3 vTrim; uniform vec4 lightsState; varying vec2 vPlate; uniform sampler2D plateSheet;')
      .replace('#include <color_fragment>','#include <color_fragment>\nif(vTrim.z>.02157)diffuseColor.rgb=texture2D(plateSheet,vPlate).rgb;')
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=vTrim.x;')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=vTrim.y;')
      .replace('#include <emissivemap_fragment>',`
        int lamp=lightsState.x<0.?0:int(vTrim.z*255.+.5);
        if (lamp==1) totalEmissiveRadiance=vec3(5.,4.72,3.9)*lightsState.x;
        if (lamp==2) totalEmissiveRadiance=vec3(.85,.97,1.)*(.50+lightsState.x*1.37);
        if (lamp==3) totalEmissiveRadiance=vec3(1.,.012,.006)*(.58*lightsState.x+3.8*lightsState.y);
        if (lamp==4) totalEmissiveRadiance=vec3(4.7,1.15,.025)*lightsState.z;
        if (lamp==5) totalEmissiveRadiance=vec3(4.7,1.15,.025)*lightsState.w;
      `)
  }
  material.customProgramCacheKey=()=> 'XmuTransportPbr2'
  return {material,state}
}
function vehicle(source:T.Group,paint=0xffffff,serial=0){
  const g=source.clone(),{material,state}=finish(paint,serial)
  g.traverse(o=>{if(o instanceof T.Mesh && o.material===unpainted)o.material=material})
  function lamps(o:VehicleState) {
    const lit=o.signal!==0&&performance.now()%780<390
    state.set(+o.night,+o.brake,+(lit&&o.signal>0),+(lit&&(o.signal===-1||o.signal===2)))
  }
  function part(name:string){
    const node=g.getObjectByName(name)
    if (!node)throw new Error('Missing vehicle anchor '+name)
    return node
  }
  return {g,part,lamps}
}
function mark(parent:T.Object3D,name:string,x:number,y:number,z:number){
  const o=new T.Object3D()
  o.name=name
  o.position.set(x,y,z)
  parent.add(o)
  return o
}

let bicycle:T.Group
const scooters:Record<string,T.Group>={}
let ready:Promise<void>|undefined
async function build(){
  const [cycleFile,scooterFile]=await Promise.all([
    loader.loadAsync('/TransportCycle.glb'),
    loader.loadAsync('/TransportScooter.glb'),
    loadRealTwoWheelers(),
  ])
  for (const name of ['Mini','Commuter','MiniPark','CommuterPark','CargoTrunk','HalfHelmet']){
    const pivots=(name==='Mini'||name==='Commuter')?['Fork','WheelF','WheelR','Stand'].map(n=>name+n):[]
    scooters[name]=rig(scooterFile.scene.getObjectByName(name)!,pivots)
  }
  bicycle=rig(cycleFile.scene.getObjectByName('Phoenix')!,
    ['CycleSteering','CycleWheelF','CycleWheelR','CycleCrank','CyclePedalN','CyclePedalP','CycleStand'])
}
export function loadTransport() { return ready??=build() }

const steerAxis=new T.Vector3(0,1,-.304).normalize()
let bikeSpawnCounter = 0
export function cycle() {
  const {g,part,lamps}=vehicle(bicycle)
  const fork=part('CycleSteering'), front=part('CycleWheelF'),rear=part('CycleWheelR')
  const arm=part('CycleCrank'),stand=part('CycleStand')
  const pedals:Pair=[part('CyclePedalN'),part('CyclePedalP')]
  let grips:Pair=[mark(fork,'GripN',-.341,.355,-.163), mark(fork,'GripP',.341,.355,-.163)]
  let seat=mark(g,'Seat',0,.93,-.18)
  const rack=mark(g,'Rack',0,.737,-.585)
  const real = createRealBikeVisual((bikeSpawnCounter++ % 2 === 0) ? 'mountain' : 'commuter')
  if (real) {
    hideLegacyMeshes(g)
    g.add(real.root)
    const a = real.anchors
    grips = [mark(g, 'RealGripN', -a.gripX, a.gripY, a.gripZ), mark(g, 'RealGripP', a.gripX, a.gripY, a.gripZ)]
    seat = mark(g, 'RealSeat', 0, a.seatY, a.seatZ)
  }
  function update(o:VehicleState){
    fork.quaternion.setFromAxisAngle(steerAxis,o.steer)
    front.rotation.x=rear.rotation.x=o.distance/cycleRadius
    arm.rotation.x=o.crank
    pedals[0].rotation.x=pedals[1].rotation.x=-o.crank
    stand.rotation.x=(o.mounted??(o.distance!==0))?1.18:0
    if (!real) lamps(o)
  }
  return {g,update,grips,pedals,seat,rack,wheelbase:cycleWheelbase,radius:cycleRadius}
}

const mopedPaint=[0x24272b,0xefe7d5,0x4c5661,0xad3a44,0x84c5bd,0x26292c,0xf0b9a9,0xa7b6b7,0xeee7db,0x973635,0x42424a,0xe4e0ce]
const miniAxis=new T.Vector3(0,1,-.171).normalize(),commuterAxis=new T.Vector3(0,1,-.243).normalize()
function scooterStyle(index:number) {
  const i=Math.abs(Math.floor(index))%mopedPaint.length
  const compact=i===1||i===4||i===6||i===8
  return {compact,name:compact?'Mini':'Commuter',color:mopedPaint[i],trunk:i===0||i===7||i===10,helmet:i===3||i===5||i===9}
}
export function scooter(index:number) {
  const {name,color,compact,trunk}=scooterStyle(index)
  const {g,part,lamps}=vehicle(scooters[name],color,index)
  const real = createRealScooterVisual(index)
  if (real) {
    hideLegacyMeshes(g)
    g.add(real.root)
  } else if (trunk){
    const pod=scooters.CargoTrunk.clone()
    const body=part(name+'Surface') as Draw
    pod.traverse(o=>{if(o instanceof T.Mesh)o.material=body.material})
    g.add(pod)
  }
  const steer=part(name+'Fork'),front=part(name+'WheelF'),rear=part(name+'WheelR')
  const stand=part(name+'Stand')
  const radius=real?real.radius:(compact?.187:.221),wheelbase=compact?1.056:1.21
  const grip=(s:number)=>mark(steer,'Grip'+s,s*(compact?.256:.295),compact?.403:.374,compact?-.138:-.18)
  let grips:Pair=[grip(-1),grip(1)]
  const foot=(s:number)=>mark(g,'Rest'+s,s*(compact?.086:.11),compact?.274:.299,.123)
  let pedals:Pair=[foot(-1),foot(1)]
  let seat=mark(g,'Seat',0,compact?.75:.768,compact?-.243:-.235)
  if (real) {
    const a = real.anchors
    const host = real.steerPivot ?? g
    const ox = real.steerPivot ? real.steerPivot.position.x : 0
    const oy = real.steerPivot ? real.steerPivot.position.y : 0
    const oz = real.steerPivot ? real.steerPivot.position.z : 0
    grips = [
      mark(host, 'RealGripN', -a.gripX - ox, a.gripY - oy, a.gripZ - oz),
      mark(host, 'RealGripP', a.gripX - ox, a.gripY - oy, a.gripZ - oz),
    ]
    pedals = [
      mark(g, 'RealRestN', -a.footX, a.footY, a.footZ),
      mark(g, 'RealRestP', a.footX, a.footY, a.footZ),
    ]
    seat = mark(g, 'RealSeat', 0, a.seatY, a.seatZ)
  }
  function update(o:VehicleState) {
    steer.quaternion.setFromAxisAngle(compact?miniAxis:commuterAxis,o.steer)
    front.rotation.x=rear.rotation.x=o.distance/radius
    stand.rotation.x=(o.mounted??true)?1.09:0
    if (real) {
      if (real.steerPivot) real.steerPivot.rotation.y = o.steer * 0.85
      if (real.wheelF) real.wheelF.rotation.x = o.distance / real.radius
      if (real.wheelR) real.wheelR.rotation.x = o.distance / real.radius
      updateRealScooterLights(real, o.night, o.brake, o.signal)
    } else lamps(o)
  }
  return {g,update,grips,seat,pedals,radius,wheelbase}
}
interface Spot { x:number;y:number;z:number;yaw:number;livery?:Livery }
export function parkScooters(spots:Spot[]){
  const g=new T.Group()
  g.name='EastGateScooterParking'
  if (createRealScooterVisual(0)) {
    spots.forEach(({x,y,z,yaw,livery},i)=>{
      const sc=createRealScooterVisual(i,livery)
      if(!sc)return
      sc.root.position.set(x,y,z)
      sc.root.rotation.set(0,yaw,-.025-(i%3)*.004,'YXZ')
      g.add(sc.root)
    })
    return g
  }
  const rows:Record<string,{i:number;color:number}[]>={MiniPark:[],CommuterPark:[],CargoTrunk:[],HalfHelmet:[]}
  for(let i=0;i<spots.length;i++){
    const {name,color,trunk,helmet}=scooterStyle(i)
    rows[name+'Park'].push({i,color})
    if(trunk)rows.CargoTrunk.push({i,color})
    if(helmet)rows.HalfHelmet.push({i,color:[0xb1e8de,0xd88579,0xf3e4ba,0x233045][i%4]})
  }
  const pose=new T.Object3D()
  for(const [name,batch] of Object.entries(rows)){
    if(!batch.length)continue
    const source=scooters[name].getObjectByName(name+'Surface') as Draw
    const {state,material}=finish(0xffffff,name==='MiniPark'?3:9)
    state.x=-1
    const parked=new T.InstancedMesh(source.geometry,material,batch.length)
    parked.name=name
    parked.castShadow=parked.receiveShadow=true
    batch.forEach(({i,color},slot)=>{
      const {x,y,z,yaw}=spots[i]
      pose.position.set(x,y,z)
      pose.rotation.set(0,yaw,-.027-(i%3)*.004,'YXZ')
      pose.updateMatrix()
      parked.setMatrixAt(slot,pose.matrix)
      parked.setColorAt(slot,new T.Color(color))
    })
    parked.computeBoundingSphere()
    g.add(parked)
  }
  return g
}
