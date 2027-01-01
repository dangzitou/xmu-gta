import assert from 'node:assert/strict'
import * as T from 'three'
import site from '../../src/scene/MY_SportsCentre.json' with { type: 'json' }

export function checkCourts(batch, courts, land, floor, obstruction, pathDistance) {
  const parts = name => batch.root.children.filter(o => o.material.name === name)
  const acrylic = parts('CourtAcrylic'), steel = parts('CourtSteel'), net = parts('CourtCord')
  assert(net.length && net.every(o => o.material.side === T.DoubleSide && !o.material.transparent))
  assert([...acrylic, ...steel, ...net].every(o => o.receiveShadow && o.castShadow))
  const fixtures = parts('CampusLamp')
  assert.equal(new Set(site.lights.map(([x, z]) => [x, z].join())).size, 27)
  const check = new T.Raycaster(new T.Vector3(), new T.Vector3(0, 1, 0), 0, 1)
  for (const [x, z, sign, , other] of site.lights) {
    assert(obstruction(x, z), 'existing fence post')
    for (const side of [-1, 1]) {
      const aim = other && side < 0 ? -sign : sign
      check.ray.origin.set(x + side * .37, 6.2, z + aim * .184)
      const hit = check.intersectObjects(fixtures, false)[0]
      assert(hit && Math.abs(hit.point.y - 6.745) < .03, 'floodlight ' + [x,z])
    }
  }
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0), 0, 6)
  function height(parts, x, z) {
    const y = floor(x, z)
    ray.ray.origin.set(x, y + 5, z)
    return ray.intersectObjects(parts, false)[0]?.point.y - y
  }

  // Independent of the exported slabs, check all twelve sets of markings
  // and the matching equipment on the final batched meshes.
  const groups = [
    [267, [270.3, 289.7, 309.1], 5.485, 11.885],
    [267.7, [338.6, 356.8, 375], 4.5, 9],
    [228.55, [267.7, 287.5], 8, 14],
    [228.55, [308.45], 7.5, 14],
    [228.65, [337.7, 355.85, 374], 7.5, 14],
  ]
  assert.equal(courts.length, groups.length)
  for (const [i, [x, centres, w, d]] of groups.entries()) {
    const [cx, cz, rx, rz, y] = courts[i]
    assert(x === cx && y === -.815)
    for (const z of centres) {
      assert(Math.abs(z - cz) + w < rz && d < rx)
      for (const s of [-1, 1]) {
        const a = x + s * 2, b = z + .9
        assert(!obstruction(a, b) && floor(a, b) === y && Math.abs(height(acrylic, a, b)) < .002)
        assert(land.roadDistance(a, b) > 0 && pathDistance(a, b) > 0)
        assert(Math.abs(land.height(a, b) + .9) < .001)
        for (const [u, v] of [[a, z + s*w], [x + s*d, b]]) {
          const h = height(acrylic, u, v)
          assert(h > .001 && h < .007, 'court paint ' + [u, v, h])
        }
        if (i < 2) {
          const post = z + s * (i === 0 ? 6.4 : 5.25)
          assert(obstruction(x, post) && height(steel, x, post) > 1)
          assert(!obstruction(x, post + s))
        } else if (i === 2) {
          const end = x + s*14
          assert(!obstruction(end, z) && obstruction(end, z + 1.54) && obstruction(end + s*1.1, z))
          assert(Math.abs(height(steel, end, z) - 2.08) < .015)
        } else {
          assert(obstruction(x + s*15, z) && height(steel, x + s*15, z) > 3.5)
          assert(!obstruction(x + s*12.425, z))
          assert(Math.abs(height(steel, x + s*12.425, z + .23) - 3.05) < .03)
        }
      }
      if (i < 2) {
        assert(obstruction(x, z))
        assert(Math.abs(height(steel, x, z) - (i === 0 ? .914 : 2.43)) < .02)
      }
    }
  }

  // Walk across each fence through the gap, then test both adjoining rails.
  function gate(x, z, dx, dz) {
    for (const s of [-1, 1]) {
      const u = x + s*dz*1.5, v = z + s*dx*1.5
      assert(obstruction(u, v) && height(steel, u, v) > 3, 'court fence ' + [u, v])
    }
    for (let d = -1; d <= 1; d += .25) {
      const u = x + d*dx, v = z + d*dz
      assert(!obstruction(u, v, .86) && Number.isNaN(height(steel, u, v)), 'court gate ' + [u, v])
    }
  }
  for (const [x, z] of [[260,318.7], [260,329.5], [224.5,319.4], [224.5,328.7]]) gate(x, z, 0, 1)
  for (const [x, ...openings] of [
    [248.7, 280, 299.4], [249.4, 347.7, 365.9], [243.9, 277.6, 302.5],
    [244.2, 346.8, 364.9], [213.2, 277.6, 302.5], [213.1, 346.8],
  ]) for (const z of openings) gate(x, z, 1, 0)

  function aisle(x, z) {
    assert(pathDistance(x, z) <= 0 && !obstruction(x, z), 'court aisle ' + [x, z])
    assert(floor(x, z) === land.height(x, z) && Number.isNaN(height(acrylic, x, z)))
  }
  for (const t of [-1.2, 0, 1.2]) {
    for (let z = 258; z <= 383; z += .5) aisle(246.5 + t, z)
    for (let x = 205; x <= 295; x += .5) aisle(x, 324 + t)
  }
  // Continue through the covered walk. Its floor is above the terrain.
  for (const t of [-1.1, 0, 1.1]) {
    for (let x = 295; x <= 305; x += .25) {
      const z = 325 + t
      assert(pathDistance(x, z) < 1e-6 && !obstruction(x, z), 'arcade access ' + [x, z])
      assert(Math.abs(floor(x, z) - floor(x - .25, z)) < .35)
    }
  }
}
