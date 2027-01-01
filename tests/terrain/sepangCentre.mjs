import assert from 'node:assert/strict'

export function checkCentre(stops, floor, obstruction, contact, pathDistance) {
  const gym = stops.find(([name]) => name === '体育馆')
  const pool = stops.find(([name]) => name === '泳池')
  assert(gym && pool)
  // Walk from the courts through the entrance, up all three flights,
  // around the pool, and back down to the north side of the promenade.
  const route = [[195, 324], gym.slice(1, 3), [295, 324], [295, 258.5],
    [332, 258.5], pool.slice(1, 3), [318, 264], [318, 325],
    [346, 325], [346, 264], pool.slice(1, 3), [332, 258.5],
    [295, 258.5], [295, 250], [362.5, 250], [362.5, 330], [395, 330]]
  for (const step of [.235, .5]) {
    let [x, z] = route[0]
    for (const [a, b] of route.slice(1)) {
      assert(x === a || z === b)
      while (x !== a || z !== b) {
        const from = floor(x, z)
        x = Math.abs(x - a) <= step ? a : x + step * Math.sign(a - x)
        z = Math.abs(z - b) <= step ? b : z + step * Math.sign(b - z)
        assert(!obstruction(x, z), 'B1 route ' + [x, z])
        assert(Math.abs(floor(x, z) - from) < .35, 'B1 step ' + [x, z])
        if (x < 304.55 || z <= 250 || x >= 360) assert(pathDistance(x, z) < 0, 'B1 path ' + [x, z])
      }
    }
  }
  for (let flight = 0; flight < 3; flight++) {
    const start = 306 + 7.44 * flight
    for (let i = 0; i < 18; i++) {
      const x = start + (i + .5) * .33
      assert(Math.abs(floor(x, 258.5) - (-.41 + (18 * flight + i + 1) * .17)) < .001)
      // At the rear edge the sloping beam used to stick through the tread.
      for (const offset of [-.148, 0, .145])
        assert(Math.abs(contact(x + offset, 258.5)) < .003, 'B1 tread ' + [flight, i, offset])
      assert(obstruction(x, 256.1) && obstruction(x, 260.9))
    }
    assert(Math.abs(contact(start + 6.5, 258.5)) < .003, 'landing ' + flight)
  }
  for (const [x, z] of [[332, 258.5], [332, 264], [318, 295], [346, 295], [332, 325]]) {
    assert.equal(floor(x, z), 8.77)
    assert(Math.abs(contact(x, z)) < .003, 'upper deck ' + [x, z])
  }
  for (const x of [319.6, 330.75, 344.4]) {
    for (const z of [270.1, 295, 319.9]) {
      assert.equal(obstruction(x, z), '泳池')
      assert(!obstruction(x, z, .16, 1.64))
      assert.equal(floor(x, z), 8.66)
      assert(Math.abs(contact(x, z)) < .003, 'pool water')
    }
  }
  for (const s of [-1, 1]) {
    for (let lane = 0; lane < 10; lane++) {
      const x = 332 + (lane - 4.5) * 2.5, z = 295 + s * 25.8
      assert(obstruction(x, z) && contact(x, z) > .7, 'pool starting block')
    }
    for (const z of [273.3, 316.7]) assert(obstruction(332 + s * 12.75, z), 'pool ladder')
    for (let z = 263; z <= 327; z += 8) assert(obstruction(332 + s * 15.7, z), 'vault post')
  }
  assert(obstruction(332, 341), 'sports hall')
}
