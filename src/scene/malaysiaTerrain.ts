// Sepang uses a separate local origin. The historical DSM predates parts of
// the campus. Limit its influence inside the graded campus and around A3.
import survey from './survey-malaysia.json'
import { createLandform, mix, smooth, type CampusSurvey, type Point } from './landform'

const { cm, nx, nz, ox, oz, spacing } = survey
export const { origin, datum } = survey
if (cm.length !== nx * nz || spacing <= 0) throw new Error('Incomplete Sepang terrain')

function profile(x: number, z: number) {
  const u = Math.max(0, Math.min(nx - 1, (x - ox) / spacing))
  const v = Math.max(0, Math.min(nz - 1, (z - oz) / spacing))
  const i = Math.min(nx - 2, Math.floor(u))
  const j = Math.min(nz - 2, Math.floor(v))
  const k = i + j * nx
  return mix(mix(cm[k], cm[k + 1], u - i), mix(cm[k + nx], cm[k + nx + 1], u - i), v - j) / 100
}

export function malaysiaGrade(x: number, z: number) {
  // The entrance loop and A wings share a gently rising forecourt. The
  // surrounding low-frequency relief eases in beyond the colonnade.
  const rise = 2.1 * smooth(x / 145)
  const apron = Math.max(0, -x, x - 248, -232 - z, z - 188)
  return mix(rise, 0.14 * profile(x, z), smooth(apron / 125))
}

function points(values: number[][]): Point[] {
  return values.map((pair) => {
    if (pair.length !== 2 || !pair.every(Number.isFinite)) throw Error('Invalid survey point')
    return [pair[0], pair[1]]
  })
}

export const malaysia: CampusSurvey = {
  id: 'malaysia',
  // Include the main entrance loop and the eastern bus bay outside the fence.
  fringe: 22,
  boundary: points(survey.boundary),
  roads: survey.roads.map((r) => ({ ...r, points: points(r.points) })),
  waters: survey.waters.map((w) => ({ ...w, points: points(w.points), level: 0.65 })),
  relief(x, z) {
    const outer = Math.max(-x - 35, x - 665, -z - 660, z - 440)
    return mix(malaysiaGrade(x, z), profile(x, z), smooth(outer / 180))
  },
  roadGrade: malaysiaGrade,
  pads: [
    { id: 'axis', bounds: [110, 242, -220, 172], height: 2.1, transition: 30 },
    { id: 'lab-court', bounds: [243, 314, -182, -108], height: 2.1, transition: 18 },
    { id: 'B4', bounds: [336, 376, -192, -112], height: 1.32, transition: 17 },
    // Level the paved approach across B3, then taper before the B4 treads.
    { id: 'B3-walk', bounds: [314, 332, -156, -146], height: 2.1, transition: 4 },
    { id: 'pitch', bounds: [43, 163, 261, 382], height: -1.15, transition: 35 },
    { id: 'courts', bounds: [211, 288, 256, 386], height: -0.9, transition: 28 },
    { id: 'B1', bounds: [303, 362, 253, 376], height: -0.45, transition: 15 },
    // Taper south from the 4.22 m entrance walk, keeping the D1 grade intact.
    { id: 'B1-walk', bounds: [297, 303, 253, 376], height: -0.45, transition: 9 },
    { id: 'east-halls', bounds: [389, 586, 126, 370], height: 1.25, transition: 24 },
    { id: 'west-halls', bounds: [445, 591, -244, 118], height: 1.25, transition: 25 },
    // The lawn rises behind the auditorium, then levels out at the
    // walk between B4 and LY. Leave the fixed pads of both wings intact.
    { id: 'music-lawn', bounds: [397, 424, -164, -145], height: 3.46, transition: 20 },
    // Grade the full 2 m cells under the stage and its stone seating. The
    // shoreline still eases down to the lake after the foundation pass.
    { id: 'music', bounds: [402, 430, -119, -85], height: 1.12, transition: 8 },
  ],
}

export const malaysiaLand = createLandform(malaysia)
