import assert from 'node:assert/strict'
import * as T from 'three'

export async function checkWestGround(server, lawn, land, floor, obstruction, pathDistance) {
  const { westGround } = await server.ssrLoadModule('/src/scene/sepangWestGround.ts')
  const west = westGround(lawn)
  const covered = new Uint8Array(600 * 175)
  const buffers = new Set(), sides = new Map()
  const base = lawn.children[0]
  const point = new T.Vector3()

  // Reference normals include both faces of the join, independent of how
  // either side is divided for culling.
  const join = new T.PlaneGeometry(1200, 4, 600, 2)
  join.rotateX(-Math.PI / 2)
  join.translate(300, 0, -550)
  const pos = join.attributes.position
  for (let i = 0; i < pos.count; i++) pos.setY(i, land.height(pos.getX(i), pos.getZ(i)))
  join.computeVertexNormals()

  for (const { geometry: g, material, receiveShadow } of west.children) {
    assert.equal(material, base.material)
    assert(receiveShadow && g.index.array instanceof Uint16Array)
    for (const attr of [g.index, ...Object.values(g.attributes)]) buffers.add(attr)
    const { position: p, normal: n, edges, bank } = g.attributes
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i)
      assert(g.boundingBox.containsPoint(point.fromBufferAttribute(p, i)))
      assert.equal(p.getY(i), Math.fround(land.height(x, z)))
      assert.equal(edges.getX(i), Math.min(5, land.roadDistance(x, z)))
      assert.equal(edges.getY(i), pathDistance(x, z))
      assert(land.waters[0].distance(x, z, 6) >= 6 && bank.getX(i) === 120 / 127)
      if (z === -550) {
        const col = (x + 300) / 2, old = base.geometry.attributes
        assert(point.equals(new T.Vector3().fromBufferAttribute(old.position, col)))
        point.fromBufferAttribute(n, i)
        assert(point.equals(new T.Vector3().fromBufferAttribute(old.normal, col)))
        assert(point.equals(new T.Vector3().fromBufferAttribute(join.attributes.normal, 601 + col)))
      }
      if (x === g.boundingBox.min.x || x === g.boundingBox.max.x) {
        const key = x * 1000 + z
        point.fromBufferAttribute(n, i)
        if (sides.has(key)) assert(point.equals(sides.get(key)))
        else sides.set(key, point.clone())
      }
    }
    const indices = g.index.array
    for (let i = 0; i < indices.length; i += 6) {
      const a = indices[i], b = indices[i + 1], c = indices[i + 2], d = indices[i + 4]
      const x = p.getX(a), z = p.getZ(a)
      assert(x >= -300 && x < 900 && z >= -900 && z < -550 && !(x % 2 || z % 2))
      assert.equal(covered[(z + 900) * 300 + (x + 300) / 2]++, 0)
      assert(p.getX(b) === x && p.getZ(b) === z + 2 && p.getX(c) === x + 2 && p.getZ(c) === z)
      assert(indices[i + 3] === b && indices[i + 5] === c && p.getX(d) === x + 2 && p.getZ(d) === z + 2)
    }
  }
  assert(covered.every((cell) => cell === 1))
  const bytes = [...buffers].reduce((sum, a) => sum + a.array.byteLength, 0)
  assert(bytes < 3 * 1024 * 1024)

  // This narrow view down the western lawn intersects just one strip;
  // bounding spheres also include the neighbouring strips.
  const view = new T.Frustum().setFromProjectionMatrix(
    new T.Matrix4().makeOrthographic(274, 284, 50, -50, 552, 680),
  )
  const visible = west.children.filter((mesh) => mesh.intersectsFrustum(view))
  assert.equal(visible.length, 1)
  const strip = visible[0]
  strip.onBeforeRender()
  const { start, count } = strip.geometry.drawRange
  // Each row is 25 two-metre cells. Include both grazing edges.
  assert(start > 0 && count > 0 && count < strip.geometry.index.count)
  const selected = strip.geometry.index.array.subarray(start, start + count)
  const p = strip.geometry.attributes.position
  assert(p.getZ(selected[0]) <= -680 && p.getZ(selected.at(-2)) >= -552)
  strip.onAfterRender()
  assert.deepEqual(strip.geometry.drawRange, { start: 0, count: Infinity })
  assert(visible[0].geometry.boundingBox.containsPoint(point.set(279, floor(279, -580), -580)))

  // Walk west from the teaching gallery. Probe both sides of the seam,
  // the former gap and the farthest accessible section of the fence.
  for (let z = -162.5; z >= -675; z -= .5)
    assert(!obstruction(279, z) && Math.abs(floor(279, z) - floor(279, z + .5)) < .35)
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0))
  for (const [x, z] of [[279, -549.99], [279, -550], [279, -550.01], [279, -580],
    [279, -675], [417, -675], [320, -718]]) {
    assert(!obstruction(x, z))
    ray.ray.origin.set(x, 50, z)
    const hit = ray.intersectObjects([lawn, west])[0]
    assert(hit && Math.abs(hit.point.y - floor(x, z)) < .05, 'western ground ' + [x, z])
  }
  assert(obstruction(320, -720))
  console.log('Western ground', west.children.length, 'tiles,', bytes, 'buffer bytes')
}
