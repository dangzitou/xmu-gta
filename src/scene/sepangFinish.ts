import { medianFinish } from './sepangMedian'
import * as T from 'three'
import { sheet, surface, clockTime, wetness, darkness } from './engine'
import { a3Plaza, lawnLamps } from './sepangGardens'
import centre from './MY_SportsCentre.json'
import memorial from './MY_KahKee.json'

export function promenade() {
  const m = new T.MeshStandardMaterial({ roughness: 0.94 })
  const grass = sheet('grass'),
    paving = sheet('setts'),
    road = sheet('tarmac')
  const bounds = new T.Vector4(a3Plaza.x, a3Plaza.z, a3Plaza.rx, a3Plaza.rz)
  const lamps = lawnLamps.map(({ x, z }) => new T.Vector2(x, z))
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      rain: wetness, turf: { value: grass }, stone: { value: paving }, tar: { value: road },
      court: { value: bounds }, lawnLamps: { value: lamps }, night: darkness,
      bed: { value: new T.Vector3(memorial.x, memorial.z, memorial.bed) },
    })
    s.vertexShader =
      'attribute vec2 edges; attribute float bank; varying float shore; varying vec4 grounds;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ngrounds=vec4(position.xz,edges); shore=bank*6.35;',
      )
    s.fragmentShader = medianFinish(s) + s.fragmentShader
    s.fragmentShader =
      `
      varying float shore;
      varying vec4 grounds;
      uniform float rain, night;
      uniform sampler2D turf, stone, tar;
      uniform vec4 court;
      uniform vec3 bed;
      uniform vec2 lawnLamps[${lamps.length}];

      // Fraction of a pixel covered by a strip, including both edges when
      // the joint or inlay is narrower than the projected pixel.
      float stripCoverage(float d, float radius, float pixel) {
        return clamp(.5+(radius-d)/pixel,0.,min(1.,2.*radius/pixel));
      }
      ` +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec2 p=grounds.xy;
      float verge=grounds.z, pathEdge=grounds.w;
      vec2 aa=clamp(fwidth(grounds.zw),vec2(.018),vec2(.45));
      vec3 lawn=texture2D(turf,p/5.4).rgb * vec3(.43,.96,.34);
      float grainBed=texture2D(turf,(p.yx+1.7)/32.).g;
      lawn*=.77+grainBed*.9;
      // The near-water strip follows the signed distance to the same
      // shoreline as the swimming boundary, even on oblique triangles.
      float grassEdge=smoothstep(.06,1.65,shore+1.8*(grainBed-.24));
      vec3 setts=texture2D(stone,p/vec2(5.,3.6)).rgb;
      vec3 mud=mix(vec3(.22,.17,.105),vec3(.53,.48,.34),setts.g*1.8);
      lawn=mix(mud*(.74+.26*smoothstep(-.3,.3,shore)),lawn,grassEdge);
      plantMedian(p,grainBed,setts.g,rain,lawn,totalEmissiveRadiance);
      vec3 apron=setts*vec3(1.76,1.64,1.49);
      float along=min(-pathEdge,abs(verge-.88));
      float band=1.-smoothstep(.05,.05+max(aa.x,aa.y),abs(along-.36));
      apron*=(1.-.46*band)*(1.-.19*rain);
      vec3 asphalt=texture2D(tar,p/5.95).rgb*.68;
      float shoulder=1.-smoothstep(.64-aa.x,.64+aa.x,verge);
      float walk=max(shoulder,1.-smoothstep(-aa.y,aa.y,pathEdge));
      float kerb=(1.-smoothstep(.12-aa.x,.12+aa.x,verge));
      vec3 land=mix(lawn,apron,walk);
      land=mix(land,apron*1.28,kerb);
      diffuseColor.rgb=mix(land,asphalt,1.-smoothstep(-aa.x,aa.x,verge));

      // Both short road ends meet the entrance here. Finish the pedestrian
      // apron last so neither asphalt nor kerb lines run under the seats.
      vec2 local=p-court.xy;
      vec2 dx=dFdx(p), dy=dFdy(p);
      vec2 pixel=max(abs(dx)+abs(dy),vec2(.001));
      vec2 coverage=smoothstep(vec2(0.),min(pixel,vec2(.3)),court.zw-abs(local));
      float plaza=min(coverage.x,coverage.y);
      float stoneRoughness=0.;
      if(plaza>0.) {
        // Stagger the 1.2 x 0.8 m slabs as at Qunxian. Sample inside each
        // sett of the 5 x 5 sheet so its baked joints don't form a second grid.
        vec2 size=vec2(1.2,.8);
        vec2 course=(local+vec2(court.z-.6,0.))/size;
        vec2 tile=course;
        tile.x+=.5*mod(floor(tile.y),2.);
        vec2 cell=floor(tile), uv=fract(tile);
        vec2 stoneUV=(cell+vec2(.48,0.)+.05+.90*uv)*.2;
        float grit=textureGrad(stone,stoneUV,dx*.18/size,dy*.18/size).g;
        float detail=1.-smoothstep(.06,.5,max(pixel.x,pixel.y));
        float tint=fract(52.982*fract(dot(cell,vec2(.06711,.005837))));
        vec3 granite=mix(vec3(.49,.423,.344),vec3(.635,.575,.49),mix(.5,tint,detail));

        // Frame 38 by 24 slabs, from 0.6 m inside the entrance to just
        // short of the library steps. Only transverse joints cross the trim.
        vec2 frame=(abs(course-vec2(19.,0.))-vec2(19.,12.))*size;
        float rim=max(frame.x,frame.y);
        float span=frame.x>frame.y?pixel.x:pixel.y;
        float border=stripCoverage(abs(rim),.16,span);
        float inlay=stripCoverage(abs(rim+.32),.045,span);
        granite=mix(granite,vec3(.16,.135,.112),border);
        granite=mix(granite,vec3(.41,.18,.095),inlay);
        vec2 joint=min(uv,1.-uv)*size;
        float row=stripCoverage(joint.y,.009,pixel.y);
        float slab=max(row,stripCoverage(joint.x,.009,pixel.x));
        float cut=frame.x>frame.y?row:stripCoverage(abs(fract(course.x+.5)-.5)*size.x,.009,pixel.x);
        float grout=mix(slab,cut,max(border,inlay));
        granite*=(.79+.64*grit)*(1.-.38*detail*grout);

        // Keep the average open area of each grate at grazing angles.
        float gutter=abs(abs(local.y)-11.);
        float grate=stripCoverage(gutter,.092,pixel.y);
        float slot=abs(fract(local.x*12.5)-.5)*.08;
        float slots=mix(stripCoverage(slot,.022,pixel.x),.55,smoothstep(.014,.06,pixel.x));
        granite=mix(granite,vec3(.115,.119,.108)*(1.-.62*slots),grate);

        float runoff=1.-smoothstep(.12,1.05,gutter);
        float wet=smoothstep(.18,.4,grainBed+.14*runoff);
        granite*=1.-rain*(.19+.21*wet);
        granite*=mix(.59,1.,smoothstep(-.01,.34,length(p-bed.xy)-bed.z));
        stoneRoughness=mix(.88-.08*grit,.49-.25*wet,rain);
        diffuseColor.rgb=mix(diffuseColor.rgb,granite,plaza);
      }
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor=mix(.97,roughnessFactor,max(walk,kerb));
      roughnessFactor=mix(roughnessFactor,stoneRoughness,plaza);
      `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
      #include <emissivemap_fragment>
      // Jingxian's ground-light treatment, scaled to the low garden lamps.
      if(night>0. && plaza>0.) {
        float border=length(p-bed.xy)-bed.z;
        float lightPool=.27*(1.-smoothstep(.04,2.36,border));
        for(int i=0;i<${lamps.length};++i) {
          vec2 delta=(p-lawnLamps[i])/3.1;
          float r2=dot(delta,delta);
          float cone=max(0.,1.-r2);
          lightPool+=cone*cone/(1.+6.*r2);
        }
        totalEmissiveRadiance+=plaza*night*lightPool*diffuseColor.rgb*vec3(.68,.43,.225);
      }
      `,
        )
  }
  return m
}

const finishes: Record<string, [string, number, number, number]> = {
  CampusPearl: ['campus-granite', 4.16, 3.57, 0.48],
  CampusRed: ['campus-brick', 1.91, 1.49, 0.46],
  CampusTiles: ['campus-roof', 2.16, 2.33, 0.73],
  CampusCut: ['cut', 1.63, 1.63, 0.28],
  CampusPale: ['cut', 2.86, 2.86, 0.14],
  CampusPiers: ['masonry', 3.5, 3.5, 0.32],
}

export function sepangSurface(m: T.MeshStandardMaterial, key: string, w: number, h: number, normal: number) {
  // sheet now shares the colour and normal sources across repeats.
  surface(m, key, w, h, normal, true)
}

// The changing rooms and pool share the same warm timber surround.
// Keep the staggered seams and light pools on the original deck mesh.
function deckFinish(m: T.MeshStandardMaterial) {
  m.onBeforeCompile = (s) => {
    const [x, z] = centre.pool
    const vary = 'varying vec2 deck;\n'
    s.uniforms.poolCentre = { value: new T.Vector2(x, z) }
    s.uniforms.night = darkness
    s.vertexShader = vary + s.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      deck=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xz;
    `)
    s.fragmentShader = vary + 'uniform vec2 poolCentre; uniform float night;\n' +
      s.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        vec2 p=deck-poolCentre;
        vec2 plank=p*vec2(4.,.41);
        vec2 aa=clamp(fwidth(plank),vec2(.002),vec2(.5));
        float detail=1.-smoothstep(.08,.48,max(aa.x,aa.y));
        plank.y+=floor(plank.x)*.382;
        vec2 d=abs(fract(plank+.5)-.5);
        vec2 groove=1.-smoothstep(vec2(0.),aa+vec2(.019,.003),d);
        float tone=fract(52.982*fract(dot(floor(plank),vec2(.06711,.00584))));
        diffuseColor.rgb*=1.+detail*(.17*(tone-.5)-.32*max(groove.x,groove.y));
      `).replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        vec2 lamp=mod(p+vec2(6.,4.),8.)-4.;
        float pool=exp(-.109*dot(lamp,lamp));
        float edge=length(max(abs(p)-vec2(12.5,25.),0.));
        totalEmissiveRadiance+=night*(diffuseColor.rgb*vec3(.82,.68,.51)*pool
                                   +vec3(.008,.073,.092)*exp(-.91*edge));
      `)
  }
}

// The covered pool cannot see the lake's reflected sky. Project the roof
// lights onto small surface waves and shade the ten submerged lane guides
// in pool coordinates. No second camera, extra texture or per-lamp draws.
function poolFinish(m: T.MeshStandardMaterial) {
  m.roughness = .24
  m.envMapIntensity = .16
  m.onBeforeCompile = (s) => {
    const [x, z] = centre.pool
    s.uniforms.poolCentre = { value: new T.Vector2(x, z) }
    s.uniforms.night = darkness
    s.uniforms.time = clockTime
    const vary = 'varying vec3 waterPoint;\n'
    s.vertexShader = vary + s.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      waterPoint=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
    `)
    s.fragmentShader = vary + 'uniform vec2 poolCentre; uniform float night,time;\n' +
      s.fragmentShader.replace('#include <opaque_fragment>', `
        vec2 p=waterPoint.xz-poolCentre;
        vec2 dx=fwidth(p);
        float farFade=1.-smoothstep(.1,.65,length(dx));
        vec2 waves=sin(p*vec2(5.1,4.3)+p.yx*vec2(3.,-2.2)+vec2(2.1,-1.4)*time)
                  +.5*sin(p.yx*vec2(9.,11.)+time*1.6);
        vec2 q=p+waves*farFade*.048;
        float lane=abs(mod(q.x,2.5)-1.25);
        float guide=max(lane-.115,abs(q.y)-23.);
        float endMark=max(lane-.49,abs(abs(q.y)-23.)-.11);
        float aa=clamp(dx.x+.08*dx.y,.012,.38);
        float stripe=1.-smoothstep(-aa,aa,min(guide,endMark));
        vec3 base=mix(vec3(.014,.47,.63),vec3(.003,.048,.14),stripe*.88);
        float caustic=pow(max(0.,.5+.25*(waves.x+waves.y)),4.);
        base*=.81+.2*farFade*caustic+.12*cos(p.y*.7854);
        vec3 eye=normalize(cameraPosition-waterPoint);
        vec3 reflected=reflect(-eye,normalize(vec3(.012*waves.x,1.,.009*waves.y)));
        vec2 hit=p+reflected.xz*(8./max(.035,reflected.y));
        // Smooth the projected lamps before they are smaller than a pixel.
        vec2 lamps=abs(mod(hit+vec2(6.,4.),8.)-4.);
        vec2 spread=vec2(1.07,.52)+min(vec2(3.),.42*fwidth(hit));
        vec2 spot=lamps/spread;
        float glow=exp(-dot(spot,spot))*.56/(spread.x*spread.y);
        glow*=1.-smoothstep(29.,35.,max(abs(hit.x)*2.,abs(hit.y)));
        float fresnel=pow(1.-clamp(eye.y,0.,1.),4.);
        vec3 ceiling=mix(vec3(.72,.82,.89),vec3(.036,.078,.116),night);
        vec3 surface=mix(base*mix(1.,.43,night),ceiling,.28*fresnel);
        outgoingLight=.09*outgoingLight+surface+vec3(1.,.84,.59)*glow*(.26+.46*night);
        #include <opaque_fragment>
      `)
  }
}

export function dressBay(m: T.MeshStandardMaterial) {
  if (m.name === 'SepangPool') return poolFinish(m)
  if (m.name === 'B1PoolDeck') return deckFinish(m)
  const spec = finishes[m.name]
  if (spec) {
    sepangSurface(m, ...spec)
    m.color.multiplyScalar(m.name === 'CampusRed' ? 1.72 : 1.92)
  }
  if (m.name !== 'CampusGlass') return
  // The glass panels in sepang.py are boxes with metre UVs. Compute
  // blind height from the actual bay, floor and orientation. The view
  // vector shifts the interior independently of the fixed aluminium bars.
  m.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec3 sepangEye; varying vec2 room; varying float bay;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec4 wp=modelMatrix*instanceMatrix*vec4(transformed,1.);
      sepangEye=wp.xyz-cameraPosition;
      room=vec2(wp.z,1.-uv.y);
      bay=instanceMatrix[3].y;
      `,
      )
    s.fragmentShader =
      'varying vec3 sepangEye; varying vec2 room; varying float bay;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec3 ray=normalize(sepangEye);
      float blindY=room.y-ray.y*.38;
      float id=floor(room.x/2.0);
      float seed=fract(sin(dot(vec2(id,floor(bay*2.)),vec2(14.37,3.1)))*153.04);
      float openness=smoothstep(1.3,1.38,blindY+1.34*seed-.75);
      float shade=smoothstep(1.55,1.63,blindY+seed*.79);
      float slat=1.-smoothstep(.02,.14,fwidth(blindY));
      float tint=.48+.55*seed+.17*openness;
      diffuseColor.rgb=mix(diffuseColor.rgb*tint,vec3(.24,.29,.31)*
         (.68+.15*slat*sin(blindY*68.)),shade*.77);
      `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
        #include <emissivemap_fragment>
        totalEmissiveRadiance*=mix(.035,1.1,smoothstep(.41,.46,seed))*(1.-.54*shade);
      `,
        )
  }
}

// Reflected strip lights break into short streaks as the water moves.
// Intersect the view ray with the row of fixtures, in local survey metres.
const glints = `
  float ribbon(vec2 ray, float rise, float row, float centre, float halfLength,
               float pitch, float height, float arch, float jitter) {
    if (abs(ray.y)<.03) return 0.;
    float d=(row-lake.y)/ray.y;
    if (d<=0. || d>160.) return 0.;
    float x=lake.x+ray.x*d-centre;
    float pos=clamp(floor(x/pitch+.5)*pitch,-halfLength,halfLength);
    float lamp=height+arch*(1.-pos*pos/(halfLength*halfLength));
    float dy=(rise*d-lamp)/(.39*lamp+.42);
    float dx=(x-pos+jitter*.38)/(.22+.009*d);
    return exp(-dx*dx-dy*dy);
  }
`

// Keep the survey outline. The reflected scene uses the same projection as
// the player, so the waves disturb the image without dragging it with them.
export function lakeFinish(reflection: T.Texture, night: { value: number }, strength: { value: number }) {
  const water = new T.MeshStandardMaterial({
    color: 0x286861,
    roughness: 0.24,
    metalness: 0.25,
    side: T.DoubleSide,
    envMapIntensity: .87,
  })
  water.onBeforeCompile = (s) => {
    s.uniforms.ripple = { value: sheet('grass-n', 4.25, 4.25, false) }
    s.uniforms.reflection = { value: reflection }
    s.uniforms.time = clockTime
    s.uniforms.rain = wetness
    s.uniforms.night = night
    s.uniforms.reflectionStrength = strength
    const vary = 'varying vec2 lake; varying vec4 lakeClip;\n'
    s.vertexShader = vary + s.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\n lake=vec2(position.x,-position.y); lakeClip=gl_Position;',
    )
    s.fragmentShader = vary + 'uniform sampler2D ripple,reflection; uniform float time,rain,night,reflectionStrength;\n' + glints +
      s.fragmentShader.replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        vec2 swell=texture2D(ripple,lake*vec2(.026,.079)+time*vec2(.016,-.008)).rg;
        vec2 chop=texture2D(ripple,lake.yx*vec2(.085,-.023)+time*vec2(.011,.021)).gr;
        float span=min(6.,length(fwidth(lake)));
        vec2 wind=sin(vec2(lake.x*.83+lake.y*1.6-time*.91,lake.x*3.6-lake.y*1.37+time*1.36));
        vec2 slope=(swell+chop-1.+wind*.058)*(.29+.18*rain)/(1.+span);
        normal=normalize(normal+mat3(viewMatrix)*vec3(slope.x,0.,slope.y));
      `)
      .replace('#include <opaque_fragment>', `
        vec2 uv=lakeClip.xy/lakeClip.w*.5+.5;
        vec2 wave=vec2(slope.x-slope.y,slope.x+slope.y);
        vec4 skyline=texture2D(reflection,clamp(uv+wave*vec2(.068,.21),.001,.999));
        vec3 reflected=skyline.rgb*skyline.rgb*2.5;
        float fresnel=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
        vec3 depth=mix(vec3(.058,.144,.077),vec3(.007,.03,.034),night);
        vec3 sky=mix(vec3(.254,.414,.393),vec3(.021,.054,.092),night);
        sky=mix(sky,vec3(.27,.36,.41),rain);
        float sparkle=max(0.,slope.x+slope.y);
        vec3 horizon=mix(sky,reflected,skyline.a*reflectionStrength);
        vec3 body=mix(depth,horizon,(.24+.6*fresnel)*(1.-.18*rain));
        outgoingLight=mix(outgoingLight,body,.67+.22*night);
        outgoingLight+=sky*pow(min(1.,sparkle*6.3),3.)*.49;
        if(night>.5){
          vec2 ray=lake-cameraPosition.xz;
          float range=max(.001,length(ray));
          ray/=range;
          float rise=max(.01,(cameraPosition.y-.65)/range);
          float noise=dot(wind,vec2(.35,.26))+1.64*(swell.r+chop.g-1.);
          float beam=ribbon(ray,rise,28.-sign(ray.y)*2.12,423.,31.,6.2,1.51,2.59,noise);
          beam+=ribbon(ray,rise,-73.42,417.,11.6,2.9,.59,0.,noise);
          outgoingLight+=vec3(1.,.52,.155)*beam*reflectionStrength*(.16+.69*smoothstep(-.1,.58,noise));
          outgoingLight*=.93+.09*noise;
        }
        #include <opaque_fragment>
      `)
  }
  return water
}
