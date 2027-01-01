import { Mesh, Vector4, type Object3D } from 'three'
import dorms from './MY_LifeDorms.json'
import hall from './MY_CanteenD6.json'

const { rx, rz, base, stair } = hall
const c = Math.cos(hall.yaw), s = Math.sin(hall.yaw)

// The original D6 shop wing and the straight cafe arcade live in the
// same file as the residences. Preserve other wings, including their
// shared gallery mesh, regardless of the order of the scene nodes.
function oldWall([x, z, w, d]: number[]) {
  if (x === 518 && z === 264) return w === 25.3 && d === 52.3
  if (w === .93 && (x === 503.06 || x === 532.94)) return z >= 238 && z <= 287
  return w === .85 && (x === 493.26 || x === 496.74) && z >= 235 && z <= 271
}

function toSite(u: number, v: number) {
  return [hall.x + v * c - u * s, hall.z + v * s + u * c]
}

const outline = Array.from({ length: 80 }, (_, i) => {
  const a = i * Math.PI / 40
  return toSite(rx * Math.sin(a), -rz * Math.cos(a))
})
export const residences = {
  ...dorms,
  walls: dorms.walls.filter((row) => !oldWall(row)),
  labels: dorms.labels.map((row) => row[0] === 'D6' ? hall.label : row),
  outline,
}
export const upperBay = hall.upperBay
export const canteenLights = hall.lamps.map(([u, v]) => toSite(u, v))
const fins = hall.fins.map(([u, v, angle]) => ({ u, v, ca: Math.cos(angle), sa: Math.sin(angle) }))

export function installCanteen(group: Object3D, replacement: Object3D) {
  for (const part of group.children.slice()) {
    if (part.name.startsWith('D6_') || part.name.startsWith('Cafe_Gallery')) group.remove(part)
  }
  // The curtain wall turns through 360 degrees. Use the pane indices
  // authored into its UVs, not an east-west grid through curved glass.
  replacement.traverse((o) => {
    if (o instanceof Mesh && o.material.name === 'CampusGlass') {
      o.material.userData.diningBay = 1
      // The southwest doors straddle bay 0. Bays 8–11 face the D3 path.
      o.material.userData.diningDoors = new Vector4(-3, 2, 8, 11)
    }
  })
  group.add(replacement)
  group.updateMatrixWorld(true)
}

// Local u points southeast along the main fascia, v points northeast.
// Keep the broad phase ahead of the floor, camera and terrain queries.
function outside(x: number, z: number, r = 0) {
  return Math.abs(x - hall.x) > 40 + r || Math.abs(z - hall.z) > 40 + r
}

function inside(u: number, v: number, extra: number) {
  return (u / (rx + extra)) ** 2 + (v / (rz + extra)) ** 2 < 1
}

function stairHeight(across: number, along: number) {
  if (Math.abs(across - stair.u) <= stair.half && along >= stair.start && along <= stair.end) {
    const step = Math.min(stair.count, 1 + Math.floor((along - stair.start) / stair.tread))
    return stair.bottom + (stair.top - stair.bottom) * step / stair.count
  }
}

export function canteenFloor(x: number, z: number) {
  if (outside(x, z)) return
  const across = (z - hall.z) * c - (x - hall.x) * s
  const along = (x - hall.x) * c + (z - hall.z) * s
  const rise = stairHeight(across, along)
  if (rise !== undefined) return base + rise
  const u = across / (rx + 1.62)
  const v = along / (rz + 1.62)
  // Match the final few centimetres of the polygonal step, including the
  // midpoints of its chords. Most queries avoid the edge calculation.
  const r = u * u + v * v
  if (r > 1) return
  if (r > .9984) {
    const angle = Math.atan2(u, -v)
    const mid = (Math.floor(angle * 40 / Math.PI) + .5) * Math.PI / 40
    if (u * Math.sin(mid) - v * Math.cos(mid) > Math.cos(Math.PI / 80)) return
  }
  return base + .04
}

export function canteenPath(x: number, z: number) {
  if (outside(x, z)) return 5
  const u = (z - hall.z) * c - (x - hall.x) * s
  const v = (x - hall.x) * c + (z - hall.z) * s
  return (Math.hypot(u / (rx + 3.0), v / (rz + 3.0)) - 1) * 34
}

export function canteenBlocked(x: number, z: number, r: number, clearance: number) {
  if (outside(x, z, r)) return false
  const u = (z - hall.z) * c - (x - hall.x) * s
  const v = (x - hall.x) * c + (z - hall.z) * s
  if (!inside(u, v, 2 + r)) return false
  if (inside(u, v, r - 5)) return true
  // Step onto the flight at its lower end. Keep the sides and the top
  // rail solid so that a player cannot step off the upper landing.
  // Camera clearance is measured from the tread under the probe.
  const height = clearance + (stairHeight(u, v) ?? .04)
  const offset = Math.abs(u - stair.u)
  if (v >= stair.start - r && v <= stair.end + r && offset <= stair.half + r) {
    if (v > stair.end - r || offset > stair.half - .09 - r) {
      const along = (v - stair.start) / (stair.tread * stair.count)
      const rail = stair.bottom + (stair.top - stair.bottom) * Math.min(1, Math.max(0, along)) + 1.2
      if (height - r <= rail) return true
    }
  }
  if (clearance > 0) {
    const high = height + r
    if (high >= 3.1 && x >= 483.2 - r && x <= 483.95 + r && Math.abs(z - 265) <= 3.65 + r) return true
    // The two short returns extend beyond the oval eaves.
    if (high >= 3.995 && Math.abs(x - 484.56) <= 1.12 + r && Math.abs(Math.abs(z - 265) - 3.28) <= .18 + r)
      return true
    if (high >= 4.02 && inside(u, v, r - 2)) return true
    if (high >= 8.47 && inside(u, v, r + .05)) return true
  }
  for (const [a, b, radius] of hall.columns) {
    if ((u - a) ** 2 + (v - b) ** 2 < (r + radius) ** 2) return true
  }
  for (const f of fins) {
    const a = u - f.u, b = v - f.v
    if (Math.abs(a * f.ca + b * f.sa) < .25 + r && Math.abs(b * f.ca - a * f.sa) < 1.07 + r) return true
  }
  return false
}
