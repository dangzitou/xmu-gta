import assert from 'node:assert/strict'

export async function checkGuide(server, stops) {
  const { destinations, compass, mapView, callouts, campusPlan, labelAt } = await server.ssrLoadModule('/src/scene/sepangMap.ts')
  const { malaysia } = await server.ssrLoadModule('/src/scene/malaysiaTerrain.ts')
  const rose = ['北', '东北', '东', '东南', '南', '西南', '西', '西北']
  for (let i = -32; i <= 32; i++) assert.equal(compass(i * Math.PI / 4), rose[(i + 32) % 8])

  const [gate] = stops
  const fromGate = destinations(gate[1], gate[2])
  assert.equal(fromGate.length, stops.length)
  assert.equal(fromGate.find(p => p.name === '芙蓉桥').metres, 407)
  assert.equal(fromGate.find(p => p.name === '教学连廊').direction, '西北')
  assert.equal(fromGate.find(p => p.name === '学生公寓').direction, '东北')
  assert.equal(callouts.length, stops.length)
  for (const [id, [name, x, z]] of stops.entries()) {
    const list = destinations(x, z)
    assert.deepEqual([list[0].name, list[0].metres], [name, 0])
    assert(list.every((p, i) => !i || p.metres >= list[i - 1].metres))
    assert(list.every(p => stops[p.id][0] === p.name), 'sorting must preserve the original teleport index')
    const a = callouts[id]
    assert.deepEqual([a.id, a.name, a.x, a.y], [id, name, z, -x])
    for (const b of callouts.slice(id + 1)) {
      const d = Math.hypot(a.x + a.dx - b.x - b.dx, a.y + a.dy - b.y - b.dy)
      assert(d >= 72, 'touch targets overlap at ' + name + ' and ' + b.name)
    }
  }
  function crosses(a, u, v, b, l, t) {
    const side = (p, x, y, m, n) => (x - p.x) * (n - p.y) - (y - p.y) * (m - p.x)
    return side(a, u, v, b.x, b.y) * side(a, u, v, l, t) < 0 &&
      side(b, l, t, a.x, a.y) * side(b, l, t, u, v) < 0
  }
  // A walk can pass through any of the labels, not only the stops.
  // Check the old badge, both sides of the caption and a dense pair.
  function checkMarker(x, y) {
    const labels = callouts.map(a => {
      const [dx, dy] = labelAt(a, -y, x)
      return [a.x + dx, a.y + dy]
    })
    for (const [i, [u, v]] of labels.entries()) {
      assert(Math.hypot(u - x, v - y) >= 51, 'player covers ' + callouts[i].name)
      for (let j = i + 1; j < labels.length; j++) {
        const [l, t] = labels[j], a = callouts[i], b = callouts[j]
        assert(Math.hypot(u - l, v - t) >= 72)
        // Even a narrow-screen badge must leave the other endpoint visible.
        assert(Math.min(Math.hypot(u - b.x, v - b.y), Math.hypot(l - a.x, t - a.y)) > 34,
          'badge covers a stop at ' + a.name + ' or ' + b.name)
        assert(!crosses(a, u, v, b, l, t), 'crossed leaders at ' + a.name + ' and ' + b.name)
      }
    }
  }
  for (const a of callouts) {
    const u = a.x + a.dx, v = a.y + a.dy
    for (const along of [0, 24, 18 * a.name.length + 20]) checkMarker(u + Math.sign(a.dx) * along, v)
    assert.deepEqual(labelAt(a, -a.y, a.x), [a.dx, a.dy])
  }
  checkMarker(7, -482) // Walk north from LY: the alternate leader used to cross Furong Bridge.
  checkMarker(-58, 10)
  checkMarker(-185, -425)
  checkMarker(350, -363) // student residences and sports complex
  for (const [x, z] of [[-10, -243], [606, -278]]) assert(z - mapView(x, z)[0] >= 200)
  // The meadow extends much farther west than the presets. Include every
  // reachable corner and still keep the whole set of destinations in view.
  for (const [x, z] of [...malaysia.boundary, [-32, 0], [320, -716], [693, 130]]) {
    const [left, top, width, height] = mapView(x, z)
    const inside = (u, v, r) => u >= left+r && v >= top+r && u <= left+width-r && v <= top+height-r
    assert(inside(z, -x, 46))
    for (const a of callouts) assert(inside(a.x + a.dx, a.y + a.dy, 27))
  }
  const plan = campusPlan()
  const { sportsFootprints, plans } = await server.ssrLoadModule('/src/scene/sepangSite.ts')
  for (const { outline } of plans) {
    if (outline) assert(plan.includes('<polygon points="' + outline.map(([x, z]) => z + ',' + -x).join(' ') + '"'))
  }
  const [x, z] = sportsFootprints.pool
  assert(plan.includes(`translate(${z} ${-x})`))
  for (const [cx, cz, rx, rz] of sportsFootprints.courts)
    assert(plan.includes(`x="${cz - rz}" y="${-cx - rx}" width="${2 * rz}" height="${2 * rx}"`))
  assert(!/undefined|NaN|Infinity/.test(plan))
  for (const [x, z] of malaysia.waters[0].points) assert(plan.includes(z + ',' + -x))
}
