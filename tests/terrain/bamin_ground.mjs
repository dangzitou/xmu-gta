// Make a temporary studio surface and precise planting points from the
// same filtered relief and shore profiles that the running game samples.
import {mkdir,writeFile} from 'node:fs/promises'
import {createServer} from 'vite'
const server=await createServer({
 configFile:false,server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true}
})
try{
 const {land,buildingPads}=await server.ssrLoadModule('/src/scene/xiangan.ts')
 const {rangePlan,glasshouse,tunnelFootprint,podCentres,greenhousePaths}=await server.ssrLoadModule('/src/scene/baminPads.ts')
 const {polygonDistance}=await server.ssrLoadModule('/src/scene/landform.ts')
 const pads=Object.fromEntries(buildingPads.map(p=>[p.id,p.height]))
 const pond=land.waters.find(w=>w.name==='天鹅池')
 if(Math.abs(pond.level+.24-pads.Lakeside)>.001)throw Error('Check the Lakeside pad against Swan Pond')
 const waters=land.waters.filter(w=>w.points.some(([x,z])=>x>550&&x<1130&&z< -554&&z> -1220))
  .map(({points,level})=>({points:points.map(([x,z])=>[x,-z]),level}))
 // Allow the studio camera to see past both ends of the range.
 const grid=[],origin=[400,554]
 for(let x=origin[0];x<=1130;x+=2){
  const row=[]
  for(let w=origin[1];w<=1360;w+=2)row.push(+land.height(x,-w).toFixed(3))
  grid.push(row)
 }
 let seed=41729
 const random=()=>((seed=seed*16807%2147483647)-1)/2147483646
 const planting=[]
 for(const [l,r,a,b,n] of [[822,1098,647,933,820],[657,889,1087,1204,247],[677,699,883,1012,50]]){
  for(let i=0;i<n;i++){
   const x=Math.round(l+(r-l)*random()),w=Math.round(a+(b-a)*random())
   if(buildingPads.some(({id,bounds:[x0,x1,z0,z1],outline})=>
    id!=='Glasshouse'&&id!=='GrowTunnel'&&x>=x0-4&&x<=x1+4&&-w>=z0-4&&-w<=z1+4&&(!outline||polygonDistance(x,-w,outline)<=4)))continue
   if(land.roadDistance(x,-w)<3||land.waters.some(basin=>basin.distance(x,-w,5)<5))continue
   if(planting.some(([u,v])=>(u-x)**2+(v-w)**2<54))continue
   if(x<795&&w>1040&&w<1157||x<840&&w>885&&w<945||x>893&&x<935&&w>766&&w<809)continue
   planting.push([x,w,land.height(x,-w)])
  }
 }
 // Thin only after scattering. Removing a seed early changes later neighbours,
 // tree species and orientations across the whole hillside.
 const pods=podCentres.map(([x,z])=>[x,-z,land.height(x,z)])
 const clear=planting.map(([x,w])=>polygonDistance(x,-w,glasshouse)<3.3||
    polygonDistance(x,-w,tunnelFootprint)<3.3||
    pods.some(([u,v])=>Math.hypot(x-u,w-v)<4.8))
 const shore=pond.points.map(([x,z])=>[x,-z,land.height(x,z)])
 await mkdir('.work',{recursive:true})
 await writeFile('.work/bamin-ground.json',JSON.stringify({grid,origin,pads,waters,shore,planting,clear,glasshouse,tunnelFootprint,pods,paths:greenhousePaths,level:pond.level,rangePlan}))
 console.log({pads,trees:clear.filter(remove=>!remove).length,shore:shore.length})
}finally{await server.close()}
