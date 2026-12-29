import { chromium } from "playwright-core";
import { enterSolo } from "./arrivalBrowser.mjs";
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-gpu", "--use-angle=metal"],
});
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }),
  k = page.keyboard;
page.on("pageerror", console.error);
const shot = async (n) => page.screenshot({ path: "tests/" + n + ".png" });
const wait = (n) => page.waitForTimeout(n),
  press = (s) => k.press(s);
async function drag(dx, dy = 0) {
  const x = 960 - dx / 2;
  await page.mouse.move(x, 500);
  await page.mouse.down();
  await page.mouse.move(x + dx, 500 + dy, { steps: 16 });
  await page.mouse.up();
  await page.evaluate(()=>document.exitPointerLock());
  await wait(330);
}
try {
  await page.goto("http://localhost:4187/");
  await enterSolo(page);
  await page.waitForFunction(() =>
    document.querySelector("footer").innerText.includes("WASD"),
  );
  await press("h");
  await drag(-96, -15);
  await shot("frontal");
  await page.reload();
  await enterSolo(page);
  await page.waitForFunction(()=>document.querySelector("footer").innerText.includes("WASD"))
  await k.down("Shift");
  await k.down("w");
  await page.waitForFunction(() =>
    document.querySelector("footer").innerText.includes("箱子"),
  );
  await press("q");
  await page.waitForFunction(() =>
    document.querySelector("aside").innerText.startsWith("↩ 报到点 18 m"),
  );
  await k.up("w");
  await k.up("Shift");
  await wait(500);
  await press("h");
  await drag(-283, 19);
  await shot("oblique");
  await drag(283, -19);
  await k.down("Shift");
  await k.down("w");
  await wait(2400);
  await k.up("w");
  await k.down("a");
  await wait(8700);
  await k.up("a");
  await k.up("Shift");
  await wait(450);
  await press("k");
  console.log(
    "wall",
    await page.evaluate(() => {
      let p = JSON.parse(localStorage.jingxian1);
      return [p.x, p.z, p.status];
    }),
  );
  await drag(-503, -40);
  await press("v");
  await shot("detail");
  await press("v");
  await drag(1030);
  await shot("wall2");
} finally {
  await browser.close();
}
