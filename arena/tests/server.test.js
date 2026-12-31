import test from "node:test";
import assert from "node:assert/strict";
import WebSocket from "ws";
import { boot } from "./server.helpers.js";
import { Bot, Client, jar, post, until } from "../scripts/bots.js";

const code = (url, headers) => new Promise((r) => { const w = new WebSocket(url, { headers }); w.on("unexpected-response", (_, x) => r(x.statusCode)); w.on("close", (c) => r(c)); w.on("error", () => {}); });

test("doors: origins, sessions, keys, invites, return keys, receipts and floods", { timeout: 40_000 }, async () => {
  const s = await boot({ ARENA_SPEED: "60", ARENA_SIZE: "4" }); const { base } = s, live = base.replace("http", "ws") + "/live?as=";
  assert.equal(await code(live + "watch", { origin: "https://evil.example" }), 403);
  assert.equal(await code(live + "watch", {}), 403);
  assert.equal(await code(live + "player", { origin: base }), 4003);
  assert.equal(await code(live + "desk", { origin: base, cookie: "arena_staff=guess" }), 4003);
  assert.equal((await post(base, "/api/join", { alias: "Xx", adult: true, rules: true }, { origin: "https://evil.example" })).status, 403);
  assert.match((await (await post(base, "/api/join", { alias: "Xx", rules: true })).json()).message, /18/);
  assert.equal((await post(base, "/api/staff", { key: "nope" })).status, 400);
  for (const p of ["/data/keys.json", "/core/%2e%2e/data/keys.json", "/js/..%2f..%2fdata/arena.sqlite", "/server/index.js", "/package.json", "/core/../server/store.js"]) assert.equal((await fetch(base + p)).status, 404, p);

  const host = new Client(base, "desk", jar(await post(base, "/api/staff", { key: "host-key" })));
  await until(() => host.view);
  assert.equal((await host.send({ type: "inspect", node: "A" })).code, "role");
  const { codes } = await host.send({ type: "invites", count: 5 });
  const ip = (n) => ({ "x-forwarded-for": `10.1.0.${n}` });
  await assert.rejects(Bot.join(base, "Nocode", { headers: ip(1) }), /invitation/);
  const bots = []; for (let i = 0; i < 4; i++) bots.push(await Bot.join(base, `P${i} <b>`, { code: codes[i], headers: ip(i + 2), idle: true }));
  await assert.rejects(Bot.join(base, "Again", { code: codes[0], headers: ip(9) }), /already been used/);

  const { key } = await (await post(base, "/api/return-key", {}, { cookie: bots[0].cookie })).json();
  const again = await post(base, "/api/return", { key }, ip(20));
  const second = new Client(base, "player", jar(again)); await until(() => second.view);
  assert.equal(second.view.me.alias, "P0 <b>");
  assert.equal((await post(base, "/api/return", { key }, ip(21))).status, 400, "a redeemed key cannot be replayed");
  assert.ok(!s.p?.log?.includes("/host#"), "ordinary startup logs contain no staff links");
  await post(base, "/api/return-key", {}, { cookie: bots[0].cookie });
  assert.equal((await post(base, "/api/return", { key }, ip(21))).status, 400, "an old key stops working");

  for (const b of bots) await b.send({ type: "ready" });
  await host.send({ type: "draw", phrase: "moss" }); await until(() => bots.every((b) => b.view.board));
  await Promise.all(bots.map((b) => b.send({ type: "ready", game: b.view.board.id })));
  const w = await until(() => bots.find((b) => b.view.board?.status === "running" && b.view.board.colour === "w"), 8000);
  const game = w.view.board.id, move = { type: "move", game, turn: 0, uci: "e2e4" };
  assert.deepEqual(await w.send(move, "same"), { t: "ack", id: "same", ok: true, repeated: false });
  assert.equal((await w.send(move, "same")).repeated, true, "a retry is recognised");
  assert.equal((await w.send({ ...move, uci: "d2d4" }, "same")).code, "reused");
  assert.equal((await w.send({ type: "draw", phrase: "x" })).code, "role");
  assert.equal((await w.send({ type: "constructor" })).code, "unknown");
  assert.equal((await w.send({ type: "join", seat: "zz", alias: "Extra" })).code, "unknown");
  await until(() => w.view.board.moves.length === 1); assert.deepEqual(w.view.board.moves, ["e2e4"]);

  const arb = new Client(base, "desk", jar(await post(base, "/api/staff", { key: "arbiter-key" }))); await until(() => arb.view);
  const node = game[0];
  assert.equal((await arb.send({ type: "inspect", node })).code, "inspect", "a running board stays closed");
  await arb.send({ type: "hold", game }); assert.equal((await arb.send({ type: "inspect", node })).board.moves[0], "e4");

  const flood = new Client(base, "watch"); await until(() => flood.view); flood.closed = true;
  for (let i = 0; i < 60; i++) flood.ws.send('{"t":"ping","c":1}');
  await until(() => flood.code === 4008, 3000, "flood to be closed");
  const junk = new Client(base, "watch"); await until(() => junk.view); junk.closed = true; junk.ws.send("{"); await until(() => junk.code === 4000);
  for (const c of [...bots, second, host, arb]) c.close(); await s.stop();
  assert.ok(!/Error/.test(s.p.log), s.p.log);
});
