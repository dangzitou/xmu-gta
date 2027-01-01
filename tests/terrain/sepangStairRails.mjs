import assert from 'node:assert/strict'
import * as T from 'three'

export function checkStairRails(scene, stairs, floor, obstruction) {
  const foot = scene.getObjectByName('B4_B4Foot')
  assert(foot)
  assert.equal(stairs.length, 2)
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0), 0, 1.64)
  for (const [a, b, sign] of stairs) {
    // The gallery partly buries the centre rail on one flight. Measure
    // each bar against the local walking surface before testing clearance.
    for (const run of [.65, 1.15, 1.85]) {
      const x = a + sign * run
      for (const z of [b - 9.8, b, b + 9.8]) {
        const y = floor(x, z)
        ray.ray.origin.set(x, y + 1.64, z)
        const hit = ray.intersectObject(foot, true)[0]
        assert.equal(hit?.object.material.name, 'CampusAlu', 'missing rail at ' + [x, z])
        const height = hit.point.y - y
        assert(obstruction(x, z, .16, height))
        assert(!obstruction(x, z, .16, height + .3))
        for (const side of [-1, 1]) {
          assert.equal(obstruction(x, z + side * .39), '扶手')
          assert(!obstruction(x, z + side * .41))
        }
      }
    }
    // Run up both lanes at the game's maximum 0.5 m stride.
    for (const z of [b - 1.5, b + 1.5]) {
      let last = floor(a + sign * 4, z)
      for (let run = 3.5; run >= -1.5; run -= .5) {
        const x = a + sign * run, y = floor(x, z)
        assert(!obstruction(x, z) && Math.abs(y - last) < .35, 'blocked lane at ' + [x, z])
        last = y
      }
    }
  }
}
