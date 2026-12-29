// Local silhouette and clothing study. Do not use this inspection lens or
// these temporary material overrides as evidence of normal gameplay cost.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {createServer} from 'vite'
import {enterSolo,launchBrowser,fixedClock,sampleFrames} from './arrivalBrowser.mjs'

const out = '.work/arrival-looks'
await mkdir(out,{recursive:true})
const server = await createServer({server:{host:'127.0.0.1',port:0,open:false}})
let browser
try {
  await server.listen()
  browser = await launchBrowser()
  const page = await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1})
  const errors = []
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(fixedClock,60)
  await page.addInitScript(sampleFrames)
  await page.goto(server.resolvedUrls.local[0])
  await enterSolo(page)
  await page.waitForFunction(()=>window.readyForFrame?.(),null,{polling:50,timeout:90000})
  await page.evaluate(()=>window.advance(3))
  await page.keyboard.press('k')
  await page.evaluate(()=>{
    const slot = 'jingxian1', state = JSON.parse(localStorage.getItem(slot))
    localStorage.setItem(slot,JSON.stringify({...state,x:10.25,z:19.95,lx:9.836,lz:20.27,yaw:.43}))
  })
  await page.keyboard.press('l')
  await page.evaluate(()=>window.advance(60))
  await page.keyboard.press('e')
  await page.evaluate(()=>window.advance(109))
  await page.waitForLoadState('networkidle')
  await page.evaluate(async()=>{
    const {world,cam,renderer,loader} = await import('/src/scene/engine.ts')
    // Recover the rest coordinate frame from a fresh, unposed skin. The
    // quantised position range and origin differ between the two exports.
    const actors = []
    for (const [name,file] of [['Arrival_Near','Arrival'],['Zhi_Near','Welcome']]) {
      const mesh = world.getObjectByName(name)
      if (!mesh?.visible || !mesh.isSkinnedMesh) throw Error(name+' not visible')
      const {scene} = await loader.loadAsync('/char/'+file+'.glb')
      scene.updateMatrixWorld(true)
      const rest = scene.getObjectByName(name).skeleton
      const bind = rest.bones[0].matrixWorld.clone().multiply(rest.boneInverses[0])
      actors.push({mesh,bind,geo:mesh.geometry,mat:mesh.material})
    }
    const centre = world.getObjectByName('RailGrip').getWorldPosition(cam.position.clone())
    centre.y -= .04
    cam.position.copy(centre)
    cam.position.x -= .94
    cam.position.z += 3.4
    cam.position.y += .21
    cam.lookAt(centre)
    cam.fov = 36
    cam.updateProjectionMatrix()
    // All six views share one animation sample, campus, lighting and lens.
    window.study = (style,clay)=>{
      for (const {mesh,bind,geo,mat} of actors) {
        if (mesh.geometry!==geo) mesh.geometry.dispose()
        if (mesh.material!==mat) mesh.material.dispose()
        mesh.geometry = geo
        mesh.material = mat
        if (style!=='B') {
          const copy = mesh.geometry = geo.clone(), inv = bind.clone().invert()
          const pos = geo.attributes.position, p = cam.position.clone()
          const xyz = new Float32Array(pos.count*3)
          const smooth = v => { const k = Math.min(1,Math.max(0,v)); return k*k*(3-2*k) }
          const bold = style==='C'
          for (let i=0;i<pos.count;i++) {
            p.fromBufferAttribute(pos,i).applyMatrix4(bind)
            const head = smooth((p.y-1.47)/.10)
            const shoulder = smooth((p.y-1.18)/.18)*smooth((1.5-p.y)/.075)
            const jaw = Math.exp(-(((p.y-1.554)/.036)**2))
            const cloth = smooth((p.y-.94)/.09)*smooth((1.47-p.y)/.09)
            const size = bold?.145:-.038
            p.x *= 1+size*head+(bold?.085:-.028)*shoulder-(bold?.055:.017)*jaw
            p.z *= 1+size*head+(bold?.045:-.02)*cloth
            p.y += (p.y-1.5)*head*size*.75
            if (!bold) p.x += head*.0025*Math.sin(p.y*28)
            p.applyMatrix4(inv).toArray(xyz,3*i)
          }
          // Meshopt can interleave positions with other attributes. Clone
          // without a shared buffer to obtain a standalone BufferAttribute.
          const attribute = pos.isInterleavedBufferAttribute ? pos.clone() : pos
          copy.setAttribute('position',new attribute.constructor(xyz,3,false))
          copy.deleteAttribute('normal')
          copy.computeVertexNormals()
          copy.computeBoundingSphere()
          const color = copy.attributes.color
          for (let i=0;i<color.count;i++) {
            const r=color.getX(i),g=color.getY(i),b=color.getZ(i)
            const l=.3*r+.55*g+.15*b
            const tint = x => Math.min(1,Math.max(0,l+(x-l)*(bold?1.28:.83)))
            color.setXYZ(i,tint(r),tint(g),tint(b))
          }
        }
        if (clay) {
          mesh.material=mat.clone()
          mesh.material.vertexColors=false
          mesh.material.color.setHex(0xb8babd)
          mesh.material.roughness=.78
        }
      }
      window.renderSample=true
      renderer.render(world,cam)
      window.renderSample=false
      return renderer.domElement.toDataURL('image/jpeg',.87).split(',')[1]
    }
  })
  const variants=process.argv.slice(2)
  for (const style of ['B','A','C']) for (const clay of [false,true]) {
    if (variants.length && !variants.includes(style)) continue
    const image=await page.evaluate(([s,c])=>window.study(s,c),[style,clay])
    const name=style+(clay?'-clay':'')+'.jpg'
    await writeFile(out+'/'+name,Buffer.from(image,'base64'))
    console.log(name)
  }
  assert.deepEqual(errors,[])
} finally {
  await browser?.close()
  await server.close()
}
