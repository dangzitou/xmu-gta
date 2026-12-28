// The Sepang campus owns this document's only WebGL context.
import * as T from 'three'
import { dressBay, promenade, lakeFinish } from './sepangFinish'
import { groundTiles, sepangBatches } from './sepangBatches'
import {
  world,
  cam,
  renderer,
  light,
  loader,
  prepare,
  sheet,
  texture,
  glow,
  sunshine,
  ambient,
} from './engine'
import { loadPlayer } from './player'
import { malaysiaLand as land } from './malaysiaTerrain'
import { plans, obstruction, floor, stops } from './sepangSite'
import { installTransit } from './transit'
import { installPauseMenu } from '../pauseMenu'
import './siming.css'

const playerPromise = loadPlayer()
const campus = ['/my/CentralAxis.glb', '/my/LifeDorms.glb', '/my/AcademicSports.glb']
const assets = Promise.all([...campus, '/XmuKit.glb'].map((url) => loader.loadAsync(url)))
const hud = document.querySelector('main')!
const lawn = promenade()
world.add(groundTiles(lawn))
const water = land.waters[0]
const outline = new T.Shape(water.points.map(([x, z]) => new T.Vector2(x, -z)))
const ripples = lakeFinish()
const lake = new T.Mesh(new T.ShapeGeometry(outline), ripples)
lake.rotation.x = -Math.PI / 2
lake.position.y = water.level
lake.receiveShadow = true
world.add(lake)
const [models, player] = await Promise.all([assets, playerPromise])
world.add(player.root)
const campusBatches = sepangBatches(
  models.map(({ scene }) => prepare(scene)),
  (m) => {
    if (m.name === 'CampusLamp') glow(m, 0xffcb80, 3)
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
world.add(campusBatches.root)
for (const plan of plans)
  for (const [code, x, z, y] of plan.labels) {
    if (String(code).includes('_')) continue
    const text =
      code === 'XMUM'
        ? 'XIAMEN UNIVERSITY MALAYSIA'
        : code === 'D6'
          ? 'D6   ·   CAFÉ'
          : code === 'A3'
            ? 'A3   ·   LIBRARY'
            : code
    const sign = texture(768, 96, (c) => {
      c.fillStyle = '#133442'
      c.fillRect(0, 0, 768, 96)
      c.fillStyle = '#ffe7ad'
      c.textAlign = 'center'
      c.font = '600 62px sans-serif'
      c.fillText(String(text), 384, 72, 736)
    })
    const panel = new T.Mesh(
      new T.PlaneGeometry(code === 'XMUM' ? 15 : 5.8, 0.83),
      new T.MeshBasicMaterial({ map: sign }),
    )
    panel.rotation.y = -Math.PI / 2
    panel.position.set(+x, +y, +z)
    world.add(panel)
  }
const drops = new Float32Array(1500 * 6)
for (let i = 0; i < drops.length; i += 6) {
  const x = Math.random() * 56 - 28,
    y = Math.random() * 38 - 19,
    z = Math.random() * 56 - 28
  drops.set([x, y, z, x + 0.14, y - 0.68, z], i)
}
const falling = new T.BufferGeometry()
falling.setAttribute('position', new T.BufferAttribute(drops, 3))
const rain = new T.LineSegments(
  falling,
  new T.LineBasicMaterial({ color: 0xc6e2ff, opacity: 0.35, transparent: true, depthWrite: false }),
)
world.add(rain)
hud.className = 'siming'
hud.innerHTML =
  '<header>雪邦 · 马来西亚分校<small>主校门原点　/　校园漫游</small></header><aside><button id="weather"></button></aside><nav aria-label="校园位置"></nav><footer>WASD 步行　拖动转向　滚轮调整距离　T 天气　H 隐藏界面　M 接驳</footer>'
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
const MY_WEATHER = ['晴天', '阵雨', '夜晚']
const pauseMenu = installPauseMenu({
  campus: 'malaysia',
  getWeatherLabel: () => MY_WEATHER[mode % 3] ?? '晴天',
  onOpen: () => keys.clear(),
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
window.addEventListener('blur', () => keys.clear())
const canvas = renderer.domElement
canvas.style.touchAction = 'none'
canvas.onpointerdown = (e) => {
  if (!pauseMenu.isOpen()) canvas.setPointerCapture(e.pointerId)
}
canvas.onpointermove = (e) => {
  if (pauseMenu.isOpen() || !canvas.hasPointerCapture(e.pointerId)) return
  angle += e.movementX * 0.004
  pitch = T.MathUtils.clamp(pitch - e.movementY * 0.004, -0.75, 0.94)
}
canvas.onwheel = (e) => {
  if (!pauseMenu.isOpen()) distance = T.MathUtils.clamp(distance + e.deltaY * 0.005, 1.4, 12)
}
sunshine.set(-0.65, 1.35, 0.54).normalize()
let last = 0
renderer.setAnimationLoop((ms) => {
  pauseMenu.syncHudHidden(Boolean(hud.hidden))
  if (pauseMenu.isOpen()) {
    last = ms
    return
  }
  const dt = Math.max(0, Math.min(0.1, (ms - last) / 1000))
  last = ms
  const f = +keys.has('KeyW') - +keys.has('KeyS'),
    s = +keys.has('KeyD') - +keys.has('KeyA')
  const speed = keys.has('ShiftLeft') ? 5 : 2.35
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
    if (obstruction(q.x, q.z, 0.16) || q.y < floor(q.x, q.z) + 0.22) break
    reach = i
  }
  cam.position.copy(eye).addScaledVector(direction, -reach)
  cam.position.y = Math.max(cam.position.y, y + 1.75)
  cam.lookAt(eye.clone().addScaledVector(direction, 6))
  light(mode, ms / 1000)
  ambient.intensity = [1.4, 1.18, 0.42][mode]
  transit(x, z)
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
  renderer.render(world, cam)
})
