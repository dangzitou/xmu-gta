import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { enterSolo } from "./arrivalBrowser.mjs";
const browser = await chromium.launch({
  channel:
    process.env.BROWSER_CHANNEL ||
    (process.platform === "win32" ? "msedge" : "chrome"),
  args: ["--enable-gpu"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:5187");
  await enterSolo(page);
  await page.waitForFunction(() =>
    document.querySelector("footer").innerText.includes("WASD"),
  );
  const result = await page.evaluate(async () => {
    const { world, renderer, V } = await import("/src/world.ts");
    const { human, loadCast } = await import("/src/scene/cast.ts");
    await loadCast();
    const actor = human(1);
    const target = new V();
    const mesh = actor.root.getObjectByName("CampusB_Near");
    const sample = () => {
      actor.root.updateMatrixWorld(true);
      let low = Infinity;
      for (let i = 0; i < mesh.geometry.attributes.position.count; i++)
        low = Math.min(
          low,
          mesh.getVertexPosition(i, target).applyMatrix4(mesh.matrixWorld).y,
        );
      return low;
    };
    let soles = [],
      pedalError = 0,
      gripError = 0;
    for (let i = 0; i < 48; i++) {
      actor.pose(i / 24, i < 12 ? 0 : 1.72, false, true);
      soles.push(sample());
    }
    for (let i = 0; i < 48; i++) {
      const a = (i * Math.PI) / 24;
      actor.pose(2 + i / 24, 5, false, false, a);
      actor.root.updateMatrixWorld(true);
      actor.grip.getWorldPosition(target);
      gripError = Math.max(gripError, target.distanceTo(new V(0.293, 1.09, 0.267)));
      for (const s of [-1, 1]) {
        const foot = actor.root.getObjectByName(
          "CampusB_Foot" + (s > 0 ? "L" : "R"),
        );
        foot.getWorldPosition(target);
        // As in castMotion, the highest corner of the rotating 35 x 80 mm
        // pedal supports the sole. The ankle offset scales with the rig.
        let top = -Infinity;
        for (const y of [-0.0175, 0.0175])
          for (const z of [-0.04, 0.04])
            top = Math.max(top, 0.34 + (s * 0.16 + y) * Math.cos(a) - z * Math.sin(a));
        const expected = new V(
          0.167 * s,
          top + 0.088 * actor.rig.scale.y,
          s * 0.16 * Math.sin(a) - 0.066,
        );
        pedalError = Math.max(pedalError, target.distanceTo(expected));
      }
    }
    return {
      player: !!world.getObjectByName("Player"),
      stats: renderer.info.render,
      soles: [Math.min(...soles), Math.max(...soles)],
      pedalError,
      gripError,
    };
  });
  console.log(result);
  assert.deepEqual(errors, []);
  assert(result.player);
  assert(result.soles[0] > -0.02 && result.soles[1] < 0.02);
  assert(result.pedalError < 0.01);
  assert(result.gripError < 0.01);
} finally {
  await browser.close();
}
