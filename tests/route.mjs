import { chromium } from "playwright-core";
import { enterSolo } from "./arrivalBrowser.mjs";

const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || (process.platform === "win32" ? "msedge" : "chrome"),
  args: process.platform === "darwin" ? ["--enable-gpu", "--use-angle=metal"] : ["--enable-gpu"],
});
const page = await browser.newPage({
    recordVideo: { dir: "tests/raw", size: { width: 1280, height: 720 } },
    viewport: { width: 1920, height: 1080 },
  }),
  k = page.keyboard;
page.on("pageerror", console.error);
const wait = (n) => page.waitForTimeout(n),
  press = (s) => k.press(s),
  log = async () =>
    console.log(
      new Date().toISOString(),
      await page.locator("main").innerText(),
    );
const until = async (expr) =>
  page.waitForFunction(expr, null, { timeout: 85000 });
const snap = async (name) => {
  await page.screenshot({ path: "tests/" + name + ".png" });
  await log();
};
const hold = async (key, n) => {
  await k.down(key);
  await wait(n);
  await k.up(key);
};
try {
  await page.goto("http://localhost:4187/");
  await enterSolo(page);
  await until(() => document.querySelector("footer").innerText.includes("WASD"));
  await wait(1600);
  await k.down("w");
  await until(() =>
    document.querySelector("footer").innerText.includes("箱子"),
  );
  await k.up("w");
  await wait(1300);
  await snap("ask");
  await press("e");
  // Walking too early cancels the exchange. Wait for the actual owner change.
  await until(() => document.querySelector("aside").textContent.includes("同伴"));
  await hold("w", 12600);
  await wait(400);
  await press("b");
  await wait(1300);
  await snap("back");
  await wait(1600);
  await press("b");
  await k.down("w");
  await until(() => document.querySelector("footer").textContent.includes("借用凤凰自行车"));
  await k.up("w");
  await wait(900);
  await snap("bike");
  await press("f");
  await until(() => document.querySelector("footer").textContent.includes("加速"));
  await wait(850);
  await snap("onboard");
  await k.down("w");
  await until(() =>
    document.querySelector("aside").innerText.startsWith("↩ 报到点 115 m"),
  );
  await snap("junction");
  await until(() =>
    document.querySelector("aside").innerText.startsWith("↩ 报到点 258 m"),
  );
  await k.up("w");
  await hold("Space", 1300);
  await snap("brake");
  await press("b");
  await wait(2200);
  await snap("return");
  await k.down("w");
  await until(() =>
    /^↩ 报到点 [45] m/.test(document.querySelector("aside").innerText),
  );
  await k.up("w");
  await hold("Space", 1300);
  await press("f");
  await wait(600);
  await snap("desk");
  await wait(1100);
  await press("k");
  await wait(1900);
  await press("l");
  await wait(1800);
  await hold("ArrowLeft", 720);
  await wait(1800);
  await press("v");
  await wait(1500);
  await hold("ArrowLeft", 870);
  await wait(1800);
  await press("v");
  await hold("w", 3900);
  await wait(1700);
  await hold("s", 3900);
  await wait(1800);
  await press("b");
  await wait(2600);
  await hold("ArrowLeft", 800);
  await wait(1800);
  await hold("ArrowLeft", 820);

  await until(() => document.querySelector("footer").textContent.startsWith("E　接回行李"));
  await wait(900);
  await hold("ArrowRight", 800);
  await press("e");
  await until(() => document.querySelector("footer").textContent.includes("办理新生报到"));
  await press("e");
  // Near the parked bike the footer offers F even after successful registration.
  await until(() => {
    const saved = JSON.parse(localStorage.getItem("jingxian1"));
    return saved?.status === 3 && saved.helper === -1 && saved.arrival?.transferId === 2;
  });
  await wait(1400);
  await snap("done");
  await wait(2200);
} finally {
  const video = page.video();
  await page.close();
  await video.saveAs("tests/arrival.webm");
  await video.delete();
  await browser.close();
}
