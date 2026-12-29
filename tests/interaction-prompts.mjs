// python3 tools/slot --budget 2800,1500,480 node tests/interaction-prompts.mjs
import assert from "node:assert/strict";
import { enterSolo, fixedClock, launchBrowser, sampleFrames } from "./arrivalBrowser.mjs";
import { createServer } from "vite";

const server = await createServer({ server: { host: "127.0.0.1", open: false } });
let browser;
try {
  await server.listen();
  browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(fixedClock, 60);
  if (process.env.ARRIVAL_FAST === "1") await page.addInitScript(sampleFrames);
  await page.goto(server.resolvedUrls.local[0]);
  await enterSolo(page);
  await page.waitForFunction(() => window.readyForFrame?.(), null, { polling: 50, timeout: 90000 });
  await page.evaluate(() => window.advance(3));
  const results = await page.evaluate(async () => {
    const { world, obstacle } = await import("/src/world.ts");
    const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code }));
    const press = code => {
      key("keydown", code);
      key("keyup", code);
    };
    const save = () => {
      press("KeyK");
      return JSON.parse(localStorage.getItem("jingxian1"));
    };
    const base = { ...save(), status: 3 };
    // Seed only this temporary browser context. Use the game's actual L/F/K handlers.
    async function attempt(x, z, bx, bz, ride = false) {
      localStorage.setItem("jingxian1", JSON.stringify({ ...base, x, z, bx, bz, ride, lx:x-.414, lz:z+.32 }));
      press("KeyL");
      window.advance(1);
      const offered = document.querySelector("footer").textContent.includes("借用凤凰");
      press("KeyF");
      const state = save();
      return { offered, riding: state.ride, x: state.x };
    }
    const far = await attempt(10.82, -68.8, 10.82, -71.6);
    const near = await attempt(10.82, -69.1, 10.82, -71.6);
    // The direct segment cuts across the corner of the east gate's plinth.
    const corner = await attempt(9, 3.25, 9.85, 1.75);
    // 5 mm clear of the east gate turnstile edge at x=9.778.
    const parked = await attempt(10.7, 0, 10.173, 0);
    const car = world.children.find(o => o.userData.ready && o.position.x > 0);
    const occupied = await attempt(1, car.position.z, car.position.x, car.position.z);
    const exit = await attempt(1, car.position.z, 1, car.position.z, true);
    const trapped = await attempt(car.position.x, car.position.z, car.position.x, car.position.z, true);
    const clear = await attempt(10.82, -71.6, 10.82, -71.6, true);
    function handoff(distance, remote = false, self = false) {
      const people = [[11.35, -37 + distance], ...base.people.slice(1)];
      const status = self ? 2 : 1;
      const state = {
        ...base, x: 11.35, z: -37, helper: self ? -1 : 0, status, people,
        path: self ? [] : [[11.35,-37]], lx: 10.3, lz: remote ? 26 : -37 + distance + .25,
      };
      localStorage.setItem("jingxian1", JSON.stringify(state));
      press("KeyL");
      window.advance(1);
      const prompt = () => document.querySelector("footer").textContent;
      const offered = prompt().startsWith("E");
      press("KeyE");
      const immediate = save().status;
      let frames = 0;
      if (offered) {
        while (frames < 400 && !prompt().includes("办理新生报到")) {
          window.advance(1);
          frames++;
        }
      }
      if (remote) window.advance(90);
      return { offered, immediate, status: save().status, usable: prompt().includes("办理新生报到") };
    }
    const waiting = handoff(4);
    const arrived = handoff(1.15);
    const farBox = handoff(1.15,true);
    const lostOwn = handoff(1.15,true,true);
    // At x=10.173 there is only 5 mm of spare clearance beside the turnstile.
    // A rejected turn must not leave the front or rear wheel inside it.
    async function steer(x, drive, turn, escape) {
      const mounted = await attempt(10.7, 0, x, 0);
      key("keydown", drive);
      key("keydown", turn);
      window.advance(24);
      key("keyup", turn);
      key("keyup", drive);
      const pose = save();
      const hits = [0.55, -0.55].map(q => obstacle(
        pose.x + Math.sin(pose.heading) * q, pose.z - Math.cos(pose.heading) * q, 0.39,
      ));
      key("keydown", escape);
      window.advance(39);
      key("keyup", escape);
      return { riding: mounted.riding, hits, heading: pose.heading, travel: save().z - pose.z };
    }
    const forward = await steer(10.173, "KeyW", "KeyD", "KeyW");
    const reverse = await steer(10.173, "KeyS", "KeyD", "KeyS");
    const backOut = await steer(10.173, "KeyW", "KeyA", "KeyS");
    const open = await steer(10.82, "KeyW", "KeyD", "KeyW");
    // Only the front (or rear) wheel reaches the traffic entry at z=-8.
    // Reuse a live car at the loop boundary instead of waiting for a full lap.
    async function reentry(ride, heading) {
      const x = car.position.x, z = -5;
      const bike = ride ? { bx: x, bz: z, ba: heading } : {};
      localStorage.setItem("jingxian1", JSON.stringify({ ...base, x, z, ride, heading, lx:x-.414, lz:z+.32, ...bike }));
      press("KeyL");
      car.position.z = -307;
      car.userData.speed = 6.5;
      window.advance(1);
      const state = save();
      return [state.ride, state.z, car.position.z];
    }
    const frontWheel = await reentry(true, 0);
    const rearWheel = await reentry(true, Math.PI);
    const onFoot = await reentry(false, 0);
    return { far, near, corner, parked, occupied, exit, trapped, clear, waiting, arrived, farBox, lostOwn,
      forward, reverse, backOut, open, frontWheel, rearWheel, onFoot };
  });
  console.log(results);
  assert.deepEqual(errors, []);
  const { far, near, corner, parked, occupied, exit, trapped, clear } = results;
  for (const sample of [far, corner, occupied]) {
    assert.ok(!sample.offered && !sample.riding, "Inaccessible bike should not be offered or mounted");
  }
  for (const sample of [near, parked]) {
    assert.ok(sample.offered && sample.riding, "Reachable bike should remain usable");
  }
  assert.ok(!exit.riding && exit.x < 1, "Dismount on the side away from traffic");
  assert.ok(trapped.riding, "Stay mounted when both exits are obstructed");
  assert.ok(!clear.riding && clear.x > 10.82, "Use the usual side when clear");
  assert.deepEqual(results.waiting, { offered: false, immediate: 1, status: 1, usable: false });
  assert.deepEqual(results.farBox, results.waiting);
  assert.deepEqual(results.lostOwn, { offered: false, immediate: 2, status: 2, usable: false });
  assert.deepEqual(results.arrived, { offered: true, immediate: 1, status: 2, usable: true });
  assert.deepEqual(results.frontWheel, [true, -5, -307]);
  assert.deepEqual(results.rearWheel, [true, -5, -307]);
  assert.deepEqual(results.onFoot, [false, -5, -8]);
  for (const sample of [results.forward, results.reverse, results.backOut, results.open]) {
    assert.ok(sample.riding);
    assert.deepEqual(sample.hits, ["", ""]);
  }
  assert.ok(results.forward.travel < -0.1, "Can ride past the plinth");
  assert.ok(results.reverse.travel > 0.1 && results.backOut.travel > 0.1, "Can reverse away");
  assert.ok(results.open.heading > 0.05, "Steering still works in open space");
} finally {
  await browser?.close();
  await server.close();
}
