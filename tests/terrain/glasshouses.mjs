import assert from 'node:assert/strict'
import { Raycaster, Vector3 } from 'three'

// Independent of the generated collision plan. OSM ways 1503330503,
// 1503330507–1503330517 and 1503330502 (© OpenStreetMap contributors, ODbL).
export const glasshouseCenters=[
 [909.7,-869.7],[898.3,-879.1],[898,-871],[889.5,-879.6],[889.3,-871.3],
 [881.7,-879.6],[881.3,-871.3],[873.4,-879.3],[872.5,-871.3],
 [864.6,-879.7],[864.7,-871.7],[864.9,-864],[915.375,-908.275]
]

export function glasshouseContacts(plot,outlines,pads,{level,obstacle}){
 assert.equal(outlines.length,glasshouseCenters.length)
 const up=new Raycaster(new Vector3(),new Vector3(0,1,0),0,3)
 const down=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,8)
 const shells=[],contacts=[]
 plot.traverse(node=>{
  if(node.isMesh&&/ClimatePod|GlassRange|GrowTunnel/.test(node.name))shells.push(node)
 })
 for(const [i,[cx,cz]] of glasshouseCenters.entries()){
  const tunnel=i===outlines.length-1,pod=i>0&&!tunnel
  const ring=outlines[i],grade=level(cx,cz),top=tunnel?4.65:pod?3.58:6.45
  if(!pod)assert.ok(Math.abs(grade-(tunnel?pads.GrowTunnel:pads.Glasshouse))<.01,'grade '+i)
  assert.ok(obstacle(cx,cz,.43,2),'missing glasshouse wall '+i)
  assert.equal(obstacle(cx,cz,.43,top+.15),'','wall above roof '+i)
  // Search across the main roof, whose centre may fall in a valley.
  const span=i?0:4
  let ridge=-Infinity
  for(let dx=-span;dx<=span;dx+=.25){
   down.ray.origin.set(cx+dx,grade+8,cz)
   const hit=down.intersectObjects(shells,false)[0]
   if(hit)ridge=Math.max(ridge,hit.point.y-grade)
  }
  assert.ok(Math.abs(ridge-top)<.35,'glasshouse roof '+[i,ridge])
  // Both flanks of the single arch descend from the centre ridge.
  if(tunnel)for(const dx of [-4,4]){
   down.ray.origin.set(cx+dx,grade+8,cz)
   const hit=down.intersectObjects(shells,false)[0]
   assert.ok(hit&&hit.point.y>grade+2&&hit.point.y<grade+ridge-.4,'tunnel arch '+dx)
   const {material,castShadow}=hit.object
   assert.equal(material.name,'GardenFilm')
   assert.ok(material.transparent&&!material.depthWrite&&!castShadow,'opaque tunnel cover')
   assert.ok(Math.abs(material.opacity-.84)<.01,'tunnel film opacity')
  }
  assert.ok(ring.length>=3,'empty footprint '+i)
  for(const [j,[x,z]] of ring.entries()){
   const [u,v]=ring[(j+1)%ring.length],dx=u-x,dz=v-z
   const side=Math.sign(dz*(x-cx)-dx*(z-cz))/Math.hypot(dx,dz)
   const point=(d,t=.5)=>[x+t*dx+dz*side*d,z+t*dz-dx*side*d]
   // A player radius plus the 5 cm rim. The round pods must leave
   // their corners free, even while the straight wall is solid.
   assert.ok(obstacle(...point(.45),.43),'porous edge '+[i,j])
   assert.equal(obstacle(...point(.55),.43),'','blocked shoulder '+[i,j])
   // Sample each quadrant and both ends of each long wall. Measure
   // the underside of the actual instance, not the shared mesh bounds.
   if(pod&&j%Math.ceil(ring.length/4))continue
   for(const t of pod?[.5]:[.04,.5,.96]){
    // 10 cm distinguishes a reversed main-axis tilt at either end.
    const [ox,oz]=point(.10,t)
    up.ray.origin.set(ox,grade-3,oz)
    assert.equal(up.intersectObjects(shells,false).length,0,'oversize glasshouse base '+[i,j])
    const [a,b]=point(-.10,t)
    up.ray.origin.set(a,grade-3,b)
    const hit=up.intersectObjects(shells,false)[0]
    assert.ok(hit,'missing glasshouse base '+[i,a,b])
    contacts.push([a,b,hit.point.y])
   }
  }
 }
 for(let x=859;x<=902;x+=.25)
  assert.equal(obstacle(x,-875.4,.43),'','blocked glasshouse aisle '+x)
 for(let z=-924;z<=-892;z+=.25)
  assert.equal(obstacle(909.5,z,.43),'','blocked south side of tunnel '+z)
 return contacts
}
