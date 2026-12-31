import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import WebSocket from "ws";
import { Store } from "../server/store.js";
import { recover } from "../core/arena.js";
import { playerView, publicView } from "../core/views.js";
import { Sim } from "./helpers.js";
import { boot } from "./server.helpers.js";
import { Client, jar, post, until } from "../scripts/bots.js";

test("100 seats: assigned path alone on a player connection, pending exits stay off air", () => {
  const s = new Sim({ size: 100 });
  s.draw();
  const [g, h] = s.games("checkin");
  const field = publicView(s.state);
  const seat = playerView(s.state, g.w, null, { compact: true });
  assert.equal(field.seats.length, 100);
  assert.equal(field.boards, 50);
  assert.deepEqual(seat.bracket, field.bracket.filter(m => m.node === g.node));
  assert.ok(!("seats" in seat) && !("draw" in seat));
  assert.ok(!JSON.stringify(seat).includes('"' + h.w + '"'));
  s.as(g.w, { type: "ready", game: g.id });
  assert.deepEqual(publicView(s.state), field);
  s.as(g.b, { type: "withdraw" });
  assert.equal(s.state.seats[g.b].status, "left");
  assert.deepEqual(publicView(s.state), field);
  assert.equal(playerView(s.state, g.w).next.kind, "review");
});

test("100 seats: transactional game patches recover several boards and fold into the next checkpoint", () => {
  const path = join(mkdtempSync(join(tmpdir(), "arena-patches-")), "test.sqlite");
  let db = new Store(path);
  try {
    const s = new Sim({ size: 100 });
    s.draw();
    let seq = db.commit({ state: s.state, events: s.log, seq: 0, actor: "system", fresh: true });
    const save = (r, receipt) => {
      seq = db.commit({ state: s.state, events: r.events, seq, actor: "test", receipt });
    };
    const [g, h] = s.games("checkin");
    for (const board of [g, h]) for (const seat of [board.w, board.b]) {
      save(s.as(seat, { type: "ready", game: board.id }));
    }
    assert.deepEqual(db.load(), { seq, state: s.state });
    save(s.to(g.startsAt));
    const move = (board, uci) => {
      const turn = s.state.games[board.id].moves.length;
      return s.as(turn % 2 ? board.b : board.w, { type: "move", game: board.id, turn, uci });
    };
    save(move(g, "e2e4"), { cid: "move-1", body: "body-1" });
    save(move(h, "d2d4"));
    save(move(g, "e7e5"));
    assert.equal(db.q.patches.all(s.state.id).length, 2);
    db.close();
    db = new Store(path);
    const saved = db.load();
    assert.deepEqual(saved, { seq, state: s.state });
    assert.equal(db.receipt("test", "move-1"), "body-1");
    const held = recover(saved.state, s.now + 5000).state;
    assert.equal(held.games[g.id].hold.reason, "service");
    assert.deepEqual(held.games[g.id].moves, ["e2e4", "e7e5"]);
    // Failure to commit a duplicate receipt must roll back both log and game.
    const another = move(h, "d7d5");
    assert.throws(() => save(another, { cid: "move-1", body: "changed" }), /UNIQUE/);
    assert.deepEqual(db.load(), saved);
    save(another, { cid: "move-2", body: "body-2" });
    save(s.as(g.w, { type: "resign", game: g.id }));
    assert.equal(db.q.patches.all(s.state.id).length, 0);
    assert.deepEqual(db.load(), { seq, state: s.state });
  } finally { db.close(); }
});

test("128 invitations survive restart and stage updates remain optional for spectators", { timeout: 20_000 }, async () => {
  let s = await boot({ ARENA_SIZE: "100" });
  const { base, dir, port } = s;
  let desk, room, audience;
  const login = async () => {
    desk = new Client(base, "desk", jar(await post(base, "/api/staff", { key: "host-key" })));
    await until(() => desk.view, 4000);
  };
  try {
    await login();
    const made = await desk.send({ type: "newEvent", size: 128, entry: "open", name: "Final field" });
    assert.equal(made.ok, true);
    const { codes } = await desk.send({ type: "invites", count: 128 });
    assert.equal(new Set(codes).size, 128);
    desk.close();
    await s.stop("SIGKILL");
    s = await boot({}, dir, port);
    await login();
    assert.equal(desk.view.entry, "invite");
    assert.equal(desk.view.config.size, 128);
    const join = (alias, code) => post(base, "/api/join", { alias, code, adult: true, rules: true });
    assert.equal((await join("No invitation")).status, 400);
    // Several invited people may share a venue's address.
    for (let i = 0; i < 9; i++) assert.ok((await join("Visitor " + i, codes[i])).ok);
    assert.equal((await join("Used invitation", codes[0])).status, 400);

    room = new Client(base, "watch", jar(await fetch(base)));
    const frames = [];
    audience = new WebSocket(base.replace("http", "ws") + "/live?as=watch&stage=1", { headers: { origin: base } });
    audience.on("message", data => frames.push(JSON.parse(data)));
    await until(() => room.view && frames.length, 4000);
    assert.equal(frames[0].t, "view");
    assert.equal(frames[0].view.entries, 9);
    await desk.send({ type: "stage", mode: "vote", options: ["study:a", "study:b"] });
    assert.equal((await room.send({ type: "vote", n: 2 })).ok, true);
    const update = await until(() => frames.find(x => x.t === "stage" && x.stage.votes?.[1] === 1), 4000);
    await until(() => room.view.stage.votes?.[1] === 1, 4000);
    assert.deepEqual(update.stage, room.view.stage);
    assert.ok(Number.isFinite(update.now));
    assert.deepEqual(Object.keys(update).sort(), ["now", "stage", "t"]);
    assert.ok((await join("Another seat", codes[10])).ok);
    await until(() => frames.some(x => x.t === "view" && x.view.entries === 10), 4000);
  } finally {
    desk?.close(); room?.close(); audience?.close();
    if (s.p.exitCode === null && s.p.signalCode === null) await s.stop();
  }
});
