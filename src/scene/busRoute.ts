import vectors from './xiangan.json' with { type: 'json' }

export type BusPhase =
  | 'cruising'
  | 'approaching'
  | 'opening'
  | 'boarding'
  | 'closing'
  | 'departing'

export type BusStopDef = {
  id: string
  name: string
  shortName: string
  s: number
  /** World anchor on the road centerline. */
  roadX: number
  roadZ: number
  /** Unit forward tangent (fx, fz) and unit right-hand normal (rx, rz). */
  fx: number
  fz: number
  rx: number
  rz: number
  /** Curbside lane offset from road centerline where the bus pulls in. */
  bayOffset: number
  /** Shelter placement offset (from road centerline) for generated shelters. */
  shelterOffset: number
  /** Reuse existing built shelter instead of placing a new awning. */
  hasBuiltShelter: boolean
  /** Always stop here even without waiting passengers or stop bell. */
  major: boolean
}

export type RoutePoint = {
  x: number
  z: number
  s: number
  fx: number
  fz: number
  rx: number
  rz: number
  width: number
  curvature: number
}

export type BusPassengerState = {
  waitingStopId: string | null
  ridingBusId: string | null
  requestedStopId: string | null
  doorwayOccupied: boolean
  /** Target stop index chosen by player or auto-next when ringing bell. */
  seatIndex: number
}

export type BusState = {
  id: string
  code: string
  s: number
  speed: number
  /** Current lateral offset relative to road centerline (> 0 = right lane). */
  lateralOffset: number
  laneOffset: number
  phase: BusPhase
  phaseTime: number
  doorOpen: number
  /** Active stop index when approaching / opening / boarding / closing / departing. */
  activeStopIndex: number
  /** Last stop departed from (for HUD & next-stop readout). */
  lastStopIndex: number
  nextStopIndex: number
  /** Passengers currently aboard (0..capacity). */
  passengers: number
  capacity: number
  /** Pending alight count / board count for the current dwell. */
  pendingAlight: number
  pendingBoard: number
  /** True when the stop bell has been rung for the next stop. */
  bellRung: boolean
  bellStopIndex: number
  /** Yielding to pedestrian / player / car ahead. */
  yielding: boolean
  yieldReason: string
  braking: boolean
  /** Blinker states for physical lamps. */
  leftSignal: boolean
  rightSignal: boolean
  hazards: boolean
  /** Cumulative wheel travel distance in metres. */
  odometer: number
  /** Smoothly filtered steering angle in radians (+ = left, - = right). */
  steer: number
  /** Longitudinal acceleration (m/s^2) for squat/dive pitch. */
  accel: number
  /** Lateral centripetal acceleration (m/s^2) for outward body roll on curves. */
  latAccel: number
  /** Dwell extension flag when a player/NPC is still walking through door. */
  dwellTimer: number
  /** World coordinates resolved from route + lateralOffset. */
  x: number
  z: number
  fx: number
  fz: number
  yaw: number
  /** Stop status text for LED / HUD. */
  ledText: string
  /** Optional audio/UI event emitted on this step. */
  events: string[]
}

export type StopRuntime = {
  def: BusStopDef
  waitingNpcs: number
  /** Countdown ticks to spawn a new waiting student slowly. */
  spawnTimer: number
}

export type YieldObstacle = {
  x: number
  z: number
  radius: number
  label: string
}

export const BUS_MAX_SPEED = 8.4 // ~30 km/h campus transit bus limit
export const BUS_APPROACH_DIST = 36
export const BUS_MIN_DWELL = 4.5
export const BUS_MAX_DWELL = 12.5
export const BUS_OPEN_TIME = 0.72
export const BUS_CLOSE_TIME = 0.85
export const BUS_WHEELBASE = 5.6
export const BUS_WHEEL_RADIUS = 0.45
export const BUS_CAPACITY = 24

// Ordered clockwise Nanqiang Line 1 segments from src/scene/xiangan.json (right-hand drive).
const LOOP_SEGMENTS: [number, boolean][] = [
  [15, true],  // 敬贤路 [0,-12] -> [0,-320]
  [52, false], // 环岛 [0,-320] -> [12,-332]
  [31, false], // 群贤东路 -> [272.9,-380.5]
  [24, false], // 群贤北路 -> [342.3,-533.0]
  [68, false], // 群贤北路 -> [327.8,-641.3]
  [67, false], // 群贤北路 -> [320.5,-700.0]
  [62, false], // 群贤北路 -> [335.2,-1066.1]
  [25, false], // 环岛 -> [344.8,-1089.5]
  [30, false], // 群贤北路 -> [298.7,-1363.0]
  [32, false], // 群贤西路 -> [90.4,-1447.6]
  [38, false], // 环岛 -> [66.4,-1446.9]
  [11, false], // 群贤西路 -> [-460.9,-1372.0]
  [3, false],  // 环岛 -> [-471.9,-1348.1]
  [8, false],  // 群贤南路 -> [-438.0,-1117.1]
  [12, false], // 环岛 -> [-417.6,-1101.1]
  [0, false],  // 群贤南路 -> [-339.0,-562.9]
  [17, false], // 环岛 -> [-353.9,-541.0]
  [65, false], // 群贤南路 -> [-350.9,-515.5]
  [66, false], // 群贤南路 -> [-348.9,-498.6]
  [9, false],  // 群贤南路 -> [-329.9,-335.9]
  [7, true],   // 环岛 -> [-330.2,-308.2]
  [34, false], // 群贤南路 -> [-332.9,-23.5]
  [51, false], // 南强东路 -> [0,-12]
]

type RawVertex = { x: number; z: number; width: number }

function laneOffsetForWidth(width: number, x: number, z: number) {
  // On wide Jingxian Rd, stay strictly right of npcCrossing cars (x = ±2.81).
  if (Math.abs(x) < 1 && z < -8 && z > -324 && width >= 12) return 4.9
  if (width >= 10) return 2.55
  if (width >= 9) return 2.25
  return 1.95
}

function smoothLaneProfile(points: RoutePoint[], length: number) {
  // Precompute smoothly tapered lane offsets along arc length s so roundabouts
  // never trigger instantaneous 2.6 m lateral jumps.
  const n = points.length
  const base = points.map((p) => laneOffsetForWidth(p.width, p.x, p.z))
  const smoothed = new Array<number>(n)
  const radius = 22
  for (let i = 0; i < n; i++) {
    const s0 = points[i].s
    // Keep straight Jingxian Rd bus-bay stretch well clear of crossing cars.
    if (Math.abs(points[i].x) < 1 && points[i].z <= -22 && points[i].z >= -292 && points[i].width >= 12) {
      smoothed[i] = 4.9
      continue
    }
    let num = 0
    let den = 0
    for (let k = -18; k <= 18; k++) {
      const j = (i + k + n) % n
      let ds = points[j].s - s0
      if (ds > length * 0.5) ds -= length
      if (ds < -length * 0.5) ds += length
      if (Math.abs(ds) > radius) continue
      const w = Math.exp(-(ds * ds) / (2 * 9.5 * 9.5))
      num += base[j] * w
      den += w
    }
    smoothed[i] = den > 0 ? num / den : base[i]
  }
  return smoothed
}

function buildOffsetLane(points: RoutePoint[], length: number, laneOffsets: number[]) {
  // Build a densely sampled (2 m) smooth driving path in world space along the right lane,
  // eliminating backward-looping normal offsets and hairpin kinks inside roundabouts.
  const n = points.length
  const raw: { x: number; z: number; pin: boolean }[] = []
  for (let i = 0; i < n; i++) {
    const a = points[i]
    const b = points[(i + 1) % n]
    const segLen = i === n - 1 ? length - a.s : b.s - a.s
    const steps = Math.max(1, Math.round(segLen / 2.0))
    for (let k = 0; k < steps; k++) {
      const t = k / steps
      const cx = a.x + (b.x - a.x) * t
      const cz = a.z + (b.z - a.z) * t
      const lx = a.rx + (b.rx - a.rx) * t
      const lz = a.rz + (b.rz - a.rz) * t
      const lL = Math.hypot(lx, lz) || 1
      const lat = laneOffsets[i] + (laneOffsets[(i + 1) % n] - laneOffsets[i]) * t
      const nearEnd = (k * 2.0 < 12 || (segLen - k * 2.0) < 12)
      const isStraightInterior = segLen > 26 && !nearEnd && a.curvature < 0.01 && b.curvature < 0.01
      raw.push({ x: cx + (lx / lL) * lat, z: cz + (lz / lL) * lat, pin: isStraightInterior })
    }
  }
  // Smooth non-pinned curve neighborhoods (roundabouts & transitions) with Laplacian passes
  // so an 8.5 m long-wheelbase bus sweeps smoothly without fishtailing or cutting grass.
  const m = raw.length
  let cur = raw.map((p) => ({ x: p.x, z: p.z }))
  for (let pass = 0; pass < 14; pass++) {
    const nxt = cur.map((p, i) => {
      if (raw[i].pin) return p
      const prev = cur[(i - 1 + m) % m]
      const next = cur[(i + 1) % m]
      return {
        x: p.x * 0.42 + (prev.x + next.x) * 0.29,
        z: p.z * 0.42 + (prev.z + next.z) * 0.29,
      }
    })
    cur = nxt
  }
  const sArr = new Float64Array(m)
  let acc = 0
  for (let i = 0; i < m; i++) {
    sArr[i] = acc
    const p = cur[i], q = cur[(i + 1) % m]
    acc += Math.hypot(q.x - p.x, q.z - p.z)
  }
  // Align s parameter back to original route arc length via index ratio per segment.
  const origS = new Float64Array(m)
  let oi = 0
  for (let i = 0; i < n; i++) {
    const a = points[i]
    const b = points[(i + 1) % n]
    const segLen = i === n - 1 ? length - a.s : b.s - a.s
    const steps = Math.max(1, Math.round(segLen / 2.0))
    for (let k = 0; k < steps; k++) {
      origS[oi++] = a.s + (segLen * k) / steps
    }
  }
  return { pts: cur, origS, length }
}

function bayOffsetForWidth(width: number, x: number, z: number) {
  if (Math.abs(x) < 1 && z < -8 && z > -324 && width >= 12) return 5.05
  if (width >= 10) return 3.65
  if (width >= 9) return 3.25
  return 2.55
}

function buildRoute() {
  const roads = (vectors as unknown as { roads: { name: string; width: number; points: [number, number][] }[] }).roads
  const raw: RawVertex[] = []
  for (const [idx, rev] of LOOP_SEGMENTS) {
    const road = roads[idx]
    const pts = rev ? [...road.points].reverse() : road.points
    for (const [x, z] of pts) {
      const prev = raw[raw.length - 1]
      if (!prev || Math.hypot(prev.x - x, prev.z - z) > 0.05) {
        raw.push({ x, z, width: road.width })
      }
    }
  }
  // Remove closing duplicate if identical to start.
  if (raw.length > 2 && Math.hypot(raw[0].x - raw[raw.length - 1].x, raw[0].z - raw[raw.length - 1].z) < 0.1) {
    raw.pop()
  }

  // 3-pass selective corner rounding (only at bends > ~5 deg, dot < 0.996)
  // while keeping straight avenues locked to exact road centerlines with silky arcs at roundabouts.
  let smoothVerts: RawVertex[] = raw
  for (let pass = 0; pass < 3; pass++) {
    const nextVerts: RawVertex[] = []
    const n = smoothVerts.length
    const cutCap = pass === 0 ? 5.2 : pass === 1 ? 3.4 : 2.1
    for (let i = 0; i < n; i++) {
      const prev = smoothVerts[(i - 1 + n) % n]
      const curr = smoothVerts[i]
      const next = smoothVerts[(i + 1) % n]
      const v1x = curr.x - prev.x, v1z = curr.z - prev.z
      const v2x = next.x - curr.x, v2z = next.z - curr.z
      const l1 = Math.hypot(v1x, v1z), l2 = Math.hypot(v2x, v2z)
      const dot = l1 > 0.1 && l2 > 0.1 ? (v1x * v2x + v1z * v2z) / (l1 * l2) : 1
      if (dot < 0.996 && l1 > 1.8 && l2 > 1.8) {
        const cut = Math.min(cutCap, l1 * 0.32, l2 * 0.32)
        nextVerts.push({ x: curr.x - (v1x / l1) * cut, z: curr.z - (v1z / l1) * cut, width: curr.width })
        nextVerts.push({ x: curr.x + (v2x / l2) * cut, z: curr.z + (v2z / l2) * cut, width: curr.width })
      } else {
        nextVerts.push(curr)
      }
    }
    smoothVerts = nextVerts
  }

  // Build closed polyline arc lengths and tangents.
  const count = smoothVerts.length
  let s = 0
  const points: RoutePoint[] = []
  const segLen: number[] = []
  const segFx: number[] = []
  const segFz: number[] = []
  for (let i = 0; i < count; i++) {
    const a = smoothVerts[i]
    const b = smoothVerts[(i + 1) % count]
    const L = Math.hypot(b.x - a.x, b.z - a.z)
    segLen.push(L)
    const fx = L > 1e-6 ? (b.x - a.x) / L : 0
    const fz = L > 1e-6 ? (b.z - a.z) / L : -1
    segFx.push(fx)
    segFz.push(fz)
    points.push({ x: a.x, z: a.z, s, fx, fz, rx: -fz, rz: fx, width: a.width, curvature: 0 })
    s += L
  }
  const length = s

  // Compute averaged tangent and signed curvature per vertex from unmodified segment directions.
  for (let i = 0; i < count; i++) {
    const prevIdx = (i - 1 + count) % count
    const curr = points[i]
    const t0x = segFx[prevIdx], t0z = segFz[prevIdx]
    const t1x = segFx[i], t1z = segFz[i]
    const avgX = t0x + t1x, avgZ = t0z + t1z
    const avgL = Math.hypot(avgX, avgZ) || 1
    curr.fx = avgX / avgL
    curr.fz = avgZ / avgL
    curr.rx = -curr.fz
    curr.rz = curr.fx
    const cross = t0x * t1z - t0z * t1x
    const dot = Math.max(-1, Math.min(1, t0x * t1x + t0z * t1z))
    const dAngle = Math.atan2(cross, dot)
    const span = Math.max(1.5, (segLen[prevIdx] + segLen[i]) * 0.5)
    curr.curvature = Math.abs(Math.atan2(Math.sin(dAngle), Math.cos(dAngle))) / span
  }

  const projectStop = (
    id: string,
    name: string,
    shortName: string,
    tx: number,
    tz: number,
    hasBuiltShelter: boolean,
    major: boolean,
  ): BusStopDef => {
    let bestD = Infinity
    let bestS = 0
    let bestX = tx, bestZ = tz, bestFx = 0, bestFz = -1, bestRx = 1, bestRz = 0, bestW = 10
    for (let i = 0; i < count; i++) {
      const a = smoothVerts[i]
      const b = smoothVerts[(i + 1) % count]
      const dx = b.x - a.x, dz = b.z - a.z
      const L2 = dx * dx + dz * dz
      const t = L2 > 1e-6 ? Math.max(0, Math.min(1, ((tx - a.x) * dx + (tz - a.z) * dz) / L2)) : 0
      const px = a.x + t * dx, pz = a.z + t * dz
      const d = Math.hypot(tx - px, tz - pz)
      if (d < bestD) {
        bestD = d
        const L = Math.sqrt(L2) || 1
        bestS = points[i].s + t * L
        bestX = px
        bestZ = pz
        bestFx = dx / L
        bestFz = dz / L
        bestRx = -bestFz
        bestRz = bestFx
        bestW = a.width
      }
    }
    const bay = bayOffsetForWidth(bestW, bestX, bestZ)
    return {
      id,
      name,
      shortName,
      s: bestS,
      roadX: bestX,
      roadZ: bestZ,
      fx: bestFx,
      fz: bestFz,
      rx: bestRx,
      rz: bestRz,
      bayOffset: bay,
      // Shelter sits cleanly on the sidewalk edge leaving room for outward-swinging doors.
      shelterOffset: id === 'east-gate' || id === 'sports-phase1' ? 8.35 : bay + 2.85,
      hasBuiltShelter,
      major,
    }
  }

  const stops: BusStopDef[] = [
    projectStop('east-gate', '东门站', '东门', 0, -28, false, true),
    projectStop('sports-phase1', '一期运动场站', '一期操场', 0, -130, false, true),
    projectStop('furong-dorm', '一期学生公寓站', '一期公寓', 267.08, -363.52, true, true),
    projectStop('swim-center', '游泳馆站', '游泳馆', 306, -788, false, false),
    projectStop('aiqiu', '爱秋体育馆站', '爱秋馆', 302, -935, false, true),
    projectStop('yingxue-boxue', '映雪·博学公寓站', '映雪博学', 364, -1227, false, false),
    projectStop('duxing-fengting', '笃行·丰庭公寓站', '笃行丰庭', 100, -1445, false, false),
    projectStop('med-school', '医学院站', '医学院', -250, -1414, false, false),
    projectStop('dewang-lib', '德旺图书馆站', '图书馆', -338, -872, false, true),
    projectStop('south-gate-1', '南一门站', '南一门', -342.2, -340.5, true, false),
    projectStop('tan-kah-kee', '南存钿楼站', '南存钿楼', -339.35, -76.8, true, false),
  ].sort((a, b) => a.s - b.s)

  const laneOffsets = smoothLaneProfile(points, length)
  const laneCurve = buildOffsetLane(points, length, laneOffsets)

  return { points, length, stops, laneOffsets, laneCurve }
}

export const NANQIANG_ROUTE = buildRoute()

export function wrapS(s: number, len = NANQIANG_ROUTE.length) {
  return ((s % len) + len) % len
}

export function forwardDist(fromS: number, toS: number, len = NANQIANG_ROUTE.length) {
  return wrapS(toS - fromS, len)
}

export function sampleLaneCurve(sRaw: number) {
  const { laneCurve, length } = NANQIANG_ROUTE
  const { pts, origS } = laneCurve
  const s = wrapS(sRaw, length)
  const m = pts.length
  let lo = 0, hi = m - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (origS[mid] <= s) lo = mid
    else hi = mid - 1
  }
  const a = pts[lo]
  const b = pts[(lo + 1) % m]
  const sa = origS[lo]
  const sb = lo === m - 1 ? length : origS[lo + 1]
  const seg = Math.max(1e-6, sb - sa)
  const t = Math.max(0, Math.min(1, (s - sa) / seg))
  const dx = b.x - a.x, dz = b.z - a.z
  const L = Math.hypot(dx, dz) || 1
  const fx = dx / L, fz = dz / L
  return { x: a.x + dx * t, z: a.z + dz * t, fx, fz, rx: -fz, rz: fx }
}

export function sampleRoute(sRaw: number) {
  const { points, length, laneOffsets } = NANQIANG_ROUTE
  const s = wrapS(sRaw, length)
  const n = points.length
  let lo = 0, hi = n - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (points[mid].s <= s) lo = mid
    else hi = mid - 1
  }
  const a = points[lo]
  const b = points[(lo + 1) % n]
  const dx = b.x - a.x
  const dz = b.z - a.z
  const segLen = lo === n - 1 ? length - a.s : b.s - a.s
  const t = segLen > 1e-6 ? Math.max(0, Math.min(1, (s - a.s) / segLen)) : 0
  const x = a.x + dx * t
  const z = a.z + dz * t
  // Follow the true segment direction along straightaways; smoothstep into vertex tangents only near corners.
  let tx = segLen > 1e-6 ? dx / segLen : a.fx
  let tz = segLen > 1e-6 ? dz / segLen : a.fz
  if (segLen > 1e-6) {
    const segFx = tx
    const segFz = tz
    const blend = Math.min(3.5, segLen * 0.25)
    const distA = s - a.s
    const distB = segLen - distA
    if (distA < blend) {
      const u = distA / blend
      const w = 1 - u * u * (3 - 2 * u)
      tx = segFx + (a.fx - segFx) * w
      tz = segFz + (a.fz - segFz) * w
    } else if (distB < blend) {
      const u = distB / blend
      const w = 1 - u * u * (3 - 2 * u)
      tx = segFx + (b.fx - segFx) * w
      tz = segFz + (b.fz - segFz) * w
    }
  }
  const tL = Math.hypot(tx, tz) || 1
  const fx = tx / tL, fz = tz / tL
  const rx = -fz, rz = fx
  const width = a.width + (b.width - a.width) * t
  const curvature = a.curvature + (b.curvature - a.curvature) * t
  const latA = laneOffsets[lo]
  const latB = laneOffsets[(lo + 1) % n]
  const laneOffset = latA + (latB - latA) * t
  return { x, z, fx, fz, rx, rz, width, curvature, laneOffset, s }
}

export function estimateEtaSeconds(bus: BusState, stopS: number) {
  if (bus.activeStopIndex >= 0 && NANQIANG_ROUTE.stops[bus.activeStopIndex]?.s === stopS) {
    if (bus.phase === 'opening' || bus.phase === 'boarding' || bus.phase === 'closing') return 0
  }
  const d = forwardDist(bus.s, stopS)
  // Account gently for stop dwell times along the way.
  return Math.max(1, Math.round(d / 6.8))
}

export function createBusFleet(): { buses: BusState[]; stops: StopRuntime[] } {
  const { stops, length } = NANQIANG_ROUTE
  const seedWaiting = [3, 2, 3, 1, 2, 1, 2, 1, 3, 2, 1]
  const stopStates: StopRuntime[] = stops.map((def, i) => ({
    def,
    waitingNpcs: seedWaiting[i] ?? 1,
    spawnTimer: 18 + (i % 4) * 7,
  }))

  // Run 6 shuttles around the 4.32 km loop (~95 s headway), starting XA 01 just behind East Gate!
  const eastS = stops[0].s
  const startDefs: [string, string, number, number][] = [
    ['xa-01', 'XA 01', wrapS(eastS - 26, length), 5],
    ['xa-02', 'XA 02', wrapS(stops[2].s - 45, length), 7],
    ['xa-03', 'XA 03', wrapS(stops[4].s - 60, length), 4],
    ['xa-04', 'XA 04', wrapS(stops[6].s - 50, length), 6],
    ['xa-05', 'XA 05', wrapS(stops[8].s - 55, length), 5],
    ['xa-06', 'XA 06', wrapS(stops[9].s + 220, length), 4],
  ]

  const buses: BusState[] = startDefs.map(([id, code, s0, pax]) => {
    const sample = sampleRoute(s0)
    const pR0 = sampleLaneCurve(s0 - 2.2)
    const pF0 = sampleLaneCurve(s0 + 3.4)
    const yaw0 = Math.atan2(-(pF0.z - pR0.z), pF0.x - pR0.x)
    let nextIdx = 0
    let bestD = Infinity
    stops.forEach((st, i) => {
      const d = forwardDist(s0, st.s, length)
      if (d < bestD) { bestD = d; nextIdx = i }
    })
    const lastIdx = (nextIdx - 1 + stops.length) % stops.length
    const bus: BusState = {
      id,
      code,
      s: s0,
      speed: 5.5,
      lateralOffset: sample.laneOffset,
      laneOffset: sample.laneOffset,
      phase: 'cruising',
      phaseTime: 0,
      doorOpen: 0,
      activeStopIndex: -1,
      lastStopIndex: lastIdx,
      nextStopIndex: nextIdx,
      passengers: pax,
      capacity: BUS_CAPACITY,
      pendingAlight: 0,
      pendingBoard: 0,
      bellRung: false,
      bellStopIndex: -1,
      yielding: false,
      yieldReason: '',
      braking: false,
      leftSignal: false,
      rightSignal: false,
      hazards: false,
      odometer: 0,
      steer: 0,
      accel: 0,
      latAccel: 0,
      dwellTimer: 0,
      x: (pR0.x + pF0.x) * 0.5,
      z: (pR0.z + pF0.z) * 0.5,
      fx: Math.cos(yaw0),
      fz: -Math.sin(yaw0),
      yaw: yaw0,
      ledText: '南强1线 → ' + stops[nextIdx].shortName,
      events: [],
    }
    return bus
  })

  return { buses, stops: stopStates }
}

export function stopWorldPoint(stop: BusStopDef, lateral = stop.shelterOffset, along = 0) {
  return {
    x: stop.roadX + stop.rx * lateral + stop.fx * along,
    z: stop.roadZ + stop.rz * lateral + stop.fz * along,
  }
}

export function busDoorWorldPoint(bus: BusState, outDist = 1.86, door: 'front' | 'rear' | 'mid' = 'mid') {
  const rx = -bus.fz, rz = bus.fx
  // King Long M8 doors: front boarding x=+3.43, mid alighting x=-0.60 on right (+local Z) curb.
  const lx = door === 'front' ? 3.43 : door === 'rear' ? -0.60 : 1.42
  return {
    x: bus.x + bus.fx * lx + rx * outDist,
    z: bus.z + bus.fz * lx + rz * outDist,
  }
}

export function nearestStop(x: number, z: number, maxDist = 14) {
  let best = -1
  let bestD = maxDist
  NANQIANG_ROUTE.stops.forEach((st, i) => {
    const p = stopWorldPoint(st, st.bayOffset + 1.8)
    const d = Math.hypot(x - p.x, z - p.z)
    if (d < bestD) { bestD = d; best = i }
  })
  return { index: best, distance: bestD }
}

export function shouldStopAt(
  bus: BusState,
  stopIndex: number,
  stops: StopRuntime[],
  player: BusPassengerState,
) {
  const st = stops[stopIndex]
  if (!st) return false
  if (st.def.major) return true
  if (st.waitingNpcs > 0) return true
  if (player.waitingStopId === st.def.id) return true
  if (bus.bellRung && (bus.bellStopIndex === stopIndex || bus.bellStopIndex < 0)) return true
  if (player.ridingBusId === bus.id && player.requestedStopId === st.def.id) return true
  return false
}

export function ringStopBell(bus: BusState, player?: BusPassengerState) {
  if (bus.phase === 'opening' || bus.phase === 'boarding') {
    return { ok: false, message: '已到站，请直接下车' }
  }
  const target = bus.phase === 'approaching' && bus.activeStopIndex >= 0 ? bus.activeStopIndex : bus.nextStopIndex
  bus.bellRung = true
  bus.bellStopIndex = target
  if (player && player.ridingBusId === bus.id) {
    player.requestedStopId = NANQIANG_ROUTE.stops[target].id
  }
  const stName = NANQIANG_ROUTE.stops[target].name
  bus.ledText = '下站停靠 · ' + NANQIANG_ROUTE.stops[target].shortName
  bus.events.push('bell:' + target)
  return { ok: true, message: `下车铃已响，下一站停靠${stName}` }
}

function easeOutCubic(t: number) {
  const u = Math.max(0, Math.min(1, t))
  return 1 - (1 - u) ** 3
}

function wrapAngle(a: number) {
  let d = a
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return d
}

function smoothLateral(current: number, target: number, dt: number, speed: number) {
  const diff = target - current
  if (Math.abs(diff) < 1e-4) return target
  const maxRate = Math.max(0.35, Math.min(1.6, 0.2 + speed * 0.22))
  const easeRate = Math.min(maxRate, Math.abs(diff) * 1.9 + 0.1)
  const step = Math.min(Math.abs(diff), easeRate * dt)
  return current + Math.sign(diff) * step
}

export function stepBusSystem(
  buses: BusState[],
  stops: StopRuntime[],
  dt: number,
  player: BusPassengerState,
  obstacles: YieldObstacle[] = [],
) {
  const { length } = NANQIANG_ROUTE

  // Replenish waiting NPC students slowly at each stop.
  for (const st of stops) {
    if (st.waitingNpcs < 4) {
      st.spawnTimer -= dt
      if (st.spawnTimer <= 0) {
        st.waitingNpcs++
        st.spawnTimer = 26 + (st.def.major ? 0 : 12)
      }
    }
  }

  for (const bus of buses) {
    bus.events.length = 0
    bus.phaseTime += dt
    const prevSpeed = bus.speed

    // Determine forward obstacle yielding (pedestrians, player, bike, cars, leading bus).
    let yieldDist = Infinity
    let yieldWhy = ''
    for (const obs of obstacles) {
      const dx = obs.x - bus.x
      const dz = obs.z - bus.z
      const ahead = dx * bus.fx + dz * bus.fz
      const lat = Math.abs(-dx * bus.fz + dz * bus.fx)
      if (ahead > -4.5 && ahead < 19 && lat < 1.42 + obs.radius) {
        const clearance = ahead - (4.35 + obs.radius)
        if (clearance < yieldDist) {
          yieldDist = clearance
          yieldWhy = obs.label
        }
      }
    }
    for (const other of buses) {
      if (other === bus) continue
      const gap = forwardDist(bus.s, other.s, length)
      if (gap > 0 && gap < 22) {
        const clearance = gap - 12.2
        if (clearance < yieldDist) {
          yieldDist = clearance
          yieldWhy = '前车排队'
        }
      }
    }

    const sampleNow = sampleRoute(bus.s)
    // Measure curvature on the smoothed dual-axle lane curve (not raw polyline vertices)
    // so speed through roundabouts stays steady and natural without mid-turn hesitation.
    const cAt = (ss: number) => {
      const p0 = sampleLaneCurve(ss - 3.0)
      const p1 = sampleLaneCurve(ss + 3.0)
      return Math.abs(wrapAngle(Math.atan2(-p1.fz, p1.fx) - Math.atan2(-p0.fz, p0.fx))) / 6.0
    }
    const maxCurv = Math.max(cAt(bus.s), cAt(bus.s + 8), cAt(bus.s + 16))
    const curvSpeed = maxCurv > 0.01 ? Math.max(3.6, Math.sqrt(2.1 / maxCurv)) : BUS_MAX_SPEED
    let targetSpeed = Math.min(BUS_MAX_SPEED, curvSpeed)
    let targetLat = sampleNow.laneOffset
    bus.leftSignal = false
    bus.rightSignal = false
    bus.hazards = false
    bus.yielding = false
    bus.yieldReason = ''

    // Refresh next stop pointer if cruising past a skipped stop.
    if (bus.phase === 'cruising') {
      const nextDef = stops[bus.nextStopIndex].def
      const distToNext = forwardDist(bus.s, nextDef.s, length)
      if (distToNext <= BUS_APPROACH_DIST && distToNext > 1.5 && shouldStopAt(bus, bus.nextStopIndex, stops, player)) {
        bus.phase = 'approaching'
        bus.phaseTime = 0
        bus.activeStopIndex = bus.nextStopIndex
        bus.events.push('approach:' + bus.nextStopIndex)
      } else if (distToNext < 1.5 || distToNext > length - 4) {
        bus.lastStopIndex = bus.nextStopIndex
        bus.nextStopIndex = (bus.nextStopIndex + 1) % stops.length
      }
      bus.ledText = (bus.bellRung ? '下站停靠 · ' : '南强1线 → ') + stops[bus.nextStopIndex].def.shortName
    }

    if (bus.phase === 'approaching') {
      const st = stops[bus.activeStopIndex]
      const d = forwardDist(bus.s, st.def.s, length)
      targetLat = st.def.bayOffset
      bus.rightSignal = true
      // Smooth braking curve v = sqrt(2 * a * d), a = 1.45 m/s^2.
      targetSpeed = Math.min(targetSpeed, d <= 0.12 ? 0 : Math.max(0.45, Math.sqrt(2 * 1.45 * d)))
      if (d <= 0.16 || d > length - 6) {
        bus.s = st.def.s
        bus.speed = 0
        bus.lateralOffset = st.def.bayOffset
        bus.phase = 'opening'
        bus.phaseTime = 0
        bus.pendingAlight = Math.min(bus.passengers, st.def.major ? 2 : (bus.bellRung ? 1 : bus.passengers > 4 ? 1 : 0))
        bus.pendingBoard = Math.min(bus.capacity - (bus.passengers - bus.pendingAlight), st.waitingNpcs)
        bus.dwellTimer = 0
        bus.events.push('arrived:' + bus.activeStopIndex)
      }
      bus.ledText = '即将进站 · ' + st.def.shortName
    } else if (bus.phase === 'opening') {
      targetSpeed = 0
      bus.speed = 0
      bus.hazards = true
      bus.doorOpen = easeOutCubic(bus.phaseTime / BUS_OPEN_TIME)
      targetLat = stops[bus.activeStopIndex].def.bayOffset
      bus.ledText = '到站开门 · ' + stops[bus.activeStopIndex].def.shortName
      if (bus.phaseTime >= BUS_OPEN_TIME) {
        bus.doorOpen = 1
        bus.phase = 'boarding'
        bus.phaseTime = 0
        bus.events.push('doors-open:' + bus.activeStopIndex)
      }
    } else if (bus.phase === 'boarding') {
      const st = stops[bus.activeStopIndex]
      targetSpeed = 0
      bus.speed = 0
      bus.doorOpen = 1
      bus.hazards = true
      targetLat = st.def.bayOffset
      bus.dwellTimer += dt

      // Alight first (0.8..1.8 s), then board (1.8..3.4 s).
      if (bus.pendingAlight > 0 && bus.phaseTime > 0.75) {
        bus.pendingAlight--
        bus.passengers = Math.max(0, bus.passengers - 1)
        bus.events.push('npc-alight:' + bus.activeStopIndex)
      } else if (bus.pendingAlight === 0 && bus.pendingBoard > 0 && bus.phaseTime > 1.75) {
        if (st.waitingNpcs > 0 && bus.passengers < bus.capacity) {
          st.waitingNpcs--
          bus.pendingBoard--
          bus.passengers++
          bus.events.push('npc-board:' + bus.activeStopIndex)
        } else {
          bus.pendingBoard = 0
        }
      }

      const playerWaitingHere = player.waitingStopId === st.def.id && player.ridingBusId !== bus.id
      const busy = bus.pendingAlight > 0 || bus.pendingBoard > 0 || player.doorwayOccupied ||
        (playerWaitingHere && bus.dwellTimer < BUS_MAX_DWELL - 1.5)
      const remain = Math.max(0, Math.ceil(Math.max(BUS_MIN_DWELL, bus.dwellTimer + (busy ? 1 : 0)) - bus.dwellTimer))
      bus.ledText = remain > 0 ? `上下客 ${st.def.shortName} · ${remain}s` : '即将关门'

      if ((!busy && bus.dwellTimer >= BUS_MIN_DWELL) || bus.dwellTimer >= BUS_MAX_DWELL) {
        bus.phase = 'closing'
        bus.phaseTime = 0
        bus.events.push('doors-closing:' + bus.activeStopIndex)
      }
    } else if (bus.phase === 'closing') {
      targetSpeed = 0
      bus.speed = 0
      bus.hazards = true
      targetLat = stops[bus.activeStopIndex].def.bayOffset
      // Safety re-open if someone steps into the doorway while doors are closing!
      if (player.doorwayOccupied) {
        bus.phase = 'boarding'
        bus.phaseTime = 0.5
        bus.doorOpen = 1
        bus.events.push('door-reopen:' + bus.activeStopIndex)
      } else {
        bus.doorOpen = 1 - easeOutCubic(bus.phaseTime / BUS_CLOSE_TIME)
        bus.ledText = '车门关闭 · 注意安全'
        if (bus.phaseTime >= BUS_CLOSE_TIME) {
          bus.doorOpen = 0
          bus.lastStopIndex = bus.activeStopIndex
          bus.nextStopIndex = (bus.activeStopIndex + 1) % stops.length
          if (bus.bellStopIndex === bus.activeStopIndex) {
            bus.bellRung = false
            bus.bellStopIndex = -1
          }
          if (player.requestedStopId === stops[bus.activeStopIndex].def.id) {
            player.requestedStopId = null
          }
          bus.phase = 'departing'
          bus.phaseTime = 0
          bus.events.push('depart:' + bus.activeStopIndex)
        }
      }
    } else if (bus.phase === 'departing') {
      bus.leftSignal = true
      targetLat = sampleNow.laneOffset
      bus.ledText = '南强1线 → ' + stops[bus.nextStopIndex].def.shortName
      if (bus.phaseTime >= 2.6 && Math.abs(bus.lateralOffset - sampleNow.laneOffset) < 0.08) {
        bus.phase = 'cruising'
        bus.phaseTime = 0
        bus.activeStopIndex = -1
      }
    }

    // Apply obstacle yielding strictly during moving phases.
    const prevYaw = bus.yaw
    if (bus.phase === 'cruising' || bus.phase === 'approaching' || bus.phase === 'departing') {
      if (yieldDist < 8.5) {
        bus.yielding = true
        bus.yieldReason = yieldWhy
        if (yieldDist <= 0.6) targetSpeed = 0
        else targetSpeed = Math.min(targetSpeed, Math.sqrt(2 * 3.8 * yieldDist))
      }
      const rate = targetSpeed < bus.speed ? (yieldDist <= 1.5 ? 8.2 : 3.6) : 1.75
      bus.speed += Math.sign(targetSpeed - bus.speed) * Math.min(Math.abs(targetSpeed - bus.speed), rate * dt)
      if (Math.abs(bus.speed) < 0.01 && targetSpeed === 0) bus.speed = 0
      const stepDist = bus.speed * dt
      bus.s = wrapS(bus.s + stepDist, length)
      bus.odometer += stepDist
      bus.lateralOffset = smoothLateral(bus.lateralOffset, targetLat, dt, bus.speed)
    }

    bus.accel = dt > 1e-4 ? (bus.speed - prevSpeed) / dt : 0
    bus.braking = bus.accel < -0.55 || (bus.speed < 0.1 && (bus.yielding || bus.phase === 'opening' || bus.phase === 'boarding' || bus.phase === 'closing'))

    // Resolve smooth world pose via dual-axle tracking on the pre-smoothed lane curve:
    // rear axle sits near s-2.2 and front axle near s+3.4 (5.60 m M8 wheelbase),
    // eliminating center-pivot tail whip & roundabout lane-jump fishtailing!
    const pos = sampleRoute(bus.s)
    const extraLat = bus.lateralOffset - pos.laneOffset
    bus.laneOffset = pos.laneOffset
    const pRear = sampleLaneCurve(bus.s - 2.2)
    const pFront = sampleLaneCurve(bus.s + 3.4)
    const rxW = pRear.x + pRear.rx * extraLat
    const rzW = pRear.z + pRear.rz * extraLat
    const fxW = pFront.x + pFront.rx * extraLat
    const fzW = pFront.z + pFront.rz * extraLat
    const dxAx = fxW - rxW
    const dzAx = fzW - rzW
    bus.x = (rxW + fxW) * 0.5
    bus.z = (rzW + fzW) * 0.5
    const desiredYaw = Math.atan2(-dzAx, dxAx)
    const yawErr = wrapAngle(desiredYaw - bus.yaw)
    if (dt > 0) {
      const followGain = Math.min(1, dt * (bus.speed < 0.25 ? 3.5 : 5.5 + bus.speed * 0.4))
      const maxYawStep = dt * (bus.speed < 0.25 ? 0.9 : 1.45)
      bus.yaw = wrapAngle(bus.yaw + Math.sign(yawErr) * Math.min(Math.abs(yawErr) * followGain, maxYawStep))
    } else {
      bus.yaw = desiredYaw
    }
    bus.fx = Math.cos(bus.yaw)
    bus.fz = -Math.sin(bus.yaw)

    // True Ackermann front-wheel steer angle derived from curve tangent delta across wheelbase.
    const tRear = sampleLaneCurve(bus.s - 1.5)
    const tFront = sampleLaneCurve(bus.s + 4.8)
    const yawDiff = wrapAngle(Math.atan2(-tFront.fz, tFront.fx) - Math.atan2(-tRear.fz, tRear.fx))
    const signedCurv = yawDiff / 6.3
    const yawRate = dt > 1e-4 ? wrapAngle(bus.yaw - prevYaw) / dt : 0
    const ackSteer = Math.atan(BUS_WHEELBASE * signedCurv)
    const rateSteer = bus.speed > 0.25 ? Math.atan((BUS_WHEELBASE * yawRate) / Math.max(1.2, bus.speed)) : 0
    const steerTarget = Math.max(-0.56, Math.min(0.56, ackSteer * 0.65 + rateSteer * 0.35))
    bus.steer += (steerTarget - bus.steer) * Math.min(1, dt * 8.5)
    bus.latAccel = Math.max(-4.5, Math.min(4.5, bus.speed * yawRate))
  }
}
