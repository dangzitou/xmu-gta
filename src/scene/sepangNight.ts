import { dormGarden } from './sepangArcades'
import { canteenLights, upperBay } from './sepangCanteen'
import * as T from 'three'
import { plans, floor, palms } from './sepangSite'
import { forecourt } from './sepangGardens'

// One texel spans 0.69 m. Red is the projected spill at grade, green is
// the height of the nearest roof edge. Both use the local survey frame.
const size = 1024, span = 704, step = span / size, minX = -32, minZ = -280

export function nightMap(models: T.Object3D[]) {
  const bytes = new Uint8Array(size * size * 2)
  const points: number[] = []
  function pool(x: number, z: number, r: number, strength: number) {
    const cx = (x - minX) / step - .5, cy = (z - minZ) / step - .5, reach = r / step
    for (let j = Math.max(0, Math.ceil(cy - reach)); j <= cy + reach && j < size; j++) {
      for (let i = Math.max(0, Math.ceil(cx - reach)); i <= cx + reach && i < size; i++) {
        const d = ((i - cx) ** 2 + (j - cy) ** 2) / (reach * reach)
        if (d >= 1) continue
        const id = 2 * (j * size + i)
        const v = strength * (1 - d) ** 2 / (1 + 3 * d)
        bytes[id] = Math.min(255, bytes[id] + Math.round(v * 255))
      }
    }
  }
  // Recover cornice heights from the loaded meshes. The wings have different
  // floor counts and roof shapes. A fixed height misses both the gables and A3.
  for (const scene of models) {
    scene.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      const name = o.material.name
      if (name !== 'CampusTiles' && name !== 'CampusLamp') return
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
      const box = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld) as T.Box3
      const { min, max } = box
      const p = box.getCenter(new T.Vector3())
      if (name === 'CampusLamp') {
        // Standalone arcade lanterns. Larger groups are laid out by bay below.
        if (max.x - min.x < 1 && max.z - min.z < 1) {
          pool(p.x, p.z, 5.1, .92)
          points.push(p.x, min.y - .03, p.z)
        }
        return
      }
      if (min.y < 8 || max.x - min.x < 8 || max.z - min.z < 8) return
      const from = Math.max(0, Math.floor((min.x - minX - 1) / step))
      const end = Math.min(size, Math.ceil((max.x - minX + 1) / step))
      for (let j = Math.max(0, Math.floor((min.z - minZ - 1) / step)); j < size && minZ + j * step < max.z + 1; j++) {
        for (let i = from; i < end; i++) bytes[2 * (j * size + i) + 1] = Math.round(min.y * 5)
      }
    })
  }
  // The two covered elevations share the building's footprint. The last
  // 30 cm of each dimension are the clearance in the exported collision box.
  for (const plan of plans) {
    for (const [x, z, d, w] of plan.walls) {
      if (w < 8 || d < 8) continue
      const front = plan.labels.find(([, a, b]) => b === z && Math.abs(x - d / 2 - 2.91 - Number(a)) < .001)
      if (!front) continue
      const count = Math.round((w - .3) / 4)
      for (const sign of [-1, 1]) {
        const edge = x + sign * (d / 2 - .15)
        for (let i = 0; i < count; i++) {
          const bay = z + 4 * (i - (count - 1) / 2)
          pool(edge + sign * 1.42, bay, 5.5, .68)
        }
        pool(edge + sign * 4.2, z, 9, .74)
        if (front[0] === 'A3')
          for (const u of [-7, 0, 7]) pool(edge + sign * 6.9, z + u, 5.8, .79)
      }
    }
  }
  for (const [x, z] of palms)
    if (x <= 150 && Math.abs(Math.abs(z + .137 * x) - 17) < .01) pool(x, z, 5.7, .62)
  for (const { name, x, z } of forecourt) {
    if (name !== 'Lamp_Lawn') continue
    pool(x, z, 4.7, 1.05)
    points.push(x, floor(x, z) + .61, z)
  }
  for (const [x, z] of canteenLights) {
    pool(x, z, 6.2, .82)
    points.push(x, floor(x, z) + 3.96, z)
  }
  for (const { name, x, z } of dormGarden) {
    if (name !== 'Lamp_Lawn') continue
    // Keep a little spill between the lamps either side of each crossing.
    pool(x, z, 7.5, 1.05)
    points.push(x, floor(x, z) + .61, z)
  }
  for (const z of [-14, -6, 6, 14]) {
    pool(0, z, 8.4, 1.2)
    for (const side of [-1, 1]) points.push(.72 * side, 5.89, z)
  }
  for (const z of [-5, 5]) pool(-4.2, z, 6.2, .41)
  for (const z of [-10, -3, 3, 10]) {
    pool(0, z, 8.6, .63)
    points.push(0, 5.89, z)
  }
  const map = new T.DataTexture(bytes, size, size, T.RGFormat)
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  return { map, points }
}

// Match the colour of the rendered stone and wood instead of painting
// white disks on top of the paving. Window blinds keep their existing mask.
const ground = `
  float pool=texture2D(spill,lightUV).r;
  totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.32,.77,.32)*pool;
`

const trunk = `
  float pool=texture2D(spill,lightUV).r;
  float fade=1.-smoothstep(1.,10.,localMetres.y);
  float side=.55+.4*(normal*mat3(viewMatrix)).z;
  totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.42,.85,.35)*pool*fade*side;
`

const figure = `
  float pool=texture2D(spill,lightUV).r;
  float grazing=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
  totalEmissiveRadiance+=diffuseColor.rgb*(vec3(.12,.11,.09)+vec3(.79,.46,.19)*pool);
  totalEmissiveRadiance+=vec3(.13,.08,.04)*grazing*grazing*(.33+.72*pool);
`

const stone = `
  vec2 wash=texture2D(spill,lightUV).rg;
  float h=localMetres.y;
  float gate=1.-smoothstep(2.2,3.,abs(localMetres.x));
  float portico=1.-smoothstep(9.,11.,abs(localMetres.z+22.));
  portico*=1.-smoothstep(2.8,4.5,abs(abs(localMetres.x-198.)-14.));
  float head=mix(6.2,11.,portico);
  float lower=1.-smoothstep(head,head+2.5,h);
  float fromFloor=exp(-.48*abs(h-mix(2.1,4.5,portico)));
  float down=exp(-.81*abs(h-head));
  vec3 wall=normal*mat3(viewMatrix);
  float facing=.59+.32*wall.z+.1*abs(wall.x)+.43*max(0.,wall.y);
  float columns=wash.x*lower*(.38+.94*fromFloor+.69*down);
  float under=wash.y*51.-h;
  float eaves=step(.12,wash.y)*exp(-1.22*abs(under-.42));
  float end=abs(localMetres.z+22.);
  float wide=1.-smoothstep(23.5,24.8,end);
  float hall=wide*(1.-smoothstep(13.95,14.65,abs(localMetres.x-198.)));
  float axis=mix(localMetres.z,localMetres.x,step(.5,abs(wall.z)));
  float bay=abs(fract(axis*.25+.5)-.5)*4.;
  float pilaster=abs(fract((end-3.925)/3.35+.5)-.5)*3.35;
  float spacing=mix(bay,pilaster,hall);
  float slot=exp(-3.6*spacing*spacing);
  float vertical=step(.12,wash.y)*smoothstep(4.,6.6,h)*exp(-.19*max(0.,h-8.));
  float rim=eaves*(.34+.88*slot);
  float bands=gate*(.18+1.16*exp(-1.6*abs(h-6.08))+.66*exp(-h*.72));
  float facade=1.-.94*smoothstep(.25,.8,wall.y);
  float key=(columns+bands)*facing+facade*(rim+vertical*(.09+1.35*slot));
  // Keep the two brass inscriptions legible against the stone lintels.
  float plaque=portico*smoothstep(7.85,8.55,h)*(1.-smoothstep(11.95,12.55,h));
  key*=1.-.95*plaque*(1.-smoothstep(7.2,8.6,end))*abs(wall.x);
  vec3 lightColour=vec3(1.,.535,.19);
  totalEmissiveRadiance+=lightColour*diffuseColor.rgb*key;
`

const washes = { paving: ground, stone, trunk, person: figure }

function illuminate(
  material: T.MeshStandardMaterial, map: T.Texture, night: { value: number },
  surface: keyof typeof washes | 'glass' | 'lamp',
) {
  const finish = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.customProgramCacheKey = () => key + ':sepang:' + surface
  material.onBeforeCompile = (s, renderer) => {
    finish.call(material, s, renderer)
    s.uniforms.sepangNight = night
    const header = 'uniform float sepangNight;\n'
    let lighting = ''
    if (surface === 'glass') {
      lighting = `
        float ceiling=smoothstep(1.9,2.28,room.y);
        vec3 bulb=mix(vec3(1.,.82,.63),vec3(.85,1.07,1.31),smoothstep(.81,.89,seed));
        totalEmissiveRadiance*=bulb*(2.1+.85*ceiling);
        // D6 has one UV interval per curved pane. Project through it
        // to the food stalls at the back and to a nearer table row.
        // Both layers fade into the original glazing at grazing angles.
        float aa=clamp(.8*fwidth(room.y),.012,.135);
        if (diningBay == 1. && id < ${upperBay}.) {
          vec3 face=inverseTransformDirection(normal,viewMatrix);
          float frontal=max(.28,-dot(face,ray));
          vec2 slope=vec2(dot(ray,vec3(face.z,0.,-face.x))*.49,ray.y)/frontal;
          vec2 back=room+3.6*slope;
          float centre=abs(fract(back.x*.5)-.5);
          float counter=1.-smoothstep(.72-aa,.72+aa,back.y);
          float sill=1.-smoothstep(.04,.04+aa,abs(back.y-.76));
          float fascia=1.-smoothstep(.19,.19+aa,abs(back.y-2.16));
          float glow=1.-smoothstep(.036,.036+aa,abs(back.y-1.91));
          float post=smoothstep(.46-aa*.5,.47+aa*.5,centre);
          float service=smoothstep(.62,1.88,back.y);
          vec3 light=mix(vec3(.47,.49,.54),vec3(1.14,1.18,1.21),service);
          light=mix(light,vec3(.29,.24,.205),counter);
          light=mix(light,vec3(.19,.31,.30),fascia);
          float panel=1.-smoothstep(.075,.09+aa,abs(back.y-2.16));
          light+=vec3(.94,.89,.67)*panel*(1.-smoothstep(.28,.29+aa,centre));
          light+=vec3(1.51,1.41,1.22)*glow+vec3(.46,.43,.35)*sill;
          light*=1.-.71*post;
          light=mix(light,vec3(.61,.52,.46),1.-smoothstep(-.21,-.16,back.y));
          vec2 nearRow=room+1.35*slope;
          float end=abs(fract(nearRow.x)-.5);
          float board=1.-smoothstep(.05,.05+aa,abs(nearRow.y-.58));
          float leg=1.-smoothstep(.015,.015+.48*aa,abs(end-.25));
          float width=1.-smoothstep(.34,.36+aa,end);
          float table=max(board,leg*step(nearRow.y,.58))*width;
          // A broad contact under the near row, aligned with its feet.
          light*=1.-.54*width*(1.-smoothstep(0.,.18+aa,abs(nearRow.y+.13)));
          light=mix(light,vec3(.14,.105,.086),table*smoothstep(-.19,-.13,nearRow.y));
          float distanceFade=1.-smoothstep(32.,78.,length(sepangEye));
          totalEmissiveRadiance*=mix(vec3(1.),light,smoothstep(.28,.72,frontal)*distanceFade);
        }
      `
    } else if (surface === 'lamp') {
      lighting = 'totalEmissiveRadiance*=1.5;'
    } else {
      s.uniforms.spill = { value: map }
      const vary = 'varying vec3 localMetres;\n'
      s.vertexShader = vary + s.vertexShader.replace('#include <project_vertex>', `
        #include <project_vertex>
        vec4 place=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          place=instanceMatrix*place;
        #endif
        localMetres=(modelMatrix*place).xyz;
      `)
      s.fragmentShader = vary + 'uniform sampler2D spill;\n' + s.fragmentShader
      lighting = `
        vec2 lightUV=(localMetres.xz-vec2(${minX}.,${minZ}.))/${span}.;
        ${washes[surface]}
      `
    }
    // Run after the authored surface, blind and existing light maps.
    s.fragmentShader = header + s.fragmentShader.replace('#include <lights_physical_fragment>', `
      if (sepangNight>.5) {
        ${lighting}
      }
      #include <lights_physical_fragment>
    `)
  }
}

// One depth-tested batch. A lamp behind a wall cannot shine through it.
function lanterns(points: number[]) {
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  const viewport = new T.Vector2()
  const halo = new T.ShaderMaterial({
    uniforms: { viewport: { value: viewport } },
    depthWrite: false,
    transparent: true,
    blending: T.AdditiveBlending,
    vertexShader: `
      uniform vec2 viewport;
      varying float attenuation;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
        float dist=max(.1,-p.z);
        gl_PointSize=clamp(.56*viewport.y*projectionMatrix[1][1]/dist,2.,max(2.,.096*viewport.y));
        attenuation=(1.-smoothstep(90.,230.,dist))*smoothstep(.2,1.8,dist);
      }`,
    fragmentShader: `
      varying float attenuation;
      void main(){
        vec2 delta=gl_PointCoord*2.-1.;
        float r2=dot(delta,delta);
        float aura=pow(max(0.,1.-sqrt(r2)),3.);
        float core=1.-smoothstep(.004,.019,r2);
        gl_FragColor=vec4(1.,.76,.4,attenuation*(.46*aura+.88*core));
      }`,
  })
  const lights = new T.Points(geometry, halo)
  lights.onBeforeRender = (renderer) => { renderer.getDrawingBufferSize(viewport) }
  lights.name = 'Sepang lanterns'
  lights.visible = false
  return lights
}

export function illuminateSepang(
  models: T.Object3D[], paving: T.MeshStandardMaterial, darkness: { value: number }, player?: T.Object3D,
) {
  const { map, points } = nightMap(models)
  illuminate(paving, map, darkness, 'paving')
  const seen = new Set<T.Material>()
  player?.traverse((o) => {
    if (!(o instanceof T.Mesh) || !(o.material instanceof T.MeshStandardMaterial) || seen.has(o.material)) return
    illuminate(o.material, map, darkness, 'person')
    seen.add(o.material)
  })
  for (const scene of models) {
    scene.traverse((o) => {
      if (!(o instanceof T.Mesh) || seen.has(o.material)) return
      const m = o.material as T.MeshStandardMaterial
      seen.add(m)
      if (m.name === 'CampusGlass') illuminate(m, map, darkness, 'glass')
      if (m.name === 'CampusLamp' || m.name === 'CampusInsignia') illuminate(m, map, darkness, 'lamp')
      if (m.name === 'KitPalm') illuminate(m, map, darkness, 'trunk')
      if (/^Campus(Pale|Red|Pearl|Cut|Piers|Tiles)$/.test(m.name)) illuminate(m, map, darkness, 'stone')
    })
  }
  return { sky: new T.Vector3(.036, .103, .29), lamps: lanterns(points) }
}
