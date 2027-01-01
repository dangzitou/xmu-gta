import * as T from 'three'
import { malaysiaLand as land } from './malaysiaTerrain'
import survey from './survey-malaysia.json'
import { clipGround } from './sepangBatches'

// The fence reaches z = -696.5, past the original lawn's edge at -550.
// Continue the same two-metre grid out to the western limit of the DEM.
export function westGround(lawn: T.Group) {
  const { geometry, material } = lawn.children[0] as T.Mesh
  const { position, normal } = geometry.attributes
  const stride = Math.sqrt(position.count) // groundTiles shares a square grid
  const step = position.getX(1) - position.getX(0)
  const rows = (position.getZ(0) - survey.oz) / step
  // At the gate the western slope meets the edge of the view diagonally.
  // Narrower strips there keep the off-screen fringe small.
  const span = 25, count = (span + 1) * (rows + 1)
  const index = new T.PlaneGeometry(1, 1, span, rows).index!
  // All roads, walkways and the lakeshore are well east of this grass.
  // Share their saturated shader inputs and one 16-bit index across strips.
  const edges = new T.BufferAttribute(new Uint8Array(2 * count).fill(5), 2)
  const bank = new T.BufferAttribute(new Int8Array(count).fill(120), 1, true)
  const root = new T.Group()

  // Include one cell on each side and one row of the existing lawn when
  // computing normals. Only the interior cells are submitted to the GPU.
  const grid = new T.PlaneGeometry(1, 1, span + 2, rows + 1)
  const points = grid.attributes.position as T.BufferAttribute
  const slopes = grid.attributes.normal as T.BufferAttribute
  for (let start = 0; start < stride - 1; start += span) {
    for (let j = 0; j <= rows + 1; j++) {
      const z = survey.oz + j * step
      for (let i = -1; i <= span + 1; i++) {
        const col = Math.max(0, Math.min(stride - 1, start + i))
        const x = position.getX(col)
        const y = j < rows ? land.height(x, z) : position.getY((j - rows) * stride + col)
        points.setXYZ(j * (span + 3) + i + 1, x, y, z)
      }
    }
    grid.computeVertexNormals()
    const p = new T.BufferAttribute(new Float32Array(count * 3), 3)
    const n = new T.BufferAttribute(new Float32Array(count * 3), 3)
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= span; i++) {
        const src = j * (span + 3) + i + 1, dst = j * (span + 1) + i
        p.copyAt(dst, points, src)
        n.copyAt(dst, slopes, src)
        if (j === rows) normal.setXYZ(start + i, n.getX(dst), n.getY(dst), n.getZ(dst))
      }

    const tile = new T.BufferGeometry()
    tile.setIndex(index)
    tile.setAttribute('position', p)
    tile.setAttribute('normal', n)
    tile.setAttribute('edges', edges)
    tile.setAttribute('bank', bank)
    tile.computeBoundingBox()
    const box = tile.boundingBox!
    tile.boundingSphere = box.getBoundingSphere(new T.Sphere())
    const mesh = new T.Mesh(tile, material)
    mesh.receiveShadow = true
    clipGround(mesh, rows)
    root.add(mesh)
  }
  normal.needsUpdate = true
  return root
}
