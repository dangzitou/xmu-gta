import { chromium } from "playwright-core";
import { enterSolo } from "./arrivalBrowser.mjs";
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-gpu", "--use-angle=metal"],
});
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }),
  k = page.keyboard;
page.on("pageerror", console.error);
console.log(browser.version());
for (let run = 0; run < 2; run++) {
  await page.goto("http://localhost:4187");
  await enterSolo(page);
  await page.waitForFunction(() =>
    document.querySelector("footer")?.innerText.includes("WASD"),
  );
  console.log(
    "first frame",
    await page.evaluate(() => {
      const gl = document.querySelector("canvas").getContext("webgl2");
      return [
        performance.now(),
        gl.getParameter(
          gl.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL,
        ),
      ];
    }),
  );
  await page.evaluate(() => {
    window.times = [];
    let last = performance.now(),
      start = last;
    function step(t) {
      times.push([
        t - last,
        t - start,
        document.querySelector("aside").innerText,
      ]);
      last = t;
      if (t - start < 60300) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  });
  await k.down("w");
  await page.waitForTimeout(4200);
  await k.press("e");
  await page.waitForTimeout(40700);
  await k.up("w");
  await k.press("f");
  await k.down("w");
  await page.waitForTimeout(14900);
  await k.up("w");
  await k.press("Space");
  await page.waitForTimeout(700);
  console.log(
    await page.evaluate(() => {
      let a = times.slice(1).sort((a, b) => a[0] - b[0]),
        tail = a.slice(-Math.ceil(a.length / 100));
      return {
        frames: a.length,
        median: a[Math.floor(a.length * 0.5)][0],
        p95: a[Math.floor(a.length * 0.95)][0],
        low: (1000 * tail.length) / tail.reduce((s, x) => s + x[0], 0),
        stalls: a.slice(-4),
        end: times.at(-1),
        state: document.querySelector("footer").innerText,
      };
    }),
  );
}
await browser.close();
