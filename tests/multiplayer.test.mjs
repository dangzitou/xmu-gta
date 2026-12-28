import assert from 'node:assert/strict'
import test from 'node:test'
import { allocateSpawn, createMultiplayerServer, SPAWN_PRESETS, validateNickname } from '../server/index.mjs'

function openWs(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url)
    const queue = []
    const waiters = []
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data))
      if (waiters.length) waiters.shift()(msg)
      else queue.push(msg)
    })
    const next = (type, timeoutMs = 2500) => new Promise((res, rej) => {
      const pull = () => {
        for (let i = 0; i < queue.length; i++) {
          if (!type || queue[i].type === type) {
            return res(queue.splice(i, 1)[0])
          }
        }
        const timer = setTimeout(() => rej(new Error(`timeout waiting for ${type}`)), timeoutMs)
        waiters.push((item) => {
          clearTimeout(timer)
          if (!type || item.type === type) res(item)
          else pull()
        })
      }
      pull()
    })
    ws.addEventListener('open', () => resolve({ ws, next, send: (o) => ws.send(JSON.stringify(o)) }), { once: true })
    ws.addEventListener('error', (e) => reject(e), { once: true })
  })
}

test('validateNickname enforces length and safe characters', () => {
  assert.equal(validateNickname('').ok, false)
  assert.equal(validateNickname('a').ok, false)
  assert.equal(validateNickname('a'.repeat(17)).ok, false)
  assert.equal(validateNickname('<script>').ok, false)
  assert.equal(validateNickname('  嘉庚晚风  ').name, '嘉庚晚风')
})

test('allocateSpawn disperses players cleanly across curated campus plazas', () => {
  const peers = []
  const placed = []
  for (let i = 0; i < 6; i++) {
    const sp = allocateSpawn(peers, 'east-gate')
    assert.equal(sp.id, 'east-gate')
    for (const prev of placed) {
      assert.ok(Math.hypot(sp.x - prev.x, sp.z - prev.z) >= 2.0, 'joining players must not stack')
    }
    placed.push(sp)
    peers.push({ state: { x: sp.x, z: sp.z } })
  }
  const dewang = allocateSpawn([], 'dewang')
  assert.equal(dewang.id, 'dewang')
  assert.ok(dewang.x < -200 && dewang.z < -800)
  assert.ok(Object.keys(SPAWN_PRESETS).length >= 4)
})

test('multiplayer relay enforces unique nicknames, batched 10Hz AOI sync, room sharding, and frees names on leave', async () => {
  const { server } = createMultiplayerServer({ roomCapacity: 2, aoiRadius: 120, tickMs: 40 })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const { port } = server.address()
  const base = `http://127.0.0.1:${port}`
  const wsUrl = `ws://127.0.0.1:${port}/ws`

  try {
    const a = await openWs(wsUrl)
    a.send({ type: 'join', name: '嘉庚晚风', spawnId: 'east-gate' })
    const wa = await a.next('welcome')
    assert.equal(wa.name, '嘉庚晚风')
    assert.equal(wa.room, 1)
    assert.equal(wa.online, 1)
    assert.equal(wa.spawn.id, 'east-gate')

    // HTTP pre-check rejects duplicate (case-insensitive)
    const chk = await fetch(`${base}/api/check-name?name=${encodeURIComponent('嘉庚晚风')}`).then((r) => r.json())
    assert.equal(chk.available, false)
    assert.equal(chk.reason, 'taken')

    // Second socket tries duplicate name -> rejected
    const b = await openWs(wsUrl)
    b.send({ type: 'join', name: '嘉庚晚风', spawnId: 'east-gate' })
    const err = await b.next('join_error')
    assert.equal(err.reason, 'taken')

    // Unique name joins Room #1 at a dispersed non-overlapping East Gate slot
    b.send({ type: 'join', name: '敬贤车神', spawnId: 'east-gate' })
    const wb = await b.next('welcome')
    assert.equal(wb.room, 1)
    assert.equal(wb.online, 2)
    assert.equal(wb.players.length, 1)
    assert.ok(Math.hypot(wb.spawn.x - wa.spawn.x, wb.spawn.z - wa.spawn.z) >= 2.0)
    const joinEv = await a.next('join')
    assert.equal(joinEv.player.name, '敬贤车神')

    // Third player auto-shards into Room #2 when Room #1 hits roomCapacity (2)
    const c = await openWs(wsUrl)
    c.send({ type: 'join', name: '德旺学霸', spawnId: 'dewang' })
    const wc = await c.next('welcome')
    assert.equal(wc.room, 2)
    assert.equal(wc.online, 3)
    assert.equal(wc.players.length, 0)
    assert.equal(wc.spawn.id, 'dewang')

    // Global nickname uniqueness still applies across different channels
    const d = await openWs(wsUrl)
    d.send({ type: 'join', name: '德旺学霸', spawnId: 'sports' })
    const derr = await d.next('join_error')
    assert.equal(derr.reason, 'taken')
    d.ws.close()

    // Batched state relay reaches nearby peer in same room
    b.send({ type: 'state', x: 14.234, y: 0.1, z: 24.567, yaw: 1.2, speed: 4.5, ride: true, busId: null, mode: 0 })
    const batch = await a.next('states')
    assert.equal(batch.list.length, 1)
    assert.equal(batch.list[0].x, 14.23)
    assert.equal(batch.list[0].z, 24.57)
    assert.equal(batch.list[0].ride, true)

    // AOI culling: moving beyond 120m drops unnecessary state packets to peer A
    await new Promise((r) => setTimeout(r, 80))
    b.send({ type: 'state', x: -300, y: 0, z: -850, yaw: 0, speed: 5, ride: false, busId: null, mode: 0 })
    let leaked = false
    try {
      await a.next('states', 140)
      leaked = true
    } catch {}
    assert.equal(leaked, false, 'out-of-AOI movement must be culled')

    // Disconnect frees nickname so a new client can claim it
    a.ws.close()
    const lv = await b.next('leave')
    assert.equal(lv.name, '嘉庚晚风')
    const chkFree = await fetch(`${base}/api/check-name?name=${encodeURIComponent('嘉庚晚风')}`).then((r) => r.json())
    assert.equal(chkFree.available, true)
    b.ws.close()
    c.ws.close()
  } finally {
    await new Promise((r) => server.close(r))
  }
})
