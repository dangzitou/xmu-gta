import { malaysiaLand as land } from './malaysiaTerrain'
import { gardenObstacle } from './sepangGardens'
import { furongFloor, furongObstacle, lineShore, shoreObstacle } from './sepangWaterfront'
import centre from './MY_SportsCentre.json'
import axis from './MY_CentralAxis.json'
import halls from './MY_LifeDorms.json'
import sport from './MY_AcademicSports.json'
import exchange from './MY_ExchangeCentre.json'
import { exchangeBlocked, exchangeFloor } from './sepangExchange'
import { standBlocked, standFloor, standStop } from './sepangStand'
import memorial from './MY_KahKee.json'

export const plans = [axis, halls, sport, exchange]
const walls = plans.flatMap((p) => p.walls)
const stairs = plans.flatMap((p) => p.stairs)

// The garden bench assembly spans 28.28 m. Set it alongside B3 rather
// than across the centre of the covered walk. Leave the gaps walkable.
export const gardenSeatShift = { x: -3, y: -0.08, z: 11 }
for (let i = -2; i <= 2; i++)
  walls.push([320 + gardenSeatShift.x, -144 + gardenSeatShift.z + i * 6, 1.22, 4.28])

// Centre X/Z, half extents and finished height, in metres. The track
// and infield share the same origin. B1's water sits below its deck.
const playingSurfaces = [
  [103, 305, 60, 44, -1.08], [103, 305, 49, 30.5, -1.02],
  centre.pool, ...centre.courts,
]
for (const s of [-1, 1])
  for (const post of [-3.66, 3.66]) walls.push([103 + s * 48, 305 + post, 0.12, 0.12])

function onSurface(x: number, z: number, rect: number[], r = 0) {
  return Math.abs(x - rect[0]) <= rect[2] + r && Math.abs(z - rect[1]) <= rect[3] + r
}

// Three flights share one cross-section. Between runs, clamp to the top
// tread until the next flight begins. The route is open at both ends.
function centreFloor(x: number, z: number) {
  const { stair, deck, pool } = centre
  if (onSurface(x, z, pool)) return pool[4]
  if (onSurface(x, z, deck)) return deck[4]
  const [x0, x1, z0, z1] = stair.landing
  if (x >= x0 && x <= x1 && z >= z0 && z <= z1) return deck[4]
  if (x < x0 && Math.abs(z - stair.z) <= stair.width / 2) {
    for (let i = stair.runs.length - 1; i >= 0; i--) {
      const [start, base] = stair.runs[i]
      if (x >= start) {
        const step = Math.min(stair.count, 1 + Math.floor((x - start) / stair.going))
        return base + stair.rise * step
      }
    }
  }
  return centre.base[4]
}

// Each arcade in art/source/sepang.py consists of 4 m bays, 4.22 m
// across, with a slab top 55 mm above its own datum. B3 spans a slope.
// Centre X/Z, half extents, top elevation.
const slabs = [
  ...playingSurfaces,
  [176, -56, 2.11, 14, 2.155], [176, 12, 2.11, 14, 2.155],
  [279, -151, 10, 2.11, 2.155], [326, -151, 12, 2.11, 2.155],
  [300, 311, 2.11, 48, -0.395],
  [419, 330, 6, 2.11, 1.305], [481, 326, 6, 2.11, 1.305],
  [424, 251, 6, 2.11, 1.305], [481, 169, 6, 2.11, 1.305],
  [556, 182, 6, 2.11, 1.305], [495, 255, 2.11, 20, 1.305],
]
// The same generator exports the main wing wall 0.15 m outside the
// facade. Its plinth projects 2.85 m below the covered walk, 0.30 m
// on the short sides. Pool and sports hall walls have no matching wing.
for (const plan of plans) {
  for (const [x, z, w, d] of plan.walls) {
    if (w < 8 || d < 8) continue
    const wing = plan.labels.find(([, a, b]) => b === z && Math.abs(x - w / 2 - 2.91 - Number(a)) < 0.001)
    if (wing) slabs.push([x, z, w / 2 + 2.7, d / 2 + 0.15, Number(wing[3]) - 3.68])
  }
}

// The track and infield precede the pool slab and outdoor courts.
export const sportsFootprints = { pool: playingSurfaces[2], courts: playingSurfaces.slice(3) }

export const palms: number[][] = []
// Walking checks the footprint. Camera probes also pass height above the local floor.
export function obstruction(x: number, z: number, r = 0.36, clearance = 0) {
  const dx = Math.abs(x - memorial.x), dz = Math.abs(z - memorial.z)
  if (dx <= memorial.bed + r && dz <= memorial.bed + r) {
    // A camera can orbit above the flowers but must not clip the granite or bronze.
    if (clearance <= .8 + r && dx * dx + dz * dz <= (memorial.bed + r) ** 2) return '花坛'
    if (clearance <= memorial.height + 2.04 + r && dx < memorial.depth / 2 + r && dz < memorial.width / 2 + r)
      return '嘉庚铜像'
  }
  return gardenObstacle(x, z, r, clearance) ? '景观设施' : siteObstacle(x, z, r, clearance)
}
function siteObstacle(x: number, z: number, r: number, clearance = 0) {
  const obstacle = land.blocked(x, z, r)
  const waterfront = furongObstacle(x, z, r)
  if (waterfront !== undefined) return waterfront
  if (obstacle) return obstacle
  if (standBlocked(x, z, r, clearance)) return '看台'
  // Keep the open side of the stage walkable, including the bevel.
  const dx = x - 417, dz = z + 99
  if (Math.abs(dx) <= 14 + r && Math.abs(dz) <= 14 + r) {
    if (Math.abs(Math.abs(dx) - 6) < 0.47 + r && Math.abs(dz - 4) < 0.47 + r) return '灯柱'
    const radius = Math.hypot(dx, dz)
    if (radius > 9 - r && radius < 12.72 + r && Math.abs(Math.atan2(dx, -dz)) < 1.2 + r / 9)
      return '看台'
  }
  // A high camera can see across the water, but a walker cannot cross it.
  if (clearance < 0.45 && onSurface(x, z, centre.pool, r)) return '泳池'
  if (walls.some(([a, b, w, d]) => Math.abs(x - a) < w / 2 + r && Math.abs(z - b) < d / 2 + r)) return '建筑'
  // The 8 cm bars in sepang.py wing() reach 95.3 cm above the slope.
  // Compare world heights since the B3 gallery covers the lower treads.
  for (const [a, b, sign, count, base] of sport.stairs) {
    const run = (x - a) * sign
    if (run < -.04 - r || run > .4 * count + .04 + r) continue
    const across = Math.abs(z - b)
    if (Math.min(across, Math.abs(across - 9.8)) >= .04 + r) continue
    const top = base + count * .15 + .953 - Math.max(0, run - r) * (.15 / .4)
    if (!clearance || floor(x, z) + clearance <= top + r) return '扶手'
  }
  if (shoreObstacle(x, z, r)) return '湖岸设施'
  if (exchangeBlocked(x, z, r)) return '学术交流中心'
  if (palms.some(([a, b]) => Math.hypot(x - a, z - b) < r + 0.29)) return '树池'
  return ''
}
for (let x = 24; x <= 150; x += 12)
  for (const side of [-1, 1]) {
    const z = -0.137 * x + side * 17
    if (!siteObstacle(x, z, 2) && land.roadDistance(x, z) > 2) palms.push([x, z])
  }
for (let x = 44; x < 590; x += 14)
  for (let z = -242; z < 384; z += 14) {
    const d = land.waters[0].distance(x, z, 20)
    if (!((d > 4 && d < 18) || (x > 381 && x < 590 && (z === 122 || z === 206 || z === 304)))) continue
    // Continue the palm row behind the stage instead of planting on it.
    const plantingZ = Math.hypot(x - 417, z + 99) < 14 ? -121 : z
    if (!obstruction(x, plantingZ, 3.2) && land.roadDistance(x, plantingZ) > 2) palms.push([x, plantingZ])
  }
lineShore(land.waters[0].points, land.waters[0].distance, obstruction)

export function floor(x: number, z: number) {
  const terrace = standFloor(x, z)
  if (terrace !== undefined) return terrace
  // The stage has a 40-sided rim with a 6 cm bevel on its last 30 cm.
  const dx = x - 417, dz = z + 99
  const deck = furongFloor(x, z)
  if (deck !== undefined) return deck
  const entry = exchangeFloor(x, z)
  if (entry !== undefined) return entry
  if (Math.abs(dx) <= 9.4 && Math.abs(dz) <= 9.4) {
    const half = Math.PI / 40
    const angle = (Math.abs(Math.atan2(dz, dx)) % (2 * half)) - half
    const radius = (Math.hypot(dx, dz) * Math.cos(angle)) / Math.cos(half)
    if (radius <= 9.4) return 1.28 - 0.2 * Math.max(0, radius - 9.1)
  }
  if (onSurface(x, z, centre.base)) return centreFloor(x, z)
  let support = -Infinity
  for (const [a, b, rx, rz, top] of slabs)
    if (Math.abs(x - a) <= rx && Math.abs(z - b) <= rz) support = Math.max(support, top)
  for (const [a, b, sign, n, y] of stairs) {
    const run = (x - a) * sign
    // The last B3 bay overlaps the bottom treads at B4.
    if (Math.abs(z - b) <= 10 && run >= 0 && run < 0.4 * n)
      return Math.max(support, y + 0.15 * (n - Math.floor(run / 0.4)) + 0.01)
  }
  return support === -Infinity ? land.height(x, z) : support
}
export const stops: [string, number, number, number, number][] = [
  ['正门', -10, 0, 0, 0.13],
  ['百姓大楼', 128, -22, 0, 0.22],
  ['临湖台阶', 171, -18, 0, 0.125],
  ['湖畔', 281, 79, 1.97, 0.03],
  ['教学连廊', 279, -162, Math.PI / 2, 0.05],
  ['体育馆', 291, 324, 0, 0.14],
  ['运动场', 36, 307, 0, 0],
  ['泳池', 332, 264, Math.PI / 2, -0.12],
  ['音乐广场', 417, -99, Math.PI / 2, 0.08],
  ['小巨蛋', 417, -112.25, Math.PI / 2, .075],
  ['芙蓉湖', 393, -4, .81, .015],
  ['芙蓉桥', 396, 28, 0, .045],
  ['学生公寓', 375, 328, 0, 0.2],
  ['餐厅', 494, 265, 0, 0.09],
  ['LY 公寓', 464, 7, 0, 0.11],
  ['学术交流中心', 108, -369, 0, .12],
  standStop,
  ['嘉庚铜像', memorial.x - 3.7, memorial.z - 1.1, .018, .245],
]
