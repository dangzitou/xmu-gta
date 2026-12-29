import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

type Part = T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>

// Only the rigid far bus and empty shelter templates. No articulated parts,
// signs or students. Keep a separate culling volume for each bus and stop.
export function batchBusParts(root: T.Object3D) {
  const groups = new Map<string, Part[]>()
  root.updateWorldMatrix(true, true)
  const inverse = root.matrixWorld.clone().invert()
  root.traverseVisible(o => {
    if (!(o instanceof T.Mesh) || o.children.length || o instanceof T.SkinnedMesh || o instanceof T.InstancedMesh) return
    const m = o.material
    if (!(m instanceof T.MeshStandardMaterial) || m.type !== 'MeshStandardMaterial' ||
        m.transparent || m.vertexColors || m.emissive.r || m.emissive.g || m.emissive.b ||
        m.name === 'CampusBus_Head' || m.name === 'CampusBus_Tail' ||
        Object.values(m).some(value => value instanceof T.Texture)) return
    const g = o.geometry
    if (!g.index || !g.attributes.normal || o.morphTargetInfluences || o.matrixWorld.determinant() < 0 ||
        Object.keys(g.attributes).some(a => !['position', 'normal', 'uv'].includes(a))) return
    const key = [m.side, o.castShadow, o.receiveShadow].join('/')
    let parts = groups.get(key)
    if (!parts) groups.set(key, parts = [])
    parts.push(o)
  })

  for (const parts of groups.values()) {
    if (parts.length < 2) continue
    // One texel per part, addressed at its centre. StandardMaterial reads
    // roughness from G and metalness from B, both in linear space.
    const values = new Float32Array(parts.length * 4)
    const geometries = parts.map(({ geometry, matrixWorld, material }, i) => {
      const g = geometry.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(inverse, matrixWorld))
      const count = g.attributes.position.count
      const color = new T.BufferAttribute(new Float32Array(count * 3), 3)
      const uv = new T.BufferAttribute(new Float32Array(count * 2), 2)
      values.set([0, material.roughness, material.metalness, 1], i * 4)
      for (let j = 0; j < count; j++) {
        material.color.toArray(color.array, j * 3)
        uv.setXY(j, (i + 0.5) / parts.length, 0.5)
      }
      g.setAttribute('color', color)
      g.setAttribute('uv', uv)
      return g
    })
    const geometry = mergeGeometries(geometries)
    if (!geometry) continue
    const map = new T.DataTexture(values, parts.length, 1, T.RGBAFormat, T.FloatType)
    map.needsUpdate = true
    const first = parts[0]
    const batch = new T.Mesh(geometry, new T.MeshStandardMaterial({
      side: first.material.side, vertexColors: true,
      metalness: 1, roughness: 1, metalnessMap: map, roughnessMap: map,
    }))
    batch.name = 'Bus hardware'
    batch.castShadow = first.castShadow
    batch.receiveShadow = first.receiveShadow
    for (const part of parts) part.removeFromParent()
    root.add(batch)
  }
}
