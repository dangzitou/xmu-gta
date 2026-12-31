import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'

// Exercise the packed geometry and the same stop and camera clearance used
// by the normal player controller. The alternate mesh lives in this GLB too.
export async function checkMemorial(server, loader, site, routes) {
  const { floor, obstruction, stops, land, pathDistance } = routes
  const { x, z, bed, ground, height, width, depth } = site
  const bytes = await readFile('public/my/KahKee.glb')
  const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '')
  scene.updateMatrixWorld(true)
  const { mountMemorial } = await server.ssrLoadModule('/src/scene/sepangMemorial.ts')
  const update = mountMemorial(scene, { value: 0 }, { value: 0 })
  const eye = new T.Vector3()
  const mesh = (name) => {
    const o = scene.getObjectByName(name)
    assert(o?.isMesh, 'missing monument piece ' + name)
    return o
  }
  const box = (name) => new T.Box3().setFromObject(mesh(name), true)
  const close = (a, b, limit = .001) => assert(Math.abs(a - b) < limit, a + ' differs from ' + b)
  const stone = box('Plinth'), slab = box('Footing'), letters = box('Inscription')
  const bronze = box('Effigy'), rim = box('Bed'), foliage = box('Ixora')
  close(stone.min.y, ground)
  close(stone.max.y, ground + height)
  close(stone.min.x, x - depth/2)
  close(stone.max.x, x + depth/2)
  close(stone.min.z, z - width/2)
  close(stone.max.z, z + width/2)
  close(slab.min.y, stone.max.y)
  close(bronze.min.y, slab.max.y)
  assert(bronze.max.y - bronze.min.y > 1.94 && bronze.max.y - bronze.min.y < 2.01)
  assert(letters.max.y < stone.max.y && letters.min.y > foliage.max.y)
  assert(letters.min.x < stone.min.x && letters.max.x >= stone.min.x && stone.min.x - letters.min.x < .004)
  assert(letters.min.z > stone.min.z && letters.max.z < stone.max.z)
  assert(foliage.max.y - ground < .8 && foliage.min.y < ground + .07)
  close(rim.max.z, z + bed)
  close(rim.min.x, x - bed)
  assert(land.roadDistance(x, z) > bed + 1.8)
  const [, px, pz] = stops.find(([name]) => name === '嘉庚铜像')
  assert(px < stone.min.x && Math.abs(pz - z) < 1.3 && !obstruction(px, pz))
  // Both shoes and the ferrule rest on the bronze mounting plate.
  const effigy = mesh('Effigy')
  const vertices = effigy.geometry.getAttribute('position')
  const support = [false, false, false]
  const point = new T.Vector3()
  for (let i = 0; i < vertices.count; i++) {
    point.fromBufferAttribute(vertices, i).applyMatrix4(effigy.matrixWorld)
    if (point.y > slab.max.y + .0005) continue
    assert(point.x >= slab.min.x && point.x <= slab.max.x && point.z >= slab.min.z && point.z <= slab.max.z)
    support[point.x < x - .283 ? 0 : point.z < z ? 1 : 2] = true
  }
  assert.deepEqual(support, [true, true, true])

  const down = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0), 0, 1)
  for (let i = 0; i < 180; i++) {
    const a = i * Math.PI/90
    const at = (r) => [x + Math.cos(a)*r, z + Math.sin(a)*r]
    const [u,v] = at(bed - .05)
    down.ray.origin.set(u, ground + .5, v)
    const hit = down.intersectObject(mesh('Bed'), false)[0]
    assert(hit && Math.abs(hit.point.y - floor(u, v) - .066) < .002)
    for (const radius of [.16, .36, .86]) {
      assert(obstruction(...at(bed + radius - .01), radius))
      assert(!obstruction(...at(bed + radius + .01), radius))
    }
    assert(obstruction(...at(1.45), .16, .42))
    assert(!obstruction(...at(1.45), .16, 1.64))
    assert(!obstruction(...at(.29), .16, 5))
    assert(obstruction(...at(.29), .16, 1.64))
    assert(obstruction(...at(.18), .16, 3.9))
    assert(pathDistance(...at(bed + .9)) < 0)
  }
  // Start and end on the old centre line. Leave the two drains and both
  // measured road ends clear. The split starts before the flower bed.
  for (const side of [-1, 1]) {
    for (let i = -140; i <= 140; i++) {
      const ahead = i*.05
      const offset = side * Math.min(3.6, 7-Math.abs(ahead))
      assert(!obstruction(x + ahead, z + offset, .86))
      close(floor(x + ahead, z + offset), ground)
    }
  }
  // Both surveyed spurs have a 1.5 m half-width. The second ends at an
  // existing tree pit (138.86, -9.2). Walk around it on the bench side.
  for (const [u, v] of [[138.3, -24.5], [139.5, -9.4]])
    assert(Math.hypot(u - x, v - z) > bed + 1.5 + .86)
  assert(!obstruction(138.3, -24.5, 1.5))
  for (let i = 0; i <= 80; i++) {
    const t = i/80
    assert(!obstruction(128 + 6*t, -8.1 - .7*t, .86))
    assert(!obstruction(134, -8.8 - 3.6*t, .86))
    assert(!obstruction(134 + 11*t, -12.4, .86))
  }

  const far = box('DistantBronze')
  for (const axis of ['x','y','z']) {
    close(far.min[axis], bronze.min[axis], .07)
    close(far.max[axis], bronze.max[axis], .07)
  }
  const { compactSepang } = await server.ssrLoadModule('/src/scene/sepangVisibility.ts')
  const view = new T.PerspectiveCamera(), shadow = new T.OrthographicCamera()
  compactSepang(new T.Group(), view, shadow)
  const inView = (o) => o.visible && o.layers.test(view.layers)
  const casts = (o) => o.visible && o.castShadow && o.layers.test(shadow.layers)
  const triangles = (distance, near) => {
    update(eye.set(x - distance, ground + 1.75, z))
    let count = 0, depth = 0
    scene.traverseVisible((o) => {
      if (!o.isMesh) return
      if (inView(o)) count += o.geometry.index.count/3
      if (casts(o)) depth += o.geometry.index.count/3
    })
    for (const key of ['Effigy', 'Ixora', 'Inscription']) assert.equal(inView(mesh(key)), near)
    for (const key of ['DistantBronze', 'DistantHedge']) {
      assert.equal(inView(mesh(key)), !near)
      assert(casts(mesh(key)))
    }
    assert(depth < 8000 && !casts(mesh('Effigy')) && !casts(mesh('Ixora')))
    assert(inView(mesh('Plinth')) && inView(mesh('Bed')) && inView(mesh('Footing')))
    assert(casts(mesh('Plinth')) && casts(mesh('Bed')) && casts(mesh('Footing')))
    return count
  }
  const high = triangles(5, true)
  assert.equal(triangles(36, true), high)
  const low = triangles(41, false)
  assert.equal(triangles(36, false), low)
  assert.equal(triangles(32, true), high)
  assert(low > 1000 && low < high*.1)
  console.log('XMUM forecourt', { high, low, support, clearance: land.roadDistance(x, z)-bed })
}
