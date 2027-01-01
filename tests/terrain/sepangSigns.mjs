import assert from 'node:assert/strict'
import * as T from 'three'

export async function checkSigns(server, plans, models) {
  const { signLayout, signGeometry } = await server.ssrLoadModule('/src/scene/sepangSigns.ts')
  const labels = plans.flatMap((p) => p.labels)
  const atlas = signLayout(labels)
  const { slots, width, height } = atlas
  assert.equal(slots.length, labels.filter(([code]) => !code.includes('_')).length + 1)
  assert.equal(new Set(slots.map((s) => s.text)).size, slots.length)
  assert(width * height < labels.length * 768 * 96)
  const mesh = new T.Mesh(signGeometry(atlas))
  const ray = new T.Raycaster()
  for (const [i, { x, y, z, u, v, w, h, text }] of slots.entries()) {
    // The last 64 pixels are the case and mounting hardware swatch.
    assert(u > 0 && v > 0 && u + w < width && v + h < height - 64)
    for (const b of slots.slice(i + 1))
      assert(u + w < b.u || b.u + b.w < u || v + h < b.v || b.v + b.h < v)
    ray.set(new T.Vector3(x - 0.2, y + 0.33, z), new T.Vector3(1, 0, 0))
    const hit = ray.intersectObject(mesh)[0]
    assert(hit && Math.abs(hit.point.x - x) < 0.001, text)
    const px = hit.uv.x * width, py = (1 - hit.uv.y) * height
    assert(px > u && px < u + w && py > v && py < v + h)
    if (text === 'Airport Transfer') continue
    // The plate must reach the packed lintel, not float in front of it.
    const wall = ray.intersectObjects(models, true)[0]
    assert(wall && wall.point.x > x && wall.point.x < x + 0.065, text + ' mounting depth')
  }

  // Order by northing so a swap of the south and north labels fails.
  const west = slots.filter((s) => s.text.startsWith('西区示意')).sort((a, b) => a.x - b.x)
  assert.deepEqual(west.map((s) => s.text), ['西区示意 · 南', '西区示意 · 中', '西区示意 · 北'])
  assert(west.every((s) => s.width === 3.65 && s.z < 0))
  assert(slots.some((s) => s.text === 'B1' && s.z > 0))

  // Follow camera with the player at (333, -156). Check three rows
  // across the north plaque and confirm the top edge meets the beam.
  const north = west[2]
  const eye = new T.Vector3(328.26, 3.74, -156)
  for (const dy of [-0.33, 0, 0.33])
    for (const dz of [-1.8, -0.9, 0, 0.9, 1.8]) {
      const target = new T.Vector3(north.x, north.y + dy, north.z + dz)
      ray.set(eye, target.sub(eye).normalize())
      const hit = ray.intersectObject(models[2], true)[0]
      assert(!hit || hit.point.x > north.x, 'north plaque sight line')
      if (dy > 0) assert(hit && hit.point.x < north.x + 0.065, 'north plaque mounting')
    }

  const board = slots.find((s) => s.text === 'Airport Transfer')
  assert(board.z - board.width / 2 > 6.5 && board.z + board.width / 2 < 13.5)
  assert(board.y - 0.415 > 4.6)
  for (const side of [-1, 1]) {
    const { x, y, z, u, w } = board
    ray.set(new T.Vector3(x + side, y, z - side), new T.Vector3(-side, 0, 0))
    const hit = ray.intersectObject(mesh)[0]
    assert(hit && hit.uv.x * width > u + w / 2, 'the return sign must read left to right')
    ray.set(new T.Vector3(x + 0.07, 5.6, z + side * 1.56), new T.Vector3(0, 1, 0))
    const slab = ray.intersectObject(models[0], true)[0]
    assert(slab && Math.abs(slab.point.y - 5.93) < 0.01)
    ray.set(new T.Vector3(x + 0.07, 6.1, z + side * 1.56), new T.Vector3(0, -1, 0))
    assert(ray.intersectObject(mesh)[0].point.y >= slab.point.y)
  }
  console.log('Sepang signs', slots.length, width, height, mesh.geometry.index.count / 3)
}
