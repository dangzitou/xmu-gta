import * as T from 'three'
import { loader, prepare } from './engine'
import { applyLivery, cloneMaterials, tintBodywork, type Livery } from './vehicleLivery'

export type RealBikeVariant = 'mountain' | 'commuter'
export type RealScooterVariant = 'yadea' | 'modern' | 'black_moped'

export { applyLivery, LIVERY_HEX, type Livery } from './vehicleLivery'

export type VehicleAnchors = {
  gripX: number
  gripY: number
  gripZ: number
  seatY: number
  seatZ: number
  footX: number
  footY: number
  footZ: number
}

type BikeEntry = {
  root: T.Group
  variant: RealBikeVariant
  anchors: VehicleAnchors
}

type ScooterEntry = {
  root: T.Group
  variant: RealScooterVariant
  steerPivot?: T.Object3D
  wheelF?: T.Object3D
  wheelR?: T.Object3D
  radius: number
  anchors: VehicleAnchors
  lights: { mat: T.MeshStandardMaterial; role: 'hl' | 'drl' | 'tl' | 'turnL' | 'turnR' }[]
}

const bikeUrls: Record<RealBikeVariant, string> = {
  mountain: '/veh/mountain_bike.glb',
  commuter: '/veh/commuter_bike.glb',
}

// Measured directly from the scaled exported GLBs (front +Z, up +Y, ground Y=0).
export const BIKE_ANCHORS: Record<RealBikeVariant, VehicleAnchors> = {
  mountain: {
    gripX: 0.30,
    gripY: 1.055,
    gripZ: 0.335,
    seatY: 0.99,
    seatZ: -0.28,
    footX: 0.16,
    footY: 0.29,
    footZ: -0.05,
  },
  commuter: {
    gripX: 0.265,
    gripY: 1.032,
    gripZ: 0.205,
    seatY: 0.945,
    seatZ: -0.245,
    footX: 0.16,
    footY: 0.29,
    footZ: -0.05,
  },
}

const scooterUrls: Record<RealScooterVariant, { url: string; radius: number; scale: number; anchors: VehicleAnchors }> = {
  yadea: {
    url: '/veh/yadea.glb',
    radius: 0.21,
    scale: 1.0,
    anchors: { gripX: 0.325, gripY: 0.968, gripZ: 0.205, seatY: 0.779, seatZ: -0.236, footX: 0.115, footY: 0.22, footZ: 0.19 },
  },
  modern: {
    url: '/veh/scooter_modern.glb',
    radius: 0.21,
    scale: 0.96,
    anchors: { gripX: 0.285, gripY: 0.958, gripZ: 0.250, seatY: 0.761, seatZ: -0.246, footX: 0.115, footY: 0.24, footZ: 0.20 },
  },
  black_moped: {
    url: '/veh/black_moped.glb',
    radius: 0.262,
    scale: 1.0,
    anchors: { gripX: 0.348, gripY: 1.103, gripZ: 0.288, seatY: 0.868, seatZ: -0.295, footX: 0.12, footY: 0.26, footZ: -0.09 },
  },
}

const bikeCache: Partial<Record<RealBikeVariant, T.Group>> = {}
const scooterCache: Partial<Record<RealScooterVariant, { scene: T.Group; radius: number; anchors: VehicleAnchors }>> = {}
let loadPromise: Promise<boolean> | undefined
let scooterSpawnCounter = 0

function normalizeGround(scene: T.Group, targetScale: number) {
  prepare(scene)
  scene.scale.setScalar(targetScale)
  scene.updateMatrixWorld(true)
  const box = new T.Box3().setFromObject(scene)
  if (Number.isFinite(box.min.y)) {
    scene.position.y -= box.min.y
  }
  scene.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    o.castShadow = true
    o.receiveShadow = true
    const mats = Array.isArray(o.material) ? o.material : [o.material]
    for (const m of mats) {
      if (m instanceof T.MeshStandardMaterial) {
        m.envMapIntensity = Math.min(m.envMapIntensity || 1.0, 0.9)
      }
    }
  })
}

/** Loads refined CC0-1.0 / studio PBR two-wheelers in browser runtime. Returns false cleanly in headless Node harnesses. */
export function loadRealTwoWheelers(): Promise<boolean> {
  if (typeof self === 'undefined' || typeof document === 'undefined') return Promise.resolve(false)
  return (loadPromise ??= (async () => {
    try {
      const [mtb, com, yadea, modern, blackMoped] = await Promise.all([
        loader.loadAsync(bikeUrls.mountain),
        loader.loadAsync(bikeUrls.commuter),
        loader.loadAsync(scooterUrls.yadea.url),
        loader.loadAsync(scooterUrls.modern.url),
        loader.loadAsync(scooterUrls.black_moped.url),
      ])
      normalizeGround(mtb.scene, 0.90)
      normalizeGround(com.scene, 0.92)
      normalizeGround(yadea.scene, scooterUrls.yadea.scale)
      normalizeGround(modern.scene, scooterUrls.modern.scale)
      normalizeGround(blackMoped.scene, scooterUrls.black_moped.scale)
      bikeCache.mountain = mtb.scene
      bikeCache.commuter = com.scene
      scooterCache.yadea = { scene: yadea.scene, radius: scooterUrls.yadea.radius, anchors: scooterUrls.yadea.anchors }
      scooterCache.modern = { scene: modern.scene, radius: scooterUrls.modern.radius, anchors: scooterUrls.modern.anchors }
      scooterCache.black_moped = { scene: blackMoped.scene, radius: scooterUrls.black_moped.radius, anchors: scooterUrls.black_moped.anchors }
      return true
    } catch (error) {
      console.warn('Real two-wheeler GLBs unavailable, keeping fallback meshes', error)
      return false
    }
  })())
}

export function createRealBikeVisual(variant: RealBikeVariant, livery?: Livery): BikeEntry | null {
  const tpl = bikeCache[variant]
  if (!tpl) return null
  const root = tpl.clone(true)
  root.name = variant === 'mountain' ? 'RealMountainBike' : 'RealCommuterBike'
  if (livery) {
    // Instance materials are cloned first: the parked rank must not repaint the player bike.
    applyLivery(root, livery)
  }
  return { root, variant, anchors: BIKE_ANCHORS[variant] }
}

const SCOOTER_ORDER: RealScooterVariant[] = ['yadea', 'modern', 'black_moped']

export function createRealScooterVisual(index?: number, livery?: Livery): ScooterEntry | null {
  // Cycle independently of rider array index because studentRoutes assigns i % 3 === 2 to bicycles.
  const slot = index === undefined ? scooterSpawnCounter++ : scooterSpawnCounter++
  const key = SCOOTER_ORDER[Math.abs(Math.floor(slot)) % SCOOTER_ORDER.length]
  const entry = scooterCache[key]
  if (!entry) return null
  const root = entry.scene.clone(true)
  root.name = `RealScooter_${key}`
  // Lamps are driven per instance, so each scooter always gets its own material set.
  cloneMaterials(root)
  if (livery) tintBodywork(root, livery)

  const lights: ScooterEntry['lights'] = []
  const seen = new Set<T.Material>()
  root.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    const mats = Array.isArray(o.material) ? o.material : [o.material]
    for (const m of mats) {
      if (!(m instanceof T.MeshStandardMaterial) || seen.has(m)) continue
      seen.add(m)
      if (m.name === 'mat_hl') lights.push({ mat: m, role: 'hl' })
      else if (m.name === 'mat_drl') lights.push({ mat: m, role: 'drl' })
      else if (m.name === 'mat_tl') lights.push({ mat: m, role: 'tl' })
      else if (m.name === 'mat_turnL') lights.push({ mat: m, role: 'turnL' })
      else if (m.name === 'mat_turnR') lights.push({ mat: m, role: 'turnR' })
    }
  })

  // Only keep steer/wheel pivots when they are standalone named meshes with local origins
  const steerPivot = root.getObjectByName('steer_pivot') || undefined
  const wheelF = root.getObjectByName('wheel_F') || undefined
  const wheelR = root.getObjectByName('wheel_R') || undefined
  const isMovable = (o?: T.Object3D) => o instanceof T.Mesh

  return {
    root,
    variant: key,
    steerPivot: isMovable(steerPivot) ? steerPivot : undefined,
    wheelF: isMovable(wheelF) ? wheelF : undefined,
    wheelR: isMovable(wheelR) ? wheelR : undefined,
    radius: entry.radius,
    anchors: entry.anchors,
    lights,
  }
}

export function updateRealScooterLights(entry: ScooterEntry, night: boolean, brake: boolean, signal: number) {
  if (!entry.lights.length) return
  const blinkOn = signal !== 0 && performance.now() % 780 < 390
  for (const { mat, role } of entry.lights) {
    if (role === 'hl') mat.emissiveIntensity = night ? 2.4 : 0.15
    else if (role === 'drl') mat.emissiveIntensity = night ? 1.8 : 0.45
    else if (role === 'tl') mat.emissiveIntensity = brake ? 3.2 : night ? 1.1 : 0.08
    else if (role === 'turnL') mat.emissiveIntensity = blinkOn && signal > 0 ? 3.0 : 0
    else if (role === 'turnR') mat.emissiveIntensity = blinkOn && (signal === -1 || signal === 2) ? 3.0 : 0
  }
}

export function realScooterLoaded() {
  return Boolean(scooterCache.yadea && scooterCache.modern && scooterCache.black_moped)
}

export function hideLegacyMeshes(group: T.Object3D) {
  group.traverse((o) => {
    if (o instanceof T.Mesh) o.visible = false
  })
}
