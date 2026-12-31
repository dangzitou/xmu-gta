import * as T from 'three'
import { shadowLayer, viewLayer } from './sepangVisibility'
import { ly3 } from './MY_LifeDorms.json'
import { beds, forecourt, lakeside } from './sepangGardens'
import { courtHalfDepth, courts, floor, gardenSeatShift, palms } from './sepangSite'
import { malaysiaLand as land } from './malaysiaTerrain'
import { pathDistance } from './sepangPaths'
import { shoreGarden, lowBeds } from './sepangWaterfront'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Keep the original two-metre mesh. Compute normals before cutting tiles so
// adjacent draws share the very same vertices, normals and material seams.
export function groundTiles(material: T.Material) {
  const cells = 600,
    stride = cells + 1,
    span = 60
  const grid = new T.PlaneGeometry(1200, 1200, cells, cells)
  grid.rotateX(-Math.PI / 2)
  grid.translate(300, 0, 50)
  const position = grid.attributes.position
  const edges = new Float32Array(position.count * 2)
  const bank = new Int8Array(position.count)
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      z = position.getZ(i)
    position.setY(i, land.height(x, z))
    edges[2 * i] = Math.min(5, land.roadDistance(x, z))
    edges[2 * i + 1] = pathDistance(x, z)
    const d = land.waters[0].distance(x, z, 6)
    bank[i] = Math.round(Math.max(-6, Math.min(6, d)) * 20)
  }
  grid.computeVertexNormals()
  const edge = new T.BufferAttribute(edges, 2)
  const shore = new T.BufferAttribute(bank, 1, true)
  const root = new T.Group()
  const point = new T.Vector3()
  for (let y = 0; y < cells; y += span)
    for (let x = 0; x < cells; x += span) {
      const tile = new T.BufferGeometry()
      const box = new T.Box3()
      const indices = new Uint32Array(6 * span * span)
      for (let j = 0; j <= span; j++) {
        const offset = ((y + j) * cells + x) * 6
        if (j < span) indices.set(grid.index!.array.subarray(offset, offset + span * 6), j * span * 6)
        for (let i = 0; i <= span; i++)
          box.expandByPoint(point.fromBufferAttribute(position, (y + j) * stride + x + i))
      }
      tile.setIndex(new T.BufferAttribute(indices, 1))
      tile.setAttribute('position', position)
      tile.setAttribute('normal', grid.attributes.normal)
      tile.setAttribute('edges', edge)
      tile.setAttribute('bank', shore)
      tile.boundingBox = box
      tile.boundingSphere = box.getBoundingSphere(new T.Sphere())
      const mesh = new T.Mesh(tile, material)
      mesh.receiveShadow = true
      root.add(mesh)
    }
  return root
}

// At 86 m the fine branches of the shared camphor are narrower than a
// pixel. Preserve the trunk and nine scaffold limbs from xmu_kit.py, while
// keeping the full crown and the same placement and shadow participation.
function camphorStructure(source: T.Mesh) {
  const limbs: T.BufferGeometry[] = []
  const y = new T.Vector3(0, 1, 0)
  function branch(start: T.Vector3, end: T.Vector3, base: number, tip: number) {
    const direction = end.clone().sub(start)
    const g = new T.CylinderGeometry(tip, base, direction.length(), 6)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(y, direction.normalize()))
    g.translate(...start.clone().lerp(end, .5).toArray())
    limbs.push(g)
  }
  branch(new T.Vector3(), new T.Vector3(0, 2.45, 0), .22, .138)
  for (let i = 0; i < 9; i++) {
    const t = i/8, a = i*2.4, reach = 1.25-.43*t
    const knee = new T.Vector3(.61*Math.cos(a), 2.9+.86*t, -.61*Math.sin(a))
    const end = new T.Vector3(reach*Math.cos(a+.18), 3.37+t*2.41, -reach*Math.sin(a+.18))
    branch(new T.Vector3(0, 2.1+.22*t, 0), knee, .117, .091)
    branch(knee, end, .093, .058)
  }
  const g = mergeGeometries(limbs)!
  // The far mesh shares instance matrices with the quantized source.
  g.applyMatrix4(source.matrixWorld.clone().invert())
  return g
}

// Each folded spray in xmu_kit.py is a disconnected 3 by 3 grid.
// At a distance retain its centre fold, corners, tint and UVs. Meshopt can
// reorder the vertices, so identify the cards by connectivity, not offset.
function distantCrown(source: T.BufferGeometry) {
  const index = source.getIndex(), uv = source.getAttribute('uv')
  if (!index || !uv) return source
  const parent = Uint32Array.from({ length: uv.count }, (_, i) => i)
  function root(i: number) {
    while (parent[i] !== i) i = parent[i]
    return i
  }
  for (let i = 0; i < index.count; i += 3) {
    const a = root(index.getX(i))
    parent[root(index.getX(i + 1))] = a
    parent[root(index.getX(i + 2))] = a
  }
  const cards = new Map<number, number[]>()
  for (let i = 0; i < uv.count; i++) {
    const id = root(i)
    const card = cards.get(id) ?? new Array<number>(9).fill(-1)
    card[Math.round(uv.getY(i) * 2) * 3 + Math.round(uv.getX(i) * 2)] = i
    cards.set(id, card)
  }
  const triangles: number[] = []
  for (const c of cards.values()) {
    if (c.length !== 9 || c.includes(-1)) return source
    for (const [a, b] of [[0, 6], [6, 8], [8, 2], [2, 0]]) triangles.push(c[4], c[a], c[b])
  }
  const g = new T.BufferGeometry()
  for (const [name, attribute] of Object.entries(source.attributes)) g.setAttribute(name, attribute)
  g.setIndex(triangles)
  return g
}

// At 66 m the small bronze guards around the glass are subpixel.
// Keep the original glass diffuser, brass cap and lantern silhouette.
function distantLantern(mesh: T.Mesh) {
  const rings = [[.114, 0], [.114, .04], [.09, .052], [.073, .43], [.108, .49],
    [.108, .504], [.013, .504], [.013, .72], [.131, .72], [.131, .75], [.033, .823]]
  const g = new T.LatheGeometry(rings.map(([r, y]) => new T.Vector2(r, y)), 6)
  return g.applyMatrix4(mesh.matrixWorld.clone().invert())
}

// Match xmu_kit.py's bent trunk at the foot, six intermediate rings and
// crown. The original twenty curved, alpha-tested fronds stay in both LODs.
function distantStem() {
  const profile = [0, 0.04, 0.18, 0.34, 0.5, 0.66, 0.82, 1].map(
    (t) =>
      new T.Vector2(t === 0 ? 0.26 : t === 1 ? 0.113 : t === 0.04 ? 0.211 : 0.193 - 0.073 * t, 8.3 * t),
  )
  const g = new T.LatheGeometry(profile, 8)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / 8.3
    p.setX(i, p.getX(i) + 0.54 * Math.sin(Math.PI * t * 0.89))
    p.setZ(i, p.getZ(i) + 0.18 * t)
  }
  g.computeVertexNormals()
  return g
}

// Use the shrub atlas for basal sprays. Three overlapping rings give the
// low border volume up close. Both layers use six cards at a distance.
function leafCards(groundcover = false) {
  const p: number[] = [], uv: number[] = [], indices: number[] = [], color: number[] = []
  function ring(count: number, radius: number, height: number, width: number) {
    for (let i = 0; i < count; i++) {
      const a = i * 2 * Math.PI / count + (groundcover ? radius * 7 : 0)
      const u = Math.sin(a), v = Math.cos(a)
      const j = p.length / 3
      for (const y of [0, 1]) for (const side of [-1, 1]) {
        const r = y ? radius : 0.04
        const h = y * (height + (i % 2) * 0.11) + (groundcover ? -0.01 : 0.015)
        p.push(u * r + v * side * width, h, v * r - u * side * width)
        uv.push((side + 1) / 2, 1 - y)
        // The shared GLB material multiplies vertex and instance colours.
        // Match the kit's variation from shaded stems to sunlit leaf tips.
        const tone = (y ? 178 : 77) + (i % 3) * 23
        color.push(tone, tone, tone)
      }
      indices.push(j, j + 1, j + 2, j + 2, j + 1, j + 3)
    }
  }
  if (groundcover) {
    ring(8, 0.39, 0.38, 0.21)
    ring(5, 0.28, 0.56, 0.23)
    ring(3, 0.14, 0.73, 0.19)
  } else ring(6, 0.32, 0.66, 0.32)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Uint8BufferAttribute(color, 3, true))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

type Batch = { mesh: T.Mesh; matrices: T.Matrix4[]; bases: T.Matrix4[]; colors: T.Color[] }

// Each court keeps its slab, lines, backboards and posts together. Only
// the paint (originally 4–11 cm above the ground) changes elevation.
function sportsGeometry(mesh: T.Mesh, frame: T.Matrix4, court: boolean, paint: boolean) {
  const geometry = mesh.geometry.clone()
  const positions = geometry.getAttribute('position')
  const inverse = frame.clone().invert()
  const point = new T.Vector3()
  for (let i = 0; i < positions.count; i++) {
    point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld)
    if (court) {
      const placement = courts.find(({ source }) => Math.abs(point.z - source) < 12)!
      // The only vertices beyond the white lines are the slab corners.
      point.z = placement.z + T.MathUtils.clamp(point.z - placement.source, -courtHalfDepth, courtHalfDepth)
    }
    if (paint && Math.abs(point.y - (court ? -0.79 : -0.99)) < (court ? 0.02 : 0.03)) {
      const top = point.y > (court ? -0.79 : -0.99)
      point.y = floor(point.x, point.z) + (top ? 0.004 : -0.004)
    }
    point.applyMatrix4(inverse)
    positions.setXYZ(i, point.x, point.y, point.z)
  }
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

// A shared roof or storey can span two teaching blocks. A sphere around
// both also covers the gap between them. The campus root is static and all
// instance matrices are in world space. Test each pass without changing the
// instance order, so a building outside the camera can still cast a shadow.
function boundHallBatch(mesh: T.InstancedMesh) {
  const geometry = mesh.geometry
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  const matrix = new T.Matrix4()
  const boxes: T.Box3[] = []
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix)
    boxes.push(geometry.boundingBox!.clone().applyMatrix4(matrix).expandByScalar(0.01))
  }
  mesh.intersectsFrustum = (frustum) => {
    if (!frustum.intersectsObject(mesh)) return false
    for (const box of boxes) if (frustum.intersectsBox(box)) return true
    return false
  }
}

// All opaque parts of LY3 use one transform. Keep the material groups
// for the camera but submit the same index buffer once to the shadow map.
// Leave the original draws intact if a later asset needs separate casters.
function diningShell(root: T.Group, parts: T.InstancedMesh[]) {
  if (parts.length < 2) return
  const materials: T.MeshStandardMaterial[] = []
  const frame = new T.Matrix4(), current = new T.Matrix4()
  parts[0].getMatrixAt(0, frame)
  for (const part of parts) {
    const m = part.material
    part.getMatrixAt(0, current)
    if (part.count !== 1 || !current.equals(frame) || part.instanceColor || !part.geometry.index ||
        !(m instanceof T.MeshStandardMaterial) || !m.visible || m.transparent || m.alphaTest ||
        m.alphaHash || m.displacementMap || m.clippingPlanes || m.side !== T.FrontSide || m.shadowSide !== null) return
    materials.push(m)
  }
  const geometry = mergeGeometries(parts.map((part) => part.geometry), true)
  if (!geometry) return
  root.remove(...parts)
  const view = new T.InstancedMesh(geometry, materials, 1)
  const caster = new T.InstancedMesh(geometry, materials[0], 1)
  view.layers.set(viewLayer)
  caster.layers.set(shadowLayer)
  for (const mesh of [view, caster]) {
    mesh.setMatrixAt(0, frame)
    mesh.receiveShadow = mesh.castShadow = true
    mesh.computeBoundingSphere()
    root.add(mesh)
  }
}

export function sepangBatches(models: T.Object3D[], dress: (m: T.MeshStandardMaterial) => void) {
  const batches = new Map<string, Batch>()
  let diningGlass: T.MeshStandardMaterial | undefined
  const identity = new T.Matrix4()
  let limbs: T.BufferGeometry | undefined
  let leaves: T.BufferGeometry | undefined
  let lantern: T.BufferGeometry | undefined
  const seat = new T.Matrix4().makeTranslation(gardenSeatShift.x, gardenSeatShift.y, gardenSeatShift.z)
  // Recenter the packed court node to keep the revised positions inside
  // the normalized 16-bit range of the original Meshopt attributes.
  const courtFrame = new T.Matrix4().makeTranslation(0, 0, courts[1].z - courts[1].source)
  function queue(o: T.Object3D, frame: T.Matrix4, key: string, tint?: [number, number, number]) {
    if (!(o instanceof T.Mesh)) return
    // The eight shopfronts share one finish. Keep the skylights and all
    // other blocks on the original glass, even when they share the GLB.
    if (o.material.name === 'CampusGlass' && o.name.startsWith('LY3_DiningPanes')) {
      if (!diningGlass) {
        diningGlass = (o.material as T.MeshStandardMaterial).clone()
        diningGlass.userData.diningBay = ly3.bay
      }
      o.material = diningGlass
    }
    const m = o.material as T.MeshStandardMaterial
    const id = key + ':' + o.geometry.uuid + ':' + m.uuid
    const set: Batch = batches.get(id) ?? { mesh: o, matrices: [], bases: [], colors: [] }
    // Meshopt's dequantization scale belongs to the GLB node. The distant
    // trunks and leaf cards use unscaled world-space metres.
    set.matrices.push(frame.clone().multiply(o.matrixWorld))
    if (m.name === 'KitPalm' || m.name === 'kit-foliage-shrub') set.bases.push(frame)
    if (tint) {
      const color = m.name === 'KitBark' ? new T.Color(0.34, 0.27, 0.22) : new T.Color(...tint)
      set.colors[set.matrices.length - 1] = color
    }
    batches.set(id, set)
  }
  for (const [i, scene] of models.entries()) {
    scene.updateMatrixWorld(true)
    // The final scene is the shared kit. Each preceding GLB is already in campus coordinates.
    if (i < models.length - 1) {
      // The A-wing and LY prototype instances straddle both shores. Batching
      // across the water used to pull the entire row into the shadow pass.
      scene.traverse((o) => {
        const frame = o.parent?.name === 'LakeGardens_Benches' ? seat
          : o.parent?.name === 'Courts_Courts' ? courtFrame : identity
        // Keep the dense louvres and curved tiles together per building.
        // The primitive name can refer to A1 even on A5, so use the GLB node.
        const block = i === 0 && o.parent?.name.match(/^(A[1245])_(?:[EW]_)?(Pale|Petals)/)
        const local = block && o instanceof T.Mesh &&
          o.material.name === (block[2] === 'Pale' ? 'CampusRed' : 'CampusTiles')
        queue(o, frame, local ? block[1] : i + (o.matrixWorld.elements[14] < 0 ? ':west' : ':east'))
      })
    } else {
      const crown = scene.getObjectByName('Kit_Shrub_Crown') as T.Mesh
      const border = new T.Mesh(leafCards(true), crown.material)
      for (const [area, items] of Object.entries({ forecourt, lakeside, beds }))
        for (const { name, x, z, angle, scale = 1, heightScale = 1, tint } of items) {
          const item = name === 'Groundcover' ? border : scene.getObjectByName('Kit_' + name)!
          const frame = new T.Matrix4().makeRotationY(angle)
          frame.scale(new T.Vector3(scale, scale * heightScale, scale)).setPosition(x, floor(x, z), z)
          item.traverse((o) => queue(o, frame, area, tint))
        }
      const palm = scene.children.find((o) => o.name === 'Kit_Tree_Palm')!
      for (const { name, x, z, scale } of shoreGarden) {
        const tree = name === 'Tree_Camphor'
        const frame = new T.Matrix4().makeRotationY(x + z)
        frame.scale(new T.Vector3(scale, scale, scale)).setPosition(x, floor(x, z) - (tree ? .045 : 0), z)
        // Split trunk and crown batches on the same two shoreline axes
        // as the lamps. Don't group trees on the opposite banks.
        const key = tree ? 'shore:' + Math.floor((x - 385) / 56) + ':' + Math.floor((z - 68) / 56)
          : 'shore-lamp:' + (x > 385 ? 1 : 0) + ':' + (z > 68 ? 1 : 0)
        scene.getObjectByName('Kit_' + name)!.traverse((o) => queue(o, frame, key))
      }
      for (const [x, z] of palms) {
        const placement = new T.Matrix4()
          .makeRotationY(x * 0.63 + z * 0.41)
          .setPosition(x, floor(x, z) - 0.045, z)
        const key = 'trees:' + Math.floor(x / 64) + ':' + Math.floor(z / 64)
        palm.traverse((o) => queue(o, placement, key))
      }
    }
  }
  const root = new T.Group()
  const stem = distantStem(), shrub = leafCards()
  const dining: T.InstancedMesh[] = []
  const treated = new Set<T.MeshStandardMaterial>()
  const ranges: { close: T.InstancedMesh; far?: T.InstancedMesh; limit: number }[] = []
  function add(g: T.BufferGeometry, m: T.MeshStandardMaterial, frames: T.Matrix4[], colors: T.Color[]) {
    const instance = new T.InstancedMesh(g, m, frames.length)
    frames.forEach((matrix, i) => instance.setMatrixAt(i, matrix))
    colors.forEach((color, i) => instance.setColorAt(i, color))
    instance.receiveShadow = instance.castShadow = true
    instance.computeBoundingSphere()
    root.add(instance)
    return instance
  }
  for (const { mesh, matrices, bases, colors } of batches.values()) {
    const m = mesh.material as T.MeshStandardMaterial
    if (!treated.has(m)) {
      dress(m)
      treated.add(m)
    }
    const court = mesh.parent?.name === 'Courts_Courts'
    const paint = m.name === 'CampusPale' && (court || mesh.name.startsWith('Athletics_Track_'))
    const geometry = court || paint ? sportsGeometry(mesh, matrices[0], court, paint) : mesh.geometry
    const close = add(geometry, m, matrices, colors)
    if (bases.length) {
      const palm = m.name === 'KitPalm'
      const far = add(palm ? stem : shrub, m, bases, colors)
      far.visible = false
      ranges.push({ close, far, limit: palm ? 82 : 58 })
    } else if (mesh.name === 'Kit_Shrub_Wood') {
      ranges.push({ close, limit: 58 })
    } else if (mesh.name === 'Kit_Tree_Camphor_Wood' || mesh.name === 'Kit_Tree_Camphor_Crown' ||
               (mesh.parent?.name === 'Kit_Lamp_Lawn_Lantern' && m.name === 'KitBronze')) {
      const lamp = m.name === 'KitBronze', wood = mesh.name.endsWith('_Wood')
      const coarse = lamp ? (lantern ??= distantLantern(mesh))
        : wood ? (limbs ??= camphorStructure(mesh)) : (leaves ??= distantCrown(mesh.geometry))
      const far = new T.InstancedMesh(coarse, m, close.count)
      far.instanceMatrix = close.instanceMatrix
      far.computeBoundingSphere()
      // The short timber proxy has a smaller natural bound. Use the
      // union for both draws and for the single hysteresis decision.
      far.boundingSphere = close.boundingSphere!.union(far.boundingSphere!)
      far.castShadow = far.receiveShadow = true
      far.visible = false
      close.name = far.name = lamp ? 'Furong lantern' : wood ? 'Furong camphor' : 'Furong crown'
      root.add(far)
      ranges.push({ close, far, limit: lamp ? 66 : wood ? 86 : 115 })
    } else if (
      (m.name === 'CampusAlu' || m.name === 'SepangTeak') &&
      /_(Arcade|Pale|Crown|Brick)\d+_\d+_\d+_[01]_0_\d+$/.test(mesh.name)
    ) {
      // Storey window bars and end slats are 4–10 cm thick. Exclude shops,
      // gallery roofs, stair rails, island decking and structural metalwork.
      ranges.push({ close, limit: 210 })
    }
    if (mesh.parent?.name === 'LY3_DiningHall') dining.push(close)
    if (/^A[1-5][EW]?_/.test(mesh.name)) boundHallBatch(close)
  }
  diningShell(root, dining)
  // The low beds share the kit shrub's atlas, tint and folded leaves.
  // Keep the original UVs and the same world-space bases in the distance.
  const bush = models[models.length - 1].getObjectByName('Kit_Shrub_Crown') as T.Mesh
  const sprays = distantCrown(bush.geometry)
  const groups = new Map<number, T.Matrix4[]>()
  for (const { x, z, scale } of lowBeds) {
    // The ground cover has only 12 faces per distant plant, so it can
    // share wider cells without drawing another bank's full tree crowns.
    const key = Math.round(x / 112) * 32 + Math.round(z / 112)
    const group = groups.get(key) ?? []
    const m = new T.Matrix4().makeRotationY(x + z)
    m.scale(new T.Vector3(scale * 1.24, scale, scale)).setPosition(x, floor(x, z) - .29 * scale, z)
    group.push(m)
    groups.set(key, group)
  }
  const proxy = shrub.clone().translate(0, .29, 0)
  for (const frames of groups.values()) {
    const close = new T.InstancedMesh(sprays, bush.material, frames.length)
    const far = new T.InstancedMesh(proxy, bush.material, frames.length)
    frames.forEach((base, i) => {
      far.setMatrixAt(i, base)
      close.setMatrixAt(i, base.clone().multiply(bush.matrixWorld))
    })
    for (const instance of [close, far]) {
      instance.name = 'Furong beds'
      instance.castShadow = instance.receiveShadow = true
      instance.computeBoundingSphere()
      root.add(instance)
    }
    far.boundingSphere = close.boundingSphere!.union(far.boundingSphere!)
    far.visible = false
    ranges.push({ close, far, limit: 48 })
  }
  function update(camera: T.Vector3) {
    for (const { close, far, limit } of ranges) {
      const distance = close.boundingSphere!.distanceToPoint(camera)
      close.visible = distance < limit + (close.visible ? 12 : 0)
      if (far) far.visible = !close.visible
    }
  }
  return { root, update }
}
