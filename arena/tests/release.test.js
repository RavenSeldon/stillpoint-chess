import test from "node:test";
import assert from "node:assert/strict";
import { momentFor, recover } from "../core/arena.js";
import { Crowd } from "../core/crowd.js";
import { comebackRun, recap } from "../core/recap.js";
import { deskView, playerView, publicView } from "../core/views.js";
import { Sim } from "./helpers.js";

const resign = (s, g) => s.as(g.b, { type: "resign", game: g.id });
function finishGames(s) {
  for (const g of s.games("running")) resign(s, g);
  s.next();
}
function offer(s, g) {
  const node = g.node;
  for (const id of [g.w, g.b]) s.as(id, { type: "consent", node, yes: true });
  s.as(g.w, { type: "moment", node, game: g.id, ply: 0 });
  return node + ":" + g.w;
}

test("one early ruling reaches both seats but leaves the public draw, pulse and moment pool untouched", () => {
  const s = new Sim({ size: 100 });
  s.draw(); s.start();
  const g = s.games("running")[0];
  s.play(g.id, ["e2e4"]);
  resign(s, g);
  const before = publicView(s.state);
  const key = offer(s, g);
  s.as(g.b, { type: "challenge", node: g.node });
  s.arb({ type: "ruleMatch", node: g.node, decision: "uphold", why: "Verified" });
  assert.deepEqual(publicView(s.state), before);
  assert.equal(playerView(s.state, g.b).me.hearts, 1);
  assert.equal(playerView(s.state, g.w, null, { compact: true }).matches[0].status, "sealed");
  assert.equal(deskView(s.state, "host").boards, 49);
  assert.equal(momentFor(s.state, key), null);
  assert.throws(() => s.host({ type: "stage", mode: "moment", key }), { code: "stage" });
  const old = structuredClone(s.state);
  delete old.waveHearts;
  assert.deepEqual(publicView(recover(old, s.now).state), before);
  finishGames(s);
  const released = publicView(s.state);
  assert.equal(released.bracket.find((m) => m.node === g.node).winner, g.w);
  assert.equal(released.seats.find((x) => x.id === g.b).hearts, 1);
  assert.ok(momentFor(s.state, key));
});

test("a late appeal keeps the entire wave private, even when the event is stopped", () => {
  const s = new Sim();
  s.draw(); s.start();
  const [g] = s.games("running");
  for (const game of s.games("running")) resign(s, game);
  const before = publicView(s.state);
  s.as(g.b, { type: "challenge", node: g.node });
  s.next();
  assert.equal(deskView(s.state, "host").boards, 1);
  assert.deepEqual(publicView(s.state), before);
  s.host({ type: "end" });
  const stopped = publicView(s.state);
  assert.equal(stopped.recap, null);
  assert.deepEqual(stopped.seats, before.seats);
  assert.ok(stopped.bracket.filter((m) => m.wave === 1).every((m) => !m.winner && m.note === "Event stopped"));
});

test("the second wave remembers all 25 comeback wins after a break, later exits and a restart", () => {
  const s = new Sim({ size: 100, pilot: true });
  s.draw(); s.start(); finishGames(s); s.start();
  const ids = s.games("running").filter((g) => s.state.seats[g.w].hearts === 1).map((g) => g.w);
  const slots = ids.map((id) => s.state.draw.order.indexOf(id) + 1).sort((a, b) => a - b);
  finishGames(s);
  const v = publicView(s.state), r = recap(v);
  assert.deepEqual([v.phase, r.wave, r.hit, r.out, r.left], ["intermission", 2, 25, 25, 75]);
  assert.equal(slots.length, 25);
  assert.deepEqual(r.survivors, slots);
  assert.deepEqual(r.comeback, { slot: slots[0], run: 1 });
  assert.match(r.story, /25 won/);
  const { recap: _, ...offline } = v;
  assert.deepEqual(recap(offline), r);
  s.as(ids[0], { type: "withdraw" });
  assert.equal(publicView(s.state).seats.filter((p) => p.playing).length, 74);
  s.state = recover(s.state, s.now + 1000).state;
  assert.deepEqual(deskView(s.state, "host").recap, r);
  s.host({ type: "session" });
  assert.deepEqual(publicView(s.state).recap, r);
});

test("double absences leave no phantom survivors and a pass never becomes a comeback", () => {
  const all = new Sim();
  all.draw(); all.next(); all.next(); all.next();
  const empty = publicView(all.state).recap;
  assert.deepEqual([empty.hit, empty.out, empty.left, empty.survivors], [0, 8, 0, []]);

  const s = new Sim();
  s.draw(); s.start(); finishGames(s);
  const low = s.games("checkin").filter((g) => s.state.seats[g.w].hearts === 1);
  s.checkin(low.map((g) => g.b)); s.next(); s.next();
  finishGames(s);
  const v = publicView(s.state);
  assert.deepEqual(v.recap.survivors, []);
  assert.equal(v.recap.comeback, null);
  for (const g of low) {
    assert.equal(comebackRun(v, g.w), 0);
    assert.equal(v.bracket.find((m) => m.node === g.node).note, "Advanced");
  }
});

test("an empty feeder announces a rest while its winner waits for release", () => {
  const s = new Sim();
  s.draw();
  const g = s.games("checkin")[0];
  s.as(g.b, { type: "withdraw" });
  s.start(); finishGames(s);
  const v = publicView(s.state);
  const pass = v.bracket.find((m) => m.wave === 2 && m.note === "No game needed");
  assert.equal(pass.status, "sealed");
  assert.equal(v.boards, 3);
  assert.ok(v.bracket.filter((m) => m.wave === 2).every((m) => !m.winner));
  const seat = pass.slots.find((x) => x.id);
  s.start(); finishGames(s);
  const after = publicView(s.state);
  assert.equal(after.bracket.find((m) => m.node === pass.node).winner, seat.id);
  assert.equal(comebackRun(after, seat.id), 0);
  assert.equal(after.recap.survivors.length, 1);
});

test("a host can pin only drawn seats and replay only the latest released wave", () => {
  const s = new Sim();
  const pin = (slot) => s.host({ type: "featureThread", slot });
  const replay = (wave) => s.host({ type: "replayThread", wave });
  assert.throws(() => pin(1), { code: "slot" });
  s.draw();
  assert.equal(publicView(s.state).waveOpenedAt, s.now);
  for (const n of [1.5, "1", -1, 9]) assert.throws(() => pin(n), { code: "slot" });
  assert.throws(() => s.as("p1", { type: "featureThread", slot: 1 }), { code: "role" });
  assert.throws(() => replay(1), { code: "wave" });
  pin(8);
  assert.equal(publicView(s.state).featuredSlot, 8);
  s.start(); finishGames(s);
  s.host({ type: "stage", mode: "moment", key: "study:a" });
  assert.throws(() => replay(2), { code: "wave" });
  assert.equal(replay(1).events[0].type, "thread.replay");
  const v = publicView(s.state);
  assert.equal(v.stage.mode, "bracket");
  assert.equal(v.replayAt, s.now);
  pin(0); s.start(); finishGames(s);
  assert.equal(publicView(s.state).replayAt, null);
});

test("recover gives an open vote or idea a new identity, even twice in the same millisecond", () => {
  const s = new Sim(), crowd = new Crowd();
  s.host({ type: "stage", mode: "vote", options: ["study:a", "study:b"] });
  const stage = () => publicView(s.state, crowd).stage;
  assert.equal(stage().openedAt, s.now);
  assert.ok(crowd.vote(s.state, "guest", 2));
  for (let i = 0; i < 2; i++) {
    const old = stage();
    s.state = recover(s.state, s.now).state;
    assert.notEqual(stage().id, old.id);
    assert.equal(stage().reopened, true);
    assert.deepEqual(stage().votes, [0, 0]);
  }
  s.host({ type: "stage", mode: "moment", key: "study:a" });
  assert.ok(crowd.idea(s.state, "guest", "a2"));
  assert.equal(stage().ideas.count, 1);
  s.state = recover(s.state, ++s.now).state;
  assert.equal(stage().openedAt, s.now);
  assert.equal(stage().ideas.count, 0);
  s.host({ type: "stage", mode: "next" });
  const frozen = stage();
  s.state = recover(s.state, ++s.now).state;
  assert.deepEqual(stage(), frozen);
});

test("encore polls require released, consented game moments and close on withdrawal", () => {
  const s = new Sim();
  const poll = (options) => s.host({ type: "stage", mode: "vote", options, encore: true });
  const show = (key) => s.host({ type: "stage", mode: "moment", key, encore: true });
  assert.throws(() => poll(["study:a", "study:b"]), { code: "stage" });
  s.draw(); s.start();
  const games = s.games("running").slice(0, 3);
  const keys = games.map((g) => {
    s.play(g.id, ["d2d4"]); resign(s, g);
    return offer(s, g);
  });
  assert.throws(() => poll(keys), { code: "stage" });
  finishGames(s);
  assert.throws(() => poll([keys[0], keys[0] + ":duplicate"]), { code: "stage" });
  poll(keys.slice(0, 2));
  assert.equal(publicView(s.state).stage.encore, true);
  assert.throws(() => show(keys[2]), { code: "stage" });
  show(keys[0]);
  assert.equal(publicView(s.state).stage.encore, true);
  s.as(games[0].b, { type: "consent", node: games[0].node, yes: false });
  assert.deepEqual(publicView(s.state).stage, { mode: "bracket" });
});
