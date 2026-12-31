import test from "node:test";
import assert from "node:assert/strict";
import { momentFor, recover } from "../core/arena.js";
import { deskView, playerView, publicView } from "../core/views.js";
import { Store } from "../server/store.js";
import { Sim } from "./helpers.js";

const privacy = (s, seat, noSpotlight) => s.as(seat, { type: "privacy", noSpotlight });
const pin = (s, slot) => s.host({ type: "featureThread", slot });
const mine = (s, seat) => playerView(s.state, seat, null, { compact: true });
const shortDraw = (s) => s.host({ type: "draw", phrase: "green", readyCount: 16 });

test("joining quietly persists through the draw, the opening move and a database restore", () => {
  const s = new Sim({ size: 100 }, 15);
  const seat = "quiet";
  s.sys({ type: "join", seat, alias: "Pine", noSpotlight: true });
  assert.equal(mine(s, seat).me.noSpotlight, true);
  s.as(seat, { type: "ready" });
  shortDraw(s);
  const slot = s.state.draw.order.indexOf(seat) + 1;
  assert.equal(publicView(s.state).seats[slot - 1].noSpotlight, true);
  assert.throws(() => pin(s, slot), { code: "privacy" });
  s.start();
  const game = mine(s, seat).board;
  s.play(game.id, ["e2e4"]);
  const db = new Store(":memory:");
  try {
    db.commit({ state: s.state, events: s.log, actor: "system", seq: 0, fresh: true });
    s.state = recover(db.load().state, s.now).state;
  } finally { db.close(); }
  assert.equal(mine(s, seat).me.noSpotlight, true);
  assert.equal(mine(s, seat).board.status, "held");
  assert.throws(() => pin(s, slot), { code: "privacy" });
  assert.doesNotMatch(JSON.stringify(publicView(s.state)), /e2e4|service|hold|turnAt/);
});

test("a midgame change belongs to the seat, never changes a clock, and clears only its pin", () => {
  const s = new Sim({ size: 128 }, 16);
  shortDraw(s);
  const [seat, other] = s.state.draw.order;
  s.start();
  const before = structuredClone(s.state.games);
  pin(s, 1);
  assert.throws(() => s.host({ type: "privacy", seat, noSpotlight: true }), { code: "role" });
  assert.throws(() => privacy(s, seat, "false"), { code: "privacy" });
  const change = s.as(other, { type: "privacy", seat, noSpotlight: true });
  assert.equal(change.events[0].type, "seat.privacy");
  assert.equal(mine(s, seat).me.noSpotlight, false);
  assert.equal(mine(s, other).me.noSpotlight, true);
  assert.equal(publicView(s.state).featuredSlot, 1);
  privacy(s, seat, true);
  assert.equal(publicView(s.state).featuredSlot, 0);
  assert.throws(() => pin(s, 1), { code: "privacy" });
  privacy(s, seat, false);
  assert.equal(publicView(s.state).featuredSlot, 0);
  pin(s, 1);
  assert.equal(publicView(s.state).featuredSlot, 1);
  assert.deepEqual(s.state.games, before);
});

test("the spotlight switch revokes a poll or position immediately and restores no permission", () => {
  const s = new Sim({ size: 100 }, 16);
  shortDraw(s);
  s.start();
  const [game, other] = s.games("running");
  const keys = [game, other].map((g) => {
    s.play(g.id, ["e2e4"]);
    s.as(g.b, { type: "resign", game: g.id });
    for (const id of [g.w, g.b]) s.as(id, { type: "consent", node: g.node, yes: true });
    s.as(g.w, { type: "moment", node: g.node, game: g.id, ply: 0 });
    return g.node + ":" + g.w;
  });
  for (const g of s.games("running")) s.as(g.b, { type: "resign", game: g.id });
  s.next();
  const [key] = keys, yes = { type: "consent", node: game.node, yes: true };
  const show = () => s.host({ type: "stage", mode: "moment", key });
  s.host({ type: "stage", mode: "vote", options: keys, encore: true });
  privacy(s, game.b, true);
  assert.deepEqual(publicView(s.state).stage, { mode: "bracket" });
  assert.equal(deskView(s.state, "host").moments.some((m) => m.key === key), false);
  assert.ok(momentFor(s.state, keys[1]));
  assert.throws(() => s.as(game.b, yes), { code: "privacy" });
  assert.throws(() => s.as(game.b, { type: "moment", node: game.node, game: game.id, ply: 0 }), { code: "privacy" });
  const stale = structuredClone(s.state);
  stale.matches[game.node].consent[game.b] = true;
  assert.equal(momentFor(stale, key), null);
  privacy(s, game.b, false);
  assert.equal(momentFor(s.state, key), null);
  assert.throws(show, { code: "stage" });
  s.as(game.b, yes);
  show();
  assert.equal(publicView(s.state).stage.mode, "moment");
  privacy(s, game.w, true);
  assert.deepEqual(publicView(s.state).stage, { mode: "bracket" });
  privacy(s, game.w, false);
  s.as(game.w, yes);
  assert.equal(momentFor(s.state, key), null, "opting back in must never restore a saved offer");
});

test("replays respect current permissions while preserving released scores and aggregate history", () => {
  const s = new Sim({ size: 100 }, 16);
  shortDraw(s);
  const lostOpening = new Set();
  for (let wave = 1; wave <= 3; wave++) {
    s.start();
    for (const g of s.games("running")) {
      const loser = lostOpening.has(g.w) ? g.b : g.w;
      if (wave === 1) lostOpening.add(loser);
      s.as(loser, { type: "resign", game: g.id });
    }
    s.next();
  }
  const before = publicView(s.state), { slot } = before.recap.comeback;
  assert.match(before.recap.story, /Seat /);
  const survivor = s.state.draw.order[slot - 1];
  const finished = before.seats.find((x) => !x.playing);
  privacy(s, finished.id, true);
  assert.throws(() => pin(s, finished.slot), { code: "privacy" });
  assert.deepEqual(publicView(s.state).recap, before.recap);
  privacy(s, survivor, true);
  s.host({ type: "replayThread", wave: 3 });
  const after = publicView(s.state);
  assert.equal(after.recap.comeback, null);
  assert.equal(after.recap.story, before.recap.survivors.length + " won on their last heart.");
  assert.deepEqual(after.recap.survivors, before.recap.survivors);
  assert.deepEqual(after.bracket, before.bracket);
  assert.deepEqual(mine(s, survivor).recap, after.recap);
  assert.deepEqual(deskView(s.state, "host").recap, after.recap);
  assert.deepEqual(s.state.recap, before.recap);
  s.host({ type: "end" });
  assert.equal(privacy(s, finished.id, false).state.seats[finished.id].noSpotlight, false);
});
