// The Sepang campus owns this document's only WebGL context.
import * as T from 'three'
import { finishFurong, musicApron, lightShore, bankRushes } from './sepangStage'
import { lakeReflection } from './sepangReflection'
import { dressBay, promenade, lakeFinish } from './sepangFinish'
import { groundTiles, sepangBatches } from './sepangBatches'
import { westGround } from './sepangWestGround'
import { compactSepang } from './sepangVisibility'
import {
  world,
  cam,
  sun,
  renderer,
  light,
  wetness,
  loader,
  prepare,
  sheet,
  texture,
  glow,
  sunshine,
  ambient,
  darkness,
  wetness as memorialRain,
} from './engine'
import { loadPlayer } from './player'
import { malaysiaLand as land } from './malaysiaTerrain'
import { plans, obstruction, floor, stops } from './sepangSite'
import { standSurfaces, lightStand } from './sepangStandLight'
import { installTransit } from './transit'
import { installSepangGuide } from './sepangGuide'
import { paintSigns, signGeometry, signLayout } from './sepangSigns'
import { installPauseMenu } from '../pauseMenu'
import { createMobileControls } from '../mobileControls'
import { formatMalaysiaMobilePrompt } from '../mobileInput'
import { illuminateSepang } from './sepangNight'
import { mountMemorial } from './sepangMemorial'
import './siming.css'

const memorialAsset = loader.loadAsync('/my/KahKee.glb')

// The previous landscape canvas must not keep innerWidth wide on rotation.
renderer.domElement.style.maxWidth = '100%'
const playerPromise = loadPlayer()
const campus = ['/my/CentralAxis.glb', '/my/LifeDorms.glb', '/my/AcademicSports.glb',
  '/my/ExchangeCentre.glb', '/my/Furong.glb']
const assets = Promise.all([...campus, '/XmuKit.glb'].map((url) => loader.loadAsync(url)))
const hud = document.querySelector('main')!
const lawn = promenade()
lightShore(lawn)
const terrain = groundTiles(lawn)
world.add(terrain)
const water = land.waters[0]
const outline = new T.Shape(water.points.map(([x, z]) => new T.Vector2(x, -z)))
const mirror = lakeReflection(water.level, darkness, wetness)
const ripples = lakeFinish(mirror.texture, darkness, mirror.strength)
const lake = new T.Mesh(new T.ShapeGeometry(outline), ripples)
lake.rotation.x = -Math.PI / 2
lake.position.y = water.level
lake.receiveShadow = true
world.add(lake, bankRushes(water))
const [models, player] = await Promise.all([assets, playerPromise])
const audience = musicApron(models[2].scene)
world.add(player.root)
const terraces = standSurfaces(models[2].scene)
const campusBatches = sepangBatches(
  models.map(({ scene }) => prepare(scene)),
  (m) => {
    if (m.name === 'CampusLamp') glow(m, 0xffcb80, 3)
    // The two raised inscriptions on A3 share a single brass material.
    if (m.name === 'CampusInsignia') glow(m, 0xffc269, 0.52)
    if (m.name === 'CampusGlass') {
      m.roughness = 0.24
      m.metalness = 0.34
      glow(m, 0xffcf95, 0.38)
    }
    if (m.name.startsWith('kit-')) {
      m.map = sheet(m.name, 1, 1, true, false)
      m.alphaTest = 0.34
      m.side = T.DoubleSide
      m.transparent = false
    }
    dressBay(m)
  },
)
for (const m of terraces) lightStand(m)
world.add(campusBatches.root)
const signs = signLayout(plans.flatMap((plan) => plan.labels))
const atlas = texture(signs.width, signs.height, (c) => paintSigns(c, signs))
const enamel = new T.MeshStandardMaterial({ map: atlas, emissiveMap: atlas, roughness: 0.56 })
glow(enamel, 0xffdc9c, 1.12)
const panels = new T.Mesh(signGeometry(signs), enamel)
panels.receiveShadow = panels.castShadow = true
world.add(panels)
const drops = new Float32Array(1500 * 6)
for (let i = 0; i < drops.length; i += 6) {
  const x = Math.random() * 56 - 28,
    y = Math.random() * 38 - 19,
    z = Math.random() * 56 - 28
  drops.set([x, y, z, x + 0.14, y - 0.68, z], i)
}
finishFurong(audience)
finishFurong(models[campus.length - 1].scene)
mirror.prepare(models.slice(0, campus.length).map(({ scene }) => scene))
const falling = new T.BufferGeometry()
falling.setAttribute('position', new T.BufferAttribute(drops, 3))
const rain = new T.LineSegments(
  falling,
  new T.LineBasicMaterial({ color: 0xc6e2ff, opacity: 0.35, transparent: true, depthWrite: false }),
)
world.add(rain)
world.add(westGround(terrain))
const memorial = (await memorialAsset).scene
const updateMemorial = mountMemorial(memorial, darkness, memorialRain)
world.add(memorial)
compactSepang(campusBatches.root, cam, sun.shadow.camera)
const desktopPrompt = 'WASD 步行　拖动转向　滚轮调整距离　T 天气　H 隐藏界面　M 接驳'
hud.className = 'siming malaysia'
hud.innerHTML =
  '<header>雪邦 · 马来西亚分校<small>主校门原点　/　校园漫游</small></header><aside><button id="weather"></button></aside><nav aria-label="校园位置"></nav><footer>' +
  desktopPrompt +
  '</footer>'
const footer = hud.querySelector('footer')!
let lastPrompt = desktopPrompt
document.querySelector('.credit')?.append(' · Copernicus GLO-30')
const transit = installTransit('malaysia', renderer, world, floor)
const weather = document.getElementById('weather')!
let x = 0,
  z = 0,
  angle = 0,
  pitch = 0,
  distance = 4.9,
  mode = 0
function conditions(next: number) {
  mode = next
  weather.textContent = ['晴天', '阵雨', '夜晚'][mode] + ' ↻'
  rain.visible = mode === 1
  lawn.roughness = mode === 1 ? 0.48 : 0.97
}
weather.onclick = () => conditions((mode + 1) % 3)
conditions(0)
const buttons = stops.map(([label, a, b, heading, tilt]) => {
  const button = document.createElement('button')
  button.textContent = label
  button.onclick = () => {
    x = a
    z = b
    angle = heading
    pitch = tilt
    for (const other of buttons) other.setAttribute('aria-pressed', String(button === other))
  }
  hud.querySelector('nav')!.append(button)
  return button
})
buttons[0].click()
const keys = new Set<string>()
const canvas = renderer.domElement
const MY_WEATHER = ['晴天', '阵雨', '夜晚']
let mouseDrag: { id: number; x: number; y: number } | null = null
function resetInput() {
  keys.clear()
  mobile.reset()
  mouseDrag = null
}
const guide = installSepangGuide({
  hud,
  position: () => ({ x, z, angle }),
  paused: () => pauseMenu.isOpen(),
  resetInput,
  visit(index) {
    buttons[index].click()
    buttons[index].scrollIntoView({ block: 'nearest', inline: 'nearest' })
  },
})
const pauseMenu = installPauseMenu({
  campus: 'malaysia',
  getWeatherLabel: () => MY_WEATHER[mode % 3] ?? '晴天',
  onOpen: resetInput,
  onCycleWeather: () => {
    conditions((mode + 1) % 3)
    return MY_WEATHER[mode]
  },
  onRespawn: () => {
    buttons[0]?.click()
  },
  onExit: () => {
    location.href = location.pathname
  },
})
const mobile = createMobileControls({
  campus: 'malaysia',
  lookCanvas: canvas,
  enableLook: () => !pauseMenu.isOpen() && !guide.open,
  onLookDelta: (dx, dy) => {
    angle += dx * 0.0056
    pitch = T.MathUtils.clamp(pitch - dy * 0.0048, -0.75, 0.94)
  },
  onPinchDelta: (delta) => {
    distance = T.MathUtils.clamp(distance - delta * 0.018, 1.4, 12)
  },
})
window.addEventListener('keydown', (e) => {
  if (pauseMenu.isOpen() || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return
  keys.add(e.code)
  if (e.code === 'KeyH') {
    hud.hidden = !hud.hidden
    pauseMenu.syncHudHidden(Boolean(hud.hidden))
  }
  if (e.code === 'KeyT') conditions((mode + 1) % 3)
  if (/^Digit[1-9]$/.test(e.code)) buttons[+e.key - 1]?.click()
})
window.addEventListener('keyup', (e) => keys.delete(e.code))
window.addEventListener('blur', resetInput)
canvas.style.touchAction = 'none'
canvas.onpointerdown = (e) => {
  if (e.pointerType !== 'mouse' || pauseMenu.isOpen()) return
  mouseDrag = { id: e.pointerId, x: e.clientX, y: e.clientY }
  canvas.setPointerCapture(e.pointerId)
}
canvas.onpointermove = (e) => {
  if (e.pointerType !== 'mouse' || pauseMenu.isOpen() || !mouseDrag || e.pointerId !== mouseDrag.id) return
  const dx = e.clientX - mouseDrag.x
  const dy = e.clientY - mouseDrag.y
  mouseDrag.x = e.clientX
  mouseDrag.y = e.clientY
  angle += dx * 0.004
  pitch = T.MathUtils.clamp(pitch - dy * 0.004, -0.75, 0.94)
}
canvas.onpointerup = (e) => {
  if (mouseDrag?.id === e.pointerId) mouseDrag = null
}
canvas.onpointercancel = (e) => {
  if (mouseDrag?.id === e.pointerId) mouseDrag = null
}
canvas.onwheel = (e) => {
  if (!pauseMenu.isOpen()) distance = T.MathUtils.clamp(distance + e.deltaY * 0.005, 1.4, 12)
}
// Build after the rain buffers so the weather keeps its random sequence.
const evening = illuminateSepang(models.map(({ scene }) => scene), lawn, darkness, player.root)
world.add(evening.lamps)
sunshine.set(-0.65, 1.35, 0.54).normalize()
let last = 0
renderer.setAnimationLoop((ms) => {
  pauseMenu.syncHudHidden(Boolean(hud.hidden))
  const paused = pauseMenu.isOpen() || guide.open
  mobile.setHidden(Boolean(hud.hidden) || paused)
  if (paused) {
    last = ms
    return
  }
  const dt = Math.max(0, Math.min(0.1, (ms - last) / 1000))
  last = ms
  const stick = mobile.getStick()
  const f = T.MathUtils.clamp(+keys.has('KeyW') - +keys.has('KeyS') + stick.forward, -1, 1),
    s = T.MathUtils.clamp(+keys.has('KeyD') - +keys.has('KeyA') + stick.side, -1, 1)
  const running = keys.has('ShiftLeft') || (stick.active && stick.sprinting)
  const speed = running ? 5 : 2.35
  const nextPrompt = mobile.isActive() ? formatMalaysiaMobilePrompt() : desktopPrompt
  if (nextPrompt !== lastPrompt) {
    footer.textContent = lastPrompt = nextPrompt
  }
  const stride = (speed * dt) / Math.max(1, Math.hypot(f, s))
  const a = Math.cos(angle),
    b = Math.sin(angle)
  const u = x + stride * (f * a - s * b),
    v = z + stride * (f * b + s * a)
  const oldX = x,
    oldZ = z
  if (!obstruction(u, z) && Math.abs(floor(u, z) - floor(x, z)) < 0.35) x = u
  if (!obstruction(x, v) && Math.abs(floor(x, v) - floor(x, z)) < 0.35) z = v
  const y = floor(x, z)
  player.root.position.set(x, y, z)
  player.root.rotation.y = Math.PI / 2 - angle - Math.atan2(s, f)
  player.pose(ms * 0.001, dt, Math.hypot(x - oldX, z - oldZ) / Math.max(dt, 0.001), false, false)
  const eye = new T.Vector3(x, y + 1.64, z)
  const direction = new T.Vector3(a * Math.cos(pitch), Math.sin(pitch), b * Math.cos(pitch))
  let reach = 0.38
  for (let i = 0.4; i <= distance; i += 0.16) {
    const q = eye.clone().addScaledVector(direction, -i)
    const ground = floor(q.x, q.z)
    // The final camera height clamp keeps the sightline above eye level.
    if (q.y < ground + 0.22 || obstruction(q.x, q.z, 0.16, Math.max(eye.y, q.y) - ground)) break
    reach = i
  }
  cam.position.copy(eye).addScaledVector(direction, -reach)
  cam.position.y = Math.max(cam.position.y, y + 1.75)
  cam.lookAt(eye.clone().addScaledVector(direction, 6))
  light(mode, ms / 1000, evening.sky)
  evening.lamps.visible = mode === 2
  ambient.intensity = [1.4, 1.18, 0.68][mode]
  transit(x, z)
  updateMemorial(cam.position)
  if (rain.visible) {
    rain.position.copy(cam.position)
    for (let i = 1; i < drops.length; i += 6) {
      drops[i] -= dt * 27
      if (drops[i] < -19) drops[i] += 38
      drops[i + 3] = drops[i] - 0.68
    }
    falling.attributes.position.needsUpdate = true
  }
  campusBatches.update(cam.position)
  mirror.update(cam, renderer)
  renderer.render(world, cam)
})
