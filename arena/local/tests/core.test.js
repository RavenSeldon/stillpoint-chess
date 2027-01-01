import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { Sim, REPEAT, T0 } from "./helpers.js";
import { sha256 } from "../core/sha256.js";
import { boardOutcome, flagOutcome, legalUcis, replay, toPgn, toUci, Chess } from "../core/chess.js";
import { colourOf, currentGame, drawOrder, dispatch, matchOf, recover, survivors, turnOf } from "../core/arena.js";
import { publicView, playerView, deskView, inspect } from "../core/views.js";
import { Crowd } from "../core/crowd.js";

const one = () => { const s = new Sim(); s.draw(); s.start(); return s; };
const code = (c) => (e) => e.code === c;

test("sha256 matches node:crypto", () => {
  for (const x of ["", "abc", "如實", "x".repeat(55), "x".repeat(56), "x".repeat(64), "y".repeat(1000)])
    assert.equal(sha256(x), createHash("sha256").update(x).digest("hex"));
});

test("house timeout rule, including Rook's positions A and B", () => {
  const f = (fen, c) => flagOutcome(new Chess(fen), c);
  assert.equal(f("8/8/8/8/3N4/p7/2K5/k7 b - - 0 1", "b").winner, null);
  assert.equal(f("k7/p1K5/1N6/8/8/8/8/8 b - - 0 1", "b").winner, null);
  assert.equal(f("4k3/8/8/8/8/8/8/3QK3 w - - 0 1", "w").winner, null, "queen flags against a bare king: draw");
  assert.equal(f("4k3/8/8/8/8/8/8/3QK3 b - - 0 1", "b").winner, "w");
  assert.equal(f("4k3/p7/8/8/8/8/8/2NNK3 b - - 0 1", "b").winner, "w", "two knights win");
  assert.equal(f("4k3/p7/8/8/8/8/8/B1B1K3 b - - 0 1", "b").winner, null, "bishops on one shade");
  assert.equal(f("4k3/p7/8/8/8/8/8/2BBK3 b - - 0 1", "b").winner, "w", "bishops on both shades");
  assert.equal(f("4k3/p7/8/8/8/8/8/2BNK3 b - - 0 1", "b").winner, "w", "bishop and knight");
});

test("mate outranks the fifty-move rule; repetition and fifty moves are automatic", () => {
  assert.deepEqual(boardOutcome(["b2g7"], "7k/8/6K1/8/8/8/1Q6/8 w - - 99 80"), { winner: "w", reason: "checkmate" });
  assert.equal(boardOutcome(["b2c1"], "7k/8/6K1/8/8/8/1Q6/8 w - - 99 80").reason, "fifty_moves");
  assert.equal(boardOutcome(REPEAT).reason, "repetition");
  assert.equal(boardOutcome(REPEAT.slice(0, -1)), null);
});

test("repetition respects castling rights and pinned en passant", () => {
  const fen = "4k3/8/8/8/8/8/8/4K2R w K - 0 1";
  const lap = ["h1g1", "e8d8", "g1h1", "d8e8"];
  assert.equal(boardOutcome([...lap, ...lap], fen), null, "first position had castling rights, so only two repeats");
  assert.equal(boardOutcome([...lap, ...lap, ...lap], fen).reason, "repetition");
  const pinned = replay(["e2e4"], "3k4/8/8/8/3p4/8/4P3/3RK3 w - - 0 1");
  assert.equal(pinned.fen().split(" ")[3], "-");
});

test("friendly text becomes one exact move", () => {
  const g = new Chess();
  assert.equal(toUci(g, "Nf3"), "g1f3"); assert.equal(toUci(g, "nf3!"), "g1f3"); assert.equal(toUci(g, "E2E4"), "e2e4");
  assert.equal(toUci(g, "e5"), null); assert.equal(toUci(g, "<img>"), null);
  const promo = new Chess("8/P6k/8/8/8/8/8/K7 w - - 0 1");
  assert.equal(toUci(promo, "a7a8"), null, "never a silent queen"); assert.equal(toUci(promo, "a8=N"), "a7a8n");
  const both = new Chess("4k3/8/8/8/8/2p5/1P1B4/4K3 w - - 0 1");
  assert.equal(toUci(both, "bxc3"), "b2c3"); assert.equal(toUci(both, "Bxc3"), "d2c3");
});

test("the server only accepts exact legal moves by the right person for the right turn", () => {
  const s = one(); const g = s.games("running")[0];
  const mv = (seat, over) => () => s.as(seat, { type: "move", game: g.id, turn: 0, uci: "e2e4", ...over });
  for (const uci of ["e2e4q", "E2E4", "e4", "e2e4!", "e2e5", null, {}]) assert.throws(mv(g.w, { uci }), code("illegal"));
  assert.throws(mv(g.b), code("turn"));
  assert.throws(mv(g.w, { turn: 1 }), code("stale"));
  const stranger = Object.keys(s.state.seats).find((id) => !colourOf(g, id));
  assert.throws(mv(stranger), code("seat"));
  mv(g.w)(); assert.throws(mv(g.w), code("turn"));
});

test("clock: 1 ms early counts, an exact tie has expired, increment comes after the check", () => {
  for (const [early, alive] of [[1, true], [0, false]]) {
    const s = one(); const g = s.games("running")[0];
    s.now = g.turnAt + g.clock.w - early;
    const go = () => s.as(g.w, { type: "move", game: g.id, turn: 0, uci: "e2e4" });
    if (alive) { go(); assert.equal(s.state.games[g.id].clock.w, 3001); }
    else { assert.throws(go, code("over")); s.sys({ type: "tick" }); assert.equal(s.state.games[g.id].outcome.reason, "timeout"); }
  }
});

test("a service stall is credited, not charged", () => {
  const s = one(); const g = s.games("running")[0];
  s.now = g.turnAt + g.clock.w - 10; s.sys({ type: "stall", ms: 500 }); s.now += 400; s.sys({ type: "tick" });
  assert.equal(s.state.games[g.id].status, "running");
});

test("two draws: Black advances, exactly one heart, two half-point records", () => {
  const s = one(); const g = s.games("running")[0];
  s.play(g.id, REPEAT);
  const d = currentGame(s.state, s.state.matches[g.node]);
  assert.equal(d.leg, 2); assert.equal(d.w, g.w, "colours are kept by default"); assert.deepEqual(d.clock, { w: 300000, b: 240000 });
  assert.equal(d.startsAt - s.now, 180000);
  for (const id of [d.w, d.b]) s.as(id, { type: "ready", game: d.id });
  s.to(d.startsAt); s.play(d.id, REPEAT);
  const m = s.state.matches[g.node];
  assert.deepEqual([m.winner, m.reason, m.status], [g.b, "draw_odds", "provisional"]);
  for (const x of s.games("running")) s.as(x.w, { type: "resign", game: x.id });
  s.wait(60000);
  assert.equal(s.state.seats[g.w].hearts, 1); assert.equal(s.state.seats[g.b].hearts, 2);
  assert.match(playerView(s.state, g.w).matches[0].games[1].pgn, /1\/2-1\/2\s*$/);
});

test("deciders can reverse colours when configured", () => {
  const s = new Sim({ deciderColours: "reverse" }); s.draw(); s.start();
  const g = s.games("running")[0]; s.play(g.id, REPEAT);
  assert.equal(currentGame(s.state, s.state.matches[g.node]).w, g.b);
});

test("resign is allowed off turn, once, and a move for leg one cannot land in leg two", () => {
  const s = one(); const g = s.games("running")[0];
  s.as(g.b, { type: "resign", game: g.id });
  assert.equal(s.state.matches[g.node].winner, g.w);
  assert.throws(() => s.as(g.b, { type: "resign", game: g.id }), code("over"));
  const h = s.games("running")[0]; s.play(h.id, REPEAT);
  const d = currentGame(s.state, s.state.matches[h.node]);
  for (const id of [d.w, d.b]) s.as(id, { type: "ready", game: d.id }); s.to(d.startsAt);
  assert.throws(() => s.as(h.w, { type: "move", game: h.id, turn: 0, uci: "e2e4" }), code("over"));
  assert.equal(s.state.games[d.id].moves.length, 0);
});

test("check-in: automatic extra minute, late arrival gets a warning, absence costs one heart", () => {
  const s = new Sim(); s.draw(); const [g, h] = s.games("checkin");
  s.checkin([g.b, h.w, h.b]); s.to(g.startsAt);
  assert.equal(s.state.games[g.id].status, "checkin"); assert.equal(s.state.games[g.id].graceUntil, g.startsAt + 60000);
  s.wait(30000); s.as(h.w, { type: "ready", game: h.id }); s.as(h.b, { type: "ready", game: h.id });
  assert.equal(s.state.games[h.id].status, "checkin"); s.wait(10000); assert.equal(s.state.games[h.id].status, "running");
  s.to(g.startsAt + 60000);
  assert.equal(s.state.matches[g.node].reason, "absent"); assert.equal(s.state.seats[g.b].status, "in");
  assert.equal(playerView(s.state, g.w).matches[0].games[0].pgn, null, "no invented win in the record");
});

test("nothing ever starts before its listed time", () => {
  const s = new Sim(); s.draw(); const g = s.games("checkin")[0];
  s.checkin(); s.to(g.startsAt - 1); assert.equal(s.games("running").length, 0); s.wait(1); assert.equal(s.games("running").length, 4);
});

test("breather moves the whole wave once and stays anonymous to others", () => {
  const s = new Sim(); s.draw(); const [g, h] = s.games("checkin"); const was = g.startsAt;
  s.as(g.w, { type: "breather", game: g.id });
  assert.ok(s.games("checkin").every((x) => x.startsAt === was + 180000));
  assert.throws(() => s.as(h.w, { type: "breather", game: h.id }), code("breather"));
  assert.equal(s.state.seats[h.w].breathers, 1, "not charged when refused");
  assert.throws(() => s.as(g.w, { type: "breather", game: g.id }), code("breather"));
  const seen = JSON.stringify([publicView(s.state), playerView(s.state, h.w).board]);
  assert.ok(!seen.includes('"breathers":0'));
});

test("questioning a result freezes the bracket until a ruling, then gives a fresh window", () => {
  const s = one();
  for (const g of s.games("running")) s.as(g.w, { type: "resign", game: g.id });
  const m = s.state.matches.A; s.as(m.loser, { type: "challenge", node: "A", note: "misclick" });
  s.wait(10 * 60000); assert.equal(s.state.wave, 1); assert.equal(s.state.matches.B.status, "sealed");
  assert.throws(() => s.host({ type: "ruleMatch", node: "A", decision: "swap", why: "x" }), code("role"));
  s.arb({ type: "ruleMatch", node: "A", decision: "swap", why: "Fault on our side" });
  assert.equal(s.state.matches.A.winner, m.loser); assert.equal(s.state.wave, 2);
  assert.equal(s.games("checkin")[0].startsAt, s.now + 120000);
  assert.equal(s.state.seats[m.winner].hearts, 1);
});

test("a ruled replay is played before the wave can close", () => {
  const s = one(); for (const g of s.games("running")) s.as(g.w, { type: "resign", game: g.id });
  s.as(s.state.matches.A.loser, { type: "challenge", node: "A" }); s.wait(60000);
  s.arb({ type: "ruleMatch", node: "A", decision: "replay", why: "fault" });
  s.start(); s.as(s.state.games.A2.b, { type: "resign", game: "A2" }); s.wait(60000);
  assert.equal(s.state.wave, 2); assert.equal(s.state.matches.A.winner, s.state.games.A2.w);
});

test("restart never charges outage time and never replays or flags", () => {
  const s = one(); const g = s.games("running")[0]; s.play(g.id, ["e2e4"], 5000);
  const before = s.state.games[g.id].clock;
  const r = recover(JSON.parse(JSON.stringify(s.state)), s.now + 3600_000);
  s.state = r.state; s.now += 3600_000;
  const h = s.state.games[g.id];
  assert.equal(h.status, "held"); assert.deepEqual(h.clock, before); assert.deepEqual(h.moves, ["e2e4"]);
  s.as(g.w, { type: "ready", game: g.id }); s.as(g.b, { type: "ready", game: g.id }); s.wait(10000);
  assert.equal(s.state.games[g.id].status, "running"); assert.deepEqual(s.state.games[g.id].clock, before);
});

test("arbiter hold stops both clocks, refuses moves, allows correction and ruling", () => {
  const s = one(); const g = s.games("running")[0];
  s.now = g.turnAt + 7000; s.host({ type: "hold", game: g.id });
  assert.equal(s.state.games[g.id].clock.w, 293000);
  assert.throws(() => s.as(g.w, { type: "move", game: g.id, turn: 0, uci: "e2e4" }), code("held"));
  s.wait(20 * 60000);
  s.arb({ type: "setClock", game: g.id, w: 300000, b: 300000, why: "fault" });
  assert.throws(() => s.arb({ type: "ruleGame", game: g.id, result: "draw", why: "" }), code("why"));
  s.arb({ type: "ruleGame", game: g.id, result: "draw", why: "dead position" });
  assert.equal(currentGame(s.state, s.state.matches[g.node]).leg, 2);
});

test("the public view leaks nothing about live play", () => {
  const s = one(); const g = s.games("running")[0]; const base = JSON.stringify(publicView(s.state));
  s.play(g.id, ["e2e4", "e7e5"]); assert.equal(JSON.stringify(publicView(s.state)), base, "moves");
  s.as(g.w, { type: "call", kind: "fairplay", note: "secret" }); s.host({ type: "hold", game: g.id });
  assert.equal(JSON.stringify(publicView(s.state)), base, "calls and holds");
  s.as(g.w, { type: "resign", game: g.id }); assert.equal(JSON.stringify(publicView(s.state)), base, "an unsealed result");
  const other = s.games("running")[0];
  assert.ok(!JSON.stringify(playerView(s.state, other.w)).includes("secret"));
  assert.ok(!JSON.stringify(deskView(s.state, "host")).includes("e2e4"));
  assert.equal(inspect(s.state, other.node), null, "a running board cannot be inspected");
});

test("the seed stays secret until the draw and the draw can be recomputed", () => {
  const s = new Sim({}, 11);
  assert.ok(!JSON.stringify([publicView(s.state), playerView(s.state, "p1"), deskView(s.state, "arbiter")]).includes("seed-1"));
  s.draw(); const d = publicView(s.state).draw;
  assert.equal(sha256(d.seed), d.commit); assert.deepEqual(drawOrder(d.seed, d.phrase, d.roster).slice(0, 8), d.order);
  assert.equal(Object.values(s.state.seats).filter((x) => x.status === "not_drawn").length, 3);
});

test("moments need both players, hide names, and come off screen when consent is withdrawn", () => {
  const s = one(); const g = s.games("running")[0]; s.play(g.id, ["f2f3", "e7e5", "g2g4", "d8h4"]);
  for (const x of s.games("running")) s.as(x.w, { type: "resign", game: x.id }); s.wait(60000);
  s.as(g.w, { type: "moment", node: g.node, game: g.id, ply: 3, thought: "I saw it late" });
  const key = `${g.node}:${g.w}`;
  s.as(g.w, { type: "consent", node: g.node, yes: true });
  assert.throws(() => s.host({ type: "stage", mode: "moment", key }), code("stage"));
  s.as(g.b, { type: "consent", node: g.node, yes: true });
  s.host({ type: "stage", mode: "moment", key });
  const crowd = new Crowd();
  assert.equal(crowd.idea(s.state, "v1", "Qh4#"), true); assert.equal(crowd.idea(s.state, "v2", "buy followers"), false);
  let v = publicView(s.state, crowd).stage;
  assert.deepEqual([v.thought, v.by, v.ideas.count, v.ideas.top], [null, null, 1, null]);
  s.host({ type: "stage", mode: "next" }); s.host({ type: "stage", mode: "next" });
  v = publicView(s.state, crowd).stage;
  assert.deepEqual([v.thought, v.by, v.sans[0]], ["I saw it late", null, "Qh4#"]); assert.equal(v.ideas.top[0].uci, "d8h4");
  s.as(g.b, { type: "consent", node: g.node, yes: false });
  assert.equal(publicView(s.state, crowd).stage.mode, "bracket");
});

test("PGN keeps declared results", () => {
  const pgn = toPgn({ moves: ["e2e4"], white: 'A "x" B', black: "C", outcome: { winner: "w", reason: "resignation" }, event: "T" });
  assert.match(pgn, /\[Result "1-0"\]/); assert.match(pgn, /1\. e4 1-0\s*$/);
});

test("aliases are cleaned, unique and cannot smuggle direction marks", () => {
  const s = new Sim({}, 1);
  assert.throws(() => s.sys({ type: "join", seat: "x", alias: "player 1" }), code("alias"));
  assert.throws(() => s.sys({ type: "join", seat: "x", alias: "\u202E\u200B" }), code("alias"));
  s.sys({ type: "join", seat: "x", alias: " a\u202Eb " }); assert.equal(s.state.seats.x.alias, "ab");
});
