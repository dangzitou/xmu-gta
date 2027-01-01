import assert from 'node:assert/strict'
import * as T from 'three'
import plan from '../../src/scene/MY_ExchangeCentre.json' with { type: 'json' }

function world(w, u, v) {
  const s = Math.sin(w.yaw), c = Math.cos(w.yaw)
  return [w.x + s * u + c * v, w.z + c * u - s * v]
}

export function checkExchange(scene, stops, floor, obstruction, land, pathDistance) {
  const { wings } = plan
  assert.equal(wings.length, 5)
  const stop = stops.find(([name]) => name === '学术交流中心')
  assert(stop && !obstruction(stop[1], stop[2]))
  // Interpolate the path field over the same two-metre triangles as the lawn.
  // A narrow corner can be paved on the plan and still show grass in-game.
  function paving(x, z) {
    const a = 2 * Math.floor(x / 2), b = 2 * Math.floor(z / 2)
    const u = (x - a) / 2, v = (z - b) / 2
    const p = pathDistance(a, b), q = pathDistance(a + 2, b)
    const r = pathDistance(a, b + 2), t = pathDistance(a + 2, b + 2)
    return u + v <= 1 ? p + u * (q - p) + v * (r - p) : t + (1 - u) * (r - t) + (1 - v) * (q - t)
  }
  assert(paving(stop[1], stop[2]) < -1, 'IAEC forecourt')
  assert(paving(100, -369) > 0 && paving(148, -369) > 0, 'IAEC lawn')

  scene.updateMatrixWorld(true)
  const ray = new T.Raycaster()
  function support([x, z], top, step = false) {
    assert(!obstruction(x, z), 'IAEC gallery ' + [x, z])
    const y = step ? Math.max(top, land.height(x, z)) : top
    assert(Math.abs(floor(x, z) - y) < .001, 'IAEC floor ' + [x, z])
    ray.ray.origin.set(x, top + .24, z)
    ray.ray.direction.set(0, -1, 0)
    ray.far = .48
    const hit = ray.intersectObject(scene, true)[0]
    assert(hit && Math.abs(hit.point.y - top) < .004, 'IAEC slab ' + [x, z, top, hit?.point.y])
  }

  // Use the same X-then-Z movement and maximum sprint stride as malaysia.ts.
  function walk([x, z], [a, b]) {
    const n = Math.ceil(Math.hypot(a - x, b - z) / .5)
    const dx = (a - x) / n, dz = (b - z) / n
    for (let i = 0; i < n; i++) {
      const u = x + dx, v = z + dz
      assert(!obstruction(u, z) && Math.abs(floor(u, z) - floor(x, z)) < .35, 'IAEC X ' + [u, z])
      assert(!obstruction(u, v) && Math.abs(floor(u, v) - floor(u, z)) < .35, 'IAEC Z ' + [u, v])
      if (floor(u, v) === land.height(u, v)) assert(paving(u, v) < 0, 'IAEC paving ' + [u, v])
      x = u
      z = v
    }
  }

  for (const [i, w] of wings.entries()) {
    const mid = (w.core + w.post) / 2, end = w.width / 2 - .3
    assert(obstruction(w.x, w.z), 'IAEC interior ' + i)
    for (const side of [-1, 1]) {
      const entrance = world(w, 0, side * mid)
      const outside = side * (w.depth / 2 + 2)
      walk(world(w, -end, outside), world(w, end, outside))
      walk(world(w, 0, outside), entrance)
      walk(world(w, -end, side * mid), world(w, end, side * mid))
      for (const u of [-end, 0, end]) support(world(w, u, side * mid), w.deck)
      for (const u of w.columns) {
        const [x, z] = world(w, u, side * w.post)
        assert(obstruction(x, z) && obstruction(x, z, .16, 1.64), 'IAEC pier ' + [i, u, side])
      }
      const [x, z] = world(w, w.columns[0], side * mid)
      ray.ray.origin.set(x, w.deck + 1.2, z)
      ray.ray.direction.set(side * Math.cos(w.yaw), 0, -side * Math.sin(w.yaw))
      ray.far = w.post - mid
      assert(ray.intersectObject(scene, true).length, 'IAEC pier geometry ' + [i, side])
    }
    for (const u of [-end, 0, end]) support(world(w, u, -w.depth / 2 - .36), w.deck - .15, true)
    if (i === 3) walk(stop.slice(1, 3), world(w, 0, -mid))

    // Follow the centre of each tapering gap under the elevated links.
    if (!i) continue
    const prev = wings[i - 1]
    function gap(t) {
      const [x, z] = world(prev, -prev.width / 2, t * prev.depth / 2)
      const [a, b] = world(w, w.width / 2, t * w.depth / 2)
      return [(x + a) / 2, (z + b) / 2]
    }
    walk(gap(-1.3), gap(1.3))
    const [x, z] = gap(0)
    assert.equal(floor(x, z), land.height(x, z))
    ray.ray.origin.set(x, floor(x, z) + .1, z)
    ray.ray.direction.set(0, 1, 0)
    ray.far = 3
    assert(!ray.intersectObject(scene, true).length, 'IAEC overhead link ' + i)
  }
}
