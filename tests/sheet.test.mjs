import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { FileLoader, ImageLoader, NoColorSpace, RepeatWrapping, SRGBColorSpace, Texture, TextureLoader } from 'three'
import { sheet } from '../src/scene/sheet.ts'

function mockImages(t) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap')
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'createImageBitmap', original)
    else delete globalThis.createImageBitmap
  })
  const file = new Blob(['test'])
  const load = t.mock.method(FileLoader.prototype, 'loadAsync', async () => file)
  const image = t.mock.method(ImageLoader.prototype, 'loadAsync', async url => ({ src: url }))
  const bitmap = t.mock.fn(async (bytes, options) => ({ bytes, options }))
  globalThis.createImageBitmap = bitmap
  return { file, load, image, bitmap }
}

test('one file supplies both UV origins and independent surface transforms', async (t) => {
  const { file, load, image, bitmap } = mockImages(t)
  const street = sheet('cut', 2)
  const stone = sheet('cut', 1.5, 3, true, false)
  const pier = sheet('cut', 4, 5, true, false)
  const linear = sheet('cut', 1.5, 3, false, false)
  // A clone made while decoding must keep receiving the shared image.
  const copy = stone.clone()
  copy.repeat.set(2, 3)
  assert.equal(stone.version, 0)
  assert.equal(sheet('cut', 2, 2, true, true), street)
  await setImmediate()
  assert.equal(load.mock.callCount(), 1)
  assert.deepEqual(load.mock.calls[0].arguments, ['/materials/cut.webp'])
  assert.equal(bitmap.mock.callCount(), 2)
  assert.equal(image.mock.callCount(), 0)
  assert.equal(copy.image, stone.image)
  assert.equal(copy.source, stone.source)
  assert.deepEqual(copy.repeat.toArray(), [2, 3])
  for (const map of [street, stone, pier, linear]) {
    assert.equal(map.version, 1)
    assert.equal(map.image.bytes, file)
    assert.deepEqual(map.image.options, {
      imageOrientation: map === street ? 'flipY' : 'from-image',
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none',
    })
    assert.equal(map.wrapS, RepeatWrapping)
    assert.equal(map.wrapT, RepeatWrapping)
    assert.equal(map.anisotropy, 8)
  }
  assert.notEqual(street.source, stone.source)
  assert.equal(stone.source, pier.source)
  assert.equal(stone.source, linear.source)
  assert.equal(stone.colorSpace, SRGBColorSpace)
  assert.equal(linear.colorSpace, NoColorSpace)
  assert.deepEqual(stone.repeat.toArray(), [1 / 1.5, 1 / 3])
  assert.deepEqual(pier.repeat.toArray(), [1 / 4, 1 / 5])
  pier.dispose()
  const late = sheet('cut', 6, 7, true, false)
  await setImmediate()
  assert.equal(late.source, stone.source)
  assert.equal(bitmap.mock.callCount(), 2)
})

test('unsupported or absent bitmap decoding falls back to regular images', async (t) => {
  const { load, image } = mockImages(t)
  globalThis.createImageBitmap = async () => { throw Error('unsupported bitmap options') }
  const normal = sheet('cut-n', 3, 4, false, false)
  const second = sheet('cut-n', 1, 1, false, false)
  await setImmediate()
  assert.equal(normal.source, second.source)
  assert.equal(normal.image.src, '/materials/cut-n.webp')
  assert.equal(normal.anisotropy, 4)
  assert.equal(normal.flipY, false)
  assert.equal(normal.colorSpace, NoColorSpace)
  delete globalThis.createImageBitmap
  const grass = sheet('grass')
  await setImmediate()
  assert.equal(grass.image.src, '/materials/grass.webp')
  assert.equal(grass.flipY, true)
  assert.equal(load.mock.callCount(), 1)
  assert.equal(image.mock.callCount(), 2)
})

test('sky keeps its original loader', (t) => {
  const sky = t.mock.method(TextureLoader.prototype, 'load', () => new Texture())
  sheet('sky-day')
  assert.deepEqual(sky.mock.calls[0].arguments, ['/materials/sky-day.webp'])
})
