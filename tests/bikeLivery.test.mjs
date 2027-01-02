import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { applyLivery, LIVERY_HEX } from '../src/scene/vehicleLivery.ts'

/** Mirrors the CC0 GLBs: one bodywork material holding a white-frame / dark-tyre map, plus bare-metal spokes. */
function template() {
  const root = new T.Group()
  const map = new T.Texture()
  map.name = 'bodywork'
  const body = new T.MeshStandardMaterial({ name: 'Material_0', map })
  const spoke = new T.MeshStandardMaterial({ name: 'SpokeSteel', color: 0x9c9d98 })
  root.add(new T.Mesh(new T.BoxGeometry(), body))
  root.add(new T.Mesh(new T.BoxGeometry(), spoke))
  return { root, body, spoke, map }
}

function colourOf(root, name) {
  const seen = []
  root.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    const mats = Array.isArray(o.material) ? o.material : [o.material]
    for (const m of mats) if (m.name === name) seen.push(m)
  })
  assert.equal(seen.length, 1, `expected exactly one ${name} material`)
  return seen[0]
}

test('livery tints the bodywork of the instance and keeps its base-colour map', () => {
  const tpl = template()
  const parked = tpl.root.clone(true)
  applyLivery(parked, 'blue')

  const body = colourOf(parked, 'Material_0')
  assert.equal(body.color.getHex(), LIVERY_HEX.blue)
  assert.equal(body.map, tpl.map, 'base-colour map must be reused, not replaced')
})

test('livery never leaks into the cached template or the bare-metal parts', () => {
  const tpl = template()
  const parked = tpl.root.clone(true)
  applyLivery(parked, 'black')

  assert.equal(tpl.body.color.getHex(), 0xffffff, 'template bodywork must stay untinted')
  assert.notEqual(colourOf(parked, 'Material_0'), tpl.body, 'instance must own a cloned material')
  assert.equal(colourOf(parked, 'SpokeSteel').color.getHex(), 0x9c9d98, 'spokes keep their metal colour')
})

test('lamps, plates and logos keep their own maps', () => {
  const root = new T.Group()
  const lamp = new T.MeshStandardMaterial({ name: 'mat_hl', map: new T.Texture() })
  const plate = new T.MeshStandardMaterial({ name: 'mat_plate', map: new T.Texture() })
  root.add(new T.Mesh(new T.BoxGeometry(), lamp))
  root.add(new T.Mesh(new T.BoxGeometry(), plate))

  applyLivery(root, 'blue')

  assert.equal(colourOf(root, 'mat_hl').color.getHex(), 0xffffff, 'headlamp must not be repainted')
  assert.equal(colourOf(root, 'mat_plate').color.getHex(), 0xffffff, 'plate must not be repainted')
})

test('a mixed rank keeps blue, black and white instances independent', () => {
  const tpl = template()
  const fleet = ['blue', 'black', 'white'].map((livery) => {
    const root = tpl.root.clone(true)
    applyLivery(root, livery)
    return root
  })

  for (const [i, livery] of ['blue', 'black', 'white'].entries()) {
    assert.equal(colourOf(fleet[i], 'Material_0').color.getHex(), LIVERY_HEX[livery])
  }
  assert.equal(tpl.body.color.getHex(), 0xffffff)
  assert.equal(new Set(fleet.map((r) => colourOf(r, 'Material_0'))).size, 3, 'materials must not be shared')
})
