import { SkinnedMesh, type Group, type Object3D, Quaternion, Vector3 } from "three";
import type { SharedGrip } from "./handoff";
import { human, type Role } from "./cast";
import { loader } from "./engine";
import { shelterBarrier } from "./npc";

// Keep the retracted shell behind the loaded pack over the full pedal stroke.
export const rackZ = -.624;
const reverseRail = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI);
const bearing = new Quaternion();

// Move the shell first so the hand solver sees its actual grip, including
// turns and detours. The bike rack is a fixed attachment.
export type CaseFollow = 'rack' | 'held' | 'air' | 'left';
const wasAirborne = new WeakMap<Object3D, boolean>();
export function rollCase(
  shell: Object3D, owner: Object3D, x: number, z: number, dt: number,
  level: (x: number, z: number) => number, onRack: boolean, shelter: boolean, reset: boolean, reversed = false,
  barrier = shelterBarrier,
): CaseFollow {
  const target = owner.localToWorld(onRack ? new Vector3(0, .739, rackZ) : reversed ? new Vector3(.456, 0, -.134) : new Vector3(.414, 0, -.32));
  const active = shelter || barrier !== shelterBarrier;
  const shift = active && !onRack && barrier.caseTargetShift(target.x, target.z, owner.position);
  if (shift) {
    target.x += shift[0];
    target.z += shift[1];
  }
  if (reset) wasAirborne.delete(shell);
  const gap = Math.hypot(target.x - x, target.z - z);
  const airborne = !onRack && owner.position.y - level(owner.position.x, owner.position.z) > .02;
  const rejoin = wasAirborne.get(shell) ? .85 : 2;
  const mode: CaseFollow = onRack ? 'rack' : airborne ? 'air' : gap > rejoin ? 'left' : 'held';
  wasAirborne.set(shell, mode === 'air');
  if (mode === 'rack') {
    x = target.x;
    z = target.z;
  } else if (mode === 'held') {
    if (gap > 5 * dt)
      [x, z] = barrier.slideCase(x, z, target.x, target.z, 5 * dt / gap, owner.position, active);
    else {
      x = target.x;
      z = target.z;
    }
  }
  shell.position.set(x, onRack ? target.y : level(x, z), z);
  // Retain the physical front of the case after handing it to someone
  // facing the opposite direction. Compensate for the off-centre rail.
  bearing.copy(owner.quaternion);
  if (reversed && !onRack) bearing.multiply(reverseRail);
  if (onRack || reset) shell.quaternion.copy(bearing);
  else if (mode === 'held') shell.quaternion.rotateTowards(bearing, 9 * dt);
  return mode;
}

const localFrame = new Quaternion(), handleFrame = new Quaternion(), axis = new Vector3();
// Either end of the horizontal bar can be the leading end. Pick the nearest
// direction along it, instead of turning the palm inside out at a half-turn.
export function gripYaw(owner: Object3D, grip: Object3D) {
  owner.getWorldQuaternion(localFrame).invert().multiply(grip.getWorldQuaternion(handleFrame));
  axis.set(1, 0, 0).applyQuaternion(localFrame);
  const s = axis.x < 0 ? -1 : 1;
  return Math.atan2(-s * axis.z, s * axis.x);
}

// Probes are expressed in metres in the actor's +Z-forward frame.
export function groundProbe(root: Object3D, level: (x: number, z: number) => number) {
  return (x: number, z: number) => {
    const p = root.position, a = root.rotation.y, c = Math.cos(a), s = Math.sin(a);
    return level(p.x + c * x + s * z, p.z - s * x + c * z) - p.y;
  };
}

export function gazeAt(root: Object3D, focus: Object3D) {
  const x = focus.position.x - root.position.x, z = focus.position.z - root.position.z;
  const a = Math.atan2(x, z) - root.rotation.y;
  // Fade out at the edge of the field of view instead of snapping at ±π.
  return Math.sin(a) * Math.max(0, Math.min(1, 1.5 * Math.cos(a) + .4));
}

// The route stores the unshifted breadcrumb. Measure what the player
// actually sees, including a volunteer stepping sideways to make room.
export function placeHelper(
  root: Object3D, x: number, y: number, z: number,
  playerX: number, playerZ: number, dt: number, reset: boolean,
) {
  const dx = x - root.position.x, dz = z - root.position.z;
  const speed = reset ? 0 : Math.hypot(dx, dz) / dt;
  const moving = speed > .025;
  const lookX = moving ? dx : playerX - x, lookZ = moving ? dz : playerZ - z;
  if (Math.hypot(lookX, lookZ) > 1e-6) {
    const target = Math.atan2(lookX, lookZ);
    const delta = target - root.rotation.y;
    root.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) *
      (reset ? 1 : 1 - Math.exp(-16 * dt));
  }
  root.position.set(x, y, z);
  return speed;
}

// Keep the saved volunteer index and the original hierarchy in every LOD.
// Once selected, the rig stays mounted for the whole interaction.
export function welcomeActor(scene: Object3D) {
  const rig = scene.getObjectByName("Zhi_Rig");
  if (!rig || !["Near", "Middle", "Far"].every(tier => rig.getObjectByName("Zhi_" + tier) instanceof SkinnedMesh))
    throw Error("Missing volunteer detail level");
  for (const joint of ["EyeL", "EyeR", "BrowL", "BrowR", "SmileL", "SmileR", "Pass"])
    if (!rig.getObjectByName("WelcomeA_" + joint)) throw Error("Missing volunteer joint " + joint);
  return human(0, "volunteer", rig);
}

export async function loadWelcome() {
  // Fetch alongside the campus. An old cache or a slow optional request
  // must not keep the player waiting indefinitely at the loading screen.
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const asset = await Promise.race([
      loader.loadAsync("/char/Welcome.glb"),
      new Promise<undefined>(resolve => { timeout = setTimeout(resolve, 3500) }),
    ]);
    if (asset) return welcomeActor(asset.scene);
  } catch (error) {
    console.warn("Welcome outfit unavailable, using WelcomeA", error);
  } finally {
    clearTimeout(timeout);
  }
}

export function arrivalCast(scene: Object3D, shadow: (root: Group) => void,
                            level: (x: number, z: number) => number, welcome?: ReturnType<typeof human>) {
  function add(index: number, role: Role) {
    const actor = welcome && role === "volunteer" && index === 0 ? welcome : human(index, role);
    scene.add(actor.root);
    shadow(actor.root);
    const ground = groundProbe(actor.root, level);
    return { ...actor, motion: { handoff: undefined as SharedGrip | undefined, ground, railYaw: 0, turn: 0, air: 0, vertical: 0, gaze: 0, reset: false } };
  }
  // Keep indices in the saved order of the three welcome conversations.
  const helpers = [add(0, "volunteer"), add(1, "volunteer"), add(8, "volunteer")];
  const attendant = add(0, "staff");
  const pedestrian = add(2, "student");
  const stride = helpers.map(() => 0);
  const rail = new Vector3();
  function animate(t: number, greeting: number, carrying: number,
                   owner: Object3D, grip: Object3D, crossing: boolean, reset = false, exchange?: SharedGrip) {
    // The case can still be between actors or displaced by a collision.
    // Read its final world transform once, then solve in the owner's space.
    owner.worldToLocal(grip.getWorldPosition(rail));
    helpers.forEach((actor, i) => {
      actor.motion.reset = reset;
      const meeting = exchange?.index === i;
      actor.motion.handoff = meeting ? exchange : undefined;
      const target = meeting ? exchange.helper : carrying === i ? rail : undefined;
      actor.motion.railYaw = target ? gripYaw(actor.root, grip) : 0;
      actor.motion.gaze = meeting ? .64 * exchange.attention : 0;
      actor.pose(t, stride[i], !meeting && greeting === i, !!target, undefined, target, actor.motion);
    });
    attendant.motion.reset = reset;
    attendant.pose(t, 0, false, false, undefined, undefined, attendant.motion);
    pedestrian.motion.reset = reset;
    pedestrian.pose(t, crossing ? 1.6 : 0, false, false, undefined, undefined, pedestrian.motion);
    return rail;
  }
  return { helpers, attendant, pedestrian, stride, animate };
}
