import assert from 'node:assert/strict'
import * as T from 'three'

export function checkGround(tiles, stops, floor) {
  const position = tiles[0].geometry.attributes.position
  const point = new T.Vector3()
  const frustum = new T.Frustum()
  const matrix = new T.Matrix4()
  const inside = i => frustum.containsPoint(point.fromBufferAttribute(position, i))
  // Recreate only the old 120 m tile bounds from the same sampled surface.
  const original = []
  for (let z = 0; z < 600; z += 60)
    for (let x = 0; x < 600; x += 60) {
      const box = new T.Box3()
      for (let j = z; j <= z + 60; j++)
        for (let i = x; i <= x + 60; i++)
          box.expandByPoint(point.fromBufferAttribute(position, j * 601 + i))
      original.push(box.getBoundingSphere(new T.Sphere()))
    }

  let before = 0, calls = 0, triangles = 0
  function check(camera, probe) {
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    before += original.filter(sphere => frustum.intersectsSphere(sphere)).length
    let hits = 0
    for (const mesh of tiles) {
      const { index, drawRange } = mesh.geometry
      const visible = mesh.intersectsFrustum(frustum)
      if (visible) mesh.onBeforeRender()
      const start = drawRange.start
      const count = visible ? drawRange.count : 0
      assert(start % 6 === 0 && count % 6 === 0 && start + count <= index.count)
      if (visible) {
        assert(count > 0)
        calls++
        triangles += count / 3
        if (probe) hits += probe.intersectObject(mesh, false).length
        mesh.onAfterRender()
      }
      assert.deepEqual(drawRange, { start: 0, count: Infinity }, 'ray queries need the whole surface')

      // Independently check all four corners of every omitted cell.
      for (let i = 0; i < index.count; i += 6) {
        if (i >= start && i < start + count) continue
        const a = index.getX(i)
        if (inside(a) || inside(a + 1) || inside(a + 601) || inside(a + 602)) assert.fail('clipped cell ' + a)
      }
    }
    if (probe) assert(hits > 0, 'camera between grid vertices must see the surface')
  }

  for (const aspect of [16 / 9, 390 / 844]) {
    const camera = new T.PerspectiveCamera(aspect > 1 ? 62 : 69, aspect, 0.042, 3800)
    for (const [, x, z, heading, tilt] of stops) {
      camera.position.set(x, floor(x, z) + 1.75, z)
      camera.lookAt(x + Math.cos(heading), camera.position.y + Math.tan(tilt), z + Math.sin(heading))
      check(camera)
    }
  }
  assert(calls < before && triangles < before * 7200)
  console.log('Sepang ground draws and triangles', before, calls, before * 7200, triangles)

  // A 10 cm view can cross a seam without enclosing any vertex.
  const narrow = new T.OrthographicCamera(-0.05, 0.05, 0.05, -0.05, 0.1, 200)
  narrow.up.set(0, 0, -1)
  const seam = tiles[0].geometry.boundingBox.max
  for (const [dx, dz] of [[-0.02, -0.5], [0.02, -0.5], [0.5, -0.02], [0.5, 0.02]]) {
    const x = seam.x + dx, z = seam.z + dz
    narrow.position.set(x, 80, z)
    narrow.lookAt(x, 0, z)
    check(narrow, new T.Raycaster(narrow.position, new T.Vector3(0, -1, 0)))
  }

  // Do not carry a previous single camera's clipped range into a multiview draw.
  const views = new T.FrustumArray().setFromArrayCamera(new T.ArrayCamera([narrow]))
  let submitted = 0
  for (const mesh of tiles) {
    if (!mesh.intersectsFrustum(views)) continue
    mesh.onBeforeRender()
    assert.deepEqual(mesh.geometry.drawRange, { start: 0, count: mesh.geometry.index.count })
    mesh.onAfterRender()
    submitted++
  }
  assert(submitted > 0 && submitted < tiles.length)
}
