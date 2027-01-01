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
    const col = Math.floor((x + 32) * width / 704)
    const row = Math.floor((z + 280) * height / 704)
    return data[2 * (row * width + col) + channel]
  }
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
  assert(points.every(Number.isFinite))
  assert(points.length >= 18 * 3)
  const { dormGarden } = await server.ssrLoadModule('/src/scene/sepangArcades.ts')
  for (const { name, x, z } of dormGarden) {
    if (name !== 'Lamp_Lawn') continue
    assert(sample(x, z) > 185 && sample(x, 265) > 55, 'lamp should light the D3 walk')
  }
  for (const x of [457.35, 475.5]) assert(sample(x, 265) > 10, 'dark gap between lawn lamps')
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
