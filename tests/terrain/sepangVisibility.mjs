import assert from 'node:assert/strict'
import * as T from 'three'

// Compare the two submitted instance lists to the original layout. An
// enclosing frustum must recover every active tree and every building bay.
export function checkVisibility(batch, compact, stops, floor) {
  const camera = new T.PerspectiveCamera(62, 16 / 9, 0.042, 3800)
  const shadow = new T.OrthographicCamera(-43, 43, 43, -43, 2, 190)
  const original = batch.root.children.slice()
  compact(batch.root, camera, shadow)
  const packed = batch.root.children
  // A shared grouped surface has a single-material depth copy. Check the
  // real camera masks after compact() so reversing the two passes fails.
  for (const view of packed.filter((m) => Array.isArray(m.material))) {
    const caster = packed.find((m) => m !== view && m.geometry === view.geometry)
    assert(camera.layers.test(view.layers) && !shadow.layers.test(view.layers))
    assert(shadow.layers.test(caster.layers) && !camera.layers.test(caster.layers))
  }
  const unchanged = new Set(packed)
  const wide = new T.OrthographicCamera(-2000, 2000, 2000, -2000, 0.1, 4000)
  wide.position.z = 2000
  wide.updateMatrixWorld()
  const all = new T.Frustum().setFromProjectionMatrix(
    new T.Matrix4().multiplyMatrices(wide.projectionMatrix, wide.matrixWorldInverse),
  )
  const matrix = new T.Matrix4()
  const frustum = new T.Frustum()
  const direction = new T.Vector3(-0.65, 1.35, 0.54).normalize()
  function collect(meshes, pass, volume, reference) {
    const instances = []
    let calls = 0, triangles = 0
    for (const mesh of meshes) {
      if (!mesh.visible || !pass.layers.test(mesh.layers) || !mesh.intersectsFrustum(volume)) continue
      assert(mesh.castShadow && mesh.receiveShadow)
      const multi = Array.isArray(mesh.material)
      calls += multi ? mesh.geometry.groups.length : 1
      const finishes = multi ? mesh.material.map((m) => m.id).join('/') : mesh.material.id
      triangles += mesh.count * mesh.geometry.index.count / 3
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix)
        if (reference && !unchanged.has(mesh)) {
          const box = mesh.geometry.boundingBox.clone().applyMatrix4(matrix).expandByScalar(0.01)
          if (!volume.intersectsBox(box)) continue
        }
        instances.push([mesh.geometry.id, finishes, ...matrix.elements].join(','))
      }
    }
    return { calls, triangles, instances: instances.sort() }
  }
  let savedCalls = 0, savedTriangles = 0
  function compare(pass, volume) {
    const before = collect(original, pass, volume, true)
    const after = collect(packed, pass, volume, false)
    assert.deepEqual(after.instances, before.instances, 'visible transforms or casters changed')
    assert(after.calls <= before.calls && after.triangles <= before.triangles)
    savedCalls += before.calls - after.calls
    savedTriangles += before.triangles - after.triangles
  }
  for (const [, x, z, heading, tilt] of [...stops, stops[0]]) {
    camera.position.set(x, floor(x, z) + 1.75, z)
    camera.lookAt(x + Math.cos(heading), camera.position.y + Math.tan(tilt), z + Math.sin(heading))
    shadow.position.copy(camera.position).addScaledVector(direction, 96)
    shadow.lookAt(camera.position)
    batch.update(camera.position)
    for (const pass of [camera, shadow]) {
      pass.updateMatrixWorld()
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(pass.projectionMatrix, pass.matrixWorldInverse))
      compare(pass, frustum)
      const versions = packed.map((m) => m.instanceMatrix.version)
      for (const mesh of packed)
        if (mesh.visible && pass.layers.test(mesh.layers)) mesh.intersectsFrustum(frustum)
      assert.deepEqual(packed.map((m) => m.instanceMatrix.version), versions, 'idle instance upload')
    }
  }
  for (const pass of [camera, shadow]) compare(pass, all)
  assert(savedCalls > 0 && savedTriangles > 0)
}
