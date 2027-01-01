// Horizontal coordinates are in metres. Each campus supplies its own local
// relief grid and vector features. Neither longitude nor latitude enters WebGL.
export type Point = readonly [number,number]
export type Road = {name:string,width:number,points:readonly Point[],bridge?:boolean}
export type Water = {name:string,points:readonly Point[],level?:number}
export type Pad = {
 id:string,bounds:readonly [number,number,number,number],
 outline?:readonly Point[]
 height:number,transition:number,roadBlend?:number,sharedGrade?:boolean
}
export type CampusSurvey = {
 id:'xiangan'|'siming'|'malaysia'
 fringe?:number
 boundary:readonly Point[]
 roads:readonly Road[]
 waters:readonly Water[]
 relief:(x:number,z:number)=>number
 roadGrade:(x:number,z:number)=>number
 pads:readonly Pad[]
}
export function smooth(t:number){
 t=Math.min(1,Math.max(0,t))
 return t*t*(3-2*t)
}
export const mix=(a:number,b:number,t:number)=>a+(b-a)*t

function distance2(x:number,z:number,a:Point,b:Point){
 const dx=b[0]-a[0],dz=b[1]-a[1],u=x-a[0],v=z-a[1]
 const t=Math.max(0,Math.min(1,(dx*u+dz*v)/(dx*dx+dz*dz||1)))
 return (u-t*dx)**2+(v-t*dz)**2
}

// Distance is negative on the inside. One pass handles concave shores as well
// as campus fences; horizontal edges are never divided by zero.
export function polygonDistance(x:number,z:number,points:readonly Point[]){
 let inside=false,min=Infinity
 for(let i=0,j=points.length-1;i<points.length;j=i++){
  const a=points[j],b=points[i]
  if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])inside=!inside
  min=Math.min(min,distance2(x,z,a,b))
 }
 return Math.sqrt(min)*(inside?-1:1)
}

export function createLandform(pack:CampusSurvey){
 // Use a small spatial index instead of testing every street at every vertex.
 type Edge={a:Point,b:Point,half:number}
 const roads=new Map<number,Edge[]>(),size=48
 const cell=(x:number,z:number)=>Math.floor(x/size)*4096+Math.floor(z/size)
 // Index the entire foundation skirt, not just the slab. Candidate
 // order must match the authored pad list when adjacent skirts overlap.
 const padCells=new Map<number,Pad[]>(),empty:readonly Pad[]=[]
 for(const pad of pack.pads){
  const [l,r,a,b]=pad.bounds,t=pad.transition
  for(let i=Math.floor((l-t)/size);i<=Math.floor((r+t)/size);i++)
   for(let j=Math.floor((a-t)/size);j<=Math.floor((b+t)/size);j++){
    const key=i*4096+j
    if(!padCells.has(key))padCells.set(key,[])
    padCells.get(key)!.push(pad)
   }
 }
 const verge=19
 for(const road of pack.roads){
  const half=road.width/2,pad=half+verge+1
  for(let i=1;i<road.points.length;i++){
   const a=road.points[i-1],b=road.points[i],edge={a,b,half}
   for(let x=Math.floor((Math.min(a[0],b[0])-pad)/size);x<=(Math.max(a[0],b[0])+pad)/size;x++)
    for(let z=Math.floor((Math.min(a[1],b[1])-pad)/size);z<=(Math.max(a[1],b[1])+pad)/size;z++){
     const key=x*4096+z
     if(!roads.has(key))roads.set(key,[])
     roads.get(key)!.push(edge)
    }
  }
 }
 function roadDistance(x:number,z:number){
  const group=roads.get(cell(x,z))
  let d=Infinity
  if(group)for(const e of group)d=Math.min(d,Math.sqrt(distance2(x,z,e.a,e.b))-e.half)
  return d
 }
 const waters=pack.waters.map(w=>{
  const xs=w.points.map(p=>p[0]),zs=w.points.map(p=>p[1])
  // Estimate a still-water datum from the lower quartile of the shore.
  // A measured datum can override this for each independent basin.
  const heights=w.points.map(([x,z])=>pack.roadGrade(x,z)).sort((a,b)=>a-b)
  // Keep through roads dry without letting the nearest lake change a
  // bridge's vertical alignment. Bound the inferred datum by each crossing.
  let level=heights[Math.floor(heights.length*.25)]-.85
  for(const road of pack.roads)if(road.bridge){
   for(let i=1;i<road.points.length;i++){
    const [x,z]=road.points[i-1],[u,v]=road.points[i]
    const n=Math.ceil(Math.hypot(x-u,z-v))
    for(let j=0;j<=n;j++){
     const a=mix(x,u,j/n),b=mix(z,v,j/n)
     if(polygonDistance(a,b,w.points)<road.width/2)
      level=Math.min(level,pack.roadGrade(a,b)-.85)
    }
   }
  }
  level=w.level??level
  const l=Math.min(...xs),r=Math.max(...xs),a=Math.min(...zs),b=Math.max(...zs)
  return {...w,level,distance(x:number,z:number,reach:number){
   return x<l-reach||x>r+reach||z<a-reach||z>b+reach?Infinity:polygonDistance(x,z,w.points)
  }}
 })
 // The coarsest 8 m cells can span both a landing and the channel bed.
 // Extend the abutment past that footprint, tapering its top into the road.
 const apron=10
 const bridges=pack.roads.filter(road=>road.bridge).flatMap(({points,width,name})=>
  points.slice(1).map(([x1,z1],i)=>{
   const [x,z]=points[i]
   const length=Math.hypot(x1-x,z1-z)
   const dx=(x1-x)/length,dz=(z1-z)/length,half=width/2
   function point(t:number,r:number,h=0){
    const a=x+dx*t-dz*r,b=z+dz*t+dx*r
    return [a,pack.roadGrade(a,b)+h,b] as [number,number,number]
   }
   const n=Math.ceil(length/2.6)
   const sections=Array.from({length:n+3},(_,i)=>{
    const t=i===0?-apron:i===n+2?length+apron:length*((i-1)/n)
    const h=i===0||i===n+2?-.35:.003
    return {t,left:point(t,-half,h),right:point(t,half,h),
     depth:i<=1||i>=n+1?1.65:.38}
   })
   return {name,length,half,dx,dz,x,z,point,sections,
    along:(u:number,v:number)=>(u-x)*dx+(v-z)*dz,
    across:(u:number,v:number)=>(v-z)*dx-(u-x)*dz}
  }))
 function onBridge(x:number,z:number){
  return bridges.some(b=>Math.abs(b.across(x,z))<=b.half&&b.along(x,z)>=0&&b.along(x,z)<=b.length)
 }
 // Match the diagonal from this section's right edge to the next left edge.
 // The caller takes the upper surface where an apron enters the bank.
 function deckHeight(x:number,z:number){
  for(const b of bridges){
   const r=b.across(x,z),t=b.along(x,z)
   if(Math.abs(r)>b.half||t< -apron||t>b.length+apron)continue
   const n=b.sections.length-3
   const i=t<0?0:t>=b.length?n+1:1+Math.floor(t*n/b.length)
   const a=b.sections[i],c=b.sections[i+1]
   const u=(t-a.t)/(c.t-a.t),v=.5+r/(2*b.half)
   const p=a.left[1],q=a.right[1],s=c.left[1],w=c.right[1]
   return u+v<=1?p+(s-p)*u+(q-p)*v:w+(q-w)*(1-u)+(s-w)*(1-v)
  }
 }
 function height(x:number,z:number,underDeck=false){
  const d=roadDistance(x,z)
  const grade=pack.roadGrade(x,z)
  let y=mix(grade,pack.relief(x,z),smooth((d-1)/verge))
  // A smooth skirt around the surveyed foundation keeps the building rigid.
  let sharedSum=0,sharedWeight=0,fixed:number|undefined
  for(const pad of padCells.get(cell(x,z))??empty){
   const [l,r,a,b]=pad.bounds
   const dx=Math.max(l-x,0,x-r),dz=Math.max(a-z,0,z-b)
   if(dx>pad.transition||dz>pad.transition)continue
   // Keep the bounds as a broad phase for narrow, rotated foundations.
   const distance=pad.outline?Math.max(0,polygonDistance(x,z,pad.outline)):Math.sqrt(dx*dx+dz*dz)
   if(pad.sharedGrade){
    // Close terraces use inverse distance to the exposed edges. A narrow
    // gap on one side need not shorten the ramp on the opposite side.
    if(distance===0)fixed=pad.height
    else if(distance<pad.transition){
     const weight=(1-smooth(distance/pad.transition))/distance
     sharedSum+=pad.height*weight
     sharedWeight+=weight
    }
   }else{
    // Optional setback preserves the full road grade through tight corners.
    y=mix(y,pad.height,(1-smooth(distance/pad.transition))*
     (pad.roadBlend?smooth((d-.25)/pad.roadBlend):1))
    // Keep rigid surveyed foundations level even if a sharedGrade ramp reaches them.
    if(distance===0&&!pad.roadBlend)fixed=pad.height
   }
  }
  if(fixed!==undefined)y=fixed
  else if(sharedWeight&&d>.25){
   // The underlying relief acts as a sample 24 m away. Increase its
   // weight at road edges to meet the unchanged carriageway smoothly.
   const ground=1/24+(1-smooth(d/24))/(d-.25)
   y=(y*ground+sharedSum)/(ground+sharedWeight)
  }
  let bankWeight=smooth((d-.5)/4)
  if(underDeck&&bankWeight<1)for(const b of bridges){
   const offset=Math.abs(b.across(x,z))
   if(offset>b.half+5)continue
   const t=b.along(x,z)
   // Leave an intact landing at both ends. Otherwise one-metre triangles
   // that straddle an angled abutment pull the approach below the deck.
   const inset=Math.min(t,b.length-t)
   bankWeight=Math.max(bankWeight,smooth((inset-1.42)/1.25))
  }
  if(!bankWeight)return y
  // Independent lakes may differ in height. Blend their skirts, giving
  // priority to the closest bank without switching heights at a bisector.
  let sum=0,weights=0,nearest=Infinity
  for(const water of waters){
   const distance=water.distance(x,z,32)
   if(distance>=32)continue
   const plane=water.level
   // A road can sit below its neighbouring reservoir. Keep the half-metre
   // shoulder intact, then raise a narrow bank where the two profiles meet.
   if(distance<2&&grade<plane+.12&&bankWeight<1){
    const berm=smooth((d-.5)/.65)*smooth((plane+.12-grade)/.12)
    bankWeight=Math.max(bankWeight,berm*(1-smooth(distance/2)))
   }
   const bank=plane+.24+Math.min(0,distance*.42)
   const bed=mix(Math.max(plane-2.8,bank),Math.max(y,plane+.24),smooth(distance/18))
   const weight=(1-smooth(distance/32))/(.01+Math.max(0,distance)**2)
   sum+=bed*weight
   weights+=weight
   nearest=Math.min(nearest,distance)
  }
  if(weights)y=mix(y,sum/weights,(1-smooth((nearest-18)/14))*bankWeight)
  return y
 }
 function blocked(x:number,z:number,r:number){
  if(!Number.isFinite(x)||!Number.isFinite(z)||polygonDistance(x,z,pack.boundary)>(pack.fringe??0)-r)return '校区边界'
  for(const b of bridges){
   const t=b.along(x,z)
   if(t>=-r&&t<=b.length+r&&Math.abs(Math.abs(b.across(x,z))-b.half)<r+.14)return '桥栏'
  }
  if(roadDistance(x,z)<=-r)return ''
  for(const w of waters)if(w.distance(x,z,r)<r)return w.name
  return ''
 }
 return {height,waters,blocked,roadDistance,bridges,onBridge,deckHeight}
}
