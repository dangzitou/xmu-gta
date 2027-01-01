import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const atlasWidth = 1024, plateHeight = 0.83
const rowHeight = 80, swatchHeight = 64
const airport = 'Airport Transfer'
const labelsByCode = new Map([
  ['XMUM', 'XIAMEN UNIVERSITY MALAYSIA'],
  ['A3', 'A3   ·   LIBRARY'],
  ['D6', 'D6   ·   CAFÉ'],
])

// B2–B4 are model IDs for an unverified layout west of the lake.
// Use the single-bay slots without presenting these as building numbers.
const westStudies = new Map([
  ['B2', '西区示意 · 南'],
  ['B3', '西区示意 · 中'],
  ['B4', '西区示意 · 北'],
])

// Keep the packing tied to the physical aspect ratio. The main plaque is
// 15 m wide, while a short building code fits in a single 4 m arcade bay.
export function signLayout(labels: (string | number)[][]) {
  const panels = labels
    .filter(([code]) => !String(code).includes('_'))
    .map(([code, x, z, y]) => {
      // The covered walk ends in front of the north plaque. Use the next
      // lintel 4 m west, leaving the exported door and stairs in place.
      if (code === 'B4') z = +z - 4
      const name = westStudies.get(String(code)) ?? String(code)
      const text = labelsByCode.get(name) ?? name
      const width = code === 'XMUM' ? 15 : text === name ? 3.65 : 5.8
      return { text, width, x: +x, y: +y, z: +z }
    })
  // The lateral bay of MainGate is between z=6 and 14. Keep the central
  // sight line and the whole opening below the fascia free of HUD sprites.
  panels.push({ text: airport, width: 4.1, x: -0.48, y: 5.05, z: 10 })
  let u = 8, v = 0
  const slots = panels.sort((a, b) => b.width - a.width).map((panel) => {
    const h = panel.width === 15 ? 56 : 70
    const w = Math.min(atlasWidth - 16, Math.round(panel.width / plateHeight * h))
    if (u + w + 8 > atlasWidth) {
      u = 8
      v += rowHeight
    }
    const slot = { ...panel, u, v: v + (rowHeight - h) / 2, w, h }
    u += w + 16
    return slot
  })
  return { slots, width: atlasWidth, height: v + rowHeight + swatchHeight }
}

type Signs = ReturnType<typeof signLayout>

export function paintSigns(c: CanvasRenderingContext2D, signs: Signs) {
  const ink = '#10313e', gold = '#ffe8ab'
  c.fillStyle = ink
  c.fillRect(0, 0, signs.width, signs.height)
  c.fillStyle = '#594436'
  c.fillRect(0, signs.height - swatchHeight, signs.width, swatchHeight)
  for (const { text, u, v, w, h } of signs.slots) {
    c.save()
    c.translate(u, v)
    c.strokeStyle = '#c59c5e'
    c.lineWidth = 2
    c.strokeRect(2, 2, w - 4, h - 4)
    const transfer = text === airport
    if (transfer) {
      // Departure pictogram. Key hints belong to the menu, including touch.
      c.fillStyle = gold
      c.fillRect(3, 3, h - 5, h - 6)
      c.save()
      c.translate(h / 2, h / 2)
      c.rotate(Math.PI / 4)
      c.fillStyle = ink
      c.fill(new Path2D('M-3 -5V-16Q0 -27 3 -16V-5L21 6V10L3 4L2 16L9 20V23L0 21L-9 23V20L-2 16L-3 4L-21 10V6Z'))
      c.restore()
    }
    const inset = transfer ? h : 0
    c.fillStyle = gold
    c.font = 'bold ' + (transfer ? 30 : h === 56 ? 43 : 45) + 'px Arial, sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.letterSpacing = h === 56 ? '4px' : transfer ? '0px' : '2px'
    c.fillText(text, (w + inset) / 2, h / 2 + 2, w - inset - 26)
    c.restore()
  }
}

// One map for all faces, including the return side of the suspended
// wayfinder. The 6.5 cm cases overlap the 3.5 cm gap to the arcade lintels.
export function signGeometry(signs: Signs) {
  const parts: T.BufferGeometry[] = []
  const bronze = swatchHeight / (2 * signs.height)
  for (const { text, x, y, z, width, u, v, w, h } of signs.slots) {
    const transfer = text === airport
    const depth = transfer ? 0.14 : 0.065
    const plate = new T.BoxGeometry(width, plateHeight, depth)
    const { uv, normal } = plate.attributes
    for (let i = 0; i < uv.count; i++) {
      const face = normal.getZ(i)
      if (face > 0 || (face < 0 && transfer))
        uv.setXY(i, (u + w * uv.getX(i)) / signs.width, 1 - (v + h * (1 - uv.getY(i))) / signs.height)
      else uv.setXY(i, 0.5, bronze)
    }
    parts.push(plate.rotateY(-Math.PI / 2).translate(x + depth / 2, y, z))
    if (!transfer) continue
    // The underside of the gate slab is at y=5.93 m.
    for (const side of [-1, 1]) {
      const hanger = new T.BoxGeometry(0.065, 0.5, 0.055)
      const uv = hanger.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5, bronze)
      parts.push(hanger.translate(x + depth / 2, 5.7, z + side * 1.56))
    }
  }
  return mergeGeometries(parts)
}
