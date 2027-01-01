import * as T from 'three'
import { loader, prepare } from './engine'

export const VEHICLE_URLS = [
  '/veh/su7.glb',
  '/veh/taxi.glb',
  '/veh/tank300.glb',
  '/veh/ev_hatch.glb',
] as const

type LoadedVehicle = {
  root: T.Group
  wheels: T.Object3D[]
  spinWheels: boolean
  radius: number
  halfWheelbase: number
  lights: { mat: T.MeshStandardMaterial; role: 'hl' | 'drl' | 'tl' | 'sign' }[]
}

function buildEntry(scene: T.Group): LoadedVehicle {
  prepare(scene)
  scene.updateMatrixWorld(true)
  const box = new T.Box3().setFromObject(scene)
  if (Number.isFinite(box.min.y)) scene.position.y -= box.min.y

  const wheels: T.Object3D[] = []
  let spinWheels = true
  let frontZ = 1.39, rearZ = -1.39, radius = 0.34
  const tmpSize = new T.Vector3()
  for (const name of ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR']) {
    const w = scene.getObjectByName(name)
    if (!w) continue
    // Freeze wheels whose segmented mesh includes oval/fender geometry so spinning cannot clip bumpers.
    if (w instanceof T.Mesh && w.geometry) {
      w.geometry.computeBoundingBox()
      const bb = w.geometry.boundingBox
      if (bb) {
        bb.getSize(tmpSize)
        const minR = Math.min(tmpSize.y, tmpSize.z)
        const maxR = Math.max(tmpSize.y, tmpSize.z)
        if (minR > 0.05 && maxR / minR > 1.05) spinWheels = false
      }
      const wm = Array.isArray(w.material) ? w.material : [w.material]
      if (wm.some((m) => m.name === 'mat_taxi_body')) spinWheels = false
    }
    wheels.push(w)
    if (name === 'wheel_FL') {
      frontZ = Math.abs(w.position.z) || frontZ
      radius = Math.max(0.2, Math.abs(w.position.y) || radius)
    } else if (name === 'wheel_RL') {
      rearZ = -Math.abs(w.position.z) || rearZ
    }
  }

  const lights: LoadedVehicle['lights'] = []
  const seen = new Set<T.Material>()
  scene.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    o.receiveShadow = false
    const mats = Array.isArray(o.material) ? o.material : [o.material]
    for (const m of mats) {
      if (!(m instanceof T.MeshStandardMaterial) || seen.has(m)) continue
      seen.add(m)
      if (m.name === 'mat_hl') lights.push({ mat: m, role: 'hl' })
      else if (m.name === 'mat_drl') lights.push({ mat: m, role: 'drl' })
      else if (m.name === 'mat_tl') lights.push({ mat: m, role: 'tl' })
      else if (m.name === 'mat_taxi_sign') lights.push({ mat: m, role: 'sign' })
      else if (m.name === 'Car_body') {
        // Avoid dark normal-seam patches on decimated double-sided body panels.
        m.side = T.FrontSide
        m.roughness = 0.34
        m.metalness = 0.30
        m.envMapIntensity = 0.28
        o.geometry?.computeVertexNormals()
      }
      else if (m.name === 'Car_window') {
        m.roughness = 0.22
        m.envMapIntensity = 0.65
      }
      else if (m.name === 'M_body_smoothblack') {
        m.roughness = 0.34
        m.envMapIntensity = 0.45
      }
    }
  })

  return {
    root: scene,
    wheels,
    spinWheels,
    radius,
    halfWheelbase: Math.max(0.9, Math.min(1.6, (frontZ - rearZ) * 0.5)),
    lights,
  }
}

export type TrafficFleet = {
  /** Apply night/rain/day lamps and spin each active vehicle's wheels. */
  update: (cars: T.Object3D[], dt: number, weatherMode: number) => void
  /** Return exact half-wheelbase for lane i so suspension pitch matches axles. */
  halfWheelbase: (lane: number) => number
  /** Rotate model when a car wraps back from exit to entry. */
  ready: boolean
}

export async function installRoadVehicles(cars: T.Object3D[]): Promise<TrafficFleet> {
  if (typeof self === 'undefined') {
    return {
      ready: false,
      halfWheelbase: () => 1.39,
      update: () => {},
    }
  }
  let pool: LoadedVehicle[] = []
  try {
    const scenes = await Promise.all(VEHICLE_URLS.map((url) => loader.loadAsync(url).then((g) => g.scene)))
    pool = scenes.map((s) => buildEntry(s))
  } catch (error) {
    console.warn('Road vehicle GLBs unavailable, keeping placeholder cars', error)
    return {
      ready: false,
      halfWheelbase: () => 1.39,
      update: () => {},
    }
  }

  // Mount all 4 models into the scene via lane containers (2 active per loop).
  // Lane 0 shows SU7 -> Tank 300; Lane 1 shows Haixia Taxi -> Compact EV Hatchback.
  const laneEntries: LoadedVehicle[][] = cars.map((_, lane) =>
    pool.filter((_, idx) => idx % cars.length === lane),
  )
  const laneActive = cars.map(() => 0)
  const lanePrevZ = cars.map(() => Number.NaN)

  cars.forEach((carGroup, lane) => {
    while (carGroup.children.length) carGroup.remove(carGroup.children[0])
    laneEntries[lane].forEach((v, idx) => {
      v.root.visible = idx === 0
      carGroup.add(v.root)
    })
  })

  let lastMode = -1
  return {
    ready: true,
    halfWheelbase(lane: number) {
      return laneEntries[lane]?.[laneActive[lane]]?.halfWheelbase ?? 1.39
    },
    update(activeCars: T.Object3D[], dt: number, weatherMode: number) {
      const updateLamps = weatherMode !== lastMode
      lastMode = weatherMode
      const night = weatherMode === 2
      const rain = weatherMode === 1

      activeCars.forEach((c, lane) => {
        const list = laneEntries[lane]
        if (!list?.length) return
        const prevZ = lanePrevZ[lane]
        // Detect traffic wrap-around jump (exit -> entry) to rotate the model.
        if (Number.isFinite(prevZ) && Math.abs(c.position.z - prevZ) > 80) {
          list[laneActive[lane]].root.visible = false
          laneActive[lane] = (laneActive[lane] + 1) % list.length
          list[laneActive[lane]].root.visible = true
        }
        lanePrevZ[lane] = c.position.z

        const active = list[laneActive[lane]]
        const speed = c.userData.speed || 0
        if (active.spinWheels && speed > 0 && dt > 0) {
          const spin = (speed * dt) / active.radius
          for (const w of active.wheels) w.rotation.x += spin
        }
        if (updateLamps) {
          for (const v of list) {
            for (const { mat, role } of v.lights) {
              if (role === 'hl') {
                mat.emissive.setHex(0xfff4dd)
                mat.emissiveIntensity = night ? 2.6 : rain ? 0.9 : 0.1
              } else if (role === 'drl') {
                mat.emissive.setHex(0xffffff)
                mat.emissiveIntensity = night ? 1.8 : 0.85
              } else if (role === 'tl') {
                mat.emissive.setHex(0xff241c)
                mat.emissiveIntensity = night ? 2.0 : rain ? 0.75 : 0.25
              } else if (role === 'sign') {
                mat.emissive.setHex(0xffe08a)
                mat.emissiveIntensity = night ? 1.6 : 0.2
              }
            }
          }
        }
      })
    },
  }
}
