import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { checkVisibility } from './sepangVisibility.mjs'
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { checkSepangHalls } from './sepangHalls.mjs'
import { checkMemorial } from './sepangMemorial.mjs'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { createServer } from 'vite'
import { checkGrandstand } from './sepangStand.mjs'
import { checkArcades } from './sepangArcades.mjs'
import { attachCanteen, checkCanteen } from './sepangCanteen.mjs'
const server = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
try {
  const { floor, obstruction, stops, plans, palms } = await server.ssrLoadModule('/src/scene/sepangSite.ts')
  const { malaysiaLand: land } = await server.ssrLoadModule('/src/scene/malaysiaTerrain.ts')
  const { pathDistance } = await server.ssrLoadModule('/src/scene/sepangPaths.ts')
  const { median, beds } = await server.ssrLoadModule('/src/scene/sepangGardens.ts')
  // Keep a four-metre strip along the grass island and across the gap.
  const cos = Math.cos(median.angle), sin = Math.sin(median.angle)
  for (let i = -80; i <= 80; i++) {
    const a = i / 4
    assert(!obstruction(median.x + cos * a, median.z + sin * a, 2), 'median walk')
    const x = median.x + a
    assert(!obstruction(x, -22 * (x + 10) / 208, 0.86), 'gate to A3')
    if (Math.abs(a) <= 9)
      assert(!obstruction(median.x - sin * a, median.z + cos * a, 2), 'crossing')
  }
  for (let i = 0; i <= 100; i++) {
    const gateX = stops[0][1] * (1 - i / 100)
    assert(pathDistance(gateX, 0) < -0.5 && !obstruction(gateX, 0))
    assert(pathDistance(22.8 + 1.6 * i / 100, -9.6 + 13.9 * i / 100) < -1.5)
    assert(pathDistance(348, 311 + i * 0.19) < -1.5)
    assert(pathDistance(348 + i * 0.49, 330) < -1.5)
  }
  assert(pathDistance(375, 320) > 0)
  // Both paved approaches to the B3 gallery must stay below the 35 cm
  // per-step cutoff, including a walking-speed step across the narrow lip.
  for (const side of [-1, 1]) {
    let last = floor(325, -151)
    for (let i = 1; i <= 60; i++) {
      const z = -151 + side * i * 0.2
      const y = floor(325, z)
      assert(!obstruction(325, z) && Math.abs(y - last) < 0.1)
      last = y
    }
  }
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const failures = []
  const models = []
  let canteen
  let tested = 0,
    bays = 0,
    steps = 0,
    maxError = 0
  for (const [label, x, z] of stops) {
    if (obstruction(x, z)) failures.push([label, 'blocked', obstruction(x, z)])
    if (!Number.isFinite(floor(x, z))) failures.push([label, 'floor'])
  }
  for (const [index, file] of ['CentralAxis', 'LifeDorms', 'AcademicSports'].entries()) {
    const bytes = await readFile('public/my/' + file + '.glb')
    const { scene } = await gltf.parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
    )
    if (file === 'LifeDorms') canteen = await attachCanteen(server, gltf, scene)
    scene.updateMatrixWorld(true)
    models.push(scene)
    const probe = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0), 0, 0.56)
    for (const [name, x, z, y] of plans[index].labels) {
      if (name === 'XMUM') continue
      const raised = plans[index].stairs.find(([, b]) => b === z)
      const ground = land.height(x + 0.8, z)
      const expected = ground + (raised?.[3] ?? 0) * 0.15 + 0.04
      if (Math.abs(expected - y + 3.68) > 0.08) failures.push([name, 'ground', expected, y - 3.68])
      // At the centre of the covered gallery, clear of columns and window sills.
      probe.ray.origin.set(x + 1.65, expected + 0.22, z + 1)
      const top = probe.intersectObject(scene, true)[0]?.point.y
      if (!Number.isFinite(top) || Math.abs(top - expected) > 0.025)
        failures.push([name, 'gallery', top, expected])
      assert(Math.abs(top - floor(x + 1.65, z + 1)) < 0.002, name + ' plinth')
      tested++
    }
    // Each 4 m bay begins with a pair of 85 cm posts. Derive the
    // centreline from the exported survey, independent of collision code.
    const posts = plans[index].walls.filter(([, , w, d]) => w === 0.85 && d === 0.85)
    const covered = { CentralAxis: 14, LifeDorms: 15, AcademicSports: 35, ExchangeCentre: 0 }
    assert.equal(posts.length / 2, covered[file], file + ' covered walks')
    for (let i = 0; i < posts.length; i += 2) {
      const [a, b] = posts[i], [c, d] = posts[i + 1]
      for (const along of [0.5, 2, 3.5]) {
        const x = (a + c) / 2 + (a === c ? along : 0)
        const z = (b + d) / 2 + (b === d ? along : 0)
        const y = floor(x, z)
        probe.ray.origin.set(x, y + 0.3, z)
        const top = probe.intersectObject(scene, true)[0]?.point.y
        if (!Number.isFinite(top) || Math.abs(top - y) > 0.002) failures.push(['bay', x, z, top, y])
      }
      bays++
    }
    for (const [a, b, sign, n] of plans[index].stairs) {
      for (let j = 0; j < n; j++)
        for (const offset of [-8, -5, -2, 2, 5, 8]) {
          const x = a + sign * (j + 0.5) * 0.4,
            z = b + offset
          const y = floor(x, z)
          probe.ray.origin.set(x, y + 0.17, z)
          const top = probe.intersectObject(scene, true)[0]?.point.y
          const err = Math.abs(top - y)
          if (!Number.isFinite(top) || err > 0.008) failures.push(['tread', x, z, y, top])
          maxError = Math.max(maxError, err)
          steps++
        }
    }
  }
  const { checkSigns } = await import('./sepangSigns.mjs')
  const panels = await checkSigns(server, plans, models)
  const { groundTiles, sepangBatches } = await server.ssrLoadModule('/src/scene/sepangBatches.ts')
  const tiles = groundTiles(new T.MeshStandardMaterial()).children
  const { checkSepangNight } = await import('./sepangNight.mjs')
  await checkSepangNight(server, models)
  const { position, normal, edges } = tiles[0].geometry.attributes
  const covered = new Uint8Array(600 * 600)
  const v = new T.Vector3()
  for (const { geometry, receiveShadow } of tiles) {
    assert(receiveShadow)
    assert.equal(geometry.attributes.position, position)
    assert.equal(geometry.attributes.normal, normal)
    assert.equal(geometry.attributes.edges, edges)
    const indices = geometry.index.array
    for (let j = 0; j < indices.length; j += 6) {
      const a = indices[j]
      const x = a % 601,
        z = Math.floor(a / 601)
      assert(x < 600 && z < 600)
      assert.equal(covered[z * 600 + x]++, 0)
      assert(
        indices[j + 1] === a + 601 &&
          indices[j + 2] === a + 1 &&
          indices[j + 3] === a + 601 &&
          indices[j + 4] === a + 602 &&
          indices[j + 5] === a + 1,
      )
      for (const i of [a, a + 1, a + 601, a + 602])
        assert(geometry.boundingSphere.distanceToPoint(v.fromBufferAttribute(position, i)) < 1e-8)
    }
  }
  assert(covered.every((cell) => cell === 1))

  const { dormGarden } = await server.ssrLoadModule('/src/scene/sepangArcades.ts')
  const { cameraReach, playerOcclusion } = await server.ssrLoadModule('/src/scene/sepangCamera.ts')
  bays += await checkCanteen(canteen, { floor, obstruction, pathDistance, cameraReach })
  checkArcades(models, plans, panels, { stops, floor, obstruction, pathDistance, dormGarden, cameraReach, playerOcclusion })

  // Compare feet to the rendered slope, including the bends at both
  // ends of the ramp to B4 and LY. The ground triangles are two metres.
  const slopeRay = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0), 0, 8)
  let drift = 0, worstGarden = []
  for (let i = 0; i <= 400; i++) {
    const x = i <= 112 ? 417 : 376 + (i - 112) * .32
    const z = i <= 112 ? -118 - i * 34 / 112 : -152
    assert(pathDistance(x, z) < -.7 && !obstruction(x, z), 'upper walk ' + [x, z])
    slopeRay.ray.origin.set(x, 6, z)
    const y = slopeRay.intersectObjects(tiles, false)[0]?.point.y
    const delta = Math.abs(y - floor(x, z))
    assert(Number.isFinite(delta))
    if (delta > drift) {
      drift = delta
      worstGarden = [x, z, y, floor(x, z)]
    }
  }
  console.log('Audience garden walking surface', drift, worstGarden)
  assert(drift < .05)

  // Ray-test the actual two-metre triangles against the stage. Sampling
  // just the procedural elevation misses cells crossing the platform rim.
  const { checkFurong, checkShore, checkReflection } = await import('./sepangWaterfront.mjs')
  const furong = await checkFurong(gltf, floor, obstruction, land)
  models.push(furong)
  const { faceStage, shoreGarden, lowBeds, shoreObstacle } = await server.ssrLoadModule('/src/scene/sepangWaterfront.ts')
  const island = faceStage(models[2])
  await checkReflection(server, models, land.waters[0].level)
  const aisle = furong.getObjectByName('Amphitheatre_Aisle')
  assert(aisle)
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0), 0, 2)
  let music = 0, clearance = Infinity
  for (let x = 408; x <= 426; x += 0.5)
    for (let z = -108; z <= -90; z += 0.5) {
      if (Math.hypot(x - 417, z + 99) >= 9.1) continue
      ray.ray.origin.set(x, 1.8, z)
      const turf = ray.intersectObjects(tiles, false)[0]?.point.y
      const y = floor(x, z)
      clearance = Math.min(clearance, y - turf)
      if (!obstruction(x, z)) {
        const top = ray.intersectObjects([island, aisle], true)[0]?.point.y
        assert(Math.abs(top - y) < 0.002, 'stage at ' + [x, z, top, y])
      }
      music++
    }
  assert(clearance > 0.05 && music === 1041)
  assert(palms.every(([x, z]) => Math.hypot(x - 417, z + 99) > 13))
  for (const [x, z, type] of [[411, -95, '灯柱'], [423, -95, '灯柱'], [413.5, -109.25, '看台']]) {
    assert.equal(obstruction(x, z), type)
    ray.ray.origin.set(x, type === '灯柱' ? 7 : 2, z)
    assert(ray.intersectObject(island, true)[0]?.point.y > (type === '灯柱' ? 6 : 1.4))
  }
  assert(!obstruction(421, -105) && !obstruction(407, -99))
  // Cross both sides of the bevel along the open north end and the lake.
  for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0]]) {
    let last = floor(417, -99)
    for (let i = 1; i <= 44; i++) {
      const x = 417 + dx * i / 4, z = -99 + dz * i / 4
      assert(!obstruction(x, z) && Math.abs(floor(x, z) - last) < 0.35)
      last = floor(x, z)
    }
  }

  const kit = await readFile('public/XmuKit.glb')
  const { scene } = await gltf.parseAsync(
    kit.buffer.slice(kit.byteOffset, kit.byteOffset + kit.byteLength),
    '',
  )
  // The camphor trees and shrubs both use KitBark. Only the shrub
  // branches switch out with the small leaf cards at the 58 m boundary.
  const shrubWood = scene.getObjectByName('Kit_Shrub_Wood').geometry
  const batch = sepangBatches([...models, scene], () => {})
  const lampCount = checkShore(shoreGarden, batch, scene, floor, land, obstruction, lowBeds, shoreObstacle)
  batch.root.updateMatrixWorld(true)
  const { a3Plaza, forecourt, lakeside, lawnLamps } = await server.ssrLoadModule('/src/scene/sepangGardens.ts')
  // Both surveyed spurs end on the A3 paving. Keep the entrance loop
  // outside the stone finish, and the approach centred on the lower stair.
  const insidePlaza = (x, z) => Math.abs(x - a3Plaza.x) < a3Plaza.rx && Math.abs(z - a3Plaza.z) < a3Plaza.rz
  for (const [x, z] of [[138.3, -24.5], [139.5, -9.4]]) {
    assert(land.roadDistance(x, z) < 0 && insidePlaza(x, z) && pathDistance(x, z) < 0)
  }
  assert(!insidePlaza(124.3 + 3, -23.1) && !insidePlaza(125.1 + 3, -7.8))
  const [top, axisZ, direction, risers] = plans[0].stairs[0]
  const foot = top + direction * risers * 0.4
  assert.equal(a3Plaza.z, axisZ)
  assert(insidePlaza(foot, axisZ))
  // Match light pools to the translated, dequantized glass in the kit.
  const glass = batch.root.children.find((o) => o.material.name === 'SpotGlass')
  assert.equal(lawnLamps.length, 6)
  assert.equal(glass.count, lawnLamps.length)
  const matrix = new T.Matrix4()
  glass.geometry.computeBoundingBox()
  const centres = lawnLamps.map((_, i) => {
    glass.getMatrixAt(i, matrix)
    return glass.geometry.boundingBox.getCenter(new T.Vector3()).applyMatrix4(matrix)
  })
  for (const { x, z } of lawnLamps) {
    assert(insidePlaza(x, z) && pathDistance(x, z) < -3.1)
    assert(centres.some((p) => Math.hypot(x - p.x, z - p.z) < 0.001 && p.y > floor(x, z)))
  }
  // Probe the granite rim and first seat slat, avoiding the tree opening
  // and the seven-millimetre gap on the centreline of the bench.
  for (const { x, z, name } of [...forecourt, ...lakeside, ...beds]) {
    assert(obstruction(x, z) && land.waters[0].distance(x, z) > 1.5)
    if (name === 'Groundcover') continue
    const geometry = new Set()
    scene.getObjectByName('Kit_' + name).traverse((o) => { if (o.isMesh) geometry.add(o.geometry) })
    const copies = batch.root.children.filter((o) => geometry.has(o.geometry))
    ray.ray.origin.set(x + (name === 'TreePit' ? 0.685 : 0), floor(x, z) + 1.5, z + (name === 'Bench_Stone' ? 0.045 : 0))
    const y = ray.intersectObjects(copies, false)[0]?.point.y - floor(x, z)
    assert(y > 0 && y < 1.2, 'empty garden collision ' + [name, x, z, y])
    if (name === 'Bench_Stone') assert(Math.abs(y - 0.459) < 0.003)
  }
  const site = JSON.parse(await readFile('src/scene/MY_KahKee.json', 'utf8'))
  assert.equal(site.z, axisZ)
  await checkMemorial(server, gltf, site, { floor, obstruction, stops, land, pathDistance })
  // The axial path divides at the circular bed. The other four lines
  // (including the two flush drains) remain clear up to the stairs.
  for (let x = 128; x < foot; x += 0.25)
    for (const offset of [-11, -5, 0, 5, 11]) {
      const z = axisZ + offset
      const inBed = offset === 0 && Math.abs(x - site.x) <= site.bed + .86
      assert.equal(Boolean(obstruction(x, z, .86)), inBed, 'plaza access ' + [x, z])
      if (insidePlaza(x, z)) assert(pathDistance(x, z) <= 0 && floor(x, z) === land.height(x, z))
    }
  // Probe the final instances, including the relocated garden seats
  // and the white paint over three different playing surfaces.
  function contact(x, z) {
    const y = floor(x, z)
    ray.ray.origin.set(x, y + 1.25, z)
    return ray.intersectObject(batch.root, true)[0]?.point.y - y
  }
  checkSepangHalls(models[0], plans[0], floor, obstruction, batch.root)
  for (const [x, z] of [[44, 307], [85, 314], [225, 300], [217, 358], [230, 328], [230, 382]]) {
    assert(!obstruction(x, z))
    assert(Math.abs(contact(x, z)) < 0.002, 'sports floor ' + [x, z])
  }
  const courtCentres = [268, 290.5, 315.5]
  for (const [x, z] of [[103, 305], [103, 337], ...courtCentres.map(z => [229, z])]) {
    const h = contact(x, z)
    assert(h > 0.001 && h < 0.007, 'grounded line ' + [x, z, h])
  }
  for (const z of courtCentres) {
    for (let x = 213.5; x <= 244.5; x += 0.5)
      for (let dz = -10; dz <= 10; dz += 0.5) {
        assert(land.roadDistance(x, z + dz) > 0 && pathDistance(x, z + dz) > 0)
        assert(Math.abs(land.height(x, z + dz) + 0.9) < 0.001)
      }
    for (const edge of [-1, 1]) {
      assert(Math.abs(contact(229, z + edge * 9.99)) < 0.002)
      assert(Math.abs(contact(229, z + edge * 8) - 0.004) < 0.002)
      assert(Math.abs(contact(229 + edge * 14, z + 3) - 0.004) < 0.002)
    }
  }
  // No slab in the full width of the hall path or the pool access gap.
  for (let x = 214; x <= 245; x += 1)
    for (const z of [279.25, 300.6, 303, 305.4, 325.6, 326.25, 326.9]) {
      assert(!obstruction(x, z) && Number.isNaN(contact(x, z)), 'clear approach ' + [x, z])
      assert.equal(floor(x, z), land.height(x, z))
    }
  // The old court covered the pool deck and extended under the water.
  assert.equal(floor(229, 328), -0.83)
  ray.ray.origin.set(229, 0, 331)
  const underWater = ray.intersectObject(batch.root, true)
  assert(underWater.length && !underWater.some(hit => hit.object.material.name === 'CampusTiles'))
  for (const s of [-1, 1]) {
    for (let lane = -4; lane <= 4; lane++) {
      const x = 230 + 2.5 * lane, z = 355 + s * 25.65
      assert(obstruction(x, z) && contact(x, z) > 0.68, 'pool starting block')
    }
    for (const z of courtCentres) {
      const x = 229 + 13 * s
      ray.ray.origin.set(x, 3, z)
      assert(obstruction(x, z) && ray.intersectObject(batch.root, true).length, 'basketball hoop')
    }
    for (const z of [270, 296, 322]) assert(!obstruction(229 + 13 * s, z), 'old hoop position')
    for (const z of [301.34, 308.66]) assert(obstruction(103 + 48 * s, z), 'goal post')
  }
  for (let x = 315; x <= 333; x += 0.25) assert(!obstruction(x, -151), 'open B3 gallery')
  for (const z of [-150, -151, -152]) assert(Math.abs(contact(320, z)) < 0.002, 'no bench through B3')
  for (const z of [-145, -139, -133, -127, -121]) {
    assert(obstruction(317, z) && contact(317, z) > 0.6, 'garden seat ' + z)
    assert(!obstruction(317, z + 3), 'passage between seats')
  }
  // Compare the planting points to the rendered two-metre grid on the
  // grade, not just the analytic height used by the placement code.
  const foliage = batch.root.children.filter((o) => o.material.name === 'kit-foliage-shrub' && o.instanceColor)
  const shrubsInBeds = beds.filter((p) => p.name !== 'Lamp_Lawn')
  assert.equal(beds.length - shrubsInBeds.length, 4)
  assert.equal(foliage.length, 4, 'two layers with two levels of detail each')
  for (const o of foliage) {
    assert(o.isInstancedMesh)
    const { color, position } = o.geometry.attributes
    assert.equal(color.count, position.count)
    assert(color.getX(0) > 0 && color.getY(0) > 0 && color.getZ(0) > 0)
  }
  for (const { x, z, rx, rz, name } of beds) {
    for (const u of [x - rx, x + rx]) for (const v of [z - rz, z + rz])
      assert(land.roadDistance(u, v) > 1.5 && pathDistance(u, v) > 0, 'median corner on road')
    assert(obstruction(x, z, 0.16, 0.3) && !obstruction(x, z, 0.16, 1.64), 'orbit above planting')
    ray.ray.origin.set(x, floor(x, z) + 1, z)
    const grass = ray.intersectObjects(tiles, false)[0]?.point.y
    assert(Math.abs(grass - floor(x, z)) < 0.002, 'floating plant or lamp')
    const a = Math.abs((x - median.x) * cos + (z - median.z) * sin) - median.along
    const b = Math.abs((z - median.z) * cos - (x - median.x) * sin) - median.across
    if (name !== 'Lamp_Lawn') assert(Math.hypot(a / median.length, b / median.width) < 1)
    else assert(Math.hypot(a - median.lamp, b) < 0.001, 'light pool')
  }
  for (const name of ['Shrub', 'Groundcover']) {
    const points = shrubsInBeds.filter((p) => p.name === name)
    const frame = new T.Matrix4()
    const colors = new Float32Array(points.flatMap((p) => p.tint))
    const crown = scene.getObjectByName('Kit_Shrub_Crown').geometry
    const close = foliage.find((o) =>
      o.geometry.index.count > 36 && (o.geometry === crown) === (name === 'Shrub'))
    const far = foliage.find((o) => {
      if (o.geometry.index.count !== 36) return false
      o.getMatrixAt(0, frame)
      v.setFromMatrixPosition(frame)
      return Math.hypot(v.x - points[0].x, v.z - points[0].z) < 0.001
    })
    assert(close && far, name + ' LOD pair')
    assert.deepEqual(close.instanceColor.array, colors)
    assert.deepEqual(far.instanceColor.array, colors)
    const { center, radius } = close.boundingSphere
    for (const [offset, active] of [[57, true], [64, true], [71, false], [64, false], [57, true]]) {
      batch.update(center.clone().add(new T.Vector3(radius + offset, 0, 0)))
      assert.equal(close.visible, active)
      assert.equal(far.visible, !active)
    }
    close.geometry.computeBoundingBox()
    for (const [i, { x, z }] of points.entries()) {
      close.getMatrixAt(i, frame)
      const box = close.geometry.boundingBox.clone().applyMatrix4(frame)
      assert(box.max.y < floor(x, z) + median.height && box.max.y > floor(x, z) + 0.35)
      far.getMatrixAt(i, frame)
      v.setFromMatrixPosition(frame)
      assert(Math.hypot(v.x - x, v.y - floor(x, z), v.z - z) < 0.001)
    }
  }
  const original = scene.getObjectByName('Kit_Tree_Palm_Stem')
  const tables = batch.root.children.filter((o) => o.name === 'D6 terrace tables')
  assert.equal(tables.length, 3)
  assert(tables.every((o) => o.boundingSphere === tables[0].boundingSphere))
  const fromKit = original.matrixWorld.clone().invert()
  for (const [label, x, z] of [...stops, stops[0]]) {
    const camera = new T.Vector3(x, floor(x, z) + 1.75, z)
    batch.update(camera)
    const seen = new Set()
    assert(tables.every((o) => o.visible === tables[0].visible))
    let camphors = 0, crowns = 0, lanterns = 0, beds = 0
    let shrubs = 0, fronds = 0,
      near = 0
    for (const o of batch.root.children) {
      const name = o.material.name
      assert(o.receiveShadow && o.castShadow)
      if (o.name === 'Furong beds') {
        const d = o.boundingSphere.distanceToPoint(camera)
        const far = o.geometry.index.count === 36
        if (d < 48 || d > 60) assert.equal(o.visible, far === (d > 60))
        if (o.visible) beds += o.count
        continue
      }
      if (o.name === 'Furong lantern' || o.name === 'Furong crown') {
        const d = o.boundingSphere.distanceToPoint(camera)
        const crown = o.name === 'Furong crown', limit = crown ? 115 : 66
        const triangles = o.geometry.index.count / 3
        const near = crown ? 1728 : 304, far = crown ? 864 : 120
        assert(triangles === far || triangles === near)
        if (d < limit || d > limit + 12) assert.equal(o.visible, (triangles === far) === (d > limit))
        if (o.visible && crown) crowns += o.count
        if (o.visible && !crown) lanterns += o.count
        continue
      }
      if (o.name === 'Furong camphor') {
        const d = o.boundingSphere.distanceToPoint(camera)
        const coarse = o.geometry.index.count < 1500
        if (d < 86 || d > 98) assert.equal(o.visible, coarse === (d > 98))
        if (o.visible) camphors += o.count
        continue
      }
      if (name === 'kit-foliage-shrub' || o.geometry === shrubWood) {
        const d = o.boundingSphere.distanceToPoint(camera)
        const far = o.geometry.index.count === 36
        if (d < 58 || d > 70) assert.equal(o.visible, far === (d > 70))
        if (o.visible && name === 'kit-foliage-shrub') shrubs += o.count
        continue
      }
      if (o.name === 'D6 terrace tables') {
        const d = o.boundingSphere.distanceToPoint(camera)
        assert(['CampusPearl', 'SepangTeak', 'CampusAlu'].includes(name))
        if (d < 115 || d > 127) assert.equal(o.visible, d < 115)
        continue
      }
      if (!o.visible) {
        assert(['KitPalm', 'CampusAlu', 'SepangTeak'].includes(name))
        if (name !== 'KitPalm') assert(o.boundingSphere.distanceToPoint(camera) >= 210)
        continue
      }
      if (name === 'kit-palm-frond') fronds += o.count
      if (name !== 'KitPalm') continue
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, matrix)
        if (o.geometry === original.geometry) {
          matrix.multiply(fromKit)
          near++
        }
        v.setFromMatrixPosition(matrix)
        const tree = palms.findIndex(([a, b]) => Math.hypot(v.x - a, v.z - b) < 0.001)
        assert(tree >= 0 && !seen.has(tree))
        seen.add(tree)
        const [a, b] = palms[tree]
        assert(Math.abs(v.y - floor(a, b) + 0.045) < 0.001)
      }
    }
    assert.equal(shrubs, 15 + shrubsInBeds.length)
    assert.equal(fronds, palms.length)
    assert.equal(camphors, [...shoreGarden, ...dormGarden].filter((p) => p.name === 'Tree_Camphor').length)
    assert.equal(crowns, camphors)
    assert.equal(beds, lowBeds.length)
    assert.equal(lanterns, lampCount)
    assert.equal(seen.size, palms.length)
    if (label === stops[0][0]) assert(near > 0 && near < palms.length)
  }
  const { compactSepang } = await server.ssrLoadModule('/src/scene/sepangVisibility.ts')
  const packed = sepangBatches([...models, scene], () => {})
  checkVisibility(packed, compactSepang, stops, floor)
  // One draw for each lamp trim per pass, even with multiple gardens.
  const trim = new Set(batch.root.children.filter((o) => o.name === 'Furong lamp trim').map((o) => o.geometry))
  assert.equal(trim.size, 2)
  for (const geometry of trim) {
    const pieces = packed.root.children.filter((o) => o.geometry === geometry)
    assert.equal(pieces.length, 2)
    assert(pieces.every((o) => o.instanceMatrix.count === lampCount))
  }
  // Exercise both sides of the hysteresis bands. Use the nearest point on
  // each batch's sphere, just as the runtime does when a group spans a street.
  for (const [name, limit] of [
    ['KitPalm', 82],
    ['CampusAlu', 210],
    ['D6 terrace tables', 115],
  ]) {
    const close = batch.root.children.find(
      (o) => o.name === 'D6 terrace tables' ? o.name === name :
        o.material.name === name && (name === 'KitPalm' ? o.geometry === original.geometry : !o.visible),
    )
    assert(close)
    const { center, radius } = close.boundingSphere
    for (const [offset, active] of [
      [-1, true],
      [6, true],
      [13, false],
      [6, false],
      [-1, true],
    ]) {
      batch.update(center.clone().add(new T.Vector3(radius + limit + offset, 0, 0)))
      assert.equal(close.visible, active)
    }
  }
  const { polygonDistance } = await server.ssrLoadModule('/src/scene/landform.ts')
  checkGrandstand(models[2], batch.root, stops, floor, obstruction, land, polygonDistance)
  console.log({
    tiles: tiles.length,
    tested,
    bays,
    music,
    clearance,
    steps,
    maxError,
    palms: palms.length,
    failures: failures.slice(0, 20),
  })
  assert.equal(failures.length, 0)
  assert.ok(tested >= 30 && steps >= 260 && palms.length >= 10 && bays >= 74)
} finally {
  await server.close()
}
