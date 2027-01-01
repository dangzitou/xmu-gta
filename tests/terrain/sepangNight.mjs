import assert from 'node:assert/strict'
import * as T from 'three'

export async function checkSepangNight(server, models) {
  const { nightMap, illuminateSepang } = await server.ssrLoadModule('/src/scene/sepangNight.ts')
  const { map, points } = nightMap(models)
  const { data, width, height } = map.image
  assert.equal(map.format, T.RGFormat)
  assert.equal(data.byteLength, 2 * width * height)
  assert(data.byteLength <= 2 * 1024 * 1024)
  const sample = (x, z, channel = 0) => {
    const col = Math.floor((x + 32) / .6875) - 28
    const row = Math.floor((z + 280) / .6875) + 205
    assert(col >= 0 && col < width && row >= 0 && row < height)
    return data[2 * (row * width + col) + channel]
  }
  // A lit border would smear the last texel onto the unbounded lawn.
  for (let col = 0; col < width; col++)
    for (const row of [0, height - 1]) assert.equal(data[2 * (row * width + col)], 0)
  for (let row = 0; row < height; row++)
    for (const col of [0, width - 1]) assert.equal(data[2 * (row * width + col)], 0)
  assert(sample(118.825, -369) > 190, 'IAEC lobby')
  assert(sample(132.76, -401.56, 1) > 60, 'western roof')
  assert.equal(sample(108, -369), 0, 'falloff in the entrance court')
  for (const z of [-14, -6, 6, 14]) {
    assert(sample(0, z) > 210)
    assert(sample(-6, z) < sample(-3, z))
  }
  assert(sample(178, -22) > 100, 'A3 stair landing')
  assert(sample(176, 12) > 90, 'covered walk')
  assert(sample(135.42, -9.2) > 185, 'lawn lamp')
  assert.equal(sample(155, -22), 0, 'the centre of the forecourt has no lamp')
  assert.equal(sample(330, 0), 0, 'no direct light in the middle of the lake')
  assert(sample(185, -22, 1) > 145, 'roof height in world metres')
  assert.equal(sample(0, 0, 1), 0)
  for (const [x, zs] of [
    [267, [270.3, 289.7, 309.1]], [267.7, [338.6, 356.8, 375]],
    [228.55, [267.7, 287.5, 308.45]], [228.65, [337.7, 355.85, 374]],
  ]) for (const z of zs) assert(sample(x, z) > 155, 'court light ' + [x, z])
  assert.equal(sample(200, 324), 0, 'no floodlight spill on the track apron')
  assert(points.every(Number.isFinite))
  assert(points.length >= 18 * 3)
  map.dispose()

  const paving = new T.MeshStandardMaterial()
  const night = { value: 0 }
  const { sky, lamps } = illuminateSepang([], paving, night)
  assert(sky.z > sky.y && sky.y > sky.x)
  assert.equal(lamps.visible, false)
  assert(lamps.material.depthTest && !lamps.material.depthWrite && !lamps.castShadow)
  const shader = { vertexShader: T.ShaderLib.standard.vertexShader, fragmentShader: T.ShaderLib.standard.fragmentShader, uniforms: {} }
  paving.onBeforeCompile(shader)
  assert.equal(shader.uniforms.sepangNight, night)
  assert.match(shader.fragmentShader, /texture2D\(spill,lightUV\)/)
  shader.uniforms.spill.value.dispose()
  lamps.geometry.dispose()
  lamps.material.dispose()
  paving.dispose()
  console.log('Checked gate, stair, gallery and lawn light positions and unlit lake')
}
