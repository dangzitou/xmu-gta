import assert from 'node:assert/strict'
import * as T from 'three'

export function checkArcades(models, plans, panels, { stops, floor, obstruction, pathDistance, dormGarden, cameraReach, playerOcclusion }) {
  const ray = new T.Raycaster()
  const steep = -.75
  let checked = 0
  // Reproduce the camera boom sweep. Neither a missed roof nor an
  // invisible low ceiling should pass the independent packed-mesh check.
  function orbit(x, z, yaw, pitch, distance = 4.9) {
    assert(!obstruction(x, z))
    ray.ray.origin.set(x, floor(x, z) + 1.64, z)
    ray.ray.direction.set(-Math.cos(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.sin(yaw) * Math.cos(pitch))
    return cameraReach(ray.ray.origin, ray.ray.direction.clone().negate(), distance)
  }
  function checkView(x, z, yaw, pitch = steep, distance = 4.9, target = models[1]) {
    const reach = orbit(x, z, yaw, pitch, distance)
    const hit = ray.intersectObjects(Array.isArray(target) ? target : [target], true)[0]
    assert(hit && hit.distance < distance, 'expected an obstruction above ' + [x, z])
    const gap = hit.distance - reach
    assert(gap > .04 && gap < .9, 'camera gap at ' + [x, z, yaw, pitch, gap])
    checked++
  }
  // Recover each bay from the exported posts, independent of the slab
  // list. At one metre high the two packed shafts are 1.50 m either side.
  let bays = 0
  for (const index of [0, 2]) {
    const posts = plans[index].walls.filter(([, , w, d]) => w === .85 && d === .85)
    for (let i = 0; i < posts.length; i += 2) {
      const [a, b] = posts[i], [c, d] = posts[i + 1]
      const x = (a + c) / 2, z = (b + d) / 2
      ray.ray.origin.set(x, floor(x, z) + 1, z)
      for (const [px, pz] of [posts[i], posts[i + 1]]) {
        ray.ray.direction.set(px - x, 0, pz - z).normalize()
        // A B2 facade column overlaps the first pair. Check the gallery
        // shaft itself here, but the nearest surface for every camera ray.
        const shaft = ray.intersectObject(models[index], true).find((hit) => hit.object.parent.name.includes('_Gallery'))
        assert(shaft && Math.abs(shaft.distance - 1.5) < .02, 'gallery post ' + [px, pz])
      }
      // Aim the boom into this bay. At the posts it meets the hanging
      // lamp, 90 cm farther in it meets the tiles. Level travel stays clear.
      const yaw = a === c ? Math.PI : -Math.PI / 2
      checkView(x, z, yaw, steep, 4.9, models[index])
      checkView(x + (a === c ? .9 : 0), z + (b === d ? .9 : 0), yaw, steep, 4.9, models[index])
      assert(Math.abs(orbit(x, z, yaw, 0) - 4.88) < .001, 'level camera ' + [x, z])
      bays++
    }
  }
  assert.equal(bays, 49)
  // At the open end of the portico the camera clears the last beam.
  assert(Math.abs(orbit(177.1, -45, -Math.PI / 2, -.46) - 4.88) < .001)
  assert(!ray.intersectObjects(models, true).some((hit) => hit.distance < 4.9))
  // Follow the last B3 bay between the rails. Either the B4 lintel or
  // its separately mounted plaque can be first in the line of sight.
  checkView(337, -151, Math.PI, steep, 4.9, [models[2], panels])
  for (const [x, z] of [[419, 330], [481, 326], [424, 251], [481, 169], [556, 182]]) {
    checkView(x, z, 0)
    checkView(x, z, Math.PI / 2)
    for (const side of [-1, 1]) {
      checkView(x + 22 * side, z, -Math.PI / 2)
      checkView(x + 6 * side, z, -Math.PI / 2)
    }
    for (let u = -5; u <= 5; u += .25) assert(!obstruction(x + u, z, .36))
  }
  // The campus cafe now opens into an oval colonnade. Sweep along
  // the entry lintel and back under the continuous upper gallery.
  checkView(487.5, 268.28, 0)
  checkView(485.29, 265, 0)
  checkView(485.29, 265, Math.PI)
  for (const side of [-1, 1]) checkView(486.5, 265, side * Math.PI / 2)

  // Plates are generated separately from the campus mesh. A zoomed-out
  // camera can also clear the first slab and clip the next row of hoods.
  for (const [x, z] of [[397.5, 330], [485.29, 265], [468, -191]]) {
    checkView(x, z, 0, -.7, 4.9, panels)
    checkView(x, z, 0, steep, 4.9, panels)
  }
  for (const [x, z] of [[391.5, 330], [453.5, 326]]) checkView(x, z, 3.14, -.7, 9.9)

  const player = new T.Group(), backpack = new T.Object3D()
  player.add(backpack)
  const camera = new T.PerspectiveCamera(), sun = new T.OrthographicCamera()
  const update = playerOcclusion(player, camera, sun)
  const nearWall = orbit(397.94, 330, Math.PI, 0)
  assert.equal(nearWall, 0)
  for (const [reach, expected] of [
    [4.88, true], [nearWall, false], [.88, false], [1.04, true], [.88, true],
    [orbit(448, 265, 0, .09), false], [orbit(449, 265, 0, .09), true],
  ]) {
    update(reach)
    for (const part of [player, backpack]) {
      assert.equal(camera.layers.test(part.layers), expected)
      assert(sun.layers.test(part.layers))
    }
  }

  const stop = (name) => stops.find(([label]) => label === name).slice(1)
  const dorm = stop('学生公寓'), cafe = stop('餐厅')
  for (const view of [dorm, cafe]) assert(Math.abs(orbit(...view) - 4.88) < .001)
  function walk([x, z], dx, dz, length) {
    for (let u = .25; u <= length; u += .25) {
      const a = x + dx * .25, b = z + dz * .25
      assert(!obstruction(a, b) && Math.abs(floor(x, z) - floor(a, b)) < .35, 'column or step at ' + [a, b])
      x = a
      z = b
    }
  }
  walk(dorm, 1, 0, 22)
  walk(cafe, 0, -1, 30)
  walk(cafe, 0, 1, 10)
  walk(cafe, 1, 0, 14.5)
  // Walk a 2.4 m strip from the D3 apron into the D6 gallery. The
  // centre line alone would miss a trunk intruding from either verge.
  for (let j = -4; j <= 4; j++) {
    const z = cafe[1] + j * .3
    for (let x = 448; x <= 486; x += .25) {
      assert(pathDistance(x, z) < 0 && !obstruction(x, z), 'D3 link ' + [x, z])
      assert(Math.abs(floor(x, z) - floor(x - .25, z)) < .06)
    }
  }
  for (const { name, x, z, scale } of dormGarden) {
    const lamp = name === 'Lamp_Lawn'
    const radius = lamp ? .134 : .3 * scale
    assert(pathDistance(x, z) > radius + .35)
    assert.equal(obstruction(x, z), '景观设施')
    assert.equal(!!obstruction(x, z, .16, 1.64), !lamp, 'camera over a lawn lamp')
    assert(!obstruction(x, z + radius + .37))
  }
  console.log('Campus camera sweeps against surfaces and signs', checked)
}
