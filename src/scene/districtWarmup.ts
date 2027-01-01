import { Mesh, type Group, type MeshStandardMaterial, type Texture, type WebGLRenderer } from 'three'

// In Three r188 compileAsync waits for linking, but the first draw also
// checks shader diagnostics and discovers uniforms. Do those reads together
// before drawing. One material can use multiple programs (e.g. instancing).
export function finishDistrictWarmup(renderer: WebGLRenderer, scene: Group) {
  const programs = renderer.info?.programs
  if (!programs) return
  if (renderer.extensions.has('KHR_parallel_shader_compile')) {
    for (const program of programs) {
      // Other districts can still be linking. Three exposes isReady at
      // runtime but not in the r188 typings. Fall back to normal first use.
      if ('isReady' in program && typeof program.isReady === 'function' && program.isReady()) {
        program.getUniforms()
      }
    }
  }

  // Initialize shared maps once per district. The normal draw path will
  // handle images still decoding and future texture updates.
  const seen = new Set<Texture>()
  function upload(texture?: Texture | null) {
    if (!texture?.version || seen.has(texture)) return
    const image = texture.image as { width: number, height: number, complete?: boolean } | null
    if (!image?.width || !image.height || image.complete === false) return
    seen.add(texture)
    renderer.initTexture(texture)
  }
  function warm(material: MeshStandardMaterial) {
    upload(material.map)
    upload(material.normalMap)
    upload(material.emissiveMap)
  }
  scene.traverse(node => {
    if (!(node instanceof Mesh)) return
    if (Array.isArray(node.material)) node.material.forEach(warm)
    else warm(node.material)
  })
}
