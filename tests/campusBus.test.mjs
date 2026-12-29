import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { batchBusParts } from '../src/scene/busBatch.ts'
import {
  BUS_CAPACITY,
  NANQIANG_ROUTE,
  createBusFleet,
  ringStopBell,
  sampleRoute,
  stepBusSystem,
  stopWorldPoint,
} from '../src/scene/busRoute.ts'

test('Nanqiang Line 1 forms a seamless right-hand loop passing built shelters on the right curb', () => {
  const { points, length, stops } = NANQIANG_ROUTE
  assert.ok(length > 4000 && length < 4700, `unexpected loop length ${length}`)
  assert.ok(stops.length >= 10, `expected >= 10 stops, got ${stops.length}`)

  // Every point finite & closed seam gap < 0.5 m.
  for (let i = 0; i < points.length; i++) {
    const a = points[i]
    const b = points[(i + 1) % points.length]
    assert.ok([a.x, a.z, a.fx, a.fz, a.rx, a.rz, a.curvature].every(Number.isFinite))
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 220, `unexpected jump at ${i}: ${Math.hypot(a.x - b.x, a.z - b.z)}`)
  }
  const end = sampleRoute(length - 0.01)
  const start = sampleRoute(0.01)
  assert.ok(Math.hypot(end.x - start.x, end.z - start.z) < 0.5, 'loop seam gap too large')

  // Verify the three pre-built shelters sit strictly on the right-hand passenger door side.
  for (const [id, sx, sz] of [
    ['furong-dorm', 267.08, -363.52],
    ['south-gate-1', -342.2, -340.5],
    ['tan-kah-kee', -339.35, -76.8],
  ]) {
    const st = stops.find((x) => x.id === id)
    assert.ok(st, `missing built stop ${id}`)
    const side = (sx - st.roadX) * st.rx + (sz - st.roadZ) * st.rz
    assert.ok(side > 3 && side < 15, `${id} shelter side=${side} should be positive right curb`)
  }
  // Stops are ordered monotonically around the loop.
  for (let i = 1; i < stops.length; i++) {
    assert.ok(stops[i].s > stops[i - 1].s, 'stops not sorted by s')
  }
})

test('full passenger flow: wait -> approach -> open -> alight first -> board -> hold door -> close -> depart -> bell -> alight', () => {
  const { buses, stops } = createBusFleet()
  const bus = buses[0]
  const east = stops[0]
  east.waitingNpcs = 2
  const player = {
    waitingStopId: east.def.id,
    ridingBusId: null,
    requestedStopId: null,
    doorwayOccupied: false,
    seatIndex: 0,
  }
  const seen = new Set()
  const order = []
  let paxAtArrival = -1
  let sawAlightBeforeBoard = false
  let sawBoard = false

  for (let i = 0; i < 600; i++) {
    stepBusSystem(buses, stops, 0.05, player)
    for (const ev of bus.events) {
      const kind = ev.split(':')[0]
      if (!seen.has(kind)) {
        seen.add(kind)
        order.push(kind)
      }
      if (kind === 'arrived') paxAtArrival = bus.passengers
      if (kind === 'npc-alight') assert.equal(sawBoard, false, 'alighting must finish before boarding')
      if (kind === 'npc-board') { sawBoard = true; sawAlightBeforeBoard = true }
    }
    if (bus.phase === 'boarding' && bus.dwellTimer > 2.2 && !player.ridingBusId) {
      // Simulate player standing in doorway to prove door-hold safety!
      player.doorwayOccupied = true
    }
    if (bus.phase === 'boarding' && bus.dwellTimer > 4.0 && player.doorwayOccupied) {
      player.doorwayOccupied = false
      player.waitingStopId = null
      player.ridingBusId = bus.id
      bus.passengers = Math.min(BUS_CAPACITY, bus.passengers + 1)
    }
    if (bus.phase === 'departing') break
  }

  assert.ok(seen.has('approach'))
  assert.ok(seen.has('arrived'))
  assert.ok(seen.has('doors-open'))
  assert.ok(seen.has('npc-alight'))
  assert.ok(seen.has('npc-board') && sawAlightBeforeBoard)
  assert.ok(seen.has('doors-closing'))
  assert.ok(seen.has('depart'))
  assert.ok(paxAtArrival >= 0)
  assert.equal(player.ridingBusId, bus.id)

  // Now ring the stop bell for the next stop (一期运动场站) and verify it arrives & opens!
  const bell = ringStopBell(bus, player)
  assert.equal(bell.ok, true)
  assert.equal(bus.bellRung, true)
  assert.equal(player.requestedStopId, stops[1].def.id)

  let reachedNext = false
  for (let i = 0; i < 1200; i++) {
    stepBusSystem(buses, stops, 0.05, player)
    if (bus.phase === 'boarding' && bus.activeStopIndex === 1) {
      reachedNext = true
      break
    }
  }
  assert.equal(reachedNext, true, 'bus should stop at requested next stop')
  // Verify stop world helper stays finite and outside the road centerline.
  const shelter = stopWorldPoint(stops[1].def)
  assert.ok(Math.hypot(shelter.x - stops[1].def.roadX, shelter.z - stops[1].def.roadZ) > 6)
})

test('door re-opens automatically when a passenger enters the doorway during closing', () => {
  const { buses, stops } = createBusFleet()
  const bus = buses[0]
  bus.s = stops[0].def.s
  bus.phase = 'closing'
  bus.phaseTime = 0.3
  bus.activeStopIndex = 0
  bus.doorOpen = 0.5
  const player = {
    waitingStopId: null,
    ridingBusId: null,
    requestedStopId: null,
    doorwayOccupied: true,
    seatIndex: 0,
  }
  stepBusSystem(buses, stops, 0.05, player)
  assert.equal(bus.phase, 'boarding')
  assert.equal(bus.doorOpen, 1)
  assert.ok(bus.events.includes('door-reopen:0'))
})

test('bus yields smoothly before a pedestrian in its lane and resumes once clear', () => {
  const { buses, stops } = createBusFleet()
  const bus = buses[1]
  const ahead = sampleRoute(bus.s + 7)
  const aheadX = ahead.x + ahead.rx * ahead.laneOffset
  const aheadZ = ahead.z + ahead.rz * ahead.laneOffset
  const player = {
    waitingStopId: null,
    ridingBusId: null,
    requestedStopId: null,
    doorwayOccupied: false,
    seatIndex: 0,
  }
  for (let i = 0; i < 80; i++) {
    stepBusSystem(buses, stops, 0.05, player, [{ x: aheadX, z: aheadZ, radius: 0.43, label: '行人' }])
  }
  assert.equal(bus.yielding, true)
  assert.ok(bus.speed < 0.25, `bus should brake to stop, got speed=${bus.speed}`)
  for (let i = 0; i < 40; i++) {
    stepBusSystem(buses, stops, 0.05, player, [])
  }
  assert.equal(bus.yielding, false)
  assert.ok(bus.speed > 1.5, `bus should accelerate again, got speed=${bus.speed}`)
})

test('bus yields when a pedestrian is already inside its close front blind zone', () => {
  const { buses, stops } = createBusFleet()
  const bus = buses[1]
  const player = {
    waitingStopId: null,
    ridingBusId: null,
    requestedStopId: null,
    doorwayOccupied: false,
    seatIndex: 0,
  }
  const nearX = bus.x + bus.fx * 1.2
  const nearZ = bus.z + bus.fz * 1.2
  let yielded = false
  for (let i = 0; i < 60; i++) {
    stepBusSystem(buses, stops, 0.05, player, [{ x: nearX, z: nearZ, radius: 0.43, label: '玩家' }])
    yielded ||= bus.yielding
  }
  assert.equal(yielded, true, 'bus should yield for an obstacle inside the 2 m blind zone')
  assert.ok(bus.speed < 0.5, 'bus should stop before driving through a close pedestrian, got speed=' + bus.speed)
})

test('bus heading stays aligned with straight road segments and continuous across corners', () => {
  const { points, length } = NANQIANG_ROUTE
  const n = points.length
  for (let i = 0; i < n; i++) {
    const a = points[i]
    const b = points[(i + 1) % n]
    const segLen = i === n - 1 ? length - a.s : b.s - a.s
    // C0 continuity across every vertex.
    const before = sampleRoute(a.s - 0.001)
    const after = sampleRoute(a.s + 0.001)
    const seamDot = before.fx * after.fx + before.fz * after.fz
    assert.ok(seamDot > 0.999, `tangent jump at vertex ${i}: dot=${seamDot}`)
    if (segLen > 20) {
      const segFx = (b.x - a.x) / segLen
      const segFz = (b.z - a.z) / segLen
      for (const frac of [0.25, 0.5, 0.75]) {
        const sp = sampleRoute(a.s + segLen * frac)
        const dot = sp.fx * segFx + sp.fz * segFz
        assert.ok(dot > 0.9999, `heading drifted on seg ${i} (len=${segLen.toFixed(1)}) at frac=${frac}: dot=${dot}`)
      }
    }
  }
  // Explicitly verify the Jingxian Rd straightaway (z in [-30, -290]) points straight north (0, -1).
  for (let s = 20; s <= 280; s += 20) {
    const sp = sampleRoute(s)
    if (Math.abs(sp.x) < 0.2 && sp.z <= -30 && sp.z >= -290) {
      const dot = sp.fx * 0 + sp.fz * -1
      assert.ok(dot > 0.9999, `Jingxian Rd heading drifted at z=${sp.z.toFixed(1)}: (${sp.fx.toFixed(4)}, ${sp.fz.toFixed(4)})`)
    }
  }
})

test('bus steers front wheels into turns smoothly without jerky heading snaps', () => {
  const { buses, stops } = createBusFleet()
  const bus = buses[0]
  // Drive straight through the Jingxian Rd roundabout turn around s=310..370.
  bus.s = 295
  const init = sampleRoute(bus.s)
  bus.yaw = Math.atan2(-init.fz, init.fx)
  bus.fx = init.fx
  bus.fz = init.fz
  bus.speed = 5.5
  const player = { waitingStopId: null, ridingBusId: null, requestedStopId: null, doorwayOccupied: false, seatIndex: 0 }
  let maxSteerAbs = 0
  let maxYawStep = 0
  let prevYaw = bus.yaw
  for (let i = 0; i < 240; i++) {
    stepBusSystem(buses, stops, 0.05, player)
    maxSteerAbs = Math.max(maxSteerAbs, Math.abs(bus.steer))
    let dYaw = bus.yaw - prevYaw
    while (dYaw > Math.PI) dYaw -= Math.PI * 2
    while (dYaw < -Math.PI) dYaw += Math.PI * 2
    maxYawStep = Math.max(maxYawStep, Math.abs(dYaw))
    prevYaw = bus.yaw
  }
  assert.ok(maxSteerAbs > 0.14, `expected visible front-wheel steering on roundabout, got maxSteer=${maxSteerAbs.toFixed(3)}`)
  assert.ok(maxYawStep < 0.12, `heading snapped too sharply in 50ms: maxYawStep=${maxYawStep.toFixed(3)}`)
})

function meshes(root) {
  const result = []
  root.traverse(o => { if (o.isMesh) result.push(o) })
  return result
}

test('far bus batches the original triangles, wheel offsets and finishes, keeping the four lamps independent', async () => {
  const bytes = await readFile(new URL('../public/veh/CampusBus.glb', import.meta.url))
  const { scene } = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .register(() => ({ name: 'node_skip_near_textures', loadTexture: () => Promise.resolve(null) }))
    .parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')
  const far = scene.getObjectByName('CampusBus_Far')
  const near = meshes(scene.getObjectByName('CampusBus_Near'))
  const before = meshes(far)
  const lamps = before.filter(o => o.material.emissive.getHex())
  assert.deepEqual(lamps.map(o => o.material.name).sort(),
    ['CampusBus_Amber', 'CampusBus_DRL', 'CampusBus_Head', 'CampusBus_Tail'])

  batchBusParts(far)
  assert.deepEqual(meshes(scene.getObjectByName('CampusBus_Near')), near)
  const after = meshes(far)
  assert.equal(after.length, 5)
  for (const lamp of lamps) assert.ok(after.includes(lamp))
  const { geometry, material } = after.find(o => !lamps.includes(o))
  assert.ok(material.vertexColors)
  assert.equal(material.metalnessMap, material.roughnessMap)
  const { data, width } = material.roughnessMap.image
  const { position, normal, color, uv } = geometry.attributes
  const point = (attr, i) => new T.Vector3().fromBufferAttribute(attr, i)
  let vertex = 0, index = 0
  for (const o of before) {
    if (lamps.includes(o)) continue
    assert.equal(o.material.side, material.side)
    const g = o.geometry
    for (const i of g.index.array) assert.equal(geometry.index.array[index++], vertex + i)
    for (let i = 0; i < g.attributes.position.count; i++, vertex++) {
      const p = point(g.attributes.position, i).applyMatrix4(o.matrixWorld)
      const n = point(g.attributes.normal, i).transformDirection(o.matrixWorld)
      assert.ok(p.distanceTo(point(position, vertex)) < 1e-6, o.name)
      assert.ok(n.distanceTo(point(normal, vertex)) < 1e-6, o.name)
      assert.deepEqual(point(color, vertex).toArray(), o.material.color.toArray().map(Math.fround))
      const pixel = Math.floor(uv.getX(vertex) * width) * 4
      assert.equal(data[pixel + 1], Math.fround(o.material.roughness))
      assert.equal(data[pixel + 2], Math.fround(o.material.metalness))
    }
  }
  assert.equal(vertex, position.count)
  assert.equal(index, geometry.index.count)
})

test('shelter parts keep separate shadow passes, transparent glass and textured surfaces', () => {
  const stop = new T.Group()
  stop.position.set(84, 1, -21)
  stop.rotation.y = 0.65
  for (const cast of [false, true]) for (const receive of [false, true]) {
    for (const x of [-2, 2]) {
      const part = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial())
      part.position.x = x
      part.castShadow = cast
      part.receiveShadow = receive
      stop.add(part)
    }
  }
  const glass = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial({ transparent: true }))
  const screen = new T.Mesh(new T.PlaneGeometry(), new T.MeshStandardMaterial({ map: new T.Texture() }))
  stop.add(glass, screen)
  batchBusParts(stop)
  assert.equal(stop.children.length, 6)
  assert.equal(glass.parent, stop)
  assert.equal(screen.parent, stop)
  for (const cast of [false, true]) for (const receive of [false, true]) {
    const batch = stop.children.find(o => o.material.vertexColors && o.castShadow === cast && o.receiveShadow === receive)
    batch.geometry.computeBoundingBox()
    assert.equal(batch.geometry.boundingBox.min.x, -2.5)
    assert.equal(batch.geometry.boundingBox.max.x, 2.5)
    assert.equal(batch.geometry.index.count, 72)
  }
})
