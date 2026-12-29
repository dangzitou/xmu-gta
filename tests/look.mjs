import { chromium } from "playwright-core";
import { enterSolo } from "./arrivalBrowser.mjs";
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-gpu", "--use-angle=metal"],
});
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }),
  k = page.keyboard;
page.on("pageerror", console.error);
await page.goto("http://localhost:5187");
await enterSolo(page);
await page.waitForFunction(() =>
  document.querySelector("footer")?.innerText.includes("WASD"),
);
await k.press("h");
for (let name of ["sun", "rain", "night"]) {
  await page.waitForTimeout(450);
  await page.screenshot({ path: "tests/" + name + ".png" });
  await k.press("t");
}
await browser.close();
