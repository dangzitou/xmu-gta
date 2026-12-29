import {createServer} from 'vite'
import {writeFile} from 'node:fs/promises'

const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},
 optimizeDeps:{noDiscovery:true}})
try{
 const load=id=>server.ssrLoadModule('/src/scene/'+id+'.ts')
 const {land,buildingPads}=await load('xiangan')
 const {siyuanCourt}=await load('northCoreSite')
 const {polygonDistance}=await load('landform')
 const annex=process.argv.includes('--siyuan')
 const xs=[],ys=[],vertices=[],slots=[]
 const grades=Object.fromEntries(buildingPads.map(p=>[p.id,p.height]))
 const [south,north,east,west,step]=annex?[200,620,900,1280,1]:[-280,780,330,1500,4]
 for(let x=south;x<=north;x+=step)xs.push(x)
 for(let w=east;w<=west;w+=step)ys.push(w)
 for(const x of xs)for(const w of ys){
  const h=land.height(x,-w)
  const plaza=annex?polygonDistance(x+.5,-w-.5,siyuanCourt)<=0:(x>=330&&x<=492&&w>736&&w<997)
  vertices.push([x,w,h])
  slots.push(land.roadDistance(x,-w)<=0?1:plaza?2:0)
 }
 await writeFile(annex?'.work/siyuan-proof.json':'.work/north-proof.json',JSON.stringify({vertices,slots,n:ys.length,grades}))
}finally{await server.close()}
