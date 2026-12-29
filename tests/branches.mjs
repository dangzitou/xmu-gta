// After npm run build. Each browser context starts with its own empty storage.
import assert from 'node:assert/strict'
import { withArrival } from './arrivalBrowser.mjs'

await withArrival(async ({k,tick,save,stored,restore,prompt,until}) => {
  const base = await save()
  const gate = {...base,x:10.25,z:19.95,lx:9.836,lz:20.27}
  for (const branch of ['decline','walk','cancel','accept']) {
    await restore(gate)
    await tick(45)
    assert.match(await prompt(),/阿芷/)
    if (branch==='decline') await k.press('q')
    if (branch==='cancel' || branch==='accept') {
      await k.press('e')
      assert.equal((await save()).status,0)
    }
    if (branch==='accept') {
      await k.press('v')
      await tick(10)
      await k.press('v')
      await until(async()=> (await save()).status===1,'offer')
      const committed = await save()
      assert.equal(committed.arrival.transferId,1)
      await k.press('q')
      await k.press('e')
      await until(async()=> !(await prompt()).includes('收手'),'release')
      assert.equal((await save()).arrival.transferId,1)
    }
    await k.down('Shift')
    await k.down('w')
    await tick(6)
    if (branch==='cancel') assert.equal((await save()).status,0,'W cancels before commit')
    await until(async()=> (await save()).z < -12,'pass gate',550,15)
    await k.up('w')
    await k.up('Shift')
    await tick(35)
    const a = await save()
    const accepted = branch==='accept'
    assert.deepEqual([a.status,a.helper,a.arrival.transferId],accepted?[1,0,1]:[2,-1,0])
    if (accepted) {
      assert.ok(a.people[0][1]<gate.people[0][1]-2,'helper followed')
      await k.down('s')
      await tick(68)
      await k.up('s')
      await k.press('l')
      assert.deepEqual(await stored(),a)
      await tick(3)
      const resumed = await save()
      assert.deepEqual([resumed.z,resumed.helper],[a.z,a.helper])
    }
    console.log(branch,a.status,a.helper,a.z)
  }
  // East gate turnstile edge at x=9.778 plus the 43 cm character radius.
  await restore({...gate,x:10.84,z:0,lx:10.426,lz:.32,status:2,helper:-1})
  await k.press('b')
  await k.press('b')
  await k.press('v')
  await k.down('a')
  await tick(120)
  await k.up('a')
  const wall=await save()
  assert.ok(wall.x >= 10.208 - 1e-6 && wall.x < 10.26, 'walk through wall '+wall.x)
  assert.ok(Math.abs(wall.z)<.001)
  await k.down('d')
  await until(async()=> (await save()).x > 10.6,'step away from plinth',75,5)
  await k.up('d')
  assert.ok((await save()).x > 10.6)
  await k.press('v')
})
