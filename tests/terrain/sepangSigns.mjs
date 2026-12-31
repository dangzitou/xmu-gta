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
  assert(width <= 1024 && height <= 1024, 'LY3 fits the existing sign atlas')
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
    if (text.startsWith('LY3 ')) {
      // Both ends of the rotated sign must meet the actual beam, too.
      const { yaw } = plans[1].ly3
      for (const t of [-2.78, 2.78]) {
        const s = Math.sin(yaw), c = Math.cos(yaw)
        ray.set(new T.Vector3(x + t*s - .2*c, y, z + t*c + .2*s), new T.Vector3(c, 0, -s))
        const face = ray.intersectObject(mesh)[0]?.distance
        const beam = ray.intersectObject(models[1], true)[0]?.distance
        assert(Math.abs(face - .2) < .001 && beam > face && beam - face < .065)
      }
    }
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
