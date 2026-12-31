/** One browser player and nine idle seats on an isolated loopback event. */
import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import { chromium } from "playwright";
import { Bot, Client, jar, post, until } from "../scripts/bots.js";
import { boot } from "./server.helpers.js";

const service = await boot({ ARENA_SIZE: "100", ARENA_SPEED: "20" });
const { base } = service, peers = [], errors = [];
let browser;
try {
  browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: "chrome" });
  const page = await browser.newPage({ viewport: {width: 390, height: 844} });
  page.on("pageerror", e => errors.push(e.message));
  page.setDefaultTimeout(14000);
  const box = page.getByRole("checkbox", {name: "Keep me out of the spotlight", exact: true});
  const state = off => page.waitForSelector("#stream-privacy summary:has-text('Spotlight " + (off ? "off" : "allowed") + "')");
  const toggle = async off => {
    await box.press("Space");
    await state(off);
    assert.equal(await box.isChecked(), off);
    assert.ok(await box.evaluate(input => document.activeElement === input), "keyboard focus stays on the privacy control");
  };
  await page.goto(base + "/");
  assert.equal(await box.isChecked(), false);
  await page.fill("#alias", "Quiet Kite");
  await box.check();
  await page.check("#adult");
  await page.check("#agree");
  await page.click("#entry button.primary");
  await page.waitForURL("**/play");
  await state(true);
  await page.reload();
  await state(true);
  await page.click("#stream-privacy summary");
  assert.equal(await box.isChecked(), true);
  await toggle(false);
  await page.click("#ready");

  const host = new Client(base, "desk", jar(await post(base, "/api/staff", {key:"host-key"})));
  peers.push(host);
  for (let n = 1; n <= 9; n++) peers.push(await Bot.join(base, "Visitor " + n, {idle:true, headers:{"x-forwarded-for":"10.0.1."+n}}));
  const others = peers.slice(1);
  await until(() => others.every(p => p.view));
  await Promise.all(others.map(p => p.send({type:"ready"})));
  await until(() => host.view?.readyCount === 10);
  assert.ok((await host.send({type:"draw", readyCount:10, phrase:"otter"})).ok);
  await until(() => others.every(p => p.view.board?.status === "checkin"));
  await Promise.all(others.map(p => p.send({type:"ready", game:p.view.board.id})));
  await page.getByRole("button", {name:"Check in", exact:true}).click();
  await page.waitForSelector("body.shielded #typed");
  await toggle(true);
  const seat = () => host.view.seats.find(p => p.alias === "Quiet Kite");
  await until(() => seat()?.noSpotlight);
  assert.equal((await host.send({type:"featureThread", slot:seat().slot})).ok, false);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  // Leave a recorded move to review. Keep every other board private.
  const opponent = others.find(p => p.view.board?.opponent === "Quiet Kite");
  if (opponent.view.board.colour === "w") {
    assert.ok((await opponent.send({type:"move", game:opponent.view.board.id, turn:0, uci:"e2e4"})).ok);
  } else {
    await page.fill("#typed", "e4");
    await page.press("#typed", "Enter");
  }
  await until(() => opponent.view.board?.moves.length === 1);
  await page.getByRole("button", {name:"Leave tournament"}).click();
  await page.click("dialog button.danger");
  await page.waitForSelector("text=You've left the tournament");
  const black = others.filter(p => p !== opponent && p.view.board?.colour === "b");
  await Promise.all(black.map(p => p.send({type:"resign", game:p.view.board.id})));
  await until(() => host.view.wave === 2);
  await page.click("details[id^='g-'] summary");
  await page.waitForSelector("text=Copy PGN");
  assert.equal(await page.locator("[id^='yes-']").count(), 0);
  await toggle(false);
  await page.check("[id^='yes-']");
  await toggle(true);
  assert.equal(await page.locator("[id^='yes-']").count(), 0);
  await toggle(false);
  assert.equal(await page.isChecked("[id^='yes-']"), false, "previous consent stays withdrawn");
  assert.deepEqual(errors, []);
  console.log("Privacy at entry, reload, keyboard, Focus Shield, host exclusion, exit, PGN and fresh consent passed.");
} finally {
  for (const p of peers) p.close();
  await browser?.close();
  await service.stop();
  rmSync(service.dir, {recursive:true, force:true});
}
