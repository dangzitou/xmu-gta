import * as T from 'three'
import { loader, darkness, wetness, world } from './engine'
import { classmate, loadCast, type StudentPose } from './cast'
import {
  BUS_WHEEL_RADIUS,
  busDoorWorldPoint,
  createBusFleet,
  estimateEtaSeconds,
  nearestStop,
  ringStopBell,
  stepBusSystem,
  stopWorldPoint,
  type BusPassengerState,
  type BusState,
  type StopRuntime,
  type YieldObstacle,
} from './busRoute'
import { createBusHud } from './busHud'
import { batchBusParts } from './busBatch'

type RealActor = ReturnType<typeof classmate>

type SeatedRig = {
  actor: RealActor
  pose: StudentPose
}

type BusRig = {
  state: BusState
  root: T.Group
  lod: T.LOD
  near: T.Object3D
  steerFL?: T.Object3D
  steerFR?: T.Object3D
  wheels: T.Object3D[]
  hinges: T.Object3D[]
  headMats: T.MeshStandardMaterial[]
  tailMats: T.MeshStandardMaterial[]
  leftBlinkMats: T.MeshStandardMaterial[]
  rightBlinkMats: T.MeshStandardMaterial[]
  ledCanvas: HTMLCanvasElement
  ledTex: T.CanvasTexture
  lastLed: string
  driver: SeatedRig
  paxActors: SeatedRig[]
  playerProxy: SeatedRig
  pitch: number
  roll: number
  lastDoorUpdate: number
  lastPaxPose: number
}

type WalkerNpc = {
  actor: RealActor
  pose: StudentPose
  mode: 'board' | 'alight'
  busId: string
  stopIndex: number
  progress: number
  startX: number
  startZ: number
  targetX: number
  targetZ: number
}

type WaiterRig = {
  actor: RealActor
  pose: StudentPose
  baseX: number
  baseZ: number
  prop: T.Object3D | null
  kind: 'phone' | 'book' | 'headphones' | 'plain'
  phase: number
  avoidX: number
  avoidZ: number
}

type StopVisual = {
  stop: StopRuntime
  group: T.Group
  ledCanvas: HTMLCanvasElement
  ledTex: T.CanvasTexture
  lastLed: string
  waiters: WaiterRig[]
  nextPose: number
}

const SEAT_LOCAL_POS: [number, number, number][] = [
  // Local glTF coords (nose +X, right curbside +Z, ground Y=0), matching veh_campus_bus.py.
  [1.92, 0.875, -0.76], [1.14, 0.875, -0.76], [0.36, 0.875, -0.76], [-0.42, 0.875, -0.76], [-1.20, 0.875, -0.76],
  [1.92, 0.875, 0.76], [1.14, 0.875, 0.76],
  [-2.42, 1.135, -0.76], [-2.42, 1.135, 0.76],
  [-3.12, 1.135, -0.76], [-3.12, 1.135, 0.76],
  [-3.82, 1.135, -0.86], [-3.82, 1.135, -0.43], [-3.82, 1.135, 0.0], [-3.82, 1.135, 0.43], [-3.82, 1.135, 0.86],
]

const WAIT_SLOTS: [number, number][] = [
  [-1.85, 0.04],
  [-0.65, 0.14],
  [0.55, 0.04],
  [1.75, 0.14],
]

const propMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.63 })
const tmpInv = new T.Matrix4()
const tmpGrip = new T.Vector3()

function cloneProp(source: T.Group, name: 'Phone' | 'Textbooks' | 'Headphones' | 'Cap') {
  const found = source.getObjectByName(name)
  if (!found) return null
  const pivot = new T.Group()
  const mesh = found.clone() as T.Mesh
  mesh.material = propMat
  mesh.castShadow = mesh.receiveShadow = true
  pivot.add(mesh)
  return pivot
}

function makeSeatedActor(source: T.Group, id: number, seatY = 0.875, grips?: [T.Vector3, T.Vector3]): SeatedRig {
  const actor = classmate(id, source, false)
  const pose: StudentPose = {
    turn: 0,
    air: 0,
    vertical: 0,
    gaze: 0,
    seat: new T.Vector3(0, seatY, -0.05),
    uprightSeat: true,
    grips: grips ?? [new T.Vector3(-0.16, seatY + 0.16, 0.24), new T.Vector3(0.16, seatY + 0.16, 0.24)],
    rests: [new T.Vector3(-0.13, seatY - 0.30, 0.30), new T.Vector3(0.13, seatY - 0.30, 0.30)],
  }
  return { actor, pose }
}

function paintPlate(canvas: HTMLCanvasElement, code: string) {
  const c = canvas.getContext('2d')!
  const g = c.createLinearGradient(0, 0, 0, canvas.height)
  g.addColorStop(0, '#eefaf1')
  g.addColorStop(1, '#58c97a')
  c.fillStyle = g
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.strokeStyle = '#193524'
  c.lineWidth = 4
  c.strokeRect(2, 2, canvas.width - 4, canvas.height - 4)
  c.fillStyle = '#0e1f15'
  c.font = 'bold 28px "PingFang SC","Noto Sans CJK SC",system-ui,sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText('南强·' + code.replace('XA ', ''), canvas.width / 2, canvas.height / 2 + 1)
}

function randomStudentId(base: number) {
  return Math.floor(Math.random() * 72) + base
}

function paintLed(canvas: HTMLCanvasElement, text: string, accent = '#ffc652') {
  const c = canvas.getContext('2d')!
  c.fillStyle = '#0c1922'
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.strokeStyle = 'rgba(255,206,103,0.35)'
  c.lineWidth = 3
  c.strokeRect(3, 3, canvas.width - 6, canvas.height - 6)
  c.fillStyle = accent
  c.font = 'bold 34px "PingFang SC","Noto Sans CJK SC",system-ui,sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(text, canvas.width / 2, canvas.height / 2 + 1, canvas.width - 20)
}

function paintStopLed(canvas: HTMLCanvasElement, name: string, line2: string, color = '#ffc652') {
  const c = canvas.getContext('2d')!
  c.fillStyle = '#0d222e'
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.fillStyle = '#087c80'
  c.fillRect(0, 0, canvas.width, 54)
  c.fillStyle = '#ffffff'
  c.font = 'bold 28px "PingFang SC","Noto Sans CJK SC",system-ui,sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(`南强1线 · ${name}`, canvas.width / 2, 28, canvas.width - 24)
  c.fillStyle = color
  c.font = 'bold 30px "PingFang SC","Noto Sans CJK SC",system-ui,sans-serif'
  c.fillText(line2, canvas.width / 2, 102, canvas.width - 24)
}

function buildWaiter(source: T.Group, slot: number, stopSeed: number): WaiterRig {
  const id = randomStudentId(stopSeed * 5 + slot)
  const actor = classmate(id, source, false)
  const pick = (id + slot) % 5
  const kind: WaiterRig['kind'] = pick === 0 ? 'phone' : pick === 1 ? 'book' : pick === 2 ? 'headphones' : 'plain'
  let prop: T.Object3D | null = null
  if (kind === 'phone') {
    prop = cloneProp(source, 'Phone')
    if (prop) actor.root.add(prop)
  } else if (kind === 'book') {
    prop = cloneProp(source, 'Textbooks')
    if (prop) actor.root.add(prop)
  } else if (kind === 'headphones') {
    const hp = cloneProp(source, 'Headphones')
    if (hp) actor.head.add(hp)
  } else if (id % 3 === 0) {
    const cap = cloneProp(source, 'Cap')
    if (cap) actor.head.add(cap)
  }
  const [baseX, baseZ] = WAIT_SLOTS[slot % WAIT_SLOTS.length]
  actor.root.position.set(baseX, 0.08, baseZ)
  actor.root.rotation.y = Math.PI
  const pose: StudentPose = {
    turn: 0,
    air: 0,
    vertical: 0,
    gaze: 0,
    carry: kind === 'phone' ? 'phone' : kind === 'book' ? 'book' : undefined,
  }
  return { actor, pose, baseX, baseZ, prop, kind, phase: Math.random() * Math.PI * 2, avoidX: 0, avoidZ: 0 }
}

function shelterFrame(hasBuiltShelter: boolean) {
  const g = new T.Group()

  const frameMat = new T.MeshStandardMaterial({ color: 0x124954, roughness: 0.42, metalness: 0.35 })
  const roofMat = new T.MeshStandardMaterial({ color: 0xf2f0e6, roughness: 0.55 })
  const trimMat = new T.MeshStandardMaterial({ color: 0xffc652, roughness: 0.4 })
  const glassMat = new T.MeshStandardMaterial({
    color: 0x7ec2d4, roughness: 0.14, metalness: 0.1, transparent: true, opacity: 0.28, depthWrite: false,
  })
  const woodMat = new T.MeshStandardMaterial({ color: 0x8f6239, roughness: 0.72 })

  if (!hasBuiltShelter) {
    // Grounded curb pad with skirt so sloped verges never expose a floating bottom edge.
    const pad = new T.Mesh(new T.BoxGeometry(5.6, 0.24, 1.48), new T.MeshStandardMaterial({ color: 0xcfc9bd, roughness: 0.88 }))
    pad.position.set(0, -0.04, 0)
    pad.receiveShadow = true
    g.add(pad)
    const curbLine = new T.Mesh(new T.BoxGeometry(5.4, 0.015, 0.1), trimMat)
    curbLine.position.set(0, 0.085, -0.68)
    g.add(curbLine)

    // Two slender teal steel posts supporting a cantilevered awning toward the road (-Z).
    for (const px of [-2.2, 2.2]) {
      const post = new T.Mesh(new T.BoxGeometry(0.11, 2.65, 0.11), frameMat)
      post.position.set(px, 1.325, 0.52)
      post.castShadow = post.receiveShadow = true
      g.add(post)
    }
    const roof = new T.Mesh(new T.BoxGeometry(5.2, 0.12, 1.55), roofMat)
    roof.position.set(0, 2.66, -0.04)
    roof.castShadow = true
    g.add(roof)
    const band = new T.Mesh(new T.BoxGeometry(5.24, 0.11, 0.08), frameMat)
    band.position.set(0, 2.62, -0.80)
    g.add(band)
    const goldEdge = new T.Mesh(new T.BoxGeometry(5.24, 0.04, 0.09), trimMat)
    goldEdge.position.set(0, 2.55, -0.80)
    g.add(goldEdge)

    // Glass windscreen + timber bench tucked behind waiting students.
    const back = new T.Mesh(new T.BoxGeometry(4.3, 1.85, 0.04), glassMat)
    back.position.set(0, 1.25, 0.52)
    g.add(back)
    const bench = new T.Mesh(new T.BoxGeometry(2.8, 0.07, 0.42), woodMat)
    bench.position.set(0, 0.48, 0.30)
    bench.castShadow = true
    g.add(bench)
    for (const bx of [-1.1, 1.1]) {
      const leg = new T.Mesh(new T.BoxGeometry(0.08, 0.46, 0.34), frameMat)
      leg.position.set(bx, 0.23, 0.30)
      g.add(leg)
    }
  }

  // Electronic real-time arrival sign pole placed cleanly outside the 5.2 m shelter roof edge.
  const poleX = hasBuiltShelter ? 0 : 3.5
  const poleZ = hasBuiltShelter ? 0 : -0.15
  const pole = new T.Mesh(new T.CylinderGeometry(0.045, 0.055, 2.8, 10), frameMat)
  pole.position.set(poleX, 1.4, poleZ)
  pole.castShadow = true
  g.add(pole)
  const box = new T.Mesh(new T.BoxGeometry(1.16, 0.38, 0.11), frameMat)
  box.position.set(poleX, 2.55, poleZ)
  g.add(box)
  batchBusParts(g)
  return { frame: g, poleX, poleZ }
}

function buildShelter(stop: StopRuntime, studentsTemplate: T.Group, ground: (x: number, z: number) => number,
                      { frame, poleX, poleZ }: ReturnType<typeof shelterFrame>): StopVisual {
  const def = stop.def
  const g = frame.clone()
  g.name = 'BusStop_' + def.id
  const pos = stopWorldPoint(def, def.shelterOffset)
  const baseY = ground(pos.x, pos.z)
  g.position.set(pos.x, baseY, pos.z)
  // Align local +X along forward road tangent, +Z pointing back away from road (curb is -Z).
  g.rotation.y = Math.atan2(-def.fz, def.fx)

  const ledCanvas = document.createElement('canvas')
  ledCanvas.width = 512
  ledCanvas.height = 148
  paintStopLed(ledCanvas, def.name, '正在同步到站…')
  const ledTex = new T.CanvasTexture(ledCanvas)
  ledTex.colorSpace = T.SRGBColorSpace
  const screenMat = new T.MeshStandardMaterial({
    map: ledTex,
    emissive: new T.Color(0xffffff),
    emissiveMap: ledTex,
    emissiveIntensity: 1.05,
    roughness: 0.3,
  })
  const faceF = new T.Mesh(new T.PlaneGeometry(1.1, 0.32), screenMat)
  faceF.position.set(poleX, 2.55, poleZ + 0.058)
  g.add(faceF)
  const faceB = new T.Mesh(new T.PlaneGeometry(1.1, 0.32), screenMat)
  faceB.position.set(poleX, 2.55, poleZ - 0.058)
  faceB.rotation.y = Math.PI
  g.add(faceB)

  // Up to 4 real randomized rigged XMU students waiting on the platform.
  const waiters: WaiterRig[] = []
  for (let i = 0; i < 4; i++) {
    const w = buildWaiter(studentsTemplate, i, def.name.length)
    w.actor.root.visible = i < stop.waitingNpcs
    g.add(w.actor.root)
    waiters.push(w)
  }

  world.add(g)
  return { stop, group: g, ledCanvas, ledTex, lastLed: '', waiters, nextPose: 0 }
}

function buildBusRig(template: T.Group, studentsTemplate: T.Group, state: BusState, index: number): BusRig {
  const root = new T.Group()
  root.name = 'CampusBus_' + state.code
  const near = template.getObjectByName('CampusBus_Near')!.clone(true)
  const far = template.getObjectByName('CampusBus_Far')!.clone(true)

  const headMats: T.MeshStandardMaterial[] = []
  const tailMats: T.MeshStandardMaterial[] = []
  const seen = new Set<T.Material>()
  for (const node of [near, far]) {
    node.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      o.castShadow = o.receiveShadow = true
      const m = (o.material as T.MeshStandardMaterial).clone()
      o.material = m
      if (m.transparent) {
        o.castShadow = false
        m.depthWrite = false
        m.forceSinglePass = true
      }
      if (!seen.has(m)) {
        seen.add(m)
        if (m.name === 'CampusBus_Head') headMats.push(m)
        if (m.name === 'CampusBus_Tail') tailMats.push(m)
      }
    })
  }

  const lod = new T.LOD()
  lod.addLevel(near, 0)
  lod.addLevel(far, 52, 0.14)
  root.add(lod)

  // Live front, curbside, and rear LED destination marquee boards.
  const ledCanvas = document.createElement('canvas')
  ledCanvas.width = 512
  ledCanvas.height = 84
  paintLed(ledCanvas, state.ledText)
  const ledTex = new T.CanvasTexture(ledCanvas)
  ledTex.colorSpace = T.SRGBColorSpace
  const ledMat = new T.MeshStandardMaterial({
    map: ledTex,
    emissive: new T.Color(0xffffff),
    emissiveMap: ledTex,
    emissiveIntensity: 0.95,
    roughness: 0.28,
  })
  const frontSign = new T.Mesh(new T.PlaneGeometry(1.56, 0.21), ledMat)
  frontSign.position.set(4.226, 2.65, 0)
  frontSign.rotation.y = Math.PI / 2
  near.add(frontSign)
  const sideSign = new T.Mesh(new T.PlaneGeometry(1.30, 0.19), ledMat)
  sideSign.position.set(1.42, 2.58, 1.246)
  near.add(sideSign)
  const rearSign = new T.Mesh(new T.PlaneGeometry(1.22, 0.16), ledMat)
  rearSign.position.set(-4.274, 2.60, 0)
  rearSign.rotation.y = -Math.PI / 2
  near.add(rearSign)

  // Front & rear campus EV license plates.
  const plateCanvas = document.createElement('canvas')
  plateCanvas.width = 192
  plateCanvas.height = 56
  paintPlate(plateCanvas, state.code)
  const plateTex = new T.CanvasTexture(plateCanvas)
  plateTex.colorSpace = T.SRGBColorSpace
  const plateMat = new T.MeshStandardMaterial({ map: plateTex, roughness: 0.34 })
  const fPlate = new T.Mesh(new T.PlaneGeometry(0.44, 0.12), plateMat)
  fPlate.position.set(4.352, 0.34, 0)
  fPlate.rotation.y = Math.PI / 2
  near.add(fPlate)
  const rPlate = new T.Mesh(new T.PlaneGeometry(0.44, 0.12), plateMat)
  rPlate.position.set(-4.336, 0.42, 0)
  rPlate.rotation.y = -Math.PI / 2
  near.add(rPlate)

  // Dedicated left/right amber turn & hazard blinkers at all 4 corners.
  const makeBlinkMat = () =>
    new T.MeshStandardMaterial({
      color: 0xffa820, emissive: new T.Color(0xff9b12), emissiveIntensity: 0, roughness: 0.25,
    })
  const leftBlinkMats: T.MeshStandardMaterial[] = []
  const rightBlinkMats: T.MeshStandardMaterial[] = []
  for (const [bx, by, bz, isRight] of [
    [4.19, 0.69, 1.04, true], [-4.25, 0.88, 1.04, true],
    [4.19, 0.69, -1.04, false], [-4.25, 0.88, -1.04, false],
  ] as [number, number, number, boolean][]) {
    const bm = makeBlinkMat()
    const lamp = new T.Mesh(new T.BoxGeometry(0.035, 0.085, 0.12), bm)
    lamp.position.set(bx, by, bz)
    near.add(lamp)
    ;(isRight ? rightBlinkMats : leftBlinkMats).push(bm)
  }

  // Real rigged driver seated in cockpit holding the steering wheel!
  const driver = makeSeatedActor(studentsTemplate, 10 + index * 3, 0.85, [
    new T.Vector3(-0.17, 1.18, 0.42),
    new T.Vector3(0.17, 1.18, 0.42),
  ])
  driver.actor.root.position.set(2.98, 0, -0.56)
  driver.actor.root.rotation.y = Math.PI / 2
  near.add(driver.actor.root)

  // Real randomized rigged seated passengers visible through CampusBus_Glass.
  const paxActors: SeatedRig[] = SEAT_LOCAL_POS.map(([sx, sy, sz], k) => {
    const sr = makeSeatedActor(studentsTemplate, randomStudentId(index * 11 + k), sy)
    sr.actor.root.position.set(sx - 0.04, 0, sz)
    sr.actor.root.rotation.y = Math.PI / 2
    sr.actor.root.visible = k < state.passengers
    near.add(sr.actor.root)
    return sr
  })

  // Player-seated proxy (visible in exterior chase view while riding).
  const playerProxy = makeSeatedActor(studentsTemplate, 5, SEAT_LOCAL_POS[5][1])
  playerProxy.actor.root.position.set(SEAT_LOCAL_POS[5][0] - 0.04, 0, SEAT_LOCAL_POS[5][2])
  playerProxy.actor.root.rotation.y = Math.PI / 2
  playerProxy.actor.root.visible = false
  near.add(playerProxy.actor.root)

  const wheels = ['FL', 'FR', 'RL', 'RR']
    .map((id) => near.getObjectByName('Wheel_' + id))
    .filter((o): o is T.Object3D => !!o)
  const hinges = [1, 2, 3, 4]
    .map((i) => near.getObjectByName('Hinge_' + i))
    .filter((o): o is T.Object3D => !!o)

  world.add(root)
  return {
    state,
    root,
    lod,
    near,
    steerFL: near.getObjectByName('Steer_FL'),
    steerFR: near.getObjectByName('Steer_FR'),
    wheels,
    hinges,
    headMats,
    tailMats,
    leftBlinkMats,
    rightBlinkMats,
    ledCanvas,
    ledTex,
    lastLed: state.ledText,
    driver,
    paxActors,
    playerProxy,
    pitch: 0,
    roll: 0,
    lastDoorUpdate: -1,
    lastPaxPose: -1,
  }
}

export type CampusBusSystem = {
  buses: BusState[]
  stops: StopRuntime[]
  playerState: BusPassengerState
  camMode: 'exterior' | 'interior'
  toggleCam: () => string
  ridingBus: () => BusState | null
  nearOpenBus: (x: number, z: number) => BusState | null
  nearestStopInfo: (x: number, z: number) => { stop: StopRuntime; bus: BusState | null; eta: number } | null
  interact: (x: number, z: number, ridingBike: boolean) => { action: 'none' | 'board' | 'alight' | 'bell'; message?: string; x?: number; z?: number; yaw?: number }
  update: (t: number, dt: number, mode: number, px: number, pz: number, playerRidingBike: boolean, obstacles: YieldObstacle[], hudHidden: boolean) => {
    riding: boolean
    toast?: string
  }
  applyCamera: (cam: T.PerspectiveCamera, yaw: number, pitch: number, ground: (x: number, z: number) => number) => boolean
  blocked: (x: number, z: number, r: number, fromX?: number, fromZ?: number) => boolean
}

export async function installCampusBuses(
  ground: (x: number, z: number) => number,
  sharedStudentsTemplate?: T.Group,
): Promise<CampusBusSystem> {
  const { buses, stops } = createBusFleet()
  const playerState: BusPassengerState = {
    waitingStopId: null,
    ridingBusId: null,
    requestedStopId: null,
    doorwayOccupied: false,
    seatIndex: 0,
  }
  let camMode: 'exterior' | 'interior' = 'exterior'
  const hud = typeof document !== 'undefined' && typeof document.createElement === 'function' ? createBusHud() : null
  const rigs: BusRig[] = []
  const stopVisuals: StopVisual[] = []
  const walkers: WalkerNpc[] = []
  let studentsTemplate: T.Group | undefined = sharedStudentsTemplate

  if (typeof self !== 'undefined') {
    const [asset, stAsset] = await Promise.all([
      loader.loadAsync('/veh/CampusBus.glb?v=m8-1'),
      studentsTemplate ? Promise.resolve(null) : loader.loadAsync('/npc/Students.glb'),
      loadCast(),
    ])
    if (!studentsTemplate && stAsset) studentsTemplate = stAsset.scene
    if (studentsTemplate) {
      const shelter = shelterFrame(false), sign = shelterFrame(true)
      for (const st of stops) {
        stopVisuals.push(buildShelter(st, studentsTemplate, ground, st.def.hasBuiltShelter ? sign : shelter))
      }
      batchBusParts(asset.scene.getObjectByName('CampusBus_Far')!)
      buses.forEach((b, i) => rigs.push(buildBusRig(asset.scene, studentsTemplate!, b, i)))
    }
  }

  let blinkClock = 0
  let stopHudClock = 0

  const findBus = (id: string | null) => buses.find((b) => b.id === id) ?? null
  const findRig = (id: string | null) => rigs.find((r) => r.state.id === id) ?? null
  const nearOpenBus = (x: number, z: number) => {
    for (const b of buses) {
      if (b.phase !== 'opening' && b.phase !== 'boarding') continue
      const df = busDoorWorldPoint(b, 1.75, 'front')
      const dr = busDoorWorldPoint(b, 1.75, 'rear')
      if (Math.hypot(x - df.x, z - df.z) <= 3.6 || Math.hypot(x - dr.x, z - dr.z) <= 3.6) return b
    }
    return null
  }
  const nearestStopInfo = (x: number, z: number) => {
    const { index } = nearestStop(x, z, 13.5)
    if (index < 0) return null
    const st = stops[index]
    let best: BusState | null = null
    let bestEta = Infinity
    for (const b of buses) {
      const eta = estimateEtaSeconds(b, st.def.s)
      if (eta < bestEta) { bestEta = eta; best = b }
    }
    return { stop: st, bus: best, eta: bestEta }
  }

  const spawnWalker = (mode: 'board' | 'alight', bus: BusState, stopIndex: number) => {
    if (walkers.length > 10 || !studentsTemplate || typeof self === 'undefined') return
    const st = stops[stopIndex].def
    const door = busDoorWorldPoint(bus, 1.45, mode === 'alight' ? 'rear' : 'front')
    const plat = stopWorldPoint(st, st.shelterOffset - 0.35, (Math.random() - 0.5) * 2.2)
    const actor = classmate(randomStudentId(stopIndex * 7 + walkers.length), studentsTemplate, false)
    const start = mode === 'alight' ? door : plat
    const target = mode === 'alight'
      ? stopWorldPoint(st, st.shelterOffset + 0.25, (Math.random() > 0.5 ? 1 : -1) * 4.2)
      : door
    actor.root.position.set(start.x, ground(start.x, start.z), start.z)
    world.add(actor.root)
    walkers.push({
      actor,
      pose: { turn: 0, air: 0, vertical: 0, gaze: 0 },
      mode,
      busId: bus.id,
      stopIndex,
      progress: 0,
      startX: start.x,
      startZ: start.z,
      targetX: target.x,
      targetZ: target.z,
    })
  }

  return {
    buses,
    stops,
    playerState,
    get camMode() { return camMode },
    toggleCam() {
      camMode = camMode === 'exterior' ? 'interior' : 'exterior'
      return camMode === 'interior' ? '已切换：车内靠窗视角' : '已切换：车外跟随视角'
    },
    ridingBus() {
      return findBus(playerState.ridingBusId)
    },
    nearOpenBus,
    nearestStopInfo,
    interact(x, z, ridingBike) {
      const riding = findBus(playerState.ridingBusId)
      if (riding) {
        if (riding.phase === 'opening' || riding.phase === 'boarding') {
          const exit = busDoorWorldPoint(riding, 2.08, 'rear')
          playerState.ridingBusId = null
          playerState.requestedStopId = null
          const outYaw = Math.atan2(-riding.fz, riding.fx) - Math.PI / 2
          return {
            action: 'alight',
            x: exit.x,
            z: exit.z,
            yaw: outYaw,
            message: `已下车 · 欢迎来到${stops[riding.activeStopIndex]?.def.name ?? '站台'}`,
          }
        }
        const bell = ringStopBell(riding, playerState)
        return { action: 'bell', message: bell.message }
      }
      const openBus = nearOpenBus(x, z)
      if (openBus) {
        if (ridingBike) return { action: 'none', message: '请先按 F 下自行车再乘坐校园公交' }
        if (openBus.passengers >= openBus.capacity) return { action: 'none', message: '本班车已满员，请等候下一班' }
        playerState.waitingStopId = null
        playerState.ridingBusId = openBus.id
        openBus.passengers = Math.min(openBus.capacity, openBus.passengers + 1)
        const nextSt = stops[(openBus.activeStopIndex + 1) % stops.length].def
        return {
          action: 'board',
          message: `已上车 ${openBus.code}（南强1线）· 下一站${nextSt.name}`,
        }
      }
      return { action: 'none' }
    },
    update(t, dt, mode, px, pz, playerRidingBike, obstacles, hudHidden) {
      blinkClock += dt
      stopHudClock += dt
      const blinkOn = Math.sin(blinkClock * Math.PI * 4.4) > 0

      // Detect player waiting near any stop & standing in an open doorway.
      const near = !playerState.ridingBusId && !playerRidingBike ? nearestStop(px, pz, 9.5) : { index: -1, distance: 99 }
      playerState.waitingStopId = near.index >= 0 ? stops[near.index].def.id : null
      playerState.doorwayOccupied = false
      if (!playerState.ridingBusId) {
        for (const b of buses) {
          if (b.phase === 'boarding' || b.phase === 'closing') {
            const df = busDoorWorldPoint(b, 1.45, 'front')
            const dr = busDoorWorldPoint(b, 1.45, 'rear')
            if (Math.hypot(px - df.x, pz - df.z) < 1.25 || Math.hypot(px - dr.x, pz - dr.z) < 1.25) {
              playerState.doorwayOccupied = true
            }
          }
        }
      }

      const yieldList = playerState.ridingBusId
        ? obstacles.filter((o) => o.label !== '玩家')
        : obstacles
      stepBusSystem(buses, stops, dt, playerState, yieldList)

      let toast: string | undefined
      for (const b of buses) {
        for (const ev of b.events) {
          const [kind, idxStr] = ev.split(':')
          const idx = Number(idxStr)
          if (kind === 'npc-alight') spawnWalker('alight', b, idx)
          if (kind === 'npc-board') spawnWalker('board', b, idx)
          if (playerState.ridingBusId === b.id) {
            if (kind === 'arrived') toast = `${b.code} 到站：${stops[idx].def.name}，先下后上`
            if (kind === 'doors-open') toast = `${stops[idx].def.name} 车门已开 · 按 E / F 下车`
            if (kind === 'depart') toast = `车辆离站，下一站：${stops[(idx + 1) % stops.length].def.name}`
          } else if (playerState.waitingStopId === stops[idx]?.def.id) {
            if (kind === 'approach') toast = `${b.code} 即将进站 · ${stops[idx].def.name}`
            if (kind === 'doors-open') toast = `${b.code} 已开门 · 按 E / F 上车`
            if (kind === 'door-reopen') toast = '检测到车门有人，已重新开门'
          }
        }
      }

      // Animate real rigged boarding/alighting walkers.
      for (let i = walkers.length - 1; i >= 0; i--) {
        const w = walkers[i]
        w.progress += dt / 1.65
        if (w.progress >= 1) {
          world.remove(w.actor.root)
          walkers.splice(i, 1)
          continue
        }
        const u = w.progress
        const wx = w.startX + (w.targetX - w.startX) * u
        const wz = w.startZ + (w.targetZ - w.startZ) * u
        w.actor.root.position.set(wx, ground(wx, wz), wz)
        w.actor.root.rotation.y = Math.atan2(w.targetX - w.startX, w.targetZ - w.startZ)
        w.actor.pose(t, 1.38, false, false, undefined, undefined, w.pose)
      }

      // Update 3D bus rigs (4-wheel ground plane, suspension pitch/roll, doors, blinkers, LED, real seated students).
      for (const rig of rigs) {
        const b = rig.state
        const c = Math.cos(b.yaw), s = Math.sin(b.yaw)
        const sampleW = (lx: number, lz: number) => ground(b.x + lx * c + lz * s, b.z - lx * s + lz * c)
        const fl = sampleW(2.28, -1.05), fr = sampleW(2.28, 1.05)
        const rl = sampleW(-3.32, -0.96), rr = sampleW(-3.32, 0.96)
        const targetPitch = Math.atan((fl + fr - rl - rr) / 11.2) - Math.max(-0.042, Math.min(0.042, b.accel * 0.0085))
        // Outward centrifugal body roll on turns (left turn +latAccel tilts right side down -> negative X rot).
        const targetRoll = Math.atan((fl + rl - fr - rr) / 4.02) - Math.max(-0.055, Math.min(0.055, b.latAccel * 0.016))
        rig.pitch += (targetPitch - rig.pitch) * Math.min(1, dt * 7.5)
        rig.roll += (targetRoll - rig.roll) * Math.min(1, dt * 7.5)

        const roadHeave = Math.sin(b.odometer * 0.85) * Math.min(1, b.speed / 6.5) * 0.008
        rig.root.position.set(b.x, (fl + fr + rl + rr) * 0.25 + roadHeave, b.z)
        rig.root.rotation.set(rig.roll, b.yaw, rig.pitch, 'YXZ')

        const spin = -b.odometer / BUS_WHEEL_RADIUS
        if (rig.steerFL) rig.steerFL.rotation.y = b.steer
        if (rig.steerFR) rig.steerFR.rotation.y = b.steer
        for (const w of rig.wheels) w.rotation.z = spin

        if (Math.abs(b.doorOpen - rig.lastDoorUpdate) > 1e-3) {
          const ang = b.doorOpen * (Math.PI * 0.44)
          rig.hinges.forEach((h, hi) => {
            // Hinge_1/3 (front leaf) rotate +ang outward; Hinge_2/4 (rear leaf) rotate -ang outward.
            h.rotation.y = hi % 2 === 0 ? ang : -ang
          })
          rig.lastDoorUpdate = b.doorOpen
        }

        const headInt = darkness.value ? 12 : wetness.value ? 2.4 : 0.16
        const tailInt = b.braking ? (darkness.value ? 14 : 6.5) : darkness.value ? 7.5 : wetness.value ? 1.8 : 0.14
        for (const hm of rig.headMats) hm.emissiveIntensity = headInt
        for (const tm of rig.tailMats) tm.emissiveIntensity = tailInt

        const lOn = blinkOn && (b.leftSignal || b.hazards) ? 6.0 : 0
        const rOn = blinkOn && (b.rightSignal || b.hazards) ? 6.0 : 0
        for (const bm of rig.leftBlinkMats) bm.emissiveIntensity = lOn
        for (const bm of rig.rightBlinkMats) bm.emissiveIntensity = rOn

        if (b.ledText !== rig.lastLed) {
          paintLed(rig.ledCanvas, b.ledText, b.bellRung ? '#ff7d5e' : '#ffc652')
          rig.ledTex.needsUpdate = true
          rig.lastLed = b.ledText
        }

        const isPlayerHere = playerState.ridingBusId === b.id
        rig.playerProxy.actor.root.visible = isPlayerHere && camMode === 'exterior'
        const npcPax = Math.max(0, b.passengers - (isPlayerHere ? 1 : 0))
        rig.paxActors.forEach((sr, k) => {
          sr.actor.root.visible = isPlayerHere ? k !== 5 && k <= npcPax : k < npcPax
        })

        // Pose real seated driver & passengers when close enough to see inside windows.
        const camDistSq = (px - b.x) ** 2 + (pz - b.z) ** 2
        if (camDistSq < 55 * 55 && t - rig.lastPaxPose > (camDistSq < 22 * 22 ? 0.05 : 0.25)) {
          rig.lastPaxPose = t
          rig.driver.pose.gaze = Math.max(-0.55, Math.min(0.55, b.steer * 0.9))
          rig.driver.actor.pose(t, 0, false, false, undefined, undefined, rig.driver.pose)
          for (const sr of rig.paxActors) {
            if (sr.actor.root.visible) sr.actor.pose(t, 0, false, false, undefined, undefined, sr.pose)
          }
          if (rig.playerProxy.actor.root.visible) {
            rig.playerProxy.actor.pose(t, 0, false, false, undefined, undefined, rig.playerProxy.pose)
          }
        }
      }

      // Refresh stop ETA boards & animate real rigged waiting students (phone/book/headphones/polite sidestep!).
      const refreshLed = stopHudClock > 0.35
      if (refreshLed) stopHudClock = 0
      for (const sv of stopVisuals) {
        let bestEta = Infinity
        let bestBus: BusState | null = null
        for (const b of buses) {
          const eta = estimateEtaSeconds(b, sv.stop.def.s)
          if (eta < bestEta) { bestEta = eta; bestBus = b }
        }
        const hereOpen =
          bestBus &&
          bestBus.activeStopIndex >= 0 &&
          stops[bestBus.activeStopIndex].def.id === sv.stop.def.id &&
          (bestBus.phase === 'opening' || bestBus.phase === 'boarding')
        if (refreshLed) {
          const line2 = hereOpen
            ? `${bestBus!.code} 正在上下客`
            : bestEta <= 6
              ? `${bestBus!.code} 即将进站`
              : `${bestBus!.code} · 约 ${bestEta}s 到站`
          if (line2 !== sv.lastLed) {
            paintStopLed(sv.ledCanvas, sv.stop.def.name, line2, hereOpen ? '#52e0b8' : bestEta <= 6 ? '#ff7d5e' : '#ffc652')
            sv.ledTex.needsUpdate = true
            sv.lastLed = line2
          }
        }

        const stDistSq = (px - sv.group.position.x) ** 2 + (pz - sv.group.position.z) ** 2
        const shouldPose = stDistSq < 60 * 60 && t >= sv.nextPose
        if (shouldPose) sv.nextPose = t + (stDistSq < 18 * 18 ? 0 : 0.14)

        sv.waiters.forEach((w, k) => {
          w.actor.root.visible = k < sv.stop.waitingNpcs
          if (!w.actor.root.visible || stDistSq > 110 * 110) return
          // Step politely aside if the player walks right up to the same spot!
          const wPos = new T.Vector3()
          w.actor.root.getWorldPosition(wPos)
          const pdx = wPos.x - px, pdz = wPos.z - pz
          const pd = Math.hypot(pdx, pdz)
          let targetAx = 0, targetAz = 0
          if (!playerState.ridingBusId && pd < 0.95 && pd > 0.01) {
            const sideShift = w.baseX >= 0 ? 0.55 : -0.55
            targetAx = sideShift
            targetAz = 0.08
          }
          w.avoidX += (targetAx - w.avoidX) * Math.min(1, dt * 4.5)
          w.avoidZ += (targetAz - w.avoidZ) * Math.min(1, dt * 4.5)
          const stepUp = bestEta <= 8 ? -0.18 : 0
          w.actor.root.position.set(w.baseX + w.avoidX, 0.08, w.baseZ + w.avoidZ + stepUp)
          if (shouldPose) {
            // Glance toward approaching bus when ETA <= 12 s!
            w.pose.gaze = bestEta <= 12 ? 0.38 : Math.sin(t * 0.65 + w.phase) * 0.14
            w.actor.pose(t, 0, false, false, undefined, undefined, w.pose)
            if (w.prop) {
              w.actor.root.updateWorldMatrix(true, false)
              w.actor.grip.getWorldPosition(tmpGrip).applyMatrix4(tmpInv.copy(w.actor.root.matrixWorld).invert())
              w.prop.position.copy(tmpGrip)
              w.prop.rotation.x = w.kind === 'phone' ? 0.58 : -0.09
              if (w.kind === 'book') w.prop.position.x -= 0.062
              if (w.kind === 'phone') {
                w.prop.position.x -= 0.014
                w.prop.position.z -= 0.016
                w.prop.position.y += 0.016
              }
            }
          }
        })
      }

      // Update floating bus HUD card.
      if (hud) {
        const riding = findBus(playerState.ridingBusId)
        const waitInfo = !riding ? nearestStopInfo(px, pz) : null
        hud.update({
          ridingBus: riding,
          waitingStop: waitInfo?.stop ?? null,
          waitingBus: waitInfo?.bus ?? null,
          camMode,
          requestedStopId: playerState.requestedStopId,
          hidden: hudHidden,
        })
      }

      void mode
      return { riding: !!playerState.ridingBusId, toast }
    },
    applyCamera(cam, yaw, pitch, floorFn) {
      const rig = findRig(playerState.ridingBusId)
      if (!rig) return false
      if (camMode === 'interior') {
        const eyeLocal = new T.Vector3(1.45, 1.95, 0.48)
        rig.root.updateMatrixWorld(true)
        const eye = eyeLocal.applyMatrix4(rig.root.matrixWorld)
        cam.position.copy(eye)
        const dir = new T.Vector3(
          Math.sin(yaw) * Math.cos(pitch),
          -Math.sin(pitch),
          -Math.cos(yaw) * Math.cos(pitch),
        )
        cam.lookAt(eye.clone().add(dir))
      } else {
        // Free 360-degree orbit camera around the bus driven by mouse drag / pointer lock.
        const dist = 12.8
        const orbitPitch = Math.max(-0.22, Math.min(0.84, pitch + 0.24))
        const target = new T.Vector3(
          rig.root.position.x,
          rig.root.position.y + 1.85,
          rig.root.position.z,
        )
        const horiz = Math.cos(orbitPitch) * dist
        const pos = new T.Vector3(
          target.x - Math.sin(yaw) * horiz,
          target.y + Math.sin(orbitPitch) * dist,
          target.z + Math.cos(yaw) * horiz,
        )
        pos.y = Math.max(pos.y, floorFn(pos.x, pos.z) + 0.6)
        cam.position.copy(pos)
        cam.lookAt(target)
      }
      return true
    },
    blocked(x, z, r, fromX, fromZ) {
      if (playerState.ridingBusId) return false
      // Compute maximum penetration into buses, shelter posts/back/bench/pole, and waiting NPCs.
      // Allow moving OUT of an existing overlap, never deeper IN.
      const pen = (qx: number, qz: number) => {
        let best = 0
        for (const b of buses) {
          const dx = qx - b.x, dz = qz - b.z
          const localX = dx * b.fx + dz * b.fz
          const localZ = -dx * b.fz + dz * b.fx
          const p = Math.min(4.28 + r - Math.abs(localX), 1.23 + r - Math.abs(localZ))
          if (p > best) best = p
        }
        for (const sv of stopVisuals) {
          const def = sv.stop.def
          const sx = def.roadX + def.rx * def.shelterOffset
          const sz = def.roadZ + def.rz * def.shelterOffset
          const dx = qx - sx, dz = qz - sz
          if (Math.abs(dx) > 5.5 || Math.abs(dz) > 5.5) continue
          const lx = dx * def.fx + dz * def.fz
          const lz = dx * def.rx + dz * def.rz
          if (!def.hasBuiltShelter) {
            // Back windscreen & posts (lz in [0.36, 0.66], lx in [-2.35, 2.35]).
            const backP = Math.min(2.35 + r - Math.abs(lx), 0.16 + r - Math.abs(lz - 0.51))
            if (backP > best) best = backP
            // Bench (lz in [0.09, 0.51], lx in [-1.42, 1.42]).
            const benchP = Math.min(1.42 + r - Math.abs(lx), 0.21 + r - Math.abs(lz - 0.30))
            if (benchP > best) best = benchP
          }
          // Electronic ETA sign pole.
          const poleX = def.hasBuiltShelter ? 0 : 3.5
          const poleZ = def.hasBuiltShelter ? 0 : -0.15
          const poleD = Math.hypot(lx - poleX, lz - poleZ)
          const poleP = 0.13 + r - poleD
          if (poleP > best) best = poleP
          // Visible waiting students standing on the platform.
          for (const w of sv.waiters) {
            if (!w.actor.root.visible) continue
            const wd = Math.hypot(lx - w.actor.root.position.x, lz - w.actor.root.position.z)
            const wp = 0.34 + r - wd
            if (wp > best) best = wp
          }
        }
        return best
      }
      const nextP = pen(x, z)
      if (fromX === undefined || fromZ === undefined) return nextP > 0
      return nextP > Math.max(1e-4, pen(fromX, fromZ))
    },
  }
}
