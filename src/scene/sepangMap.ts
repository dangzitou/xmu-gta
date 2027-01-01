import { malaysia } from './malaysiaTerrain'
import { a3Plaza } from './sepangGardens'
import { palms, plans, sportsFootprints, stops } from './sepangSite'
import { bridge, stage } from './MY_Furong.json'
import stand from './MY_TrackStand.json'

// Leave room for plaques at destinations beyond the original western edge.
const west = Math.min(-340, ...stops.map(([, , z]) => z - 72))

// World +X is north, +Z is east. Keep the player, including the western
// hillside and the 22 m outer fringe, in view without shrinking the core
// of the campus while exploring the buildings. All SVG units are metres.
export function mapView(x: number, z: number) {
  // Leave space for the compass and scale at the two western corners.
  const inset = x < 80 || x > 535 ? 200 : 52
  const left = Math.min(west, z - inset), top = Math.min(-670, -x - 52)
  return [left, top, Math.max(488, z + 52) - left, Math.max(78, -x + 52) - top]
}

export function compass(angle: number) {
  const i = Math.round(angle * 4 / Math.PI)
  return ['北', '东北', '东', '东南', '南', '西南', '西', '西北'][(i % 8 + 8) % 8]
}

export function destinations(x: number, z: number) {
  return stops.map(([name, a, b], id) => ({
    id, name, metres: Math.round(Math.hypot(a - x, b - z)), direction: compass(Math.atan2(b - z, a - x)),
  })).sort((a, b) => a.metres - b.metres)
}

// Only offset the labels. For example, the dome and music plaza viewpoints
// are just 13 m apart. The leader endpoints stay on the original stops.
// The second pair is a clear position for when the player stands on
// the number or its caption. Moving the pin never moves its endpoint.
const offsets: Record<string, [number, number, number, number]> = {
  正门: [-58, 0, 54, 0],
  百姓大楼: [-67, 42, -30, -62],
  临湖台阶: [48, -47, -54, 0],
  湖畔: [52, 22, -54, -14],
  教学连廊: [-55, 0, 54, 0],
  学术交流中心: [54, 36, 42, -74],
  体育馆: [-47, 22, 58, 46],
  运动场: [-57, 22, 46, 54],
  泳池: [58, 0, -46, -30],
  音乐广场: [-56, -43, -54, 82],
  小巨蛋: [-104, 27, 54, 0],
  芙蓉湖: [-48, 55, -26, -54],
  芙蓉桥: [58, -47, 6, 54],
  学生公寓: [50, -19, -54, -42],
  餐厅: [27, -61, -2, 54],
  'LY 公寓': [6, -65, 18, 116],
  运动场看台: [37, 41, 6, -62],
  嘉庚铜像: [64, 35, -42, -34],
  'LY3 食堂': [-48, -121, 2, 54],
}

export const callouts = stops.map(([name, x, z], id) => {
  const [dx, dy, altX, altY] = offsets[name] ?? [-40, -57, 40, 57]
  return { id, name, x: z, y: -x, dx, dy, altX, altY }
})

export function labelAt(pin: typeof callouts[number], x: number, z: number) {
  const u = z - pin.x - pin.dx, v = -x - pin.y - pin.dy
  const along = pin.dx < 0 ? -u : u
  // In SVG metres the largest badge has radius 34 and the arrow radius 17.
  const caption = Math.abs(v) < 34 && along > 0 && along < 45 + 18 * pin.name.length
  return caption || Math.hypot(u, v) < 51 ? [pin.altX, pin.altY] : [pin.dx, pin.dy]
}

const line = (points: readonly (readonly number[])[]) => points.map(([x, z]) => z + ',' + -x).join(' ')

// Only the large blocks belong on the map. Some plans also have a
// freestanding deck with its own coordinates, outside the shared walls.
type Roof = { x: number; z: number; width: number; depth: number; yaw: number }
function buildings(plan: { walls: number[][]; ly3?: Roof; wings?: Roof[]; outline?: number[][] }) {
  const blocks = plan.walls.filter(([, , w, d]) => w >= 8 && d >= 8)
    .map(([x, z, w, d]) => `<rect x="${z - d/2}" y="${-x - w/2}" width="${d}" height="${w}" rx="2"/>`)
  if (plan.outline) blocks.push(`<polygon points="${line(plan.outline)}"/>`)
  const tilted = plan.wings ?? (plan.ly3 ? [plan.ly3] : [])
  for (const { x, z, width, depth, yaw } of tilted) {
    blocks.push(`<rect x="${-width/2}" y="${-depth/2}" width="${width}" height="${depth}"
      transform="translate(${z} ${-x}) rotate(${-yaw * 180/Math.PI})" rx="2"/>`)
  }
  return blocks
}

// Reuse the land survey and collision geometry. No tiles, extra WebGL
// pass or frame-by-frame projection. Construct the chart on first open.
export function campusPlan() {
  const plaza = a3Plaza
  const [poolX, poolZ] = sportsFootprints.pool
  const fields = sportsFootprints.courts.map(([x, z, rx, rz]) =>
    `<rect x="${z - rz}" y="${-x - rx}" width="${2 * rz}" height="${2 * rx}" rx="2"/>`)
  const roads = malaysia.roads.map(r =>
    `<polyline points="${line(r.points)}" stroke-width="${r.width + 3}"/>`)
  const shore = line(malaysia.waters[0].points)
  const trees = palms.map(([x, z]) => `<circle cx="${z}" cy="${-x}" r="4"/>`)
  const ends = bridge.sections
  const pitch = stand.podium + stand.bays * stand.bay
  return `
    <defs>
      <pattern id="my-grid" width="50" height="50" patternUnits="userSpaceOnUse">
        <path d="M0 50V0H50" fill="none" stroke="#b2d6c9" stroke-opacity=".14" stroke-width="1.5"/>
      </pattern>
      <linearGradient id="my-roofs" x2="0" y2="1">
        <stop stop-color="#e7a277"/><stop offset=".5" stop-color="#d88b66"/>
        <stop offset=".53" stop-color="#b96550"/><stop offset="1" stop-color="#9c5548"/>
      </linearGradient>
      <linearGradient id="my-lake" x2="0" y2="1">
        <stop stop-color="#207395"/><stop offset="1" stop-color="#164564"/>
      </linearGradient>
    </defs>
    <polygon points="${line(malaysia.boundary)}" fill="#254941" stroke="#6f9480" stroke-width="2" stroke-dasharray="8 6"/>
    <rect x="-1500" y="-1300" width="3000" height="2400" fill="url(#my-grid)"/>
    <g fill="none" stroke="#9caa97" stroke-linejoin="round" stroke-linecap="round">${roads.join('')}</g>
    <rect x="${plaza.z-plaza.rz}" y="${-plaza.x-plaza.rx}" width="${2*plaza.rz}" height="${2*plaza.rx}" fill="#c4ba99" rx="3"/>
    <g fill="#649069" stroke="#335c4d" stroke-width="1.5">${trees.join('')}</g>
    <polygon points="${shore}" fill="url(#my-lake)" stroke="#71b8bc" stroke-width="3" stroke-linejoin="round"/>
    <polygon points="${line(stage.outline)}" fill="#edbb85"/>
    <path d="M${bridge.z} ${-ends[0][0]}V${-ends[ends.length - 1][0]}" stroke="#ffbc86" stroke-width="${bridge.half * 2}"/>
    <g fill="url(#my-roofs)" stroke="#f1c298" stroke-width="1.5">${plans.flatMap(buildings).join('')}</g>
    <g fill="#428679" stroke="#aed1ad" stroke-width="1.5">${fields.join('')}</g>
    <g transform="translate(${poolZ} ${-poolX})">
      <rect x="-25" y="-12.5" width="50" height="25" rx="2" fill="#53b4c4" stroke="#9be8e9" stroke-width="2"/>
      <path d="M-15 -7V12M-5 -7V12M5 -7V12M15 -7V12" stroke="#a8e2e5" stroke-width="1.5"/>
    </g>
    <rect x="261" y="-163" width="88" height="120" rx="7" fill="#b25d47" stroke="#e6aa80" stroke-width="2"/>
    <rect x="268" y="-157" width="74" height="108" rx="6" stroke="#e9b595" fill="none" stroke-width="1.5"/>
    <path d="M275 -151H335V-55H275ZM275 -103H335" fill="#45805e" stroke="#b5d2ad" stroke-width="1.8"/>
    <circle cx="305" cy="-103" r="9" fill="none" stroke="#b5d2ad" stroke-width="1.8"/>
    <rect transform="translate(${stand.z} ${-stand.x}) rotate(${Math.atan(stand.slope)*180/Math.PI})"
      x="${stand.front}" y="${-pitch}" width="${stand.rear - stand.front}" height="${pitch * 2}" fill="#edc09b"/>
    <g class="my-legend">
      <g transform="translate(-278 -606)" fill="#e1ede3" text-anchor="middle" font-size="18" font-weight="bold">
        <text y="-24">N</text><path d="M0 -14L12 20L0 13L-12 20Z"/><path d="M0 -14L12 20L0 13Z" fill="#74a4a1"/>
      </g>
      <g fill="#d9e7db" font-size="16" transform="translate(-293 21)">
        <text x="50" y="-10" text-anchor="middle">100 m</text>
        <path d="M0 -5V0H100V-5M50 -5V0" fill="none" stroke="#d9e7db" stroke-width="2"/>
      </g>
    </g>`
}

export function mapPins(playerX: number, playerZ: number) {
  return callouts.map(pin => {
    const { id, name, x, y } = pin
    const [dx, dy] = labelAt(pin, playerX, playerZ)
    const left = dx < 0
    return `<g class="my-pin" data-place="${id}" transform="translate(${x} ${y})">
      <path d="M0 0l${dx} ${dy}" stroke="currentColor" stroke-width="2"/>
      <circle r="4.5" fill="currentColor"/>
      <g transform="translate(${dx} ${dy})">
        <circle r="36" fill="transparent"/>
        <circle r="16" fill="currentColor" stroke="#112631" stroke-width="2"/>
        <text y="6" fill="#132734" font-size="17" font-weight="800" text-anchor="middle">${id + 1}</text>
        <text x="${left ? -23 : 23}" y="6" text-anchor="${left ? 'end' : 'start'}"
          class="my-map-name" fill="currentColor" stroke="#122f35" stroke-width="5" paint-order="stroke">${name}</text>
      </g>
    </g>`
  }).join('')
}
