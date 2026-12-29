// Evaluate the packed skinned actors with the production IK, without a WebGL context.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Bone, Box3, BufferGeometry, Euler, Float32BufferAttribute, Group, Quaternion, Skeleton, SkinnedMesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { createServer } from 'vite'
import { contactParts, soleSamples } from './contactSamples.mjs'

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const server = await createServer({
  configFile: false, envDir: false, server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  plugins: [{
    name: 'cast-motion',
    load(id) {
      if (id.endsWith('/src/scene/engine.ts'))
        return "import {PerspectiveCamera} from 'three';export const cam=new PerspectiveCamera(),loader={}"
    },
  }],
})

// Track actual sole vertices on both shoes. In stance, follow the previous
// frame's lowest vertex as weight transfers from the heel to the forefoot.
function shoe(root, side) {
  const { sole, vertex } = soleSamples(root,side)
  let prev, slip = 0
  const stats = { contacts: 0, slip: 0, floor: Infinity, lift: 0 }
  function sample(ground) {
    let y = Infinity, index
    for (const i of sole) {
      const p = vertex(i)
      const height = p.y - (ground ? ground(p.x, p.z) : 0)
      if (height < y) { y = height; index = i }
    }
    stats.floor = Math.min(stats.floor, y)
    stats.lift = Math.max(stats.lift, y)
    if (y > .002) {
      prev = undefined
    } else {
      if (prev) {
        const p = vertex(prev.index)
        slip += Math.hypot(p.z - prev.z, p.x - prev.x)
        stats.slip = Math.max(stats.slip, slip)
      } else {
        slip = 0
        stats.contacts++
      }
      const { x, z } = vertex(index)
      prev = { index, x, z }
    }
    return y
  }
  return { sample, stats }
}

// A shoe with only blended toe/heel weights, a split hand and a decoy
// mesh must work in either order. No single primary weight identifies them.
function verifyContactSampling() {
  const group = new Group()
  const joints = ['calf','FootR','ToeR','little','RingR'].map(key => {
    const joint = new Bone()
    joint.name = 'Sample_' + key
    return joint
  })
  joints[3].userData.contactRegion = 'handR'
  const skeleton = new Skeleton(joints)
  for (const [a,b] of [[1,2],[3,4],[1,2],[3,4],[0,0]]) {
    const geometry = new BufferGeometry()
    const attr = values => new Float32BufferAttribute(Array(12).fill(values).flat(),values.length)
    geometry.setAttribute('position',attr([0,0,0]))
    geometry.setAttribute('skinIndex',attr([0,a,b,0]))
    geometry.setAttribute('skinWeight',attr([.42,.30,.28,0]))
    const mesh = new SkinnedMesh(geometry)
    mesh.bind(skeleton)
    group.add(mesh)
  }
  for (let pass = 0; pass < 2; pass++) {
    assert.equal(soleSamples(group,'R').sole.length,24)
    assert.equal(contactParts(group,'hand','R').length,2)
    assert.throws(()=>contactParts(group,'hand','L'),/missing skinned hand/)
    group.children.reverse()
  }
}
verifyContactSampling()

try {
  const load = name => server.ssrLoadModule('/src/scene/' + name + '.ts')
  const { cam, loader: engine } = await load('engine')
  engine.loadAsync = async url => {
    const b = await readFile('public' + url)
    return loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '')
  }
  const { loadPlayer } = await load('player')
  const { human, bag } = await load('cast')
  const player = await loadPlayer()
  assert.ok(player.root.getObjectByName('Arrival_Near'), 'exercise the published student')
  const student = { root: player.root, pose: (t, ...args) => player.pose(t, 1/60, ...args) }
  const luggage = bag()
  luggage.retract(.039 / .298)
  const rail = new Vector3(), palm = new Vector3()
  const { arrivalCast, loadWelcome, welcomeActor, rollCase, gripYaw } = await load('arrival')
  const level = (x, z) => .12*x + .18*z
  const scene = new Group()
  const arrivals = arrivalCast(scene, () => {}, level)
  const { helpers } = arrivals
  // Only the crossing student shares the arrivals controller. The two
  // sidewalk loops and sports grounds are managed by the student system.
  assert.equal(scene.children.length, 5)
  assert.equal(arrivals.pedestrian.root.parent,scene)
  const crossingLeg=arrivals.pedestrian.root.getObjectByName('CampusA_ThighL')
  const standing=crossingLeg.quaternion.clone()
  arrivals.animate(0,-1,-1,student.root,luggage.grip,true,true)
  arrivals.animate(.1,-1,-1,student.root,luggage.grip,true)
  assert.ok(standing.angleTo(crossingLeg.quaternion)>.03)
  const actors = [student, ...helpers]
  let gripError = 0, maxSlip = 0, minY = Infinity
  for (const actor of actors) {
    const { root, pose } = actor
    const left = root.getObjectByName('PalmGrip')
    for (const speed of actor === student ? [0, 1.72, 4.55] : [0, 1.72, 2.25, 4.1]) {
      root.position.z = 0
      cam.position.z = -4
      pose(-1, 0, false, false)
      const feet = ['L','R'].map(s => shoe(root, s))
      let flight = 0
      for (let i = 0; i < 240; i++) {
        const t = i/60
        root.position.z = speed*t
        cam.position.z = root.position.z - 4
        luggage.root.position.set(.414, 0, root.position.z - .32)
        root.worldToLocal(luggage.grip.getWorldPosition(rail))
        pose(t, speed, false, true, undefined, rail)
        root.updateMatrixWorld(true)
        gripError = Math.max(gripError, left.getWorldPosition(palm).distanceTo(luggage.grip.getWorldPosition(rail)))
        if (Math.min(feet[0].sample(), feet[1].sample()) > .002) flight++
      }
      const slip = Math.max(...feet.map(f => f.stats.slip))
      maxSlip = Math.max(maxSlip, slip)
      minY = Math.min(minY, ...feet.map(f => f.stats.floor))
      if (speed <= 1.72) assert.equal(flight, 0, 'continuous support while walking')
      if (speed > 4) assert.ok(flight > 30 && flight < 130, 'flight during running')
      for (const { stats } of feet) {
        assert.ok(Math.abs(stats.floor) < .0005, 'each sole touches without sinking')
        assert.ok(stats.slip < .004, 'horizontal drift per stance')
        if (speed === 0) assert.ok(stats.lift < .001 && stats.slip < .001)
        else assert.ok(stats.lift > .06 && stats.contacts >= 4 && stats.contacts <= 10)
      }
      if (actor === student && speed > 4) {
        const curl = key => Math.abs(root.getObjectByName('CampusB_Curl'+key).rotation.z)
        assert.ok(curl('R') > .5 && curl('R') < .85)
        // A handle rests inside bent fingertips. A fist here intersected
        // the bar. See gripSurface.mjs for the loaded mesh measurements.
        const fold = root.getObjectByName('CampusB_FoldL').rotation.z
        const thumb = root.getObjectByName('CampusB_ThumbL').rotation.y
        assert.ok(curl('L') > .25 && curl('L') < .4 && fold < -.95 && thumb < -.65)
      }
      console.log(root.name, speed, { flight, slip })
    }
    // Cross the reach boundary, take the handle, then let it go again.
    // Run with a sideways-facing owner out beyond the far animation cutoff.
    root.position.set(7, .14, -52)
    root.rotation.y = .92
    cam.position.set(0, 0, 0)
    const away = new Vector3(2, .917, -.227), held = new Vector3(.414, .917, -.227)
    const previous = new Vector3()
    for (let i = 0; i <= 60; i++) {
      const inReach = i >= 12 && i < 42
      pose(6+i/60, 0, false, i < 42, undefined, inReach ? held : away)
      root.worldToLocal(left.getWorldPosition(palm))
      if (i < 12 || i === 60) assert.ok(palm.x < .35)
      if (i >= 24 && i < 42) assert.ok(palm.distanceTo(held) < .001)
      if (i) assert.ok(palm.distanceTo(previous) < .08, 'continuous hand-off')
      previous.copy(palm)
    }
  }
  student.root.position.set(0,0,0)
  student.root.rotation.y = 0
  cam.position.set(0,0,-4)
  // Hit a wall at different points in the sprint. The body stops at the wall,
  // but neither wrist nor ankle should teleport to the standing pose.
  let maxJointStep = 0
  const joints = ['HandL','HandR','FootL','FootR'].map(s => student.root.getObjectByName('CampusB_' + s))
  for (let phase = 0; phase < 32; phase++) {
    const prev = joints.map(() => new Vector3())
    for (let i = 0; i < 36; i++) {
      student.pose(phase/32+i/60, i < 4 ? 4.55 : 0, false, false)
      joints.forEach((joint, j) => {
        joint.getWorldPosition(palm)
        if (i) maxJointStep = Math.max(maxJointStep, prev[j].distanceTo(palm))
        if (i === 35 && j >= 2) assert.ok(Math.abs(palm.y - .09) < .005)
        prev[j].copy(palm)
      })
    }
  }
  assert.ok(maxJointStep < .1)
  student.pose(5,0,false,false)
  const shoes = ['L','R'].map(s => shoe(student.root, s))
  const grip = student.root.getObjectByName('PalmGrip')
  const right = student.root.getObjectByName('CampusB_HandR')
  // Both objects share the same bike frame. The rider leans over the bars.
  // Check the loaded pack against the fully retracted case, including its trim.
  luggage.retract(1)
  rollCase(luggage.root,student.root,0,0,1/60,()=>0,true,false,false)
  const shell = new Box3().setFromObject(luggage.root,true)
  const mesh = student.root.getObjectByName('Arrival_Near')
  let clearance = Infinity
  let pedalError = 0, barError = 0
  for (let i = 0; i < 360; i++) {
    const a = i*Math.PI/180
    student.pose(6+i/60,4.55,false,false,a)
    student.root.updateMatrixWorld(true)
    if (i%30 === 0) {
      for (let j = 0; j < mesh.geometry.attributes.position.count; j++) {
        const p = mesh.getVertexPosition(j, palm).applyMatrix4(mesh.matrixWorld)
        if (p.y > shell.min.y && p.y < shell.max.y && p.x > shell.min.x && p.x < shell.max.x)
          clearance = Math.min(clearance, p.z - shell.max.z)
      }
    }
    for (const s of [1,-1]) {
      // Highest of the four rotating corners of the 35×80 mm pedal.
      let top = -Infinity
      for (const y of [-.0175, .0175]) for (const z of [-.04, .04])
        top = Math.max(top, .34 + (s*.16+y)*Math.cos(a) - z*Math.sin(a))
      pedalError = Math.max(pedalError, Math.abs(shoes[s>0?0:1].sample()-top))
      const foot = joints[s>0?2:3].getWorldPosition(palm)
      assert.ok(Math.abs(foot.x - s*.167) < .001 && Math.abs(foot.z+.066 - s*.16*Math.sin(a)) < .001)
      if (s>0) grip.getWorldPosition(palm)
      else right.localToWorld(palm.copy(grip.position).setX(-grip.position.x))
      barError = Math.max(barError, palm.distanceTo(rail.set(s*.293,1.09,.267)))
    }
  }
  console.log({ clearance })
  assert.ok(clearance > .008 && clearance < .08, 'clearance on the rear rack')
  assert.ok(gripError < .001 && barError < .001 && pedalError < .001)
  console.log({ gripError, maxSlip, minY, pedalError, barError, maxJointStep })

  const idle = { air: 0, vertical: 0, turn: 0, gaze: 0 }
  let minForearm = Infinity, wristStep = 0, slopeError = 0
  for (const { root, pose } of actors) {
    root.position.set(0,0,0)
    root.rotation.y = 0
    const prefix = root === student.root ? 'CampusB' : root.name.split(' ')[0]
    const elbow = root.getObjectByName(prefix + '_ForeR')
    const wrist = root.getObjectByName(prefix + '_HandR')
    const q = new Quaternion()
    for (let i = 0; i < 180; i++) {
      pose(i/60, 0, i >= 18 && i < 125, false, undefined, undefined, idle)
      elbow.getWorldPosition(rail)
      wrist.getWorldPosition(palm)
      // Front projection must still show the forearm midway through the lift.
      minForearm = Math.min(minForearm, Math.hypot(rail.x-palm.x, rail.y-palm.y))
      if (i) wristStep = Math.max(wristStep, q.angleTo(wrist.quaternion))
      if (i >= 48 && i < 125) assert.ok(palm.y > 1.35 && palm.z > .08)
      q.copy(wrist.quaternion)
    }
    for (const sign of [-1,1]) {
      const ground = (x,z) => sign*(.12*x-.18*z)
      pose(-1, 0, false, false)
      const feet = ['L','R'].map(s => shoe(root,s))
      rail.set(.414, .917 + ground(.414,-.32), -.227)
      const hand = root.getObjectByName('PalmGrip')
      for (let i = 0; i < 240; i++) {
        pose(i/60, 1.72, false, true, undefined, rail,
          { ...idle, ground, turn: 4*Math.cos(i/10), gaze: .8*Math.sin(i/60) })
        root.updateMatrixWorld(true)
        const y = Math.min(feet[0].sample(ground), feet[1].sample(ground))
        slopeError = Math.max(slopeError, Math.abs(y))
        assert.ok(hand.getWorldPosition(palm).distanceTo(rail) < .001)
      }
    }
  }
  assert.ok(minForearm > .18 && wristStep < .36 && slopeError < .001)
  console.log({ minForearm, wristStep, slopeError })

  const hips = student.root.getObjectByName('CampusB_Pelvis')
  const head = student.root.getObjectByName('CampusB_Head')
  const chest = student.root.getObjectByName('CampusB_Chest')
  const previous = new Quaternion()
  const angles = bone => new Euler().setFromQuaternion(bone.getWorldQuaternion(new Quaternion()).normalize(), 'YXZ')
  let headStep = 0
  for (let i = 0; i < 110; i++) {
    const speed = Math.max(0, Math.min(4.55, (i-3)/6, (94-i)/6))
    const turn = i > 28 && i < 48 ? 3 : i >= 48 && i < 69 ? -3 : 0
    const gaze = i < 12 ? 0 : i < 60 ? .9 : -.9
    student.pose(i/60, speed, false, false, undefined, undefined, { ...idle, turn, gaze })
    const facing = head.getWorldQuaternion(new Quaternion()).normalize()
    if (i) headStep = Math.max(headStep, previous.angleTo(facing))
    previous.copy(facing)
    if (i === 20) assert.ok(angles(chest).x > .13)
    if (i === 40) assert.ok(angles(chest).z < -.08 && angles(head).y > .8)
    if (i === 60) assert.ok(angles(chest).z > .08)
    if (i === 90) assert.ok(angles(chest).x < -.04 && angles(head).y < -.7)
  }
  assert.ok(headStep < .12)

  // Integrate the same takeoff and gravity used in game.ts. The physics
  // root translates independently, so sample leg tuck relative to the root.
  let contactError = 0
  for (const speed of [0,1.72,4.55]) {
    let vertical = 4, air = 0, landed = 0, compression = 0
    student.pose(2,0,false,false,undefined,undefined,{ ...idle,reset:true })
    for (let i = 0; i <= 80; i++) {
      if (i) {
        vertical -= 11/60
        air = Math.max(0,air+vertical/60)
        if (air === 0) { vertical = 0; landed ||= i }
      }
      student.pose(2+i/60, speed, false, false, undefined, undefined,
        { ...idle, air, vertical, reset: i === 0 })
      student.root.updateMatrixWorld(true)
      const low = Math.min(shoes[0].sample(), shoes[1].sample())
      if (air > .65) assert.ok(low > .1 && low < .23)
      if (landed === i && i > 0) contactError = Math.max(contactError, Math.abs(low))
      if (landed && i < landed+10) compression = Math.max(compression, .929-hips.position.y)
      if (i === 50) assert.ok(compression > .08)
      if (i === 50 && speed > 0) {
        student.pose(2+i/60, 0, false, false, undefined, undefined, { ...idle, reset:true })
        assert.ok(hips.position.y > .92, 'loading clears the impact')
      }
      if (i === 75 && speed === 0) assert.ok(hips.position.y > .92, 'landing settles without a reset')
    }
  }
  assert.ok(contactError < .001)
  console.log({ headStep, contactError })

  // Exercise the gameplay wiring as well as the underlying contact solver.
  // The second helper faces across the grade, testing the ground transform.
  cam.position.set(0,0,3)
  const probes = helpers.map(({root,pose}, i) => {
    root.rotation.y = i * Math.PI/2
    root.position.set(0,0,0)
    pose(0,0,false,false)
    arrivals.stride[i] = 1.72
    return ['L','R'].map(side => shoe(root,side))
  })
  let helperError = 0
  for (let i = 0; i < 120; i++) {
    arrivals.animate(1 + i/60, -1, -1, student.root, luggage.grip, false, i === 0)
    for (const [j, {root}] of helpers.entries()) {
      root.updateMatrixWorld(true)
      const edge = Math.min(...probes[j].map(foot => foot.sample(level)))
      helperError = Math.max(helperError, Math.abs(edge))
    }
  }
  console.log({ helperError })
  assert.ok(helperError < .001, 'volunteers follow terrain through the gameplay roster')

  // The near model has six facial controls and two pack hinges.
  const joint = key => student.root.getObjectByName('CampusB_' + key)
  student.pose(0,0,false,false,undefined,undefined,{...idle,reset:true})
  const corner = joint('SmileL').position.clone()
  const brow = joint('BrowR').position.clone()
  const oldEye = joint('EyeL').rotation.y
  student.pose(1/60,0,true,false,undefined,undefined,{...idle,gaze:.8})
  assert.ok(joint('EyeL').rotation.y > oldEye && joint('EyeR').rotation.y > 0)
  let maxRoll = 0, maxPull = 0
  for (let i = 2; i <= 60; i++) {
    student.pose(i/60,1.72,true,false,undefined,undefined,{...idle,turn:2,gaze:.8})
    maxRoll = Math.max(maxRoll,Math.abs(joint('Pack').rotation.z))
    maxPull = Math.max(maxPull,Math.abs(joint('Pull').rotation.z))
    assert.ok(Math.abs(joint('EyeL').rotation.y)<.23)
  }
  assert.ok(maxRoll>.01 && maxRoll<.033 && maxPull>.1 && maxPull<.48)
  assert.ok(joint('SmileL').position.y - corner.y > .003)
  assert.ok(joint('BrowR').position.y - brow.y > .001)
  student.pose(2,0,false,false,undefined,undefined,{...idle,reset:true})
  assert.ok(joint('SmileL').position.distanceTo(corner)<1e-6)
  assert.equal(joint('Pack').rotation.z,0)
  assert.equal(joint('Pull').rotation.z,0)
  const loadOriginal = engine.loadAsync
  engine.loadAsync = async url => {
    assert.equal(url, '/char/Arrival.glb')
    throw new Error('Offline costume')
  }
  const fallback = await loadPlayer()
  assert.ok(fallback.root.getObjectByName('CampusB_Near'))
  fallback.pose(0,1/60,1.72,false,true)
  engine.loadAsync = async () => { throw Error('Offline volunteer') }
  assert.equal(await loadWelcome(), undefined)
  const { scene: damaged } = await loadOriginal('/char/Welcome.glb')
  damaged.getObjectByName('WelcomeA_BrowR').name = 'wrong-joint'
  assert.throws(() => welcomeActor(damaged), /Missing volunteer joint/)
  engine.loadAsync = async () => ({ scene: damaged })
  assert.equal(await loadWelcome(), undefined)
  engine.loadAsync = loadOriginal
  const welcome = await loadWelcome()
  assert.ok(welcome?.root.getObjectByName('Zhi_Near'))
  for (const [j,distance] of [3,9,22,4].entries()) {
    cam.position.set(0,0,distance)
    welcome.pose(1+j/60,1.2,true,false)
    const visible = ['Near','Middle','Far'].filter(tier => welcome.root.getObjectByName('Zhi_'+tier).visible)
    assert.deepEqual(visible,[['Near','Middle','Far','Near'][j]])
  }

  // Transfer between actors facing opposite directions and retake the
  // case. A single frame must not reverse the shell or the raised rail.
  const a = new Group(), b = new Group(), box = luggage.root
  a.position.set(-.51,0,-.63)
  b.position.set(.51,0,.63)
  b.rotation.y = Math.PI
  luggage.retract(.039/.298)
  rollCase(box,a,-.096,-.95,1/60,()=>0,false,false,true)
  for (const owner of [b,a]) {
    const goal = owner.localToWorld(new Vector3(.414,0,-.32))
    for (let i = 0; i < 65; i++) {
      const p = box.position.clone(), q = box.quaternion.clone()
      rollCase(box,owner,p.x,p.z,1/60,()=>0,false,false,false)
      assert.ok(p.distanceTo(box.position) <= 5/60+1e-6)
      assert.ok(q.angleTo(box.quaternion) <= .15001)
      assert.ok(box.position.distanceTo(owner.position) >= .4449)
    }
    assert.ok(box.position.distanceTo(goal)<.001 && box.quaternion.angleTo(owner.quaternion)<.001)
  }
  // Jumping releases the grip: the case stays on the pavement instead of chasing the airborne owner.
  {
    const owner = new Group(), shell = new Group(), flat = () => 0
    owner.rotation.y = Math.PI
    const target = owner.localToWorld(new Vector3(.414, 0, -.32))
    shell.position.copy(target)
    assert.equal(rollCase(shell, owner, shell.position.x, shell.position.z, 1/60, flat, false, false, false), 'held')
    owner.position.set(0, .7, 1.2)
    const parked = shell.position.clone()
    assert.equal(rollCase(shell, owner, shell.position.x, shell.position.z, 1/60, flat, false, false, false), 'air')
    assert.ok(shell.position.distanceTo(parked) < 1e-9, 'airborne pull dragged the case')
    owner.position.set(0, 0, 1.2)
    assert.equal(rollCase(shell, owner, shell.position.x, shell.position.z, 1/60, flat, false, false, false), 'left')
    assert.ok(shell.position.distanceTo(parked) < 1e-9, 'landing chased the left case')
    owner.position.set(0, 0, .65)
    assert.equal(rollCase(shell, owner, shell.position.x, shell.position.z, 1/60, flat, false, false, false), 'held')
    assert.ok(shell.position.distanceTo(parked) > 0 && shell.position.distanceTo(parked) <= 5 / 60 + 1e-6)
  }
  // During a swivel, local +Z of the gripping hand runs along the rail.
  const hand = joint('HandL'), across = new Vector3(), tangent = new Vector3()
  const frame = new Quaternion()
  box.position.set(.414,0,-.32)
  let angleError = 0
  for (let i = 0; i < 180; i++) {
    box.rotation.y = .28 * Math.sin(i/18)
    student.root.worldToLocal(luggage.grip.getWorldPosition(rail))
    const railYaw = gripYaw(student.root, luggage.grip)
    student.pose(i/60,0,false,true,undefined,rail,{...idle,railYaw,reset:i===0})
    hand.getWorldQuaternion(frame)
    across.set(0,0,1).applyQuaternion(frame).normalize()
    tangent.set(1,0,0).applyQuaternion(box.quaternion)
    angleError = Math.max(angleError,across.angleTo(tangent))
    assert.ok(grip.getWorldPosition(palm).distanceTo(rail)<.001)
  }
  console.log({ angleError })
  assert.ok(angleError<.012,'palm follows a swivelling handle')
  const walker = human(4), pelvis = walker.root.getObjectByName('CampusA_Pelvis')
  const far = walker.root.getObjectByName('CampusA_Far')
  let tick = 0
  for (const [distance, expected] of [[4,60], [10,30], [20,15], [48,8]]) {
    cam.position.set(0,0,distance)
    let updates = 0
    for (let i = 0; i < 60; i++) {
      const x = pelvis.position.x
      walker.pose(++tick/60, 1.16, false, false)
      if (Math.abs(pelvis.position.x - x) > 1e-9) updates++
    }
    assert.ok(Math.abs(expected - updates) <= 1, 'pose evaluation rate at ' + distance)
  }
  for (const z of [29,31,29]) {
    cam.position.z = z
    walker.pose(++tick/60, 1.6, false, false)
    assert.ok(far.visible)
    assert.equal(far.castShadow, z < 30)
  }
} finally {
  await server.close()
}
