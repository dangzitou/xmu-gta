import * as T from 'three'
import { world } from './engine'
import { classmate, type StudentPose } from './cast'
import { cycle } from './transport'

export type SpawnZoneId = 'east-gate' | 'red-tent' | 'sports' | 'dewang'

export type GameSession = {
  mode: 'solo' | 'online'
  nickname: string
  spawnId?: SpawnZoneId
  wsUrl?: string
}

export type AssignedSpawn = {
  id: string
  label: string
  x: number
  z: number
  yaw: number
}

type PlayerSnapshot = {
  id: string
  name: string
  seatSeed?: number
  x: number
  y: number
  z: number
  yaw: number
  speed: number
  ride: boolean
  busId: string | null
  mode: number
}

type RemoteActor = {
  id: string
  name: string
  root: T.Group
  actor: ReturnType<typeof classmate>
  bike: T.Group
  pose: StudentPose
  tag: T.Sprite
  tagCanvas: HTMLCanvasElement
  tagTex: T.CanvasTexture
  lastTagKey: string
  lastAnimAt: number
  targetX: number
  targetY: number
  targetZ: number
  targetYaw: number
  x: number
  y: number
  z: number
  yaw: number
  speed: number
  ride: boolean
  busId: string | null
}

const RENDER_RADIUS = 220
const TAG_RADIUS = 78
const FAR_ANIM_RADIUS = 56
const SEND_INTERVAL_S = 0.095
const IDLE_HEARTBEAT_S = 2.0

function r2(v: number) {
  return Math.round(v * 100) / 100
}

function paintNameTag(canvas: HTMLCanvasElement, name: string, status: '' | 'bike' | 'bus') {
  const c = canvas.getContext('2d')!
  c.clearRect(0, 0, canvas.width, canvas.height)
  const badge = status === 'bike' ? ' · 骑行' : status === 'bus' ? ' · 公交中' : ''
  const label = name + badge
  c.font = 'bold 28px "PingFang SC","Noto Sans CJK SC",system-ui,sans-serif'
  const w = Math.min(canvas.width - 16, Math.max(128, Math.ceil(c.measureText(label).width) + 46))
  const x = (canvas.width - w) / 2
  const y = 10
  const h = 48
  c.fillStyle = status === 'bus' ? 'rgba(11, 102, 128, 0.90)' : 'rgba(14, 24, 34, 0.86)'
  c.beginPath()
  c.roundRect(x, y, w, h, 24)
  c.fill()
  c.strokeStyle = status === 'bus' ? 'rgba(122, 232, 200, 0.8)' : 'rgba(255, 198, 82, 0.78)'
  c.lineWidth = 3
  c.stroke()
  c.fillStyle = status === 'bus' ? '#9bf5dd' : '#ffffff'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(label, canvas.width / 2, y + h / 2 + 1, w - 26)
}

function makeOnlineHud(selfName: string) {
  const box = document.createElement('div')
  box.style.cssText =
    'position:fixed;top:92px;right:3%;z-index:8;pointer-events:auto;font:13px system-ui,-apple-system,sans-serif;color:#fff;text-shadow:none;'
  const pill = document.createElement('button')
  pill.type = 'button'
  pill.style.cssText =
    'display:flex;align-items:center;gap:7px;padding:7px 12px;border-radius:4px;border:1px solid rgba(255,206,103,.42);background:rgba(12,16,26,.84);backdrop-filter:blur(12px);color:#fff;font:600 12.5px system-ui,sans-serif;cursor:pointer;'
  const dot = document.createElement('span')
  dot.style.cssText = 'width:8px;height:8px;border-radius:50%;background:#4be2a8;box-shadow:0 0 8px #4be2a8;'
  const text = document.createElement('span')
  text.textContent = `连接联机频道… · ${selfName}`
  pill.append(dot, text)

  const panel = document.createElement('div')
  panel.style.cssText =
    'display:none;margin-top:6px;padding:10px 12px;min-width:190px;max-height:240px;overflow:auto;border-radius:4px;border:1px solid rgba(255,255,255,.16);background:rgba(10,14,24,.92);backdrop-filter:blur(14px);'
  pill.onclick = () => {
    panel.style.display = panel.style.display === 'none' ? 'block' : 'none'
  }
  box.append(pill, panel)
  document.body.append(box)

  return {
    setStatus(online: boolean, names: string[], room: number, roomCapacity: number, totalOnline: number, hidden: boolean) {
      box.style.display = hidden ? 'none' : 'block'
      dot.style.background = online ? '#4be2a8' : '#ff7266'
      dot.style.boxShadow = online ? '0 0 8px #4be2a8' : '0 0 8px #ff7266'
      const chan = room > 0 ? `频道 #${room} · ` : ''
      const totalSuffix = totalOnline > names.length ? `（全服 ${totalOnline} 人）` : ''
      text.textContent = online ? `${chan}${names.length}/${roomCapacity} 人 · ${selfName}` : '联机已断开'
      panel.replaceChildren()
      if (online) {
        const hdr = document.createElement('div')
        hdr.style.cssText = 'padding-bottom:6px;margin-bottom:6px;border-bottom:1px solid rgba(255,255,255,.12);font-size:11px;color:#ffc888;letter-spacing:.06em;'
        hdr.textContent = `当前频道 #${room} · ${names.length}/${roomCapacity} 人${totalSuffix}`
        panel.append(hdr)
      }
      for (const n of names) {
        const row = document.createElement('div')
        row.style.cssText = 'padding:3px 0;font-size:12.5px;color:' + (n === selfName ? '#ffcf6b' : '#e8eef2') + ';'
        row.textContent = n === selfName ? `${n}（我）` : n
        panel.append(row)
      }
    },
    destroy() {
      box.remove()
    },
  }
}

export function defaultWsUrl() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${proto}//${location.host}/ws`
}

export type MultiplayerHandle = {
  connected: () => boolean
  update: (
    t: number,
    dt: number,
    self: { x: number; y: number; z: number; yaw: number; speed: number; ride: boolean; busId: string | null; mode: number },
    hudHidden: boolean,
  ) => string | undefined
  destroy: () => void
}

export function createMultiplayer(
  session: GameSession | undefined,
  studentsTemplate: T.Group | undefined,
  onSpawn?: (sp: AssignedSpawn) => void,
): MultiplayerHandle {
  if (!session || session.mode !== 'online' || typeof WebSocket === 'undefined' || typeof document === 'undefined') {
    return {
      connected: () => false,
      update: () => undefined,
      destroy: () => {},
    }
  }

  const wsUrl = session.wsUrl || defaultWsUrl()
  const hud = makeOnlineHud(session.nickname)
  const remotes = new Map<string, RemoteActor>()
  let ws: WebSocket | null = null
  let isConnected = false
  let room = 1
  let roomCapacity = 28
  let totalOnline = 1
  let pendingToast: string | undefined
  let lastSend = -99
  let lastSentState = { x: 1e9, y: 1e9, z: 1e9, yaw: 1e9, speed: 0, ride: false, busId: null as string | null, mode: 0 }
  let destroyed = false
  let lastHudHidden = false

  function refreshHud() {
    const names = [session!.nickname, ...[...remotes.values()].map((r) => r.name)]
    hud.setStatus(isConnected, names, room, roomCapacity, Math.max(totalOnline, names.length), lastHudHidden)
  }

  function applyState(st: any) {
    const r = remotes.get(st.id)
    if (!r) return
    r.targetX = st.x
    r.targetY = st.y
    r.targetZ = st.z
    r.targetYaw = st.yaw
    r.speed = st.speed
    r.ride = Boolean(st.ride)
    r.busId = st.busId || null
  }

  function addRemote(p: PlayerSnapshot) {
    if (!studentsTemplate || remotes.has(p.id)) return
    const root = new T.Group()
    root.name = `RemotePlayer_${p.id}`
    const seed = (p.seatSeed ?? Math.abs([...p.id].reduce((a, ch) => a + ch.charCodeAt(0), 0))) % 72
    const actor = classmate(seed, studentsTemplate, false)
    const bike = cycle().g
    bike.visible = p.ride
    root.add(actor.root, bike)

    const tagCanvas = document.createElement('canvas')
    tagCanvas.width = 448
    tagCanvas.height = 68
    const status: '' | 'bike' | 'bus' = p.busId ? 'bus' : p.ride ? 'bike' : ''
    paintNameTag(tagCanvas, p.name, status)
    const tagTex = new T.CanvasTexture(tagCanvas)
    tagTex.colorSpace = T.SRGBColorSpace
    const tagMat = new T.SpriteMaterial({ map: tagTex, transparent: true, depthTest: false })
    const tag = new T.Sprite(tagMat)
    tag.scale.set(2.45, 0.37, 1)
    tag.position.set(0, 2.18, 0)
    tag.renderOrder = 10
    root.add(tag)

    root.position.set(p.x, p.y, p.z)
    world.add(root)
    remotes.set(p.id, {
      id: p.id,
      name: p.name,
      root,
      actor,
      bike,
      pose: { turn: 0, air: 0, vertical: 0, gaze: 0 },
      tag,
      tagCanvas,
      tagTex,
      lastTagKey: p.name + status,
      lastAnimAt: -1,
      targetX: p.x,
      targetY: p.y,
      targetZ: p.z,
      targetYaw: p.yaw,
      x: p.x,
      y: p.y,
      z: p.z,
      yaw: p.yaw,
      speed: p.speed,
      ride: p.ride,
      busId: p.busId,
    })
  }

  function removeRemote(id: string) {
    const r = remotes.get(id)
    if (!r) return
    r.root.removeFromParent()
    r.tagTex.dispose()
    ;(r.tag.material as T.Material).dispose()
    remotes.delete(id)
  }

  const startJoin = (self: { x: number; y: number; z: number; yaw: number; speed: number; ride: boolean; busId: string | null; mode: number }) => {
    try {
      ws = new WebSocket(wsUrl)
    } catch {
      pendingToast = '联机服务器暂不可用，当前为本地漫游'
      refreshHud()
      return
    }
    ws.onopen = () => {
      if (destroyed) return
      ws!.send(JSON.stringify({
        type: 'join',
        name: session.nickname,
        spawnId: session.spawnId || 'east-gate',
        x: r2(self.x),
        y: r2(self.y),
        z: r2(self.z),
        yaw: r2(self.yaw),
        speed: r2(self.speed),
        ride: self.ride,
        busId: self.busId,
        mode: self.mode,
      }))
    }
    ws.onmessage = (ev) => {
      if (destroyed) return
      let msg: any
      try { msg = JSON.parse(String(ev.data)) } catch { return }
      if (msg.type === 'welcome') {
        isConnected = true
        room = Number(msg.room) || 1
        roomCapacity = Number(msg.roomCapacity) || 28
        totalOnline = Number(msg.online) || 1
        if (msg.spawn && onSpawn) onSpawn(msg.spawn as AssignedSpawn)
        for (const pl of msg.players || []) addRemote(pl)
        const spLabel = msg.spawn?.label ? ` · 出生点：${msg.spawn.label}` : ''
        pendingToast = `已进入频道 #${room}（在线 ${msg.roomOnline ?? totalOnline} 人${spLabel}）`
        refreshHud()
      } else if (msg.type === 'join_error') {
        pendingToast = msg.message || '昵称已被占用，请刷新重试'
        isConnected = false
        refreshHud()
      } else if (msg.type === 'join' && msg.player) {
        totalOnline = Number(msg.online) || totalOnline + 1
        addRemote(msg.player)
        pendingToast = `${msg.player.name} 加入了校园`
        refreshHud()
      } else if (msg.type === 'states' && Array.isArray(msg.list)) {
        for (const st of msg.list) applyState(st)
      } else if (msg.type === 'state' && remotes.has(msg.id)) {
        applyState(msg)
      } else if (msg.type === 'leave') {
        totalOnline = Number(msg.online) || Math.max(1, totalOnline - 1)
        removeRemote(msg.id)
        if (msg.name) pendingToast = `${msg.name} 离开了校园`
        refreshHud()
      }
    }
    ws.onclose = () => {
      if (destroyed) return
      if (isConnected) pendingToast = '联机连接已断开，已切回本地漫游'
      isConnected = false
      refreshHud()
    }
    ws.onerror = () => {
      if (destroyed) return
      isConnected = false
      refreshHud()
    }
  }

  let started = false
  const onUnload = () => {
    try { ws?.close() } catch {}
  }
  window.addEventListener('beforeunload', onUnload)

  return {
    connected: () => isConnected,
    update(t, dt, self, hudHidden) {
      if (hudHidden !== lastHudHidden) {
        lastHudHidden = hudHidden
        refreshHud()
      }
      if (!started) {
        started = true
        startJoin(self)
      }
      // 10 Hz delta-compressed send; idle players only emit a 0.5 Hz keepalive
      if (isConnected && ws && ws.readyState === WebSocket.OPEN && t - lastSend >= SEND_INTERVAL_S) {
        const moved =
          Math.hypot(self.x - lastSentState.x, self.z - lastSentState.z) >= 0.03 ||
          Math.abs(self.y - lastSentState.y) >= 0.03 ||
          Math.abs(self.yaw - lastSentState.yaw) >= 0.025 ||
          Math.abs(self.speed - lastSentState.speed) >= 0.15 ||
          self.ride !== lastSentState.ride ||
          self.busId !== lastSentState.busId ||
          self.mode !== lastSentState.mode
        if (moved || t - lastSend >= IDLE_HEARTBEAT_S) {
          lastSend = t
          lastSentState = {
            x: r2(self.x),
            y: r2(self.y),
            z: r2(self.z),
            yaw: r2(self.yaw),
            speed: r2(self.speed),
            ride: self.ride,
            busId: self.busId,
            mode: self.mode,
          }
          ws.send(JSON.stringify({ type: 'state', ...lastSentState }))
        }
      }
      const k = Math.min(1, dt * 11)
      for (const r of remotes.values()) {
        r.x += (r.targetX - r.x) * k
        r.y += (r.targetY - r.y) * k
        r.z += (r.targetZ - r.z) * k
        let dy = r.targetYaw - r.yaw
        while (dy > Math.PI) dy -= Math.PI * 2
        while (dy < -Math.PI) dy += Math.PI * 2
        r.yaw += dy * k

        const dPeer = Math.hypot(r.x - self.x, r.z - self.z)
        const visible = dPeer <= RENDER_RADIUS
        r.root.visible = visible
        if (!visible) continue

        const inBus = !!r.busId
        r.actor.root.visible = !inBus
        r.bike.visible = !inBus && r.ride
        r.root.position.set(r.x, r.y, r.z)
        r.root.rotation.y = r.yaw
        if (!inBus && (dPeer <= FAR_ANIM_RADIUS || t - r.lastAnimAt >= 0.09)) {
          r.lastAnimAt = t
          r.pose.seat = r.ride ? new T.Vector3(0, 0.84, -0.14) : undefined
          r.pose.uprightSeat = r.ride
          r.actor.pose(t, Math.abs(r.speed), false, false, undefined, undefined, r.pose)
        }
        r.tag.visible = dPeer <= TAG_RADIUS
        if (r.tag.visible) {
          const status: '' | 'bike' | 'bus' = inBus ? 'bus' : r.ride ? 'bike' : ''
          const tagKey = r.name + status
          if (tagKey !== r.lastTagKey) {
            paintNameTag(r.tagCanvas, r.name, status)
            r.tagTex.needsUpdate = true
            r.lastTagKey = tagKey
          }
          r.tag.position.y = inBus ? 3.55 : r.ride ? 2.45 : 2.18
        }
      }
      const msg = pendingToast
      pendingToast = undefined
      return msg
    },
    destroy() {
      destroyed = true
      window.removeEventListener('beforeunload', onUnload)
      try { ws?.close() } catch {}
      for (const id of [...remotes.keys()]) removeRemote(id)
      hud.destroy()
    },
  }
}
