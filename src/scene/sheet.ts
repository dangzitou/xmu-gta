import { FileLoader, ImageLoader, Texture, TextureLoader, RepeatWrapping, SRGBColorSpace } from 'three'

const skies = new TextureLoader()
const files = new FileLoader<Blob>().setResponseType('blob')
const blobs = new Map<string, Promise<Blob>>()
const sources = new Map<string, { source: Texture['source'], ready: Promise<ImageBitmap | HTMLImageElement> }>()
const textures = new Map<string, Texture>()

// The street and a glTF mesh can use the same file with opposite UV origins.
// WebGL ignores unpack flip and premultiplication flags for ImageBitmaps.
async function decode(url: string, flip: boolean) {
  if (typeof createImageBitmap === 'function') {
    try {
      let bytes = blobs.get(url)
      if (!bytes) {
        bytes = files.loadAsync(url)
        blobs.set(url, bytes)
      }
      return await createImageBitmap(await bytes, {
        imageOrientation: flip ? 'flipY' : 'from-image',
        premultiplyAlpha: 'none',
        colorSpaceConversion: 'none',
      })
    } catch {
      // Some browsers expose createImageBitmap but reject WebP or its options.
    }
  }
  return new ImageLoader().loadAsync(url)
}

function surfaceMap(url: string, flip: boolean) {
  // Keep the decoded source for context restoration. Three can reuse its
  // GPU storage across different repeats when the sampler settings match.
  const key = url + '#' + flip
  const texture = new Texture()
  let entry = sources.get(key)
  if (!entry) {
    entry = { source: texture.source, ready: decode(url, flip) }
    sources.set(key, entry)
  }
  // A clone made before decoding finishes already points to this source.
  // Fill it in place so the clone also receives the image.
  texture.source = entry.source
  entry.ready.then(image => {
    texture.image = image
    texture.needsUpdate = true
  }, () => console.warn('Failed to load surface map', url))
  return texture
}

export function sheet(name: string, w = 1, d = w, srgb = true, flip = true) {
  const key = [name, w, d, flip, srgb].join('#')
  const cached = textures.get(key)
  if (cached) return cached
  const url = '/materials/' + name + '.webp'
  const t = name.startsWith('sky-') ? skies.load(url) : surfaceMap(url, flip)
  t.name = name
  t.wrapS = t.wrapT = RepeatWrapping
  t.repeat.set(1 / w, 1 / d)
  t.anisotropy = name.endsWith('-n') ? 4 : 8
  t.flipY = flip
  if (srgb) t.colorSpace = SRGBColorSpace
  textures.set(key, t)
  return t
}
