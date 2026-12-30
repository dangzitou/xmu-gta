import assert from 'node:assert/strict'
import {Box3,Raycaster,Vector3} from 'three'

// The 58 cm square arcade plinths straddle the paving and the lower grass.
// Use the wall records only to locate each support. Raycast the masonry from below.
function checkArcade(root,terrain,level){
 const walls=root.userData.iwWalls,piers=[]
 root.traverse(o=>{if(o.material?.name==='CampusPiers')piers.push(o)})
 terrain.update(root.position.x,root.position.z)
 const up=new Raycaster(new Vector3(),new Vector3(0,1,0),0,.5)
 const gaps=[]
 let count=0
 for(let i=0;i<walls.length;i+=6){
  const [x,z,w,d,a]=walls.slice(i,i+6)
  if(Math.abs(w-.58)>.001||Math.abs(d-.58)>.001)continue
  count++
  const c=Math.cos(a),s=Math.sin(a)
  let gap=-Infinity
  for(const dx of [-.2,0,.2])for(const dz of [-.2,0,.2]){
   const u=x+dx*c-dz*s,v=z-dx*s-dz*c,y=level(u,v)
   up.ray.origin.set(u,y-.25,v)
   const hit=up.intersectObjects(piers,false)[0]
   assert.ok(hit,'missing IW06 plinth at '+u+','+v)
   gap=Math.max(gap,hit.point.y-y)
  }
  if(gap>.002)gaps.push([x,z,gap])
 }
 assert.equal(count,44,'IW06 arcade supports')
 assert.deepEqual(gaps,[],'floating IW06 plinths (x, z, gap in m)')
}

// The high edge of IW03's grass bank should disappear into the hill along
// its entire width. Check the return even where walking is blocked.
function checkCrest(surfaces,top,terrain){
 const edge=new Box3(),p=new Vector3()
 for(const mesh of surfaces){
  if(mesh.material.name!=='IW_Grass')continue
  const pos=mesh.geometry.attributes.position
  for(let i=0;i<pos.count;i++){
   p.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld)
   if(p.y<top-.002)continue
   edge.expandByPoint(p)
   assert.ok(p.y<=terrain.sample(p.x,p.z),'exposed IW03 bank at '+p.x+','+p.z)
  }
 }
 assert.ok(edge.max.x-edge.min.x>90,'missing IW03 crest')
}

// Compare the packed mesh with the playable surface, independently of iwFloors.
// +Z points east. The tiled roof excludes the apron, gallery and planted bank.
export function checkWestSlope(district,terrain,{level,obstacle}){
 const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
 const probes=[]
 for(const id of ['IW03','IW06']){
  const root=district.children.find(o=>o.name.startsWith(id+'_'))
  assert.ok(root,'missing '+id)
  const roof=new Box3(),area=new Box3(),surfaces=[]
  root.traverse(o=>{
   if(o.material?.name==='CampusTiles')roof.expandByObject(o,true)
   if(o.material?.name==='IW_Paving'||o.material?.name==='IW_Grass'){
    area.expandByObject(o,true)
    surfaces.push(o)
   }
  })
  const east=roof.max.z,{min,max}=area
  assert.ok(Number.isFinite(east)&&max.z>east,id+' missing eastern approach')
  // Place the 1 m terrain grid under this plot. Stagger samples off cell edges.
  const cx=(min.x+max.x)/2,cz=(east+max.z)/2
  terrain.update(cx,cz)
  let hard=0,bank=0,buried=0,walkable=0,minGap=Infinity,maxError=0,probe
  for(let x=Math.ceil(min.x)+.25;x<max.x;x+=.5)for(let z=Math.ceil(east)+.25;z<max.z;z+=.5){
   ray.ray.origin.set(x,max.y+1,z)
   const hit=ray.intersectObjects(surfaces,false)[0]
   if(!hit)continue
   assert.ok(Math.max(Math.abs(x-cx),Math.abs(z-cz))<96,'outside terrain sampler')
   const y=hit.point.y,ground=terrain.sample(x,z),floor=level(x,z)
   const paved=hit.object.material.name==='IW_Paving'
   if(paved){
    hard++
    // The pads are designed to sit 6 cm below the paving.
    minGap=Math.min(minGap,y-ground)
    assert.ok(Math.abs(y-ground-.06)<.002,id+' paving gap at '+x+','+z)
   }
   if(obstacle(x,z,.43,floor))continue
   walkable++
   if(paved)probe??={id,x,z}
   else if(ground>y)buried++
   else bank++
   const error=Math.abs(floor-Math.max(y,ground))
   maxError=Math.max(maxError,error)
   assert.ok(error<.002,id+' foot error '+error+' m at '+x+','+z)
  }
  assert.ok(probe&&hard>100&&walkable>100,id+' missing walkable approach')
  if(id==='IW03'){
   assert.ok(bank>100&&buried>100,'grass must meet the hillside')
   checkCrest(surfaces,max.y,terrain)
  }else checkArcade(root,terrain,level)
  probes.push(probe)
  console.log({id,east,hard,bank,buried,walkable,minGap,maxError})
 }
 return probes
}
