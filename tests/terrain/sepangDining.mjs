import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'

export async function checkDining(model, plan, { stops, floor, obstruction, pathDistance, land, batch }) {
  const sites = JSON.parse(await readFile('tools/terrain/sites.json', 'utf8'))
  const feature = sites[26].features.find((f) => f.osm === 'way/1079496598')
  assert.equal(feature.name, 'LY3')
  const { x, z, yaw, width, depth, deck, walls } = plan.ly3
  const c = Math.cos(yaw), s = Math.sin(yaw)
  const w = width / 2, d = depth / 2
  const point = (u, v) => [x + u * s + v * c, z + u * c - v * s]
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0), 0, .55)
  function support(u, v) {
    const [a, b] = point(u, v)
    ray.ray.origin.set(a, deck + .3, b)
    const hit = ray.intersectObject(model, true)[0]
    return hit?.point.y
  }
  // Test all four sides against both the independent survey and the packed
  // slab. This catches accidental reuse of the dormitories' short gallery.
  for (const i of [-1, 1]) {
    for (const j of [-1, 1]) {
      const [a, b] = point(i * w, j * d)
      assert(feature.points.some(([n, e]) => Math.hypot(a - n, b - e) < .1), 'LY3 survey corner')
      assert(Math.abs(land.height(a, b) + .04 - deck) < .001)
      assert(Math.abs(support(i * (w - .08), j * (d - .08)) - deck) < .002, 'LY3 slab')
      assert.equal(support(i * (w + .08), j * (d - .08)), undefined)
      assert.equal(support(i * (w - .08), j * (d + .08)), undefined)
    }
  }
  const [, a, b, angle] = stops.find(([name]) => name === 'LY3 食堂')
  assert(Math.abs(Math.atan2(z - b, x - a) - angle) < .001)
  for (let v = -Math.hypot(a - x, b - z); v < -d + 6; v += .25) {
    const p = point(0, v)
    assert(!obstruction(...p) && pathDistance(...p) < 0)
    assert(Math.abs(floor(...p) - deck) < .05)
  }
  for (let z = -56; z <= 4; z += .5) assert(pathDistance(477, z) < 0 && !obstruction(477, z))
  for (let i = 0; i <= 40; i++) {
    const p = [477 + (a - 477) * i / 40, -56 + (b + 56) * i / 40]
    assert(pathDistance(...p) < 0 && !obstruction(...p), 'LY4 turn to LY3')
  }
  // Walk a continuous loop inside the posts, including the rear and both
  // sides. A loose axis-aligned wall would block the oblique corners.
  for (const sign of [-1, 1]) {
    for (let i = -56; i <= 56; i++) {
      for (const [u, v] of [[25 * sign, i / 2], [25 * i / 56, 28.6 * sign]]) {
        const p = point(u, v)
        assert(!obstruction(...p), 'LY3 covered walk ' + p)
        assert(Math.abs(floor(...p) - deck) < .001)
        if (i % 8 === 0) assert(Math.abs(support(u, v) - deck) < .002, 'LY3 gallery contact')
      }
    }
  }
  assert(obstruction(...point(0, -22)))
  // Measure the clearance to each beam, a lamp and a bare section of the
  // slab. A camera raised to within 10 cm must retract on every side.
  const up = new T.Raycaster(new T.Vector3(), new T.Vector3(0, 1, 0), 0, 3)
  for (const [u, v] of [[0, -d + .36], [0, d - .43], [w - .45, 5], [-w + .45, 5],
                         [0, -d + 4.64], [.77, -d + 3.5]]) {
    const [a, b] = point(u, v)
    up.ray.origin.set(a, deck + 1.8, b)
    const height = up.intersectObject(model, true)[0]?.point.y - deck
    assert(height > 3 && height < 4.5)
    assert(!obstruction(a, b, .16, height - .45), 'LY3 camera retracts too early')
    assert(obstruction(a, b, .16, height - .1), 'LY3 camera enters roof')
  }
  const piers = walls.slice(1)
  assert(piers.length >= 30)
  for (const [u, v, size] of piers) {
    const [a, b] = point(u, v)
    assert(obstruction(a, b) && obstruction(a, b, .16, 1.75))
    // A camera 56 cm from the axis clears the shaft at eye level,
    // but its 16 cm probe must still see the wider base and capital.
    for (const side of [-1,1]) {
      const edge = point(u + side * .56, v)
      assert(obstruction(...edge), 'walked over plinth')
      assert(obstruction(...edge, .16, .3), 'camera entered stone foot')
      assert(!obstruction(...edge, .16, 1.64), 'camera caught on air')
      assert(obstruction(...edge, .16, 4), 'camera entered capital')
      assert(obstruction(...point(u + side * .47, v), .16, 1.64), 'camera entered shaft')
    }
    // At 37 cm the ray clears the 65 cm shaft and hits the wider stone foot.
    ray.ray.origin.set(a + s * .37, deck + .7, b + c * .37)
    const hit = ray.intersectObject(model, true)[0]
    assert(hit && Math.abs(hit.point.y - deck - .495) < .002, 'packed pier base')
    assert(!obstruction(...point(u + size / 2 + .4, v)))
  }
  // The camera keeps every finish; the depth pass uses the entire index
  // buffer with one opaque material. Neither pass may see the other's draw.
  const parts = model.getObjectByName('LY3_DiningHall').children
  const view = batch.root.children.find((o) => Array.isArray(o.material) && o.material[0] === parts[0].material)
  assert(view && parts.length > 1)
  const draws = batch.root.children.filter((o) => o.geometry === view.geometry)
  assert.equal(draws.length, 2)
  const caster = draws.find((o) => o !== view)
  assert.equal(caster.material, parts[0].material)
  assert(!view.layers.test(caster.layers))
  assert.equal(caster.count, 1)
  assert.equal(view.count, 1)
  assert.deepEqual(view.instanceMatrix.array, caster.instanceMatrix.array)
  assert.deepEqual(view.instanceMatrix.array, Float32Array.from(parts[0].matrixWorld.elements))
  const { index, groups, attributes } = view.geometry
  assert.equal(groups.length, parts.length)
  let offset = 0, vertex = 0
  for (const [i, part] of parts.entries()) {
    const g = part.geometry
    assert.equal(view.material[i], part.material)
    assert.deepEqual(groups[i], { start: offset, count: g.index.count, materialIndex: i })
    for (let k = 0; k < g.index.count; k++) assert.equal(index.getX(offset++), vertex + g.index.getX(k))
    for (const [name, original] of Object.entries(g.attributes)) {
      const merged = attributes[name]
      assert.equal(merged.normalized, original.normalized)
      assert.equal(merged.itemSize, original.itemSize)
      for (let j = 0; j < original.count; j++)
        for (let k = 0; k < original.itemSize; k++)
          assert.equal(merged.getComponent(vertex + j, k), original.getComponent(j, k))
    }
    vertex += g.attributes.position.count
  }
  assert.equal(offset, index.count)
  assert.equal(vertex, attributes.position.count)
  // Both storeys use one finish. The light pattern must break at the
  // actual mullions on all four elevations, never halfway across a door.
  const fronts = batch.root.children.filter((o) =>
    !Array.isArray(o.material) && o.material.userData.diningBay === plan.ly3.bay,
  )
  assert.equal(fronts.length, 2)
  assert.equal(fronts[0].material, fronts[1].material)
  for (const { geometry, material, count } of fronts) {
    assert.equal(count, 4)
    const uv = geometry.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) {
      const boundary = uv.getX(i) / material.userData.diningBay + .5
      assert(Math.abs(boundary - Math.round(boundary)) < .001, 'LY3 window bay')
    }
  }
  console.log('LY3 footprint', width, depth, yaw * 180 / Math.PI, 'degrees, piers', piers.length)
}
