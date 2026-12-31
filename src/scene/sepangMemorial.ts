import * as T from 'three'
import site from './MY_KahKee.json'
import { viewLayer, shadowLayer } from './sepangVisibility'

type Level = { value: number }

// The three little uplights belong to the monument alone. Evaluate their
// wash on these surfaces without adding shadow maps or scene-wide lights.
function finish(m: T.MeshStandardMaterial, night: Level, wet: Level) {
  const key = m.customProgramCacheKey()
  const cast = m.name === 'KahKeeBronze'
  const stone = m.name === 'KahKeeGranite'
  const gold = m.name === 'KahKeeGilt'
  const lamp = m.name === 'KahKeeLight'
  if (gold) {
    m.color.setHex(0xffc354)
    m.metalness = .54
    m.polygonOffset = true
    m.polygonOffsetFactor = -1
    m.polygonOffsetUnits = -1
  }
  if (cast) m.envMapIntensity = 1.29
  m.customProgramCacheKey = () => key + ':a3:' + m.name
  m.onBeforeCompile = (shader) => {
    shader.uniforms.porchNight = night
    shader.uniforms.porchWet = wet
    shader.uniforms.porchBase = { value: new T.Vector3(site.x, site.ground, site.z) }
    shader.vertexShader = 'varying vec3 relief; uniform vec3 porchBase;\n' + shader.vertexShader.replace(
      '#include <project_vertex>', `
        #include <project_vertex>
        relief = (modelMatrix * vec4(transformed,1.)).xyz - porchBase;
      `,
    )
    const surface = cast || stone ? `
      vec3 scaled = relief * ${cast ? '89.' : '210.'};
      vec3 voxel = floor(scaled);
      float grain = fract(dot(fract(voxel * vec3(.1031,.103,.0973)),voxel.yzx+33.33));
      float area = length(fwidth(scaled));
      float detail = 1.-smoothstep(.8,3.,area);
      diffuseColor.rgb *= 1.+(grain-.5)*detail*${cast ? '.32' : '.36'};
      roughnessFactor -= .18*porchWet;
    ` : ''
    const light = cast ? `
      vec3 n = inverseTransformDirection(normal,viewMatrix);
      float key = max(0.,dot(n,normalize(vec3(-.59,-.42,-.89))));
      float fill = max(0.,dot(n,normalize(vec3(.13,.55,.81))));
      float rim = pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.);
      vec3 warm = vec3(1.,.695,.425);
      vec3 sky = vec3(.48,.72,.94);
      float wear = .67+.33*smoothstep(2.6,4.44,relief.y);
      totalEmissiveRadiance += porchNight*wear*(
        diffuseColor.rgb*(warm*(.11+1.68*key)+sky*(.55*fill+.42*rim)) +
        warm*.125*pow(key,10.)+sky*.063*rim);
      totalEmissiveRadiance += (1.-porchNight)*diffuseColor.rgb*.16;
    ` : stone ? `
      vec3 n = inverseTransformDirection(normal,viewMatrix);
      float face = max(0.,-n.x);
      float falloff = smoothstep(.28,1.3,relief.y);
      float beam = .34+.63*face+.2*max(0.,n.x);
      totalEmissiveRadiance += diffuseColor.rgb*porchNight*beam*vec3(1.,.795,.58)*(.18+.54*falloff);
    ` : lamp ? 'totalEmissiveRadiance += vec3(3.1,1.88,.57)*porchNight;'
      : gold ? 'totalEmissiveRadiance += vec3(1.,.52,.10)*(.13+1.57*porchNight);'
      : `
        float edge = max(0.,1.-abs(length(relief.xz)-1.65));
        totalEmissiveRadiance += diffuseColor.rgb*porchNight*edge*vec3(.68,.51,.29);
      `
    shader.fragmentShader = 'varying vec3 relief; uniform float porchNight, porchWet;\n' + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + surface)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + light)
  }
}

export function mountMemorial(root: T.Object3D, night: Level, rain: Level) {
  const near: T.Mesh[] = [], far: T.Mesh[] = []
  const treated = new Set<T.Material>()
  root.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh)) return
    const m = mesh.material as T.MeshStandardMaterial
    if (!treated.has(m)) {
      treated.add(m)
      finish(m, night, rain)
    }
    // A texel in Sepang's 86 m sun map spans 28 mm. Use the same two
    // silhouettes for that map even when the casting is close to the camera.
    if (mesh.name.startsWith('Distant')) far.push(mesh)
    else if (mesh.name === 'Effigy' || mesh.name === 'Ixora') {
      mesh.layers.set(viewLayer)
      near.push(mesh)
    } else if (m.name === 'KahKeeGilt' || mesh.name.startsWith('Uplight')) near.push(mesh)
    mesh.receiveShadow = true
    mesh.castShadow = m.name !== 'KahKeeGilt' && m.name !== 'KahKeeLight'
  })
  let close: boolean | undefined
  return (eye: T.Vector3) => {
    const distance = Math.hypot(eye.x - site.x, eye.z - site.z)
    const next = distance < (close ? 39 : 34)
    if (close === next) return
    close = next
    for (const mesh of near) mesh.visible = close
    for (const mesh of far) mesh.layers.set(close ? shadowLayer : 0)
  }
}
