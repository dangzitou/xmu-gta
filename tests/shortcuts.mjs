// After npm run build: python3 tools/slot --budget 2800,1500,480 node tests/shortcuts.mjs
// The browser context has its own save slot.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { preview } from "vite";
import { enterSolo } from "./arrivalBrowser.mjs";

const server = await preview({ preview: { host: "127.0.0.1", open: false } });
let browser;
try {
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || (process.platform === "win32" ? "msedge" : "chrome"),
    args: ["--enable-gpu"],
  });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(server.resolvedUrls.local[0]);
  await enterSolo(page);
  await page.waitForFunction(() => document.querySelector("footer")?.innerText.includes("WASD"));
  const k = page.keyboard;
  const slot = () => page.evaluate(() => JSON.parse(localStorage.getItem("jingxian1")));
  const save = async () => {
    await k.press("k");
    return slot();
  };

  // Change the weather so an accidental save or load is observable.
  const original = await save();
  await k.press("t");
  for (const key of ["Control+k", "Meta+k", "Alt+k"]) {
    await k.press(key);
    assert.deepEqual(await slot(), original, key + " overwrote the save");
  }
  // IME composition, consumed events and text entry must not trigger K either.
  await page.evaluate(() => {
    const input = document.createElement("input");
    document.body.append(input);
    input.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyK", bubbles: true }));
    input.remove();
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyK", isComposing: true }));
    const consumed = new KeyboardEvent("keydown", { code: "KeyK", cancelable: true });
    consumed.preventDefault();
    window.dispatchEvent(consumed);
  });
  assert.deepEqual(await slot(), original);
  for (const key of ["Control+l", "Meta+l", "Alt+l"]) await k.press(key);
  assert.equal((await save()).mode, 1, "A shortcut loaded the previous weather");

  await k.down("Shift");
  await k.down("w");
  await page.waitForFunction(() => document.querySelector("footer").innerText.includes("帮你拉箱子"));
  await k.up("w");
  await k.up("Shift");
  await page.waitForTimeout(600);
  assert.equal((await save()).status, 0);
  // Escape toggles the pause menu without accepting the offer.
  await k.press("Escape");
  assert.equal(await page.locator("#xmu-pause-overlay").getAttribute("aria-hidden"), "false");
  await k.press("Escape");
  assert.equal(await page.locator("#xmu-pause-overlay").getAttribute("aria-hidden"), "true");
  assert.equal((await save()).status, 0, "Pausing did not accept the offer");
  await k.press("e");
  await page.waitForFunction(() => document.querySelector("aside").innerText.includes("同伴"));
  // Reload the unanswered offer and take the other branch.
  await k.press("l");
  await k.press("q");
  assert.equal((await save()).status, 2, "Q should decline the restored offer");
  assert.deepEqual(errors, []);
  console.log("Shortcut isolation, save/load and both volunteer choices passed");
} finally {
  await browser?.close();
  await server.close();
}
