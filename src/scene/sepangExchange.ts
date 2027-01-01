import exchange from './MY_ExchangeCentre.json'
import { malaysiaLand as land } from './malaysiaTerrain'

const tread = .72
const wings = exchange.wings.map((w) => ({
  ...w, s: Math.sin(w.yaw), c: Math.cos(w.yaw), halfWidth: w.width / 2, halfDepth: w.depth / 2,
}))

// The whole group lies west of the other stops. Skip the per-wing
// transforms on the rest of campus, including the camera's repeated probes.
const reach = Math.max(...wings.map((w) => Math.hypot(w.halfWidth, w.halfDepth + tread)))
const west = Math.min(...wings.map((w) => w.z)) - reach
const east = Math.max(...wings.map((w) => w.z)) + reach

export function exchangeFloor(x: number, z: number): number | undefined {
  if (z < west || z > east) return
  for (const w of wings) {
    const dx = x - w.x, dz = z - w.z
    const u = dx * w.s + dz * w.c
    if (Math.abs(u) > w.halfWidth) continue
    const v = dx * w.c - dz * w.s
    if (Math.abs(v) <= w.halfDepth) return w.deck
    // The uphill end of the south step disappears into the existing slope.
    if (v < 0 && -v <= w.halfDepth + tread) return Math.max(w.deck - .15, land.height(x, z))
  }
}

export function exchangeBlocked(x: number, z: number, r: number): boolean {
  const margin = Math.SQRT2 * r
  if (z < west - margin || z > east + margin) return false
  for (const w of wings) {
    const dx = x - w.x, dz = z - w.z
    const u = dx * w.s + dz * w.c
    if (Math.abs(u) > w.halfWidth + r) continue
    const v = Math.abs(dx * w.c - dz * w.s)
    if (Math.abs(u) < w.halfWidth - .24 + r && v < w.core + r) return true
    if (Math.abs(v - w.post) < .37 + r)
      for (const column of w.columns) if (Math.abs(u - column) < .37 + r) return true
  }
  return false
}
