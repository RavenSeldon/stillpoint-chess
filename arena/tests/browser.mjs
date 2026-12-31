/** Real pages in Chrome: keyboard entry, tap, drag, typing, confirm, promotion, reconnect, reload, consent, desk, overlay. */
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { boot } from "./server.helpers.js";
import { Bot, jar, post, until } from "../scripts/bots.js";

const shots = process.env.SHOTS;
const s = await boot({ ARENA_SPEED: "15", ARENA_SIZE: "4", ARENA_NAME: "Quiet Knights, night one" });
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: "chrome" });
const errors = [], bots = [];
const page = async (opts = {}) => { const c = await browser.newContext({ viewport: { width: 1180, height: 860 }, ...opts }); const p = await c.newPage(); p.setDefaultTimeout(8000); p.on("pageerror", (e) => errors.push(String(e))); p.on("console", (m) => m.type() === "error" && errors.push(m.text())); return p; };
const shot = (p, name) => shots && p.screenshot({ path: `${shots}/${name}.png` });
const step = (t) => console.log("  ok", t);
const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
try {
  // practice: no clock
  const a = await page(); await a.goto(s.base + "/practice"); const sq = (p, n) => p.locator(`.table [data-sq=${n}]`);
  await sq(a, "e2").click(); await sq(a, "e4").click(); assert.equal(await sq(a, "e4").getAttribute("data-man"), "wp");
  await sq(a, "e7").dragTo(sq(a, "e5")); assert.equal(await sq(a, "e5").getAttribute("data-man"), "bp", "drag");
  await sq(a, "g1").dragTo(sq(a, "g5")); assert.equal(await sq(a, "g1").getAttribute("data-man"), "wn", "an impossible drop goes back");
  await a.fill("#typed", "Nf3"); await a.press("#typed", "Enter"); assert.equal(await sq(a, "f3").getAttribute("data-man"), "wn", "typed");
  await sq(a, "d7").focus(); await a.keyboard.press("Enter"); await a.keyboard.press("ArrowDown"); await a.keyboard.press("ArrowDown"); await a.keyboard.press("Enter"); assert.equal(await sq(a, "d5").getAttribute("data-man"), "bp", "keyboard");
  assert.equal(await a.locator(".table .sq[tabindex='0']").count(), 1, "one tab stop");
  await a.selectOption("#from", "promote"); await sq(a, "a7").click(); await sq(a, "a8").click(); await shot(a, "promotion");
  await a.getByRole("button", { name: "knight" }).click(); assert.equal(await sq(a, "a8").getAttribute("data-man"), "wn", "no silent queen");
  step("tap, drag, keys, typing and promotion on one board");

  // entry with the keyboard only
  await a.goto(s.base + "/"); await a.waitForSelector("#alias"); await shot(a, "lobby");
  await a.focus("#alias"); await a.keyboard.type("Quiet Heron"); await a.focus("#adult"); await a.keyboard.press("Space"); await a.focus("#agree"); await a.keyboard.press("Space"); await a.keyboard.press("Tab"); await a.keyboard.press("Tab"); await a.keyboard.press("Enter");
  await a.waitForURL("**/play"); await a.waitForSelector("#ready"); await a.focus("#ready"); await a.keyboard.press("Enter"); await a.waitForSelector("text=You're ready"); step("entry and ready by keyboard");
  const b = await page({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); await b.goto(s.base + "/"); await b.click("text=Pick a neutral name"); await b.check("#adult"); await b.check("#agree"); assert.ok((await wide(b)) <= 0); await b.click("text=Take a seat >> nth=-1"); await b.waitForURL("**/play"); await b.click("#ready");
  for (let i = 0; i < 2; i++) bots.push(await Bot.join(s.base, ["Amber Kite", "Velvet Otter"][i], { headers: { "x-forwarded-for": `10.2.0.${i}` }, think: 150, maxPlies: 8 }));
  const host = await page(); await host.goto(s.base + "/host#arbiter-key"); await host.waitForSelector("#word"); assert.equal(new URL(host.url()).hash, "", "key leaves the address bar"); await until(async () => (await host.textContent("#desk")).includes("4 of 4 ready")); await shot(host, "desk");
  const room = await page(); await room.goto(s.base + "/"); const air = await page({ viewport: { width: 1920, height: 1080 } }); await air.goto(s.base + "/overlay");
  await host.fill("#word", "lantern"); await host.click("text=Close entry and draw seats");
  for (const p of [a, b]) { await p.waitForSelector("text=/You play .* at/"); assert.ok((await wide(p)) <= 0, "no sideways scroll"); }
  await shot(a, "checkin"); await shot(b, "checkin-phone"); await shot(air, "overlay"); await shot(room, "room");
  await a.click("#ready"); await b.click("#ready");

  // play: each of our pages moves when it can, until its game is decided
  await a.waitForSelector(".time.on", { timeout: 20000 }); await b.waitForSelector(".time.on"); await shot(b, "playing-phone");
  assert.equal(await a.locator(".shielded .outside").first().isVisible(), false, "Focus Shield is on");
  // The public draw can pair both browser users together, in either colour.
  const paired = (await b.textContent(".plate >> nth=0")).startsWith("Quiet Heron,");
  const white = (await a.textContent(".plate >> nth=1")).includes("White");
  if (paired && !white) {
    await sq(b,"e2").tap(); await sq(b,"e4").tap();
  }
  step(paired ? "browser seats face each other" : "browser seats face different bots");
  await until(async () => (await a.textContent(".turn")).startsWith("Your move")); await shot(a, "playing");
  await a.click("text=Colours and comfort"); await a.check("#c-confirm");
  await a.fill("#typed", white ? "e4" : "e5"); await a.press("#typed", "Enter"); await a.waitForSelector("#send"); await shot(a, "confirm");
  assert.equal(await sq(a, white ? "e4" : "e5").getAttribute("data-man"), white ? "wp" : "bp"); await a.keyboard.press("Enter"); await a.waitForSelector("#send", { state: "detached" });
  const sent = white ? "e4" : "e5";
  await until(async () => (await a.textContent(".moves")).includes(sent));
  step("a preview is distinct from a sent move, and Enter sends it once");
  await a.context().setOffline(true); await a.evaluate(() => 0); await a.context().setOffline(false);
  await a.reload(); await a.waitForSelector(".moves"); assert.ok((await a.textContent(".moves")).includes(sent), "the confirmed move is there after a reload"); step("reload mid-game returns to the board");
  for (const p of (paired ? [a] : [a,b])) { await p.click("text=Resign game"); await p.click("dialog >> text=Resign >> nth=-1"); await p.waitForSelector("text=You lost this match"); }
  if (paired) await b.waitForSelector("text=You won the match");
  await a.waitForSelector("text=/You play .* at/", { timeout: 25000 }); assert.equal(await a.locator(".hearts").first().getAttribute("aria-label"), "1 heart"); step("one heart lost, next match shown with a time");

  // consent and One Useful Move
  const node = await a.evaluate(() => document.querySelector("details[id^=g-]").id.slice(2)); await a.click(`#g-${node} summary`); await a.waitForSelector(`#yes-${node}1`); await a.check(`#yes-${node}1`);
  const foe = [b, ...bots].find((x) => x instanceof Bot && x.view.matches.some((m) => m.node === node));
  if (foe) await foe.send({ type: "consent", node, yes: true }); else { await b.click(`#g-${node} summary`); await b.check(`#yes-${node}1`); }
  // A resignation can happen after a single ply. Start and step to the first
  // played move, also checking that the unplayed position cannot be offered.
  await a.click(`#g-${node} >> text=Start`);
  assert.equal(await a.isDisabled(`#pick-${node}1`), true);
  await a.click(`#g-${node} >> text=Forward`);
  await a.fill(`#th-${node}1`, "I wanted a quiet square for the knight."); await shot(a, "offer"); await a.click(`#pick-${node}1`); await a.waitForSelector("text=Offered:");
  await until(async () => (await host.textContent("#desk")).includes("I wanted a quiet square")); step("both players agreed, so the desk can show it");
  await host.locator("[name=opt]").nth(0).check(); await host.locator("[name=opt]").nth(1).check(); await host.click("text=Let the room choose"); await room.waitForSelector("#vote-1"); await room.click("#vote-2"); await until(async () => (await air.textContent("#stage")).includes("1 vote")); await shot(air, "overlay-vote");
  await host.getByRole("button", { name: "Show", exact: true }).nth(1).click(); await room.waitForSelector("#idea"); await room.fill("#idea", "a2"); await room.press("#idea", "Enter");
  await host.click("text=/^Next$/"); await host.waitForTimeout(300); await host.click("text=/^Next$/"); await air.waitForTimeout(800); await shot(air, "overlay-move"); await shot(room, "room-stage"); await shot(host, "desk-live"); step("vote, idea and reveal on the room page and overlay");
  assert.ok((await wide(room)) <= 0);
  await room.setViewportSize({ width: 360, height: 800 }); assert.ok((await wide(room)) <= 0, "360 px"); await room.goto(s.base + "/rules"); assert.ok((await wide(room)) <= 0); await room.setViewportSize({ width: 1180, height: 860 }); await shot(room, "rules");
  await a.click("text=Leave tournament"); await a.click("dialog >> text=Leave >> nth=-1"); await a.waitForSelector("text=You've left the tournament"); step("leaving takes one confirmation and no reason");
  assert.deepEqual(errors.filter((e) => !/ERR_INTERNET_DISCONNECTED|WebSocket/.test(e)), []); step("no page errors");
} catch (e) { console.error(e, errors, s.p.log.slice(-1500)); process.exitCode = 1; for (const [i, c] of browser.contexts().entries()) await c.pages()[0]?.screenshot({ path: `/tmp/fail-${i}.png` }).catch(() => {}); }
for (const x of bots) x.close();
await browser.close(); await s.stop();
