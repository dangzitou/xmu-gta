import { walkController } from "./character/controller";
import { createFallRecovery } from "./character/fallRecovery";
import { sportsFloor, sportsMounted } from "./scene/sportsSite";
import { restoreSouthLab } from "./scene/southLab";
import { restoreAxis } from "./scene/axis";
import { installSorting } from "./scene/sorting";
import { installTransit } from "./scene/transit";
import { hintNodes } from "./hud";
import { bounds, cameraFloor, restoreBikeHeading, restoreExpandedBuildings } from "./scene/site";
import { clearSouthOverlap, southRevision } from "./scene/campus";
import { ViewBudget, detectViewHints } from "./scene/viewBudget";
import { updateTerrain } from "./scene/landscape";
import { createCrossing, crossingZ, stepTraffic } from "./scene/npcCrossing";
import { wheel, bumpHeight, axleOffsets } from "./scene/surface_physics";
import { jingxianKit, jingxianKitPrefix, scatterKit } from "./scene/kit";
import { buildJingxianFoliage } from "./scene/jingxianFoliage";
import { contact, travel } from "./sound";
import * as T from "three";
import {
  world,
  cam,
  renderer,
  architecture,
  obstacle, clearLine, plan,
  junction, roadEdge,
  level,
  light,
  pi,
  V,
} from "./world";
import { group, cycle, car, shadow } from "./people";
import { students } from "./scene/students";
import { loadWelcome, arrivalCast, placeHelper, groundProbe, gazeAt, rollCase, gripYaw } from "./scene/arrival";
import { atHandoffStation, beginHandoff } from "./scene/handoff";
import { caseReady, readArrival, separated, transfer } from "./interaction/luggage";
import { rackStraps } from "./scene/rack";
import { bag, castWeather } from "./scene/cast";
import { loadPlayer } from "./scene/player";
import { shelterBarrier, welcomeCat } from "./scene/npc";
import { shuttleBarrier, updateShuttle } from "./scene/shuttle";
import { installCampusBuses } from "./scene/campusBus";
import { installRoadVehicles } from "./scene/roadVehicles";
import { createRealBikeVisual, hideLegacyMeshes } from "./scene/realVehicles2w";
import { parkScooters } from "./scene/transport";
import { createMultiplayer, type GameSession } from "./scene/multiplayer";
import { installPauseMenu } from "./pauseMenu";
import { createMobileControls, type MobileActionSlot } from "./mobileControls";
import { formatXianganMobilePrompt } from "./mobileInput";
import * as environment from "./world";
const reportLoad = (pct: number, label: string) => (globalThis as { __XMU_PROGRESS__?: (p: number, l: string) => void }).__XMU_PROGRESS__?.(pct, label);
const activeSession = (globalThis as { __XMU_SESSION__?: GameSession }).__XMU_SESSION__;
const hud = document.querySelector("main")!,
  tip = document.querySelector("footer")!,
  info = document.querySelector("aside")!,
  toast = document.querySelector("#toast")!;
const transit = installTransit("xiangan",renderer,world,level);
let loadedSteps = 0;
const trackLoad = <T>(p: Promise<T>, label: string) => p.then((v) => {
  loadedSteps++;
  reportLoad(20 + loadedSteps * 13, label);
  return v;
});
reportLoad(22, "正在加载东门建筑与校园地形…");
const [player, updateCampus, welcome, campusLife] = await Promise.all([
  trackLoad(loadPlayer(), "主角模型已就绪"),
  trackLoad(architecture(), "校园地形与建筑已加载"),
  trackLoad(loadWelcome(), "迎新角色已就绪"),
  trackLoad(students(), "校内师生与车辆已就绪"),
]);
reportLoad(78, "正在部署南强 1 线金龙纯电公交…");
const campusBuses = await installCampusBuses(level, campusLife.template);
const multiplayer = createMultiplayer(activeSession, campusLife.template, (sp) => {
  // Apply server-assigned anti-stacking spawn slot if player hasn't moved far yet.
  if (p.ride || Math.hypot(p.x - plan.spawn.x, p.z - plan.spawn.z) > 3.2) return;
  let sx = sp.x;
  let sz = sp.z;
  if (obstacle(sx, sz, 0.52, level(sx, sz))) {
    for (let ring = 1; ring <= 6; ring++) {
      let found = false;
      for (let a = 0; a < 12; a++) {
        const ang = (a / 12) * Math.PI * 2;
        const cx = sp.x + Math.cos(ang) * ring * 1.4;
        const cz = sp.z + Math.sin(ang) * ring * 1.4;
        if (!obstacle(cx, cz, 0.52, level(cx, cz))) {
          sx = cx;
          sz = cz;
          found = true;
          break;
        }
      }
      if (found) break;
    }
  }
  p.x = sx;
  p.z = sz;
  p.yaw = sp.yaw;
  p.heading = sp.yaw;
  p.lx = sx - Math.cos(sp.yaw) * 0.66;
  p.lz = sz + Math.sin(sp.yaw) * 0.66;
  y = level(sx, sz);
  vY = 0;
});
reportLoad(92, activeSession?.mode === "online" ? "正在连接联机大厅并同步玩家…" : "正在预热光影与第一帧…");
const viewBudget = new ViewBudget(detectViewHints(renderer.getContext?.()));
const updateCat = welcomeCat(environment);
const root = group(), person = player.root;
root.add(person);
shadow(root);
let waveUntil = 0;
const arrivals = arrivalCast(world, shadow, level, welcome);
const { helpers, attendant, pedestrian } = arrivals;
let resetActors = true;
const footGround = groundProbe(root, level);
attendant.root.position.set(13.36, level(13.36, -37), -37);
attendant.root.rotation.y = -pi / 2;
const bike = cycle(),
  luggage = bag(),
  caseObj = luggage.root,
  cars = [car(0xe6e6db), car(0x355775)];
const realPlayerBike = createRealBikeVisual("commuter");
if (realPlayerBike) {
  hideLegacyMeshes(bike.g);
  bike.g.add(realPlayerBike.root);
}
const roadFleet = await installRoadVehicles(cars);
const strapCase = rackStraps(caseObj);
const walker = createCrossing(), roadUsers = [root, ...helpers.map(h => h.root)];
const cameraPeople = [...helpers, pedestrian];
const street = { junction, roadEdge, sidewalk: plan.sidewalk };
const axles = (r = 0.338) => ({ front: wheel(r, street), rear: wheel(r, street) });
let cycleAxles = axles();
const carAxles = [axles(0.335), axles(0.335)];
world.add(caseObj);
shadow(caseObj, 0.7, 0.55);
// East Gate kerbside row: a shared-bicycle rank in blue, black and white, then a short e-moped bay.
const PARK_ROW_X = 13.95, PARK_YAW = 1.13, PARK_PITCH = 1.05;
// Same livery spread as the Blender master (art/source/props_bike_park.py) so the kerb reads as one fleet.
const PARK_LIVERY = ["blue", "black", "white", "blue", "black"] as const;
const MOPED_LIVERY = ["blue", "black"] as const;
for (let i = 0; i < 5; i++) {
  let parked = cycle();
  const realParked = createRealBikeVisual("commuter", PARK_LIVERY[i]);
  if (realParked) {
    hideLegacyMeshes(parked.g);
    parked.g.add(realParked.root);
  }
  const z = 7.33 + i * PARK_PITCH;
  parked.g.position.set(PARK_ROW_X, level(PARK_ROW_X, z), z);
  parked.g.rotation.y = PARK_YAW;
  parked.g.rotation.z = 0.1;
  // Solid footprint for each parked row bicycle at East Gate (yaw = 1.13 rad).
  bounds(PARK_ROW_X - 0.62, PARK_ROW_X + 0.62, z - 0.28, z + 0.28, 1.15, "东门自行车", { recoverOnLoad: true });
}
const mopedSpots = [12.70, 13.90].map((z, i) => ({
  x: PARK_ROW_X, y: level(PARK_ROW_X, z), z, yaw: PARK_YAW, livery: MOPED_LIVERY[i],
}));
world.add(parkScooters(mopedSpots));
for (const { z } of mopedSpots) {
  bounds(PARK_ROW_X - 0.58, PARK_ROW_X + 0.58, z - 0.32, z + 0.32, 1.25, "东门电摩", { recoverOnLoad: true });
}

const fresh = () => ({
  x: plan.spawn.x,
  z: plan.spawn.z,
  yaw: 0,
  heading: 0,
  mode: 0,
  ride: false,
  bx: plan.bike.x,
  bz: plan.bike.z,
  ba: 0,
  status: 0,
  helper: -1,
  people: [
    [9.48, 18.2],
    [12.4, 13.6],
    [12.39, -6.72],
  ],
  path: [] as number[][],
  lx: plan.spawn.x-.66,
  lz: plan.spawn.z,
});
let p = fresh(),
  speed = 0,
  vY = 0,
  y = 0,
  t = 0,
  pitch = -0.014,
  first = false,
  auto = false,
  mobileBrake = false,
  keys = new Set<string>(),
  timer = 0;
const dist = (x: number, z: number, X = p.x, Z = p.z) =>
  Math.hypot(x - X, z - Z);
function say(s: string) {
  toast.textContent = s;
  timer = t + 3;
}
function nearby() {
  return p.people.findIndex(([x, z]) => dist(x, z) < 3.35);
}
function blocked(x: number, z: number, r: number, camera = false) {
  return Boolean(obstacle(x,z,r,camera?1:0,!camera))
}
const bikeReach = 2.6, bikeRadius = 0.39;
const wheelOffsets = [0.55, -0.55];
const bikeOffsets = [0, ...wheelOffsets];
const locomotion = walkController();
const wheelUsers = wheelOffsets.map(() => ({ position: new V() }));
const ridingUsers = [...roadUsers, ...wheelUsers];
const onFootTraffic = [...roadUsers, ...campusLife.traffic];
const bikeTraffic = [...ridingUsers, ...campusLife.traffic];
const movingUsers = [...ridingUsers, bike.g, caseObj, pedestrian.root];
const mountedUsers = [...ridingUsers, pedestrian.root];
// Positive values mean the point is inside the car's movement clearance.
function overlap(c: T.Object3D, x: number, z: number) {
  return Math.min(
    1.36 - Math.abs(c.position.x - x),
    2.6 - Math.abs(c.position.z - z),
  );
}
// Oriented penetration into the parked Phoenix bicycle so walking players cannot stand through it.
function bikePenetration(x: number, z: number, r: number) {
  if (p.ride) return 0;
  const dx = Math.sin(p.ba), dz = -Math.cos(p.ba);
  let best = 0;
  for (const q of bikeOffsets) {
    const pVal = 0.26 + r - Math.hypot(x - (p.bx + dx * q), z - (p.bz + dz * q));
    if (pVal > best) best = pVal;
  }
  return best;
}
// Gentle separation from non-following volunteers, check-in attendant, and crossing pedestrian.
function castPenetration(x: number, z: number, r: number) {
  let best = 0;
  const check = (ax: number, az: number, ar: number) => {
    const pVal = ar + r - Math.hypot(x - ax, z - az);
    if (pVal > best) best = pVal;
  };
  check(attendant.root.position.x, attendant.root.position.z, 0.34);
  if (!exchange && request < 0) {
    helpers.forEach((h, i) => {
      if (p.helper === i) return;
      check(h.root.position.x, h.root.position.z, 0.30);
    });
  }
  check(pedestrian.root.position.x, pedestrian.root.position.z, 0.30);
  return best;
}
// A braking car, parked bike, shelter or bystander may touch the player; always allow moving out.
function blockedMove(x: number, z: number, fromX: number, fromZ: number) {
  const r = p.ride ? bikeRadius : 0.43;
  return blocked(x, z, r) ||
    campusLife.blocks(x, z, fromX, fromZ) ||
    campusBuses.blocked(x, z, r, fromX, fromZ) ||
    bikePenetration(x, z, r) > Math.max(1e-4, bikePenetration(fromX, fromZ, r)) ||
    castPenetration(x, z, r) > Math.max(1e-4, castPenetration(fromX, fromZ, r)) ||
    cars.some(c => overlap(c, x, z) > Math.max(1e-4, overlap(c, fromX, fromZ)));
}
function canSteer(heading: number) {
  const dx = Math.sin(heading), dz = -Math.cos(heading);
  const oldX = Math.sin(p.heading), oldZ = -Math.cos(p.heading);
  return !wheelOffsets.some(q =>
    blockedMove(p.x + dx * q, p.z + dz * q, p.x + oldX * q, p.z + oldZ * q),
  );
}
let caseOnGround = false, caseTowed = false, busHitAt = -10;
function canUseCase() {
  return !caseOnGround && caseReady(p, clearLine);
}
function recoverCase() {
  if (!caseOnGround || resetActors) return;
  if (p.ride) return say("请先下车再找回行李");
  const owner = p.helper < 0 ? root : helpers[p.helper].root;
  if (dist(owner.position.x, owner.position.z) > 3.5) return say("请等同伴走近再找回行李");
  const at = owner.localToWorld(p.helper < 0 ? new V(.414, 0, -.32) : new V(.456, 0, -.134));
  if (blocked(at.x, at.z, .29) || !clearLine(owner.position.x, owner.position.z, at.x, at.z, .245) ||
      cars.some(c => overlap(c, at.x, at.z) > 0) ||
      roadUsers.some(u => u !== owner && dist(at.x, at.z, u.position.x, u.position.z) < .445)) {
    return say("身边空间不足，请移到空旷处再试");
  }
  caseOnGround = false;
  p.lx = at.x;
  p.lz = at.z;
  // A second key can arrive before the next pose update. Keep the actual
  // shell at the recovered position if E immediately starts a handoff.
  caseObj.position.set(at.x, level(at.x, at.z), at.z);
  caseObj.quaternion.copy(owner.quaternion);
  if (p.helper >= 0) caseObj.rotateY(pi);
  say("已找回行李");
}
function bikeBlocker() {
  if (p.helper < 0 && !canUseCase()) return "请先带上行李再上车";
  // Keep the riding clearance so a bike parked beside a wall stays usable.
  const dx = Math.sin(p.ba), dz = -Math.cos(p.ba);
  for (const q of bikeOffsets) {
    const x = p.bx + dx * q, z = p.bz + dz * q;
    if (blocked(x, z, bikeRadius)) return "车卡住了，骑不上去";
    if (campusLife.occupied(x,z)) return "请等同学经过再上车";
    if (cars.some(c => overlap(c, x, z) > 0)) return "请等汽车驶离再上车";
  }
  if (!clearLine(p.x, p.z, p.bx, p.bz, bikeRadius)) return "请绕到自行车旁";
}
function tryBusAction() {
  const act = campusBuses.interact(p.x, p.z, p.ride);
  if (act.action === "none") {
    if (act.message) say(act.message);
    return !!act.message;
  }
  if (act.action === "board") {
    cancelExchange();
    caseOnGround = false;
    auto = false;
    speed = vY = pivot = 0;
    const b = campusBuses.ridingBus();
    if (b) p.yaw = Math.atan2(b.fx, -b.fz);
    pitch = -0.05;
  } else if (act.action === "alight" && act.x !== undefined && act.z !== undefined) {
    p.x = act.x;
    p.z = act.z;
    p.lx = act.x + 0.55;
    p.lz = act.z;
    y = level(p.x, p.z);
    speed = vY = 0;
    if (act.yaw !== undefined) p.heading = p.yaw = act.yaw;
    locomotion.reset();
    resetActors = true;
  }
  if (act.message) say(act.message);
  return true;
}
function board() {
  if (campusBuses.ridingBus() || (!p.ride && campusBuses.nearOpenBus(p.x, p.z))) {
    tryBusAction();
    return;
  }
  if (p.ride) {
    if (pivot || Math.abs(speed) > 0.42) return say("先按空格刹停");
    for (let s of [1, -1]) {
      let x = p.x + s * 0.92 * Math.cos(p.heading),
        z = p.z + s * 0.92 * Math.sin(p.heading);
      if (
        !blocked(x, z, 0.44) && !campusLife.occupied(x,z) &&
        clearLine(p.x, p.z, x, z, bikeRadius) &&
        !cars.some(c => overlap(c, x, z) > 0)
      ) {
        p.x = x;
        p.z = z;
        p.ride = false;
        speed = 0;
        auto = false;
        return;
      }
    }
    return say("两侧空间不足");
  }
  if (dist(p.bx, p.bz) > bikeReach)
    return say("凤凰自行车停在 " + Math.round(dist(p.bx, p.bz)) + " 米外");
  const reason = bikeBlocker();
  if (reason) return say(reason);
  p.x = p.bx;
  p.z = p.bz;
  p.ride = true;
  p.yaw = p.heading = p.ba;
  speed = 0;
  auto = false;
}
function atDesk() {
  return dist(plan.desk.x, plan.desk.z) < 4;
}
function waitingForLuggage() {
  return !canUseCase() || (p.helper >= 0 && dist(...pair(p.people[p.helper])) > 2.8);
}
// Transient presentation state stays out of saved games. Until both palms
// have settled the previous owner remains authoritative.
let exchange: ReturnType<typeof beginHandoff>;
let request = -1, requestedAt = 0, transferId = 0;
let pauseAt: T.Vector3 | undefined;
function askForHelp(i: number) {
  request = i;
  requestedAt = t;
  auto = false;
  waveUntil = 0;
}
function cancelExchange(note = "") {
  exchange = undefined;
  request = -1;
  if (note) say(note);
}
function commitExchange(index: number, returning: boolean) {
  if (!transfer(p, index, returning)) {
    cancelExchange("交接状态已改变，请重试");
    return;
  }
  transferId++;
  pauseAt = returning ? undefined : root.position.clone();
  say(returning ? "拿好箱子，欢迎来厦大！" : "好呀！我拉箱子，咱们红棚见。");
}
function canChat() {
  return !exchange && request < 0 && !caseOnGround && !p.ride && dist(p.bx,p.bz) > bikeReach &&
    !atDesk() && (p.status !== 0 || nearby() < 0);
}
function interact() {
  if (exchange || request >= 0) return;
  if (campusBuses.ridingBus() || (!p.ride && campusBuses.nearOpenBus(p.x, p.z))) {
    tryBusAction();
    return;
  }
  if (p.ride) return say("下车后办理");
  if (atDesk()) {
    if (waitingForLuggage())
      return say(p.helper >= 0 ? "行李还在路上，等一下同学" : "请先带上行李再登记");
    if (p.helper >= 0) {
      askForHelp(p.helper);
      return;
    }
    if (p.status !== 3) {
      p.status = 3;
      waveUntil = t + 1.2;
      say("登记完成，开学快乐！");
      save();
    }
    return;
  }
  let i = nearby();
  if (p.status === 0 && i >= 0) {
    if (!canUseCase()) return say("请先带上行李再交接");
    return askForHelp(i);
  }
  if (!canChat()) return;
  const reply = campusLife.talk(p.x,p.z,t);
  if (reply) say(reply);
}
function pair(a: number[]): [number, number] {
  return [a[0], a[1]];
}
function save() {
  try {
    const arrival = { version: 1, transferId, parked: !!pauseAt && p.helper >= 0 && !p.ride, grounded: caseOnGround };
    localStorage.setItem("jingxian1", JSON.stringify({ ...p, arrival }));
  } catch {
    say("存储不可用");
    return { ok: false, message: "保存失败，存储不可用" };
  }
  const registered = p.status === 3;
  say(registered ? "报到完成 · 已保存" : "已保存");
  return { ok: true, message: registered ? "✓ 报到完成 · 已保存当前进度" : "✓ 已保存当前位置与进度" };
}
function validPoint(v: unknown) {
  return Array.isArray(v) && v.length === 2 && v.every(Number.isFinite);
}
// Old saves can place either wheel or the player inside new street furniture.
// In this short stretch x=-10.6 is the clear lane between benches and tactile paving.
function clearKitOverlap() {
  const inside = (x:number,z:number,r:number) => obstacle(x,z,r).startsWith(jingxianKitPrefix);
  const bikeInside = [-.55,0,.55].some(distance =>
    inside(p.bx + distance*Math.sin(p.ba), p.bz - distance*Math.cos(p.ba), .39));
  if (bikeInside) p.bx = -10.6;
  if (p.ride && bikeInside) p.x = p.bx;
  else if (!p.ride && inside(p.x, p.z, .43)) p.x = -10.6;
}
void jingxianKit().then(clearKitOverlap).catch(error => console.warn("Failed to load XmuKit", error));
void scatterKit(buildJingxianFoliage(), level, { recoverOnLoad: true, tagPrefix: "Kit_Foliage_" })
  .catch(error => console.warn("Failed to load Jingxian foliage", error));
let sorting: Awaited<ReturnType<typeof installSorting>> | undefined;
void installSorting().then(asset => { sorting=asset; clearKitOverlap(); }).catch(error => console.warn("Failed to load sorting stations",error));
function load() {
  try {
    let a = JSON.parse(localStorage.getItem("jingxian1")!);
    if (
      !a ||
      Object.entries(fresh()).some(([k, v]) =>
        typeof v === "number" ? !Number.isFinite(a[k]) : typeof a[k] !== typeof v
      ) ||
      !Array.isArray(a.people) ||
      a.people.length !== 3 ||
      a.helper > 2 ||
      a.helper < -1 ||
      !Array.isArray(a.path) ||
      !a.path.every(validPoint) ||
      !a.people.every(validPoint) ||
      ![0, 1, 2, 3].includes(a.status) ||
      ![0, 1, 2].includes(a.mode) ||
      !Number.isInteger(a.helper) ||
      (a.status === 1) !== a.helper >= 0 ||
      (a.ride && (a.x !== a.bx || a.z !== a.bz))
    )
      throw Error();
    restoreExpandedBuildings(a);
    if (obstacle(a.x, a.z, a.ride ? 0.39 : 0.43, 0, "restore")) throw Error();
    const angle = restoreBikeHeading(a.bx, a.bz, a.ba);
    if (angle === undefined) throw Error();
    a.ba = angle;
    if (a.ride) {
      a.yaw += angle - a.heading;
      a.heading = angle;
    }
    restoreSouthLab(a);
    restoreAxis(a);
    updateTerrain(a.x, a.z);
    const arrival = readArrival(a.arrival);
    delete a.arrival;
    cancelExchange();
    transferId = arrival.transferId;
    pauseAt = undefined;
    p = a;
    for (const helper of helpers) helper.root.userData.side = 0;
    if (p.helper >= 0 && !p.ride && p.path.length === 1 &&
        atHandoffStation(p, p.heading, p.people[p.helper], arrival.parked)) {
      pauseAt = new V(p.x, level(p.x, p.z), p.z);
      const partner = helpers[p.helper].root;
      const [x, z] = p.people[p.helper];
      partner.position.set(x, level(x, z), z);
      partner.rotation.y = 2 * pi - p.heading;
    }
    resetActors = true;
    clearKitOverlap();
    clearSouthOverlap(p);
    caseOnGround = arrival.grounded || separated(p);
    cycleAxles = axles();
    speed = vY = pivot = waveUntil = 0;
    y = level(p.x, p.z);
    auto = false;
    say("已回到保存位置");
  } catch {
    say("没有可用的存档");
  }
}
function cancelMovementExchange() {
  if (request >= 0 || exchange) {
    if (exchange?.committed) cancelExchange();
    else cancelExchange("已中止交接");
  }
}
function declineVolunteer() {
  if (request >= 0 || exchange) {
    if (exchange?.committed) return;
    cancelExchange("已中止交接");
    return;
  }
  if (!p.status && nearby() >= 0) {
    p.status = 2;
    say("谢谢，我自己来！");
  }
  auto = false;
}
function toggleCameraView() {
  if (campusBuses.ridingBus()) say(campusBuses.toggleCam());
  else first = !first;
}
function cycleWeather() {
  p.mode = (p.mode + 1) % 3;
}
function triggerUTurn() {
  if (!p.ride) p.yaw += pi;
  else if (Math.abs(speed) < 0.1 && !blocked(p.x, p.z, 0.97) && !campusLife.standingAt(p.x, p.z, 0.84) && !pivot)
    pivot = pi;
  else say("在空旷处刹停后掉头");
}
function triggerJump() {
  cancelMovementExchange();
  auto = false;
  if (!p.ride && !fall.active && y <= level(p.x, p.z) + 0.005) vY = 4;
}
window.addEventListener("keydown", (e) => {
  // Browser shortcuts such as Ctrl/Cmd+K must not overwrite the only save.
  if (e.repeat || e.defaultPrevented || e.isComposing) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (
    e.target instanceof HTMLElement &&
    (e.target.isContentEditable || e.target.matches("input, textarea, select"))
  ) return;
  keys.add(e.code);
  if ((request >= 0 || exchange) && ["KeyW", "KeyA", "KeyS", "KeyD", "KeyF", "Space", "KeyR", "KeyQ"].includes(e.code)) {
    if (exchange?.committed) {
      if (e.code === "KeyQ") return;
      cancelExchange(); // release the pose only, the new owner is authoritative
    } else cancelExchange("已中止交接");
    if (e.code === "KeyQ") return;
  }
  switch (e.code) {
    case "KeyE":
      interact();
      break;
    case "KeyQ":
      if (!p.status && nearby() >= 0) {
        p.status = 2;
        say("谢谢，我自己来！");
      }
      auto = false;
      break;
    case "Escape":
      // Releasing the camera should leave the volunteer's offer open.
      auto = false;
      break;
    case "KeyG":
      recoverCase();
      break;
    case "KeyF":
      board();
      break;
    case "KeyV":
      toggleCameraView();
      break;
    case "KeyH":
      hud.hidden = !hud.hidden;
      break;
    case "KeyT":
      cycleWeather();
      break;
    case "KeyK":
      save();
      break;
    case "KeyL":
      load();
      break;
    case "KeyR":
      auto = !auto;
      break;
    case "KeyW":
    case "KeyS":
      auto = false;
      break;
    case "KeyB":
      triggerUTurn();
      break;
    case "Space":
      auto = false;
      if (!p.ride && !fall.active && y <= level(p.x, p.z) + 0.005) vY = 4;
      break;
  }
});
window.onkeyup = (e) => keys.delete(e.code);
window.onblur = () => {
  keys.clear();
  mobile.reset();
  mobileBrake = false;
  locomotion.reset();
  auto = false;
  if (request >= 0 || (exchange && !exchange.committed)) cancelExchange("已中止交接");
};
renderer.domElement.onclick = () => {
  if (!pauseMenu.isOpen() && !mobile.isActive()) renderer.domElement.requestPointerLock()?.catch(() => {});
};
onmousemove = (e) => {
  if (pauseMenu.isOpen() || mobile.isLookDragging()) return;
  if (document.pointerLockElement || e.buttons) {
    p.yaw += e.movementX * 0.003;
    pitch = T.MathUtils.clamp(pitch + e.movementY * 0.0025, -0.68, 0.88);
  }
};
const WEATHER_NAMES = ["晴天", "雨天", "夜晚"];
const pauseMenu = installPauseMenu({
  campus: "xiangan",
  online: activeSession?.mode === "online",
  nickname: activeSession?.nickname,
  pointerLockCanvas: renderer.domElement,
  getWeatherLabel: () => WEATHER_NAMES[p.mode % 3] ?? "晴天",
  onOpen: () => {
    keys.clear();
    mobile.reset();
    mobileBrake = false;
    locomotion.reset();
    auto = false;
  },
  onClose: () => {
    last = performance.now();
  },
  onSave: save,
  onLoad: () => load(),
  onRespawn: () => {
    campusBuses.playerState.ridingBusId = null;
    campusBuses.playerState.requestedStopId = null;
    campusBuses.playerState.waitingStopId = null;
    p.ride = false;
    p.x = plan.spawn.x;
    p.z = plan.spawn.z;
    p.yaw = 0;
    p.heading = 0;
    p.lx = plan.spawn.x - 0.66;
    p.lz = plan.spawn.z;
    speed = vY = pivot = waveUntil = 0;
    y = level(p.x, p.z);
    auto = false;
    say("已回到翔安东门起点");
  },
  onCycleWeather: () => {
    cycleWeather();
    return WEATHER_NAMES[p.mode];
  },
  onExit: () => {
    multiplayer.destroy();
    location.href = location.pathname;
  },
});
const mobile = createMobileControls({
  campus: "xiangan",
  lookCanvas: renderer.domElement,
  enableLook: () => !pauseMenu.isOpen(),
  onLookDelta: (dx, dy) => {
    p.yaw += dx * 0.0058;
    pitch = T.MathUtils.clamp(pitch + dy * 0.0046, -0.68, 0.88);
  },
  onJoystickMoveStart: () => {
    auto = false;
    cancelMovementExchange();
  },
});
const key = (k: string) => +keys.has(k);
const approach = (a: number, b: number, d: number) =>
  a + Math.sign(b - a) * Math.min(Math.abs(a - b), d);
let pivot = 0;
let seenSouth = 0;
let camLen = 4.9,
  phase = 0;
let hadSports = false;
let wasAirborne = false, peakDropSpeed = 0;
const fall = createFallRecovery();
function frame(dt: number) {
  t += dt;
  updateCampus(p.x, p.z, viewBudget.scale, 1);
  // A cold save on the track initially sees the upper terrace. Attach
  // grounded players to the newly loaded floor before drawing the bowl.
  const hasSports = sportsMounted.value > 0;
  if (!hadSports && hasSports && vY === 0) y = sportsFloor(p.x, p.z) ?? y;
  hadSports = hasSports;
  sorting?.update(p.x,p.z);
  let shelter = updateCat(t, p);
  // Hide the legacy static sightseeing cart at 一期学生公寓站 so live Nanqiang Line 1 King Long buses never clip into it.
  let shuttle = updateShuttle(p, campusBuses.buses.length > 0);
  if (t > timer) toast.textContent = "";
  updateTerrain(p.x, p.z);
  if (seenSouth !== southRevision) {
    seenSouth = southRevision;
    if (clearSouthOverlap(p)) {
      y = level(p.x, p.z);
      speed = vY = pivot = 0;
      locomotion.reset();
      cycleAxles = axles();
    }
  }
  const stick = mobile.getStick();
  let forward = auto ? 1 : T.MathUtils.clamp(key("KeyW") - key("KeyS") + stick.forward, -1, 1),
    side = T.MathUtils.clamp(key("KeyD") - key("KeyA") + stick.side, -1, 1);
  const running = !!key("ShiftLeft") || (stick.active && stick.sprinting);
  const braking = key("Space") !== 0 || mobileBrake;
  const yawRate = (key("ArrowRight") - key("ArrowLeft")) * 1.85;
  p.yaw += yawRate * dt;
  pitch = T.MathUtils.clamp(
    pitch + dt * (key("ArrowDown") - key("ArrowUp")),
    -0.68,
    0.88,
  );
  const oldHeading = p.heading;
  const grounded = vY <= 0 && y <= level(p.x, p.z) + 0.01;
  if (p.ride || resetActors) {
    locomotion.reset();
    fall.reset();
    wasAirborne = false;
    peakDropSpeed = 0;
  }
  const fallState = fall.step(dt);
  if (fallState.locked) {
    forward = 0;
    side = 0;
    auto = false;
  }
  let footSpeed = 0;
  let dx = 0,
    dz = 0;
  const ridingBus = campusBuses.ridingBus();
  if (ridingBus) {
    forward = 0;
    side = 0;
    auto = false;
    locomotion.reset();
    fall.reset();
    speed = vY = 0;
    p.x = ridingBus.x;
    p.z = ridingBus.z;
    p.lx = ridingBus.x;
    p.lz = ridingBus.z;
    y = level(p.x, p.z);
  } else if (p.ride) {
    speed = approach(
      speed,
      braking ? 0 : forward > 0 ? 7.6 * forward : forward < 0 ? 1.5 * forward : 0,
      dt * (braking ? 8 : !forward ? 0.8 : forward * speed < 0 ? 5 : 2.45),
    );
    if (pivot > 0) {
      let delta = Math.min(pivot, dt * 2.42);
      if (canSteer(p.heading + delta)) {
        pivot -= delta;
        p.heading += delta;
        p.yaw += delta;
      } else {
        pivot = 0;
        say("请等路面空出来再掉头");
      }
      speed = 0;
    }
    const da =
      side * dt * 1.63 * Math.min(1, Math.abs(speed) * 0.74) * Math.sign(speed);
    // Reject just the turn if either wheel would clip a wall. Keep rolling.
    if (da && canSteer(p.heading + da)) {
      p.heading += da;
      p.yaw += da;
    }
    dx = Math.sin(p.heading);
    dz = -Math.cos(p.heading);
    const test = (x: number, z: number) =>
      bikeOffsets.some(
        q => blockedMove(x + dx * q, z + dz * q, p.x + dx * q, p.z + dz * q),
      );
    const X = p.x + dx * speed * dt, Z = p.z + dz * speed * dt;
    if (!test(X, p.z)) p.x = X;
    else speed = 0;
    if (!test(p.x, Z)) p.z = Z;
    else speed = 0;
  } else if (fallState.active && fallState.locked) {
    const fx = p.x + fallState.dx, fz = p.z + fallState.dz;
    if (!blockedMove(fx, p.z, p.x, p.z)) p.x = fx;
    if (!blockedMove(p.x, fz, p.x, p.z)) p.z = fz;
    locomotion.reset();
    footSpeed = 0;
  } else {
    const step = locomotion.step(p, {
      forward, side, yawRate, running, loaded: !caseOnGround && p.helper < 0,
    }, dt, blockedMove);
    p.x = step.x;
    p.z = step.z;
    p.heading = step.heading;
    footSpeed = step.speed;
  }
  const floor = level(p.x, p.z);
  if (grounded)
    travel(dt, p.ride ? Math.abs(speed) : footSpeed, p.ride, p.mode === 1, braking);
  vY -= dt * 11;
  y = grounded ? floor : Math.max(floor, y + vY * dt);
  if (!grounded) {
    wasAirborne = true;
    peakDropSpeed = Math.max(peakDropSpeed, -vY);
  } else if (wasAirborne) {
    if (!p.ride && fall.triggerLanding(peakDropSpeed, Math.sin(p.heading), -Math.cos(p.heading))) {
      cancelExchange("摔倒了，先爬起来");
      say("哎呀，摔了一跤！");
    }
    wasAirborne = false;
    peakDropSpeed = 0;
  }
  if (y <= floor) vY = 0;
  if (!p.status && !exchange && request < 0 && (p.z < -8 || p.z > 27.95) && nearby() < 0) p.status = 2;
  if (p.ride) {
    p.bx = p.x;
    p.bz = p.z;
    p.ba = p.heading;
    phase += (speed * dt) / 0.338;
    if (forward > 0) bike.crank.rotation.x = phase * 0.44;
  }
  const axle = (sample: ReturnType<typeof wheel>, distance: number) => {
    const x = p.bx + distance * Math.sin(p.ba), z = p.bz - distance * Math.cos(p.ba);
    const { lift, hit, seam } = sample(x, z, p.ride ? speed : 0, dt, p.ba);
    if (p.ride) contact(hit, seam);
    return level(x, z) + lift;
  };
  const offsets = axleOffsets(0.55, 0.338, (q) => {
    const x = p.bx + q * Math.sin(p.ba), z = p.bz - q * Math.cos(p.ba);
    return level(x, z) + bumpHeight(x, z, 0.338, p.ba);
  });
  const f = axle(cycleAxles.front, offsets.front), b = axle(cycleAxles.rear, offsets.rear);
  bike.g.position.set(p.bx, (f + b) / 2 + offsets.drop, p.bz);
  bike.g.rotation.set(-Math.asin(T.MathUtils.clamp((f - b) / 1.1, -1, 1)), pi - p.ba, 0, "YXZ");
  bike.wheels.forEach((o) => (o.rotation.x = phase));
  transit(p.x,p.z);
  root.position.set(p.x, y, p.z);
  if (p.ride) {
    root.position.copy(bike.g.position);
    root.quaternion.copy(bike.g.quaternion);
  } else root.rotation.set(0, pi - p.heading, 0);
  // Include the ends of a parked bicycle in the pedestrian clearance.
  wheelOffsets.forEach((q, i) => wheelUsers[i].position.set(
    p.bx + Math.sin(p.ba) * q, y, p.bz - Math.cos(p.ba) * q));
  const near = nearby();
  if (pauseAt && (pauseAt.distanceTo(root.position) > .22 || p.ride)) pauseAt = undefined;
  if (request >= 0 && !resetActors) {
    const i = request;
    const volunteer = helpers[i].root;
    const ready = root.getObjectByName("PalmGrip") && volunteer.getObjectByName("PalmGrip") &&
      caseObj.getObjectByName("RailGrip") === luggage.grip;
    if (p.ride || (p.helper < 0 ? p.status !== 0 || near !== i : !atDesk() || p.helper !== i)) {
      cancelExchange("请在同伴身边停稳再交接");
    } else if (t - requestedAt > .9) {
      cancelExchange(ready ? "请在同伴身边停稳再交接" : "握点未就绪，请稍后重试");
    } else if (ready && !forward && !side && footSpeed < .02 && y === floor && canUseCase()) {
      exchange = beginHandoff(i, p.helper >= 0, root, volunteer, caseObj, luggage.grip, level,
        (x,z,r) => blocked(x,z,r) || campusLife.standingAt(x,z,r), shelter);
      request = -1;
      if (exchange) {
        pauseAt = undefined;
        volunteer.userData.side = 0;
        p.people[i] = [volunteer.position.x, volunteer.position.z];
      } else say("这里放不下箱子，移到旁边再按 E");
    }
  }
  if (exchange) {
    exchange.update(dt, shelter);
    const i = exchange.index, at = helpers[i].root.position;
    p.people[i][0] = at.x;
    p.people[i][1] = at.z;
    if (exchange.failed) cancelExchange(exchange.committed ? "" : "请在开阔平地重新交接");
  }
  helpers.forEach((a, i) => {
    if (exchange?.index === i || (pauseAt && i === p.helper)) {
      arrivals.stride[i] = exchange?.speed ?? 0;
      return;
    }
    const u = p.people[i];
    if (i === p.helper) {
      // At a retraced street or loop, trim the unvisited detour only.
      // The walker keeps their position and follows the remaining breadcrumbs.
      if (p.path.length > 10) {
        const cross = p.path.findIndex(
          ([x, z], j) => j < p.path.length - 9 && dist(x, z) < 0.65,
        );
        if (cross !== -1) p.path.length = cross + 1;
      }
      let last = p.path.at(-1);
      if (!last || dist(last[0], last[1]) > 0.38) p.path.push([p.x, p.z]);
      while (p.path.length && dist(...pair(p.path[0]), u[0], u[1]) < 0.14)
        p.path.shift();
      if (p.path.length && (p.path.length > 4 || dist(...pair(u)) > 1.44)) {
        let [x, z] = p.path[0],
          d = dist(x, z, u[0], u[1]),
          r = Math.min(
            1,
            (dt * (p.ride || p.path.length > 9 ? 4.1 : 2.25)) / d,
          );
        u[0] += (x - u[0]) * r;
        u[1] += (z - u[1]) * r;
        // A breadcrumb recorded before the shelter existed can run through it.
        // Detach in the same frame, before drawing the helper or the suitcase.
        if (shelter && shelterBarrier.helperInside(u)) shelter = updateCat(t, p);
        if (shuttle && shuttleBarrier.helperInside(u)) shuttle = updateShuttle(p, campusBuses.buses.length > 0);
      }
    }
    let desired =
      p.helper === i &&
      dist(...pair(u)) < 3 &&
      !blocked(u[0] - 0.94, u[1], 0.25)
        ? -0.94
        : 0;
    let offset = approach(
      a.root.userData.side ?? 0,
      desired,
      dt * 1.7,
    );
    if (shelter && offset < 0) offset = shelterBarrier.helperOffset(u[0], u[1], offset);
    if (shuttle && offset < 0) offset = shuttleBarrier.helperOffset(u[0], u[1], offset);
    a.root.userData.side = offset;
    const x = u[0] + offset;
    arrivals.stride[i] = placeHelper(a.root, x, level(x, u[1]), u[1], p.x, p.z, dt, resetActors);
  });
  const owner = p.helper >= 0 ? helpers[p.helper].root : root;
  if (caseOnGround && !p.ride && dist(p.lx, p.lz, owner.position.x, owner.position.z) < .85 &&
      clearLine(owner.position.x, owner.position.z, p.lx, p.lz, .245)) caseOnGround = false;
  const onRack = !caseOnGround && p.ride && p.helper < 0;
  luggage.retract(onRack ? 1 : 0.039 / 0.298);
  strapCase(onRack);
  if (caseOnGround) {
    caseTowed = false;
    caseObj.position.set(p.lx, level(p.lx, p.lz), p.lz);
    if (resetActors) caseObj.quaternion.identity();
  } else if (!exchange) {
    const atBay = shuttle && (shuttleBarrier.near(owner.position.x, owner.position.z) || shuttleBarrier.near(p.lx, p.lz));
    const follow = rollCase(caseObj, owner, p.lx, p.lz, dt, level, onRack, shelter, resetActors, p.helper >= 0,
      atBay ? shuttleBarrier : undefined);
    caseTowed = follow === 'held' || follow === 'rack';
    if (follow === 'left' && p.helper < 0 && !onRack) {
      caseOnGround = true;
      p.lx = caseObj.position.x;
      p.lz = caseObj.position.z;
    }
  } else caseTowed = false;
  p.lx = caseObj.position.x;
  p.lz = caseObj.position.z;
  const crossing = stepTraffic(walker, cars, p.ride ? bikeTraffic : onFootTraffic, dt, level, campusLife.traffic);
  pedestrian.root.position.set(walker.x, level(walker.x,crossingZ), crossingZ);
  pedestrian.root.rotation.y = walker.direction * pi / 2;
  const bumpSpeed = p.ride ? Math.abs(speed) : Math.max(footSpeed, running && (forward !== 0 || side !== 0) ? 3.5 : 0);
  const busBoxes = campusBuses.buses.map((b) => ({
    x: b.x, z: b.z, fx: b.fx, fz: b.fz, halfLen: 4.35, halfWid: 1.28,
  }));
  campusLife.update(t,dt,p.mode,p.x,p.z,p.ride ? mountedUsers : movingUsers,cars,bumpSpeed,busBoxes);
  if (campusLife.bumpToast) say(campusLife.bumpToast);
  cars.forEach((c, i) => {
    const dir = i ? 1 : -1, x = c.position.x, z = c.position.z;
    const cs = c.userData.speed || 0;
    if (!p.ride && !fall.active && cs >= 1.8 && Math.abs(p.x - x) < 1.35 && Math.abs(p.z - z) < 2.55) {
      const sideSign = Math.sign(p.x - x) || (i ? -1 : 1);
      if (fall.trigger(sideSign * 0.9, dir * 0.45, 3.6)) {
        cancelExchange("被车蹭到了");
        say("小心看路，摔了一跤！");
      }
    }
    const carAxle = (sample: ReturnType<typeof wheel>, offset: number) => {
      const at = z + dir * offset;
      const { lift, hit, seam } = sample(x, at, c.userData.speed || 0, dt, 0);
      if (hit || seam) {
        const gain = .48 * (1 - dist(x, at) / 18);
        if (gain > 0) contact(hit, seam, gain);
      }
      return level(x, at) + lift;
    };
    const wb = roadFleet.halfWheelbase(i);
    const hubs = axleOffsets(wb, 0.34, (q) => {
      const at = z + dir * q;
      return level(x, at) + bumpHeight(x, at, 0.335, 0);
    });
    const front = carAxle(carAxles[i].front, hubs.front);
    const rear = carAxle(carAxles[i].rear, hubs.rear);
    c.position.y = (front + rear) / 2 + hubs.drop;
    c.rotation.set(-Math.asin(T.MathUtils.clamp((front - rear) / (wb * 2), -1, 1)), i ? 0 : pi, 0, "YXZ");
  });
  roadFleet.update(cars, dt, p.mode);
  const busTick = campusBuses.update(
    t,
    dt,
    p.mode,
    p.x,
    p.z,
    p.ride,
    [
      { x: walker.x, z: crossingZ, radius: 0.48, label: "行人" },
      { x: p.x, z: p.z, radius: p.ride ? 0.55 : 0.43, label: "玩家" },
      ...cars.map((c) => ({ x: c.position.x, z: c.position.z, radius: 1.05, label: "车辆" })),
      ...campusLife.traffic.map((r) => ({ x: r.position.x, z: r.position.z, radius: 0.58, label: "骑行同学" })),
    ],
    Boolean(hud.hidden),
  );
  if (busTick.toast) say(busTick.toast);
  // A moving bus must not pass through the player or leave them trapped inside.
  if (!busTick.riding) {
    for (const b of campusBuses.buses) {
      const dx = p.x - b.x, dz = p.z - b.z;
      const lx = dx * b.fx + dz * b.fz, lz = -dx * b.fz + dz * b.fx;
      if (Math.abs(lx) >= 4.28 + 0.43 || Math.abs(lz) >= 1.23 + 0.43) continue;
      const side = lz >= 0 ? 1 : -1;
      const rx = -b.fz, rz = b.fx;
      for (const s of [side, -side]) {
        const px = b.x + b.fx * lx + rx * s * (1.23 + 0.43 + 0.08);
        const pz = b.z + b.fz * lx + rz * s * (1.23 + 0.43 + 0.08);
        if (blockedMove(px, pz, p.x, p.z)) continue;
        p.x = px; p.z = pz; y = level(px, pz);
        if (p.ride) { p.bx = px; p.bz = pz; }
        root.position.set(px, y, pz);
        break;
      }
      if (t - busHitAt > 2.5) {
        busHitAt = t;
        if (!p.ride && !fall.active && b.speed >= 1.5) {
          if (fall.trigger(side * rx, side * rz, 3.2)) {
            cancelExchange("被校巴蹭到了");
            say("小心看路，被校巴蹭到了！");
          }
        } else say(p.ride ? "小心校巴！" : "校巴停靠中，请绕行");
      }
      break;
    }
  }
  const mpToast = multiplayer.update(
    t,
    dt,
    {
      x: p.x,
      y,
      z: p.z,
      yaw: p.yaw,
      speed: p.ride ? speed : bumpSpeed,
      ride: p.ride,
      busId: busTick.riding ? (campusBuses.ridingBus()?.id ?? null) : null,
      mode: p.mode,
    },
    Boolean(hud.hidden),
  );
  if (mpToast) say(mpToast);
  // Prevent a parked Phoenix bike from remaining clipped inside an arriving/stopped campus bus.
  if (!p.ride) {
    for (const b of campusBuses.buses) {
      const dx = p.bx - b.x, dz = p.bz - b.z;
      const localX = dx * b.fx + dz * b.fz;
      const localZ = -dx * b.fz + dz * b.fx;
      if (Math.abs(localX) < 4.55 && Math.abs(localZ) < 1.55) {
        const rx = -b.fz, rz = b.fx;
        const sideSign = localZ > 0.45 ? 1 : -1;
        const targetZ = sideSign * 1.72;
        p.bx = b.x + b.fx * localX + rx * targetZ;
        p.bz = b.z + b.fz * localX + rz * targetZ;
      }
    }
  }
  if (busTick.riding) {
    const rb = campusBuses.ridingBus()!;
    p.x = rb.x;
    p.z = rb.z;
    y = level(p.x, p.z);
    p.lx = rb.x;
    p.lz = rb.z;
    person.visible = false;
    caseObj.visible = false;
    campusBuses.applyCamera(cam, p.yaw, pitch, cameraFloor);
  } else {
    caseObj.visible = true;
    const eye = new V(p.x, y + (p.ride ? 2.14 : 1.68), p.z),
      dir = new V(
        Math.sin(p.yaw) * Math.cos(pitch),
        -Math.sin(pitch),
        -Math.cos(p.yaw) * Math.cos(pitch),
      );
    if (p.ride) eye.y += .28 * (bike.g.position.y - y);
    let len = p.ride ? 5.38 : 5.04;
    for (let q = 0.14; q < len; q += 0.115) {
      let v = eye.clone().addScaledVector(dir, -q);
      if (v.y < cameraFloor(v.x, v.z) + 0.19 || blocked(v.x, v.z, 0.2, true)) {
        len = Math.max(0, q - 0.13);
        break;
      }
    }
    camLen = Math.min(len, camLen + dt * 6);
    person.visible = !first;
    if (!first && camLen < 2.4) {
      let f = 1 - camLen / 2.4;
      eye.y += f * 1.32;
      dir.y -= f * 2.55;
      dir.normalize();
    }
    cam.position.copy(eye).addScaledVector(dir, first ? 0 : -camLen);
    cam.position.y = Math.max(cam.position.y, cameraFloor(cam.position.x, cam.position.z) + 0.19);
    // People may cross the boom freely. When one reaches the camera itself,
    // walking away from a volunteer say, it rises over their head for a
    // moment instead of resting inside them.
    if (!first) {
      const at = cam.position;
      let lift = 0;
      const over = (x: number, y: number, z: number) => {
        // Head and shoulder height only: a low camera looking up is left alone.
        if (at.y > y + 1.9 || at.y < y + 1.1) return;
        lift = Math.max(lift, (y + 2.02 - at.y) * T.MathUtils.smoothstep(0.8 - Math.hypot(at.x - x, at.z - z), 0, 0.46));
      };
      for (const a of cameraPeople) over(a.root.position.x, a.root.position.y, a.root.position.z);
      campusLife.bodies(at.x, at.z, 0.8, over);
      at.y += lift;
    }
    cam.lookAt(cam.position.clone().add(dir));
    if (!first) cam.rotateX(0.109);
  }
  const shared = exchange?.hands;
  const pulling = shared ? !!shared.player : !caseOnGround && p.helper < 0 && !p.ride && caseTowed;
  const greeting = p.status || shared ? -1 : near;
  const rail = arrivals.animate(t, greeting, caseOnGround ? -1 : p.helper, owner, luggage.grip, crossing, resetActors, shared);
  const focus = greeting >= 0 ? helpers[greeting].root : atDesk() ? attendant.root : undefined;
  player.pose(t, dt, p.ride ? speed : footSpeed, t < waveUntil, pulling,
    p.ride ? bike.crank.rotation.x : undefined, shared ? shared.player : pulling ? rail : undefined, {
      turn: (oldHeading - p.heading) / dt,
      air: Math.max(0, y - floor),
      vertical: vY,
      gaze: shared ? .64 * shared.attention : focus && !p.ride ? gazeAt(root, focus) : 0,
      railYaw: pulling ? gripYaw(root, luggage.grip) : 0,
      handoff: shared,
      ground: footGround,
      reset: resetActors,
      fall: fallState.active ? fallState.progress : undefined,
    });
  if (exchange) {
    if (exchange.afterPose(dt)) commitExchange(exchange.index, exchange.returning);
    if (exchange?.done) {
      waveUntil = t + 1.2;
      exchange = undefined;
    }
  }
  const nearBike = dist(p.bx, p.bz) <= bikeReach;
  const openBusNear = !p.ride && !busTick.riding ? campusBuses.nearOpenBus(p.x, p.z) : null;
  const ridingBusNow = busTick.riding ? campusBuses.ridingBus()! : null;
  const busDoorsOpen = Boolean(ridingBusNow && (ridingBusNow.phase === "opening" || ridingBusNow.phase === "boarding"));
  const bikeBlockReason = nearBike ? bikeBlocker() : undefined;
  const deskWaiting = atDesk() && waitingForLuggage();
  const chatting = canChat() && Boolean(campusLife.talk(p.x, p.z));
  const volunteerNames = ["阿芷", "小林", "嘉宁"];
  const offerVolunteer = !p.status && near >= 0 && !exchange && request < 0 ? volunteerNames[near] : undefined;

  mobile.setHidden(Boolean(hud.hidden) || pauseMenu.isOpen());
  mobile.setJoystickVisible(!busTick.riding);
  if (mobile.isActive()) {
    const actions: MobileActionSlot[] = [];
    if (busTick.riding) {
      actions.push(
        { id: "bus-cam", label: "视角", icon: "eye", row: "core", onPress: toggleCameraView },
        {
          id: "bus-act",
          label: busDoorsOpen ? "下车" : "下车铃",
          icon: busDoorsOpen ? "bus" : "bell",
          variant: "primary",
          row: "core",
          onPress: interact,
        },
      );
    } else if (p.ride) {
      actions.push(
        { id: "dismount", label: "下车", icon: "bike", variant: "primary", row: "context", onPress: board },
        { id: "uturn", label: "掉头", icon: "uturn", row: "core", onPress: triggerUTurn },
        { id: "brake", label: "刹车", icon: "brake", variant: "danger", hold: true, row: "core", onHoldChange: (h) => { mobileBrake = h; } },
      );
    } else {
      if (openBusNear) {
        actions.push({ id: "bus-board", label: "上车", icon: "bus", variant: "primary", row: "context", onPress: board });
      } else if (caseOnGround) {
        actions.push({ id: "recover-case", label: "找回行李", icon: "bag", variant: "primary", row: "context", onPress: recoverCase });
      } else if ((exchange && !exchange.committed) || request >= 0) {
        actions.push({ id: "cancel-exchange", label: "取消", icon: "close", variant: "danger", row: "context", onPress: declineVolunteer });
      } else if (offerVolunteer) {
        actions.push(
          { id: "decline-offer", label: "不用了", icon: "close", row: "context", onPress: declineVolunteer },
          { id: "accept-offer", label: "好呀", icon: "check", variant: "primary", row: "context", onPress: interact },
        );
      } else if (p.status !== 3 && atDesk() && !deskWaiting) {
        actions.push({
          id: "desk-act",
          label: p.helper >= 0 ? "接回行李" : "办理报到",
          icon: p.helper >= 0 ? "bag" : "check",
          variant: "primary",
          row: "context",
          onPress: interact,
        });
      } else if (nearBike && !bikeBlockReason) {
        actions.push({ id: "bike-board", label: "骑车", icon: "bike", variant: "primary", row: "context", onPress: board });
      } else if (chatting) {
        actions.push({ id: "chat", label: "打招呼", icon: "chat", variant: "primary", row: "context", onPress: interact });
      }
      actions.push({ id: "jump", label: "跳", icon: "jump", iconOnly: true, row: "core", onPress: triggerJump });
    }
    mobile.setActions(actions);
    mobile.setUtilities([
      {
        id: "cam",
        icon: "eye",
        label: busTick.riding
          ? (campusBuses.camMode === "interior" ? "车内视角" : "车外视角")
          : first ? "第一人称" : "第三人称",
        onPress: toggleCameraView,
      },
      {
        id: "weather",
        icon: (["sun", "rain", "moon"] as const)[p.mode % 3] ?? "sun",
        label: WEATHER_NAMES[p.mode % 3] ?? "晴天",
        onPress: cycleWeather,
      },
    ]);
  }

  let prompt: string;
  if (mobile.isActive()) {
    prompt = formatXianganMobilePrompt({
      busRiding: Boolean(busTick.riding),
      busDoorsOpen,
      openBusCode: openBusNear?.code ?? null,
      caseOnGround,
      caseDistance: Math.round(dist(p.lx, p.lz)),
      ride: p.ride,
      exchangeCommitted: Boolean(exchange?.committed),
      exchanging: Boolean(exchange || request >= 0),
      status: p.status,
      nearBike,
      bikeDistance: Math.round(dist(p.bx, p.bz)),
      bikeBlocker: bikeBlockReason ?? null,
      volunteerName: !p.status && near >= 0 ? volunteerNames[near] : null,
      atDesk: atDesk(),
      waitingForLuggage: deskWaiting,
      hasHelper: p.helper >= 0,
      z: p.z,
      canChat: chatting,
    });
  } else {
    prompt = "WASD 行走　Shift 跑　点击转视角　ESC 菜单　H 隐藏";
    if (busTick.riding) {
      prompt = busDoorsOpen
        ? "E / F 下车　·　V 切换车内/车外视角"
        : "E 按下车铃　·　V 切换车内/车外视角　·　拖动环视";
    } else if (openBusNear)
      prompt = `E / F 乘坐 ${openBusNear.code}（南强1线）`;
    else if (caseOnGround)
      prompt = p.ride ? "F　下车后找回行李" : "行李在 " + Math.round(dist(p.lx, p.lz)) + " m 外　G 找回行李";
    else if (exchange?.committed)
      prompt = "行李已交接　·　正在收手";
    else if (exchange || request >= 0)
      prompt = "正在交接行李　·　Q 取消";
    else if (p.status === 3 && !p.ride && !nearBike)
      prompt = "已报到　·　自由探索翔安校区";
    else if (!p.status && near >= 0)
      prompt =
        volunteerNames[near] +
        "　同学，要帮你拉箱子吗？\nE 好呀　　 Q 不用了";
    else if (p.ride) prompt = "W 加速　A D 转向　空格 刹车　B 停车掉头　F 下车";
    else if (p.status !== 3 && atDesk()) {
      if (deskWaiting) prompt = p.helper >= 0 ? "等同伴走近后接回行李" : "请先带上行李再登记";
      else prompt = p.helper >= 0 ? "E　接回行李" : "E　办理新生报到";
    } else if (nearBike) prompt = bikeBlockReason ?? "F　借用凤凰自行车";
    else if (p.status)
      prompt =
        p.z > -55
          ? "红棚报到　·　前方 " +
            Math.round(dist(p.bx, p.bz)) +
            " m 可借车　 K 保存　 L 读取"
          : "沿敬贤路返回红棚　 K 保存　 L 读取";
    if (chatting) prompt += "　E　打招呼";
  }
  if (tip.textContent !== prompt) {
    // Node harnesses run the loop with a text-only footer (see campusBus.ts).
    if (typeof document.createElement === "function") tip.replaceChildren(...hintNodes(prompt));
    else tip.textContent = prompt;
  }
  const readout =
    (p.status === 3
      ? (Math.abs(p.x) <= 32 && p.z >= -360 ? "敬贤路" : "翔安校区")
      : (p.z < plan.desk.z ? "↩ " : "") + "报到点 " + Math.round(dist(plan.desk.x,plan.desk.z)) + " m") +
    (p.helper >= 0
      ? "　同伴 " + Math.round(dist(...pair(p.people[p.helper]))) + " m"
      : "");
  if (info.textContent !== readout) info.textContent = readout;
  resetActors = false;
  castWeather.value = p.mode;
  light(p.mode, t);
  // Queue the initial scene's shaders together once the sky and lights are
  // set. This includes the hidden cars that rotate in on the next lap.
  if (!sentFirstFrame) renderer.compile?.(world, cam);
  renderer.render(world, cam);
  pauseMenu.syncHudHidden(Boolean(hud.hidden));
  if (!sentFirstFrame) {
    sentFirstFrame = true;
    (globalThis as { __XMU_READY__?: () => void }).__XMU_READY__?.();
  }
}
let sentFirstFrame = false;
let last = performance.now();
function run(now: number) {
  if (pauseMenu.isOpen() && activeSession?.mode !== "online") {
    last = now;
    pauseMenu.syncHudHidden(Boolean(hud.hidden));
    mobile.setHidden(true);
    requestAnimationFrame(run);
    return;
  }
  const rawDt = now - last;
  // Check the raw frame gap before the physics clock clamps it to 50 ms.
  if (rawDt > 250) exchange?.interruptSample();
  if (rawDt > 500) locomotion.reset();
  viewBudget.sample(rawDt, updateCampus.pending ?? 0);
  frame(Math.max(0.001, Math.min(0.05, rawDt / 1000)));
  last = now;
  requestAnimationFrame(run);
}
requestAnimationFrame(run);
