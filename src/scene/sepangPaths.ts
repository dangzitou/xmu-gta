import { plans } from './sepangSite'
import { a3Plaza } from './sepangGardens'
import { polygonDistance, type Point } from './landform'
import exchange from './MY_ExchangeCentre.json'

// Follow the two gallery edges in the order of the five wings. Join the
// paving under the links, with a wider north walk and a forecourt at IAEC.
const north: Point[] = [], south: Point[] = []
for (const [i, w] of exchange.wings.entries()) {
  const c = Math.cos(w.yaw), s = Math.sin(w.yaw)
  const back = w.depth / 2 + 1, front = w.depth / 2 + (i === 3 ? 8 : 0)
  for (const u of [w.width / 2, -w.width / 2]) {
    const x = w.x + s * u, z = w.z + c * u
    north.push([x + c * back, z - s * back])
    south.push([x - c * front, z + s * front])
  }
}
const exchangeWalk = north.concat(south.reverse())
const xs = exchangeWalk.map(([x]) => x), zs = exchangeWalk.map(([, z]) => z)
const apron = 3.25, reach = apron + 5
const minX = Math.min(...xs) - reach, maxX = Math.max(...xs) + reach
const minZ = Math.min(...zs) - reach, maxZ = Math.max(...zs) + reach

// Sample signed distances at terrain vertices instead of interpolating three
// paint colours over a two-metre grid. A cell references only nearby arcades.
const cells = new Map<number, number[][]>()
function path(x: number, z: number, rx: number, rz: number) {
  for (let a = Math.floor((x - rx - 4) / 32); a <= Math.floor((x + rx + 4) / 32); a++)
    for (let b = Math.floor((z - rz - 4) / 32); b <= Math.floor((z + rz + 4) / 32); b++) {
      const key = a * 128 + b
      const row = cells.get(key) ?? []
      row.push([x, z, rx, rz])
      cells.set(key, row)
    }
}
for (const plan of plans)
  for (const [x, z, w, d] of plan.walls)
    if (w > 8 && d > 8) {
      path(x, z, w / 2 + 5, d / 2 + 1.65)
      path(x, z, w / 2 + 14, 2.4)
    }
// Tie the three surveyed road ends together with a paved foot crossing.
// This is a surface treatment, not a change to the vehicle road survey.
path(-7.5, 0, 8.5, 4.2) // arrival apron, through the middle gate opening
path(23.5, -2.5, 3.6, 9.8)
path(a3Plaza.x, a3Plaza.z, a3Plaza.rx, a3Plaza.rz)
path(481.5, 230, 78.5, 4)
path(279, -142, 2.5, 35)
path(326, -142, 2.5, 29)
// Pass between the court fences, then turn along the south promenade.
path(246.5, 320.5, 1.25, 62.5)
path(245, 324, 50, 1.25)
// Centre the crossing between the arcade posts at Z=323 and 327.
path(300, 325, 5, 1.1)
path(295, 291.25, 2.5, 35.25)
path(300, 258.5, 7.5, 2.5)
// Continue up from the auditorium to the B4 stairs and the LY2 apron.
path(417, -134, 2.06, 18.45)
path(423, -152, 49, 2.1)
// Turn toward D1 at the end of the sports promenade and meet the D1 arcade.
// Sketch alignment between the surveyed wings, in the same frame as the pads.
path(328.75, 250, 36.25, 2.5)
path(295, 254.25, 2.5, 6.75)
path(362.5, 290, 2.5, 42.5)
path(381, 330, 21, 2.6)

export function pathDistance(x: number, z: number) {
  let d = 5
  const row = cells.get(Math.floor(x / 32) * 128 + Math.floor(z / 32))
  if (row)
    for (const [a, b, w, h] of row) d = Math.min(d, Math.max(Math.abs(x - a) - w, Math.abs(z - b) - h))
  if (x >= minX && x <= maxX && z >= minZ && z <= maxZ)
    d = Math.min(d, polygonDistance(x, z, exchangeWalk) - apron)
  return d
}
