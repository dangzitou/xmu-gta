import * as T from 'three'

// Sepang owns one camera and one directional shadow map. Layer zero is still
// shared by the terrain, player and unbatched props. Project the two instance
// lists independently: an off-screen palm may still shade the walk.
export const viewLayer = 1
export const shadowLayer = 2

type Source = { mesh: T.InstancedMesh; boxes: T.Box3[]; offset: number }

function pass(sources: Source[], capacity: number, bounds: T.Sphere, layer: number) {
  const { geometry, material } = sources[0].mesh
  const draw = new T.InstancedMesh(geometry, material, capacity)
  draw.layers.set(layer)
  draw.receiveShadow = draw.castShadow = true
  draw.boundingSphere = bounds.clone()
  draw.instanceMatrix.setUsage(T.DynamicDrawUsage)
  // Reuse the previous prefix while the player stays in the same view.
  const slots = new Int32Array(capacity).fill(-1)

  // Three tests the current pass's frustum before uploading its instance
  // buffer. Keep each pass on its own mesh so neither overwrites the other.
  draw.intersectsFrustum = (frustum) => {
    let count = 0, dirty = false
    for (const { mesh, boxes, offset } of sources) {
      if (!mesh.visible || !frustum.intersectsObject(mesh)) continue
      for (let i = 0; i < boxes.length; i++) {
        if (!frustum.intersectsBox(boxes[i])) continue
        if (slots[count] !== offset + i) {
          slots[count] = offset + i
          draw.instanceMatrix.copyAt(count, mesh.instanceMatrix, i)
          dirty = true
        }
        count++
      }
    }
    draw.count = count
    if (dirty) draw.instanceMatrix.needsUpdate = true
    return count > 0
  }
  return draw
}

// The static matrices in sepangBatches are already in campus coordinates.
// Keep the cell meshes as the original LOD selectors, but submit compatible
// opaque instances together, preserving their exact Float32 transforms.
export function compactSepang(root: T.Group, camera: T.Camera, shadow: T.Camera) {
  const groups = new Map<string, T.InstancedMesh[]>()
  for (const mesh of root.children) {
    if (!(mesh instanceof T.InstancedMesh) || !mesh.castShadow || !mesh.receiveShadow) continue
    if (mesh.instanceColor || Array.isArray(mesh.material) || mesh.material.transparent) continue
    // Palm and lakeside cells may share a draw. Keep buildings separate
    // to preserve depth ordering where a column meets a gallery wall.
    const shared = mesh.material.name === 'KitPalm' || mesh.material.name === 'kit-palm-frond' ||
      mesh.name.startsWith('Furong ')
    if (!shared && mesh.count === 1) continue
    const key = shared ? mesh.geometry.uuid + ':' + mesh.material.uuid : mesh.uuid
    const group = groups.get(key) ?? []
    group.push(mesh)
    groups.set(key, group)
  }

  camera.layers.enable(viewLayer)
  shadow.layers.enable(shadowLayer)
  const matrix = new T.Matrix4()
  for (const group of groups.values()) {
    if (group.length === 1 && group[0].count === 1) continue
    const sources: Source[] = []
    const bounds = new T.Sphere()
    let capacity = 0
    for (const mesh of group) {
      const geometry = mesh.geometry
      if (!geometry.boundingBox) geometry.computeBoundingBox()
      const boxes: T.Box3[] = []
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix)
        // Allow a centimetre at quantized edges grazed by a frustum plane.
        boxes.push(geometry.boundingBox!.clone().applyMatrix4(matrix).expandByScalar(0.01))
      }
      sources.push({ mesh, boxes, offset: capacity })
      capacity += mesh.count
      bounds.union(mesh.boundingSphere!)
      mesh.removeFromParent()
    }
    root.add(pass(sources, capacity, bounds, viewLayer), pass(sources, capacity, bounds, shadowLayer))
  }
}
