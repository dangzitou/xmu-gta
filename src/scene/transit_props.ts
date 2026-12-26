import * as T from 'three'
import {world} from './engine'
import {ball,box,label,rod} from './props'
import {level,solid} from './site'

/** Reusable, procedural street props for the shared campus transport kit. */
export type TransitPropKind = 'bus-stop' | 'bus-sign' | 'speed-bump' | 'bollards' | 'barrier'
export type TransitPropPlacement = {
  kind: TransitPropKind
  x: number
  z: number
  side?: 1 | -1
  text?: string
}

// Keep this list small and explicit. New placements should be added here after a scene review.
export const transitPropPlacements: readonly TransitPropPlacement[] = [
  {kind: 'bus-stop', x: 15.15, z: -93, side: 1},
  {kind: 'bus-sign', x: 16.7, z: -93, side: 1, text: '校巴站'},
  {kind: 'speed-bump', x: 0, z: -53},
  {kind: 'bollards', x: 0, z: -120},
  {kind: 'barrier', x: 10.9, z: -235, side: 1},
]

/** Validate a placement table before it mutates the shared collision index or scene. */
export function validateTransitPropPlacements(placements: readonly TransitPropPlacement[]) {
  const seen = new Set<string>()
  for (const placement of placements) {
    if (!Number.isFinite(placement.x) || !Number.isFinite(placement.z))
      throw new Error(`Transit prop ${placement.kind} has a non-finite position`)
    if (placement.side !== undefined && placement.side !== 1 && placement.side !== -1)
      throw new Error(`Transit prop ${placement.kind} has an invalid side`)
    const key = `${placement.kind}:${placement.x}:${placement.z}`
    if (seen.has(key)) throw new Error(`Duplicate transit prop placement ${key}`)
    seen.add(key)
  }
  return placements
}

const colors = {
  frame: 0x33434a,
  shelter: 0x9db7bd,
  warm: 0xe8b64f,
  red: 0xb33b35,
  dark: 0x20282b,
}

function at(g: T.Group, x: number, z: number) {
  g.position.set(x, level(x, z), z)
  return g
}

function busStop(x: number, z: number, side: 1 | -1) {
  const g = at(new T.Group(), x, z)
  g.name = 'Transit • Bus shelter'
  g.rotation.y = side < 0 ? Math.PI : 0
  box(g, colors.shelter, 0, 2.48, 0, 2.9, .14, 1.55)
  box(g, colors.frame, 0, 1.32, .71, 2.64, 2.25, .055)
  for (const px of [-1.27, 1.27]) for (const pz of [-.64, .64])
    rod(g, colors.frame, .045, [px, 0, pz], [px, 2.45, pz])
  box(g, 0x76543d, 0, .62, -.32, 1.85, .12, .36)
  box(g, 0x76543d, -.73, .35, -.32, .1, .55, .1)
  box(g, 0x76543d, .73, .35, -.32, .1, .55, .1)
  label(g, '校巴', 0, 2.06, -.74, 1.1, .28, '#b33b35', '#fff4cf')
  solid(x, z + .72 * side, 2.7, .18, 2.4, '校巴候车亭背板')
  return g
}

function busSign(x: number, z: number, side: 1 | -1, text: string) {
  const g = at(new T.Group(), x, z)
  g.name = 'Transit • Bus stop sign'
  g.rotation.y = side < 0 ? Math.PI : 0
  rod(g, colors.frame, .055, [0, 0, 0], [0, 2.35, 0])
  box(g, colors.red, 0, 2.08, 0, .62, .48, .08)
  label(g, text, 0, 2.09, -.046, .5, .22, '#b33b35', '#fff4cf')
  solid(x, z, .28, .28, 2.35, '校巴站牌')
  return g
}

function speedBump(x: number, z: number) {
  const g = at(new T.Group(), x, z)
  g.name = 'Transit • Speed bump'
  for (let i = -6; i <= 6; i++) {
    const stripe = i % 2 === 0 ? colors.warm : colors.dark
    box(g, stripe, i * .82, .075, 0, .68, .15, .62)
  }
  return g
}

function bollards(x: number, z: number) {
  const g = at(new T.Group(), x, z)
  g.name = 'Transit • Bollards'
  for (const px of [-1.05, -.35, .35, 1.05]) {
    rod(g, colors.dark, .105, [px, 0, 0], [px, .72, 0])
    ball(g, colors.warm, px, .76, 0, .16, .16, .16)
  }
  return g
}

function barrier(x: number, z: number, side: 1 | -1) {
  const g = at(new T.Group(), x, z)
  g.name = 'Transit • Barrier gate'
  g.rotation.y = side < 0 ? Math.PI : 0
  rod(g, colors.dark, .14, [0, 0, 0], [0, 1.55, 0])
  rod(g, colors.dark, .12, [0, 1.42, 0], [3.8, 1.42, 0])
  for (let px = .35; px < 3.8; px += .55)
    box(g, colors.warm, px, 1.43, 0, .2, .16, .13)
  solid(x, z, .35, .35, 1.6, '道闸立柱')
  return g
}

function buildPlacement(p: TransitPropPlacement) {
  const side = p.side ?? 1
  switch (p.kind) {
    case 'bus-stop': return busStop(p.x, p.z, side)
    case 'bus-sign': return busSign(p.x, p.z, side, p.text ?? '校巴站')
    case 'speed-bump': return speedBump(p.x, p.z)
    case 'bollards': return bollards(p.x, p.z)
    case 'barrier': return barrier(p.x, p.z, side)
  }
}

/** Add the reviewed transport props to the live campus world. */
export function transitProps(placements: readonly TransitPropPlacement[] = transitPropPlacements) {
  validateTransitPropPlacements(placements)
  const root = new T.Group()
  root.name = 'Campus • reusable transport props'
  for (const placement of placements) root.add(buildPlacement(placement))
  world.add(root)
  return root
}
