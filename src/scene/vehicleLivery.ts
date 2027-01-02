import * as T from 'three'

/** Shared bodywork colours carried by the East Gate rank; mirrors art/source/props_bike_park.py. */
export type Livery = 'blue' | 'black' | 'white'

export const LIVERY_HEX: Record<Livery, number> = {
  blue: 0x0091da, // HelloBike brand blue
  black: 0x34363b,
  white: 0xf2f1ec,
}

// The CC0 bodywork maps are light where the frame is and dark where the tyre is, so tinting the
// bodywork material only recolours the frame and keeps the rubber, spokes and lamps intact.
// Lamp, plate and logo maps are deliberately left out of this list.
const BODY_MATERIALS = ['Material_0', 'mat_yadea_body']

/** Clones every material a visual owns so per-instance tinting or lamp state cannot leak to the template. */
export function cloneMaterials(root: T.Object3D) {
  root.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone()
  })
}

/** Multiply-tints the bodywork; the base-colour map stays untouched so tyre tread and decals survive. */
export function tintBodywork(root: T.Object3D, livery: Livery) {
  const hex = LIVERY_HEX[livery]
  root.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    const mats = Array.isArray(o.material) ? o.material : [o.material]
    for (const m of mats) {
      if (!(m instanceof T.MeshStandardMaterial) || !m.map) continue
      if (!BODY_MATERIALS.some((name) => m.name.startsWith(name))) continue
      m.color.setHex(hex)
      m.needsUpdate = true
    }
  })
}

/** Repaints one instance: materials are cloned first so the cached GLB template stays pristine. */
export function applyLivery(root: T.Object3D, livery: Livery) {
  cloneMaterials(root)
  tintBodywork(root, livery)
}