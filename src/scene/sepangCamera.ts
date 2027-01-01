import * as T from 'three'
import { floor, obstruction } from './sepangSite'

// Sepang has one camera. Reuse a probe across the entire sweep.
const probe = new T.Vector3()
export function cameraReach(eye: T.Vector3, direction: T.Vector3, distance: number) {
  // If the very first probe hits a wall, keep the camera at the eye.
  let reach = 0
  for (let i = 0.4; i <= distance; i += 0.16) {
    const q = probe.copy(eye).addScaledVector(direction, -i)
    const ground = floor(q.x, q.z)
    // The final camera height clamp keeps the sightline above eye level.
    if (q.y < ground + 0.22 || obstruction(q.x, q.z, 0.16, Math.max(eye.y, q.y) - ground)) break
    reach = i
  }
  return reach
}

// Avoid looking through the player's head when a column or wall cuts the
// camera boom short. The sun keeps the player even in the close view.
// A wider return threshold avoids toggling on adjacent 16 cm probes.
export function playerOcclusion(root: T.Object3D, camera: T.Camera, shadow: T.Camera) {
  // Layer zero is shared; sepangVisibility reserves one and two.
  const playerLayer = 3
  root.traverse((o) => o.layers.set(playerLayer))
  shadow.layers.enable(playerLayer)
  camera.layers.enable(playerLayer)
  return (reach: number) => {
    if (reach < .7) camera.layers.disable(playerLayer)
    else if (reach > 1) camera.layers.enable(playerLayer)
  }
}
