// Zero-dependency Node.js 22 HTTP + RFC-6455 WebSocket relay server for XMU GTA multiplayer.
// Runs on 127.0.0.1:3001 behind Nginx (/ws and /api/). Enforces global unique nicknames,
// auto-sharded channels (rooms), 10 Hz AOI-culled batched broadcasts, slow-socket backpressure,
// and anti-stacking dispersed campus spawn slots.
import http from 'node:http'
import crypto from 'node:crypto'
import { URL } from 'node:url'

const WS_MAGIC = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
const MAX_PAYLOAD = 8192
const DEFAULT_ROOM_CAPACITY = 28
const MAX_ROOMS = 10
const DEFAULT_AOI_RADIUS = 260
const DEFAULT_TICK_MS = 100
const MAX_WRITE_BUFFER = 65536
const CONTROL_RE = /[\u0000-\u001f\u007f<>]/

/** Curated open-plaza Xiang'an spawn zones with non-overlapping candidate slots (1 unit = 1 m). */
export const SPAWN_PRESETS = {
  'east-gate': {
    id: 'east-gate',
    label: '东门广场',
    yaw: 0,
    slots: [
      [10.84, 26.35], [13.4, 26.0], [16.0, 26.4], [18.6, 26.0],
      [12.0, 23.6], [14.8, 23.4], [17.4, 23.8], [20.0, 23.6],
      [11.4, 28.8], [14.2, 28.6], [16.8, 29.0], [19.4, 28.6],
      [13.0, 21.6], [15.8, 21.6], [18.4, 21.8], [21.0, 26.2],
    ],
  },
  'red-tent': {
    id: 'red-tent',
    label: '报到红棚',
    yaw: 0,
    slots: [
      [10.8, -48.5], [12.4, -50.2], [10.4, -52.5], [12.2, -54.5],
      [10.6, -56.8], [12.4, -58.8], [10.4, -61.0], [12.2, -63.0],
      [9.4, -50.5], [9.4, -54.8], [9.4, -59.0], [9.4, -63.2],
    ],
  },
  sports: {
    id: 'sports',
    label: '一期操场',
    yaw: 0,
    slots: [
      [10.8, -136.0], [12.5, -138.0], [10.6, -140.5], [12.4, -142.8],
      [10.8, -145.0], [12.5, -147.2], [10.6, -149.5], [12.4, -151.6],
      [9.4, -138.2], [9.4, -142.8], [9.4, -147.2], [9.4, -151.4],
    ],
  },
  dewang: {
    id: 'dewang',
    label: '德旺图书馆',
    yaw: -Math.PI / 2,
    slots: [
      [-269.0, -848.0], [-269.0, -844.5], [-269.0, -851.5], [-266.2, -846.2],
      [-266.2, -849.8], [-272.2, -846.0], [-272.2, -850.0], [-269.0, -841.0],
      [-269.0, -855.0], [-266.0, -842.5], [-266.0, -853.5], [-272.2, -842.5],
    ],
  },
}

/** Validate and normalize a player nickname (2..16 chars, no control chars or angle brackets). */
export function validateNickname(raw) {
  if (typeof raw !== 'string') {
    return { ok: false, reason: 'invalid', message: '昵称格式无效' }
  }
  const name = raw.trim().replace(/\s+/g, ' ')
  const chars = [...name].length
  if (chars < 2) {
    return { ok: false, reason: 'short', message: '昵称至少需要 2 个字符' }
  }
  if (chars > 16) {
    return { ok: false, reason: 'long', message: '昵称最多 16 个字符' }
  }
  if (CONTROL_RE.test(name)) {
    return { ok: false, reason: 'chars', message: '昵称不能包含特殊控制字符或 < >' }
  }
  return { ok: true, name, normalized: name.toLowerCase() }
}

/** Pick the clearest spawn slot in the requested campus plaza so joining players never stack. */
export function allocateSpawn(peers, rawPresetId) {
  const key = typeof rawPresetId === 'string' && Object.prototype.hasOwnProperty.call(SPAWN_PRESETS, rawPresetId)
    ? rawPresetId
    : 'east-gate'
  const preset = SPAWN_PRESETS[key]
  if (!peers.length) {
    const [x, z] = preset.slots[0]
    return { id: preset.id, label: preset.label, x, z, yaw: preset.yaw }
  }
  let bestSlot = preset.slots[0]
  let bestClearance = -1
  for (const slot of preset.slots) {
    let minD = Infinity
    for (const p of peers) {
      const d = Math.hypot(slot[0] - p.state.x, slot[1] - p.state.z)
      if (d < minD) minD = d
    }
    if (minD > bestClearance) {
      bestClearance = minD
      bestSlot = slot
    }
  }
  // If every curated slot is already occupied nearby, nudge subtly along an open radial offset
  let [x, z] = bestSlot
  if (bestClearance < 1.35) {
    const ang = (peers.length * 2.399963) % (Math.PI * 2)
    x = r2(x + Math.cos(ang) * 1.4)
    z = r2(z + Math.sin(ang) * 1.4)
  }
  return { id: preset.id, label: preset.label, x, z, yaw: preset.yaw }
}

function encodeWsFrame(opcode, payloadBuf) {
  const len = payloadBuf.length
  let header
  if (len < 126) {
    header = Buffer.alloc(2)
    header[0] = 0x80 | opcode
    header[1] = len
  } else if (len < 65536) {
    header = Buffer.alloc(4)
    header[0] = 0x80 | opcode
    header[1] = 126
    header.writeUInt16BE(len, 2)
  } else {
    header = Buffer.alloc(10)
    header[0] = 0x80 | opcode
    header[1] = 127
    header.writeBigUInt64BE(BigInt(len), 2)
  }
  return Buffer.concat([header, payloadBuf])
}

function clampNum(v, lo, hi, fallback = 0) {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback
}

function r2(v) {
  return Math.round(v * 100) / 100
}

function sanitizeState(msg) {
  return {
    x: r2(clampNum(msg.x, -4000, 4000, 0)),
    y: r2(clampNum(msg.y, -100, 500, 0)),
    z: r2(clampNum(msg.z, -4000, 4000, 0)),
    yaw: r2(clampNum(msg.yaw, -1000, 1000, 0)),
    speed: r2(clampNum(msg.speed, -10, 30, 0)),
    ride: Boolean(msg.ride),
    busId: typeof msg.busId === 'string' && msg.busId.length <= 24 ? msg.busId : null,
    mode: clampNum(msg.mode, 0, 2, 0) | 0,
  }
}

export function createMultiplayerServer(opts = {}) {
  const roomCapacity = Math.max(2, Number(opts.roomCapacity) || DEFAULT_ROOM_CAPACITY)
  const maxClients = roomCapacity * MAX_ROOMS
  const aoiRadius = Math.max(20, Number(opts.aoiRadius) || DEFAULT_AOI_RADIUS)
  const aoiSq = aoiRadius * aoiRadius
  const tickMs = Math.max(20, Number(opts.tickMs) || DEFAULT_TICK_MS)

  /** @type {Map<string, any>} */
  const clients = new Map()
  /** @type {Map<string, string>} normalizedName -> clientId */
  const usedNames = new Map()
  /** @type {Map<number, Set<any>>} roomId -> Set<client> */
  const rooms = new Map()

  function getRoom(roomId) {
    let set = rooms.get(roomId)
    if (!set) {
      set = new Set()
      rooms.set(roomId, set)
    }
    return set
  }

  function assignRoom() {
    for (let id = 1; id <= MAX_ROOMS; id++) {
      const set = rooms.get(id)
      if (!set || set.size < roomCapacity) return id
    }
    return -1
  }

  function roomSummary() {
    const out = []
    for (const [id, set] of [...rooms.entries()].sort((a, b) => a[0] - b[0])) {
      if (set.size > 0) out.push({ id, online: set.size, capacity: roomCapacity })
    }
    return out
  }

  function sendJson(client, obj, dropOnBackpressure = false) {
    if (client.closed || client.socket.destroyed) return
    if (dropOnBackpressure && client.socket.writableLength > MAX_WRITE_BUFFER) return
    try {
      client.socket.write(encodeWsFrame(0x1, Buffer.from(JSON.stringify(obj))))
    } catch {
      dropClient(client)
    }
  }

  function broadcastRoom(roomId, obj, exceptId = null) {
    const set = rooms.get(roomId)
    if (!set || !set.size) return
    const frame = encodeWsFrame(0x1, Buffer.from(JSON.stringify(obj)))
    for (const c of set) {
      if (c.id === exceptId || c.closed || c.socket.destroyed || !c.name) continue
      try {
        c.socket.write(frame)
      } catch {
        dropClient(c)
      }
    }
  }

  function roomPeers(roomId, exceptId = null) {
    const set = rooms.get(roomId)
    if (!set) return []
    const list = []
    for (const c of set) {
      if (c.name && !c.closed && c.id !== exceptId) {
        list.push({ id: c.id, name: c.name, seatSeed: c.seatSeed, ...c.state })
      }
    }
    return list
  }

  function onlineList() {
    const list = []
    for (const c of clients.values()) {
      if (c.name && !c.closed) list.push({ id: c.id, name: c.name, room: c.room, ...c.state })
    }
    return list
  }

  function dropClient(client) {
    if (client.closed) return
    client.closed = true
    clients.delete(client.id)
    if (client.room > 0) {
      const set = rooms.get(client.room)
      if (set) {
        set.delete(client)
        if (!set.size) rooms.delete(client.room)
      }
    }
    if (client.normalizedName && usedNames.get(client.normalizedName) === client.id) {
      usedNames.delete(client.normalizedName)
    }
    try {
      client.socket.destroy()
    } catch {}
    if (client.name && client.room > 0) {
      const roomSet = rooms.get(client.room)
      broadcastRoom(client.room, {
        type: 'leave',
        id: client.id,
        name: client.name,
        room: client.room,
        roomOnline: roomSet ? roomSet.size : 0,
        online: onlineList().length,
      })
    }
  }

  function handleMessage(client, rawText) {
    let msg
    try {
      msg = JSON.parse(rawText)
    } catch {
      return
    }
    if (!msg || typeof msg !== 'object') return

    if (msg.type === 'join') {
      if (client.name) {
        const others = roomPeers(client.room, client.id)
        sendJson(client, {
          type: 'welcome',
          id: client.id,
          name: client.name,
          room: client.room,
          roomCapacity,
          roomOnline: others.length + 1,
          online: onlineList().length,
          seatSeed: client.seatSeed,
          spawn: client.spawn,
          players: others,
        })
        return
      }
      const totalOnline = onlineList().length
      const roomId = assignRoom()
      if (totalOnline >= maxClients || roomId < 0) {
        sendJson(client, { type: 'join_error', reason: 'full', message: '当前在线频道已满，请稍后再试' })
        return
      }
      const check = validateNickname(msg.name)
      if (!check.ok) {
        sendJson(client, { type: 'join_error', reason: check.reason, message: check.message })
        return
      }
      if (usedNames.has(check.normalized)) {
        sendJson(client, { type: 'join_error', reason: 'taken', message: '该昵称已被使用，请换一个不同的昵称' })
        return
      }

      const roomSet = getRoom(roomId)
      const spawn = allocateSpawn([...roomSet], msg.spawnId)
      client.name = check.name
      client.normalizedName = check.normalized
      client.room = roomId
      client.spawn = spawn
      client.seatSeed = crypto.randomInt(0, 72)
      client.state = sanitizeState({
        ...msg,
        x: typeof msg.x === 'number' && msg.preservePos ? msg.x : spawn.x,
        z: typeof msg.z === 'number' && msg.preservePos ? msg.z : spawn.z,
        yaw: typeof msg.yaw === 'number' && msg.preservePos ? msg.yaw : spawn.yaw,
      })
      client.dirty = false
      roomSet.add(client)
      usedNames.set(check.normalized, client.id)

      const others = roomPeers(roomId, client.id)
      const nextTotal = totalOnline + 1
      sendJson(client, {
        type: 'welcome',
        id: client.id,
        name: client.name,
        room: roomId,
        roomCapacity,
        roomOnline: roomSet.size,
        online: nextTotal,
        seatSeed: client.seatSeed,
        spawn,
        players: others,
      })
      broadcastRoom(roomId, {
        type: 'join',
        room: roomId,
        roomOnline: roomSet.size,
        online: nextTotal,
        player: { id: client.id, name: client.name, seatSeed: client.seatSeed, ...client.state },
      }, client.id)
      return
    }

    if (msg.type === 'state' && client.name) {
      const now = Date.now()
      if (now - client.lastStateAt < 65) return
      client.lastStateAt = now
      client.state = sanitizeState(msg)
      client.dirty = true
    }
  }

  // 10 Hz batched AOI broadcast per room (cuts O(N^2) packet storm & bandwidth by >70%)
  const flushStates = () => {
    for (const set of rooms.values()) {
      if (set.size < 2) {
        for (const c of set) c.dirty = false
        continue
      }
      const dirty = []
      for (const c of set) {
        if (c.dirty && c.name && !c.closed) {
          dirty.push(c)
          c.dirty = false
        }
      }
      if (!dirty.length) continue
      for (const recipient of set) {
        if (!recipient.name || recipient.closed || recipient.socket.destroyed) continue
        if (recipient.socket.writableLength > MAX_WRITE_BUFFER) continue
        const rx = recipient.state.x
        const rz = recipient.state.z
        const batch = []
        for (const src of dirty) {
          if (src.id === recipient.id) continue
          const dx = src.state.x - rx
          const dz = src.state.z - rz
          if (dx * dx + dz * dz <= aoiSq) {
            batch.push({ id: src.id, ...src.state })
          }
        }
        if (batch.length) {
          sendJson(recipient, { type: 'states', list: batch }, true)
        }
      }
    }
  }
  const tickTimer = setInterval(flushStates, tickMs)
  tickTimer.unref()

  function jsonRes(res, status, data) {
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    })
    res.end(JSON.stringify(data))
  }

  const server = http.createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1')
    if (url.pathname === '/api/health') {
      const list = onlineList()
      return jsonRes(res, 200, {
        ok: true,
        online: list.length,
        roomCapacity,
        maxClients,
        rooms: roomSummary(),
      })
    }
    if (url.pathname === '/api/online') {
      const list = onlineList()
      return jsonRes(res, 200, {
        ok: true,
        online: list.length,
        rooms: roomSummary(),
        names: list.map((p) => p.name),
      })
    }
    if (url.pathname === '/api/check-name') {
      const check = validateNickname(url.searchParams.get('name') || '')
      if (!check.ok) {
        return jsonRes(res, 200, { ok: false, available: false, reason: check.reason, message: check.message })
      }
      if (usedNames.has(check.normalized)) {
        return jsonRes(res, 200, { ok: true, available: false, reason: 'taken', message: '该昵称已被使用，请换一个不同的昵称', normalized: check.normalized })
      }
      return jsonRes(res, 200, { ok: true, available: true, name: check.name, normalized: check.normalized })
    }
    jsonRes(res, 404, { ok: false, message: 'Not Found' })
  })

  server.on('upgrade', (req, socket) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1')
    if (url.pathname !== '/ws') {
      socket.destroy()
      return
    }
    const key = req.headers['sec-websocket-key']
    if (typeof key !== 'string' || !key.length) {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n')
      socket.destroy()
      return
    }
    const accept = crypto.createHash('sha1').update(key + WS_MAGIC).digest('base64')
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
    )
    socket.setNoDelay(true)

    const client = {
      id: crypto.randomUUID().slice(0, 12),
      socket,
      name: '',
      normalizedName: '',
      room: 0,
      spawn: null,
      seatSeed: 0,
      state: sanitizeState({}),
      dirty: false,
      lastStateAt: 0,
      alive: true,
      closed: false,
      buffer: Buffer.alloc(0),
    }
    clients.set(client.id, client)

    socket.on('data', (chunk) => {
      client.alive = true
      client.buffer = Buffer.concat([client.buffer, chunk])
      while (client.buffer.length >= 2 && !client.closed) {
        const b0 = client.buffer[0]
        const b1 = client.buffer[1]
        const opcode = b0 & 0x0f
        const masked = (b1 & 0x80) !== 0
        let len = b1 & 0x7f
        let offset = 2
        if (!masked) {
          dropClient(client)
          return
        }
        if (len === 126) {
          if (client.buffer.length < 4) return
          len = client.buffer.readUInt16BE(2)
          offset = 4
        } else if (len === 127) {
          if (client.buffer.length < 10) return
          const bigLen = client.buffer.readBigUInt64BE(2)
          if (bigLen > BigInt(MAX_PAYLOAD)) {
            dropClient(client)
            return
          }
          len = Number(bigLen)
          offset = 10
        }
        if (len > MAX_PAYLOAD) {
          dropClient(client)
          return
        }
        if (client.buffer.length < offset + 4 + len) return
        const mask = client.buffer.subarray(offset, offset + 4)
        const data = Buffer.from(client.buffer.subarray(offset + 4, offset + 4 + len))
        client.buffer = client.buffer.subarray(offset + 4 + len)
        for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3]

        if (opcode === 0x8) {
          try { socket.write(encodeWsFrame(0x8, Buffer.alloc(0))) } catch {}
          dropClient(client)
          return
        }
        if (opcode === 0x9) {
          try { socket.write(encodeWsFrame(0xa, data)) } catch {}
          continue
        }
        if (opcode === 0xa) {
          client.alive = true
          continue
        }
        if (opcode === 0x1) {
          handleMessage(client, data.toString('utf8'))
        }
      }
    })

    socket.on('close', () => dropClient(client))
    socket.on('error', () => dropClient(client))
    socket.on('end', () => dropClient(client))
  })

  const pingTimer = setInterval(() => {
    for (const c of [...clients.values()]) {
      if (!c.alive) {
        dropClient(c)
        continue
      }
      c.alive = false
      try {
        c.socket.write(encodeWsFrame(0x9, Buffer.alloc(0)))
      } catch {
        dropClient(c)
      }
    }
  }, 25000)
  pingTimer.unref()

  server.on('close', () => {
    clearInterval(pingTimer)
    clearInterval(tickTimer)
  })
  return { server, clients, rooms, usedNames, onlineList }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.PORT || 3001)
  const host = process.env.HOST || '127.0.0.1'
  const { server } = createMultiplayerServer()
  server.listen(port, host, () => {
    console.log(`[xmu-gta-mp] listening on http://${host}:${port} (ws: /ws)`)
  })
}
