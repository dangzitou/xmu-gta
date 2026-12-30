import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import {sheet} from './sheet'
export {sheet}
export const world=new T.Scene(),cam=new T.PerspectiveCamera(62,1,.042,3800)
export const renderer=new T.WebGLRenderer({antialias:true,powerPreference:"high-performance",alpha:false})
export const V=T.Vector3,pi=Math.PI
export const clamp=T.MathUtils.clamp,lerp=T.MathUtils.lerp
export const ramp=(t:number)=>clamp(t,0,1)
export const follow=(x:number,target:number,s:number,dt:number)=>lerp(x,target,1-Math.exp(-s*dt))
export const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
document.body.append(renderer.domElement)
const resize=()=>{
 renderer.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight
 cam.fov=cam.aspect<1.35?69:62;cam.updateProjectionMatrix()
}
window.addEventListener('resize',resize);resize()
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
renderer.toneMapping=T.NeutralToneMapping
renderer.toneMappingExposure=1.07
export const ambient=new T.HemisphereLight(0xd4e7ff,0xe1c9b1,1.02),sun=new T.DirectionalLight(0xffedcf,3.75)
export const sunshine=new V(-.52,1,.741).normalize()
const fog=new T.FogExp2(0xd6e5ed,.0056)
world.fog=fog;world.add(ambient,sun,sun.target)
sun.castShadow=true
sun.shadow.mapSize.set(3072,3072)
const c=sun.shadow.camera
Object.assign(c,{left:-43,right:43,bottom:-43,top:43,near:2,far:190})
c.updateProjectionMatrix();sun.shadow.normalBias=.023;sun.shadow.bias=-.00009;sun.shadow.radius=2.18
let seed=7961
export function rand(){seed=(16807*seed)%2147483647;return seed/2147483647}
export function texture(w:number,h:number,paint:(c:CanvasRenderingContext2D)=>void){
 let a=document.createElement('canvas');a.width=w;a.height=h;paint(a.getContext('2d')!)
 const t=new T.CanvasTexture(a);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t
}
// Maps use x,y for tangent-space normals; blue stores material roughness. One fetch supplies both.
export function surface(m:T.MeshStandardMaterial,key:string,w:number,h:number,normal=.5,fromGlb=false){
 m.map=sheet(key,w,h,true,!fromGlb)
 m.normalMap=sheet(key+'-n',w,h,false,!fromGlb)
 m.normalScale.set(normal,fromGlb?-normal:normal)
 m.onBeforeCompile=(s)=>{
  s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',`
   vec3 sampleN=texture2D(normalMap,vNormalMapUv).rgb;
   vec2 slope=(sampleN.xy*2.-1.)*normalScale;
   normal=normalize(tbn*vec3(slope,sqrt(max(.001,1.-dot(slope,slope)))));
   roughnessFactor=clamp(roughnessFactor*(.43+sampleN.z*.74),.08,1.);
  `)
 }
 m.customProgramCacheKey=()=>'PackedRoad1'
 return m
}
export const normalSurfaces:Record<string,[string,number,number,number]>={
 RoseAshlar:['masonry',3.65,3.65,.35],PearlGranite:['cut',1.27,1.27,.34],SmokedTrim:['cut',1.4,1.4,.44],
 ChiselStone:['cut',1.53,1.53,1.6],SillStone:['cut',1.55,1.55,.78],SeaBasalt:['cut',1.9,1.9,.42],
 Limestone:['clad',4.1,4.1,.3],Plaster:['cut',2.1,2.1,.24],G603:['masonry',3.2,3.2,.43],WarmTile:['cut',1.48,1.48,.4]
}
const treated=new WeakSet<T.Material>()
export const lights:{m:T.MeshStandardMaterial;hue:number;intensity:number}[]=[]
export function glow(m:T.MeshStandardMaterial,hue=0xffdfab,intensity=2){
 m.emissive.setHex(hue)
 m.emissiveIntensity=darkness.value*intensity
 const lamp={m,hue,intensity}
 lights.push(lamp)
 m.addEventListener('dispose',()=>{
  const i=lights.indexOf(lamp)
  if(i>=0)lights.splice(i,1)
 })
 return m
}
export function prepare(root:T.Object3D){
 root.traverse(o=>{
  if(!(o instanceof T.Mesh))return
  o.receiveShadow=o.castShadow=true
  for(const m of Array.isArray(o.material)?o.material:[o.material])prepareMaterial(m)
 })
 return root
}
function prepareMaterial(m:T.MeshStandardMaterial){
  if(treated.has(m))return
  treated.add(m)
  const data=normalSurfaces[m.name]
  if(data){
   const [key,w,h,n]=data
   surface(m,key,w,h,n,true)
   m.color.multiplyScalar(key==='setts'?2.7:1.9)
  }
  if(m.name==='SpotGlass')glow(m,0xffddac,2.4)
  if(m.name==='Brass'){m.metalness=.46;m.color.multiplyScalar(1.28)}
  if(m.name==='CoastalGlass'){m.color.setHex(0x28333f);m.roughness=.17;m.metalness=.47;m.envMapIntensity=1.67}
}
const skies=['day','rain','night'].map(name=>{
 const t=sheet('sky-'+name)
 t.mapping=T.EquirectangularReflectionMapping;t.wrapT=T.ClampToEdgeWrapping
 // Avoid mipmap derivative jump across the ±pi atan seam in rawSky.
 t.minFilter=T.LinearFilter;t.generateMipmaps=false
 return t
})
const rawSky=new T.Mesh(new T.SphereGeometry(3400,56,32),new T.ShaderMaterial({
 side:T.BackSide,depthWrite:false,uniforms:{skyMap:{value:skies[0]},offset:{value:0},gain:{value:new V(1,1,1)}},vertexShader:`
 varying vec3 direction;
 void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec3 direction; uniform sampler2D skyMap;uniform float offset; uniform vec3 gain;
 void main(){
 vec3 d=normalize(direction);
 vec2 uv=vec2(atan(d.z,d.x)*.15915494+.5+offset,asin(clamp(d.y,-1.,1.))*.31830988+.5);
 vec3 c=texture2D(skyMap,uv).rgb;
 vec3 radiance=c*gain;
 radiance=mix(vec3(.78,.858,.92)*gain,radiance,smoothstep(-.04,.118,d.y));
 gl_FragColor=vec4(radiance,1.);
 #include <colorspace_fragment>
 }`
}))
rawSky.renderOrder=1;world.add(rawSky)
let current=-1
export const wetness={value:0},darkness={value:0},clockTime={value:0}
export function light(m:number,t:number,nightSky?:T.Vector3){
 clockTime.value=t;rawSky.position.copy(cam.position)
 // Lock the shadow image to a grid on the plane normal to the sun.
 const dist=86/3072,eye=cam.position.clone(),right=new V().crossVectors(sunshine,cam.up).normalize(),up=right.clone().cross(sunshine)
 eye.z-=3
 for(const axis of [right,up]){const off=eye.dot(axis);eye.addScaledVector(axis,Math.round(off/dist)*dist-off)}
 sun.target.position.copy(eye);sun.position.copy(eye).addScaledVector(sunshine,96)
 if(m===current)return
 current=m
 const u=rawSky.material.uniforms
 u.skyMap.value=skies[m];u.offset.value=[.59473,.58154,.7827][m]-.5-Math.atan2(sunshine.z,sunshine.x)/(2*pi)
 if(m===2&&nightSky)u.gain.value.copy(nightSky)
 else u.gain.value.setScalar([1.36,.89,.077][m])
 world.environment=skies[m];world.environmentIntensity=[.55,.61,.077][m]
 world.environmentRotation.y=2*pi*u.offset.value
 wetness.value=+(m===1);darkness.value=+(m===2)
 sun.intensity=[3.36,.33,.19][m];sun.color.setHex([0xffeed4,0xe3e9ed,0x9ab4e4][m])
 ambient.intensity=[1.13,1.16,.255][m]
 fog.color.setHex([0xe0e9eb,0xa3b3b9,0x16253a][m]);fog.density=[.00115,.0035,.0040][m]
 for(const l of lights){l.m.emissive.setHex(l.hue);l.m.emissiveIntensity=m===2?l.intensity:0}
}
