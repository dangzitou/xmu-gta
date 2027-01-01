import { residences as halls } from './sepangCanteen'
import { signLayout } from './sepangSigns'
import sport from './MY_AcademicSports.json'

// Shared slab and roof extents for the four-metre bays in sepang.py.
// Centre X/Z, half extents, slab top. Split at the dormitory district
// so each camera probe only visits the five nearby galleries.
const campusWalks = [
  [176, -56, 2.11, 14, 2.155], [176, 12, 2.11, 14, 2.155],
  [279, -151, 10, 2.11, 2.155], [326, -151, 12, 2.11, 2.155],
  [300, 311, 2.11, 48, -0.395],
]
const dormWalks = [
  [419, 330, 6, 2.11, 1.305], [481, 326, 6, 2.11, 1.305],
  [424, 251, 6, 2.11, 1.305], [481, 169, 6, 2.11, 1.305],
  [556, 182, 6, 2.11, 1.305],
]
export const passages = [...campusWalks, ...dormWalks]

// Follow the two mapped lines of broadleaf trees near D3. The walk
// meets the existing D6 apron on the cafe stop's axis. Keep both road
// crossings clear. See docs/previews/my-arcades for position estimates.
export const dormGarden = [
  { name: 'Tree_Camphor', x: 454.95, z: 262.31, scale: 1.49 },
  { name: 'Tree_Camphor', x: 453.43, z: 270, scale: 1.64 },
  { name: 'Tree_Camphor', x: 465.42, z: 259.17, scale: 1.58 },
  { name: 'Tree_Camphor', x: 462.82, z: 269.98, scale: 1.74 },
  { name: 'Lamp_Lawn', x: 451.7, z: 267.45, scale: 1 },
  { name: 'Lamp_Lawn', x: 463, z: 262.55, scale: 1 },
  { name: 'Lamp_Lawn', x: 469.8, z: 267.45, scale: 1 },
  { name: 'Lamp_Lawn', x: 478.65, z: 260.45, scale: 1 },
  { name: 'Lamp_Lawn', x: 479.5, z: 267.65, scale: 1 },
] as const

export function dormGardenBlocked(x: number, z: number, r: number, clearance: number) {
  if (x < 451 - r || x > 481 + r || z < 258 - r || z > 271 + r) return false
  for (const item of dormGarden) {
    const lamp = item.name === 'Lamp_Lawn'
    if (lamp && clearance > .74 + r) continue
    const radius = lamp ? .134 : .3 * item.scale
    if ((item.x - x) ** 2 + (item.z - z) ** 2 < (radius + r) ** 2) return true
  }
  return false
}

// Recover the facade planes from the same walls as the walking test.
// The exported core projects 15 cm beyond each face. Only the shop
// fronts have the lower, pitched awnings under their first-floor slabs.
// At B2–B4 the connecting walks meet the lower facade canopies.
// A plaque can occupy the next lintel instead of the original doorway.
const westSigns = signLayout(sport.labels).slots
const [dormWings, campusWings] = [halls, sport].map((plan) => plan.walls.flatMap(([x, z, w, d]) => {
  if (w <= 8 || d <= 8) return []
  const label = plan.labels.find(([, a, b]) => b === z && Math.abs(x - w / 2 - 2.91 - Number(a)) < .001)
  const code = label?.[0]
  if (plan === sport && code !== 'B2' && code !== 'B3' && code !== 'B4') return []
  const plateZ = plan === sport ? westSigns.find((slot) => slot.x === label?.[1])?.z ?? z : z
  const shop = code === 'LY3' || code === 'LY5'
  return [{ x, z, plateZ, rx: w / 2 - .15, rz: d / 2 - .15, shop }]
}))

// Walking still uses the original walls and columns. Probe the overhead
// surfaces only when the camera rises above head height on the level pads.
export function arcadeCeiling(x: number, z: number, r: number, clearance: number) {
  if (clearance <= 0 || clearance + r < 2.9 || x < 172 || x > 585) return false
  // Highest walking surface is 55 mm above the datum; allow for this
  // small step when a probe straddles a plinth and the adjacent lawn.
  const high = clearance + r + .055, low = clearance - r
  const dorms = x >= 390
  for (const wing of dorms ? dormWings : campusWings) {
    const v = Math.abs(x - wing.x) - wing.rx, dz = Math.abs(z - wing.z)
    if (v > 3.06 + r || dz > wing.rz + .35 + r) continue
    // The window hoods and louvres repeat above the arcade slab.
    if (v <= .724 + r && high >= 3.205) return true
    if (low > 4.26) continue
    // The south-facing enamel plate from sepangSigns projects 65 mm.
    if (x < wing.x && v >= 2.995 - r && Math.abs(z - wing.plateZ) <= 1.825 + r && high >= 3.305) return true
    if (v <= 3.025 + r && high >= 3.89) return true
    if (wing.shop && v <= 1.94 + r && high >= 3.18 - (v + r - .95) * .224) return true
  }
  if (high < 3.23 || low > 5.59 || (dorms && z < 130)) return false
  for (const [a, b, rx, rz] of dorms ? dormWalks : campusWalks) {
    const dx = Math.abs(x - a), dz = Math.abs(z - b)
    const along = rx > rz ? dx : dz, cross = rx > rz ? dz : dx
    const half = Math.max(rx, rz)
    if (along > half + .52 + r || cross > 2.585 + r) continue
    // Each four-metre bay has a central light, side beams and a pitched
    // tile roof. Keep the higher headroom down the middle of the passage.
    const bay = Math.abs((along + half) % 4 - 2)
    // Only the start of each bay has posts. Leave the far exit open.
    const hasPost = (rx > rz ? x - a : z - b) < half - 2
    const cap = high >= 3.36 ? .515 : .425
    if (hasPost && bay + r >= 2 - cap && Math.abs(cross - 1.74) <= cap + r) return true
    if (high >= 3.32 && Math.abs(cross - 1.74) <= .205 + r) return true
    if (high >= 3.36 && bay <= .295 + r && cross <= .275 + r) return true
    if (high >= 3.395 && cross + r >= 2.31) return true
    if (high >= 4.53 - (cross + r) * .391) return true
  }
  return false
}
