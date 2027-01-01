import * as T from 'three'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

// The D6 scene is loaded alongside the original campus. Use the same
// replacement as the renderer, including when another hall is updated.
export async function attachCanteen(server, gltf, residences) {
  const { installCanteen } = await server.ssrLoadModule('/src/scene/sepangCanteen.ts')
  const bytes = await readFile('public/my/CanteenD6.glb')
  const { scene } = await gltf.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')
  const keep = residences.children.filter((o) => !/^(D6_|Cafe_Gallery)/.test(o.name))
  installCanteen(residences, scene)
  assert.equal(residences.children.length, keep.length + 1)
  assert(keep.every((o) => o.parent === residences))
  assert(!residences.children.some((o) => /^(D6_|Cafe_Gallery)/.test(o.name)))
  return scene
}

export async function checkCanteen(scene, { floor, obstruction, pathDistance, cameraReach }) {
  const hall = JSON.parse(await readFile('src/scene/MY_CanteenD6.json', 'utf8'))
  const { x, z, rx, rz, base, stair, yaw } = hall
  // Check the decoded, quantized UVs. A triangle crossing a bay boundary
  // would cut a different light into the middle of an unframed window.
  const dining = new Set(), upper = new Set()
  const vertex = new T.Vector3()
  scene.traverse((mesh) => {
    if (!mesh.isMesh || mesh.material.name !== 'CampusGlass') return
    const { index, attributes: { uv, position } } = mesh.geometry
    assert.equal(mesh.material.userData.diningBay, 1)
    for (let i = 0; i < index.count; i++) {
      const k = index.getX(i), id = Math.floor(uv.getX(k)+.5)
      assert.equal(id, Math.floor(uv.getX(index.getX(i-i%3))+.5), 'D6 window split')
      vertex.fromBufferAttribute(position, k).applyMatrix4(mesh.matrixWorld)
      const high = vertex.y > base+8.75
      assert.equal(id >= hall.upperBay, high, 'D6 service glazing')
      if (high) upper.add(id)
      else dining.add(id)
    }
  })
  assert.deepEqual([dining.size, upper.size], [146, 14])
  // Look straight through the canopy on the D3 approach. All four
  // handle bays should use the brighter portal treatment after packing.
  const entry = new T.Raycaster(new T.Vector3(), new T.Vector3(1,0,0), 0,12)
  const doors = new Set()
  for (let east = 262; east <= 268; east++) {
    entry.ray.origin.set(484,2.93,east)
    const hit = entry.intersectObject(scene,true)[0]
    assert.equal(hit?.object?.material.name, 'CampusGlass')
    const id = Math.floor(hit.uv.x+.5), range = hit.object.material.userData.diningDoors
    assert(id >= range.z && id <= range.w)
    doors.add(id)
  }
  assert.deepEqual([...doors], [8,9,10,11])
  const c = Math.cos(yaw), s = Math.sin(yaw)
  const point = (u, v) => [x + v*c - u*s, z + v*s + u*c]
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0,-1,0), 0, .48)
  let worst = 0
  function support(u, v) {
    const [a, b] = point(u, v), y = floor(a,b)
    ray.ray.origin.set(a, y+.2, b)
    const hit = ray.intersectObject(scene, true)[0]
    assert(hit && Math.abs(hit.point.y-y) < .002, 'D6 at ' + [a,b,hit?.point.y,y])
    worst = Math.max(worst, Math.abs(hit.point.y-y))
  }
  // Three floor contacts per curved bay in place of the old straight
  // cafe arcade. Probe the paving between columns and glazing.
  assert.equal(hall.lamps.length, 20)
  for (const [i, lamp] of hall.lamps.entries()) {
    for (const step of [-.2,0,.2]) {
      const a = (i+step)*Math.PI/10
      const u = (rx-3.58)*Math.sin(a), v = -(rz-3.58)*Math.cos(a)
      support(u,v)
    }
    const [a,b] = point(...lamp)
    ray.ray.origin.set(a, base+3.8, b)
    ray.ray.direction.y = 1
    const light = ray.intersectObject(scene,true)[0]
    assert(light?.object.material.name === 'CampusLamp', 'D6 lamp ' + i)
    ray.ray.direction.y = -1
  }
  for (const [u,v] of [...hall.columns, ...hall.fins]) {
    assert(obstruction(...point(u,v), .16))
    const [a,b] = point(u,v)
    ray.ray.origin.set(a, base+.36, b)
    ray.far = 12
    ray.ray.direction.y = 1
    assert(ray.intersectObject(scene,true)[0], 'no slab at ' + [u,v])
    ray.ray.direction.y = -1
    ray.far = .48
  }
  // Follow both the outer path and the clear line inside the colonnade.
  // Check the intermediate X move too, as in the player controller.
  let last = point(0, -(rz-4.25))
  for (let i = 1; i <= 720; i++) {
    const a = i*Math.PI/360
    const p = point((rx-4.25)*Math.sin(a), -(rz-4.25)*Math.cos(a))
    assert(!obstruction(p[0],last[1]) && !obstruction(...p), 'D6 arcade ' + [i,p])
    assert(Math.abs(floor(...p)-base-.04) < .002)
    last = p
  }
  // Follow the paved ring half a step further west, clearing both the
  // northwest flight and the neighbouring D2 arcade on the east.
  for (let i = 0; i < 720; i++) {
    const a = i*Math.PI/360
    const p = point((rx+1.93)*Math.sin(a)-.72, -(rz+1.93)*Math.cos(a))
    assert(!obstruction(...p) && pathDistance(...p) < 0, 'D6 perimeter ' + [i,p])
  }
  for (let k = 0; k < stair.count; k++) {
    const v = stair.start + (k+.5)*stair.tread
    for (const offset of [-.31,0,.31]) {
      const u = stair.u + offset
      assert(!obstruction(...point(u,v)), 'D6 tread ' + [k,u])
      support(u,v)
    }
    for (const side of [-1,1]) assert(obstruction(...point(stair.u+side*stair.half,v)))
  }
  const length = stair.end - stair.start
  for (const speed of [.235,.5]) for (const reverse of [false,true]) {
    const low = stair.start-1
    const high = stair.end-.7
    let y
    for (let k = 0; k <= length+.3; k+=speed) {
      const v = reverse ? high-k : low+k
      const p = point(stair.u,v)
      assert(!obstruction(...p) && (y === undefined || Math.abs(floor(...p)-y) < .35), 'D6 run ' + [p,v])
      y = floor(...p)
    }
  }
  const top = point(stair.u,stair.end-.6)
  assert(Math.abs(floor(...top)-base-stair.top) < .002)
  support(stair.u,stair.end-.6)
  assert(obstruction(...point(stair.u,stair.end)))
  const eye = new T.Vector3(top[0],floor(...top)+1.64,top[1])
  // The landing rails restrain the player without hiding them when
  // turning to walk down or looking out into the forecourt.
  for (const view of [[c,s],[-c,-s],[-s,c]]) {
    const dir = new T.Vector3(view[0], 0, view[1])
    ray.set(eye,dir.clone().negate())
    ray.far = 4.9
    assert(!ray.intersectObject(scene,true)[0])
    assert(cameraReach(eye,dir,4.9) > 4.7)
  }
  // Moving the camera up behind the climber must stop at the terrace
  // soffit even though the probe sees a different tread at every step.
  const up = new T.Vector3(c*Math.cos(.75), -Math.sin(.75), s*Math.cos(.75))
  for (const v of [-4.1, -4.55, -5.05, -5.8, -6.3, -6.7, -7.1]) {
    const p = point(stair.u,v)
    eye.set(p[0], floor(...p)+1.64, p[1])
    ray.set(eye, up.clone().negate())
    ray.far = 4.9
    const ceiling = ray.intersectObject(scene,true)[0]
    const reach = cameraReach(eye, up, 4.9)
    assert(ceiling && reach > ceiling.distance-.9 && reach < ceiling.distance-.04,
      'D6 stair camera ' + [v,reach,ceiling?.distance])
  }
  console.log('D6 bays, stair, maximum vertical error', hall.lamps.length, stair.count, worst)
  return hall.lamps.length
}
