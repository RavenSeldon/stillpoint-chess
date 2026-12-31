import test from "node:test";
import assert from "node:assert/strict";
import { drawOrder, recover, survivors } from "../core/arena.js";
import { BRACKETS, getBracket, waveCount } from "../core/bracket.js";
import { playerView, publicView } from "../core/views.js";
import { Sim } from "./helpers.js";

const short = readyCount => ({ type: "draw", phrase: "tide", readyCount });

test("For every field size each active seat has one game or a rest in every wave", () => {
  for (let size = 9; size <= 128; size++) {
    const { matches, rests, final } = getBracket(size);
    const seats = Array.from({ length: size }, () => ({ hearts: 2, games: 0 }));
    const refs = new Map(seats.map((p, i) => ["S:" + (i + 1), p]));
    for (let wave = 1; wave <= waveCount(size); wave++) {
      const available = new Set(seats.filter(p => p.hearts > 0));
      for (const [node, n, a, b] of matches) {
        if (wave !== n) continue;
        const x = refs.get(a), y = refs.get(b);
        assert.ok(available.delete(x) && available.delete(y));
        if (node === final) assert.deepEqual([x.hearts, y.hearts], [2, 1]);
        else assert.equal(x.hearts, y.hearts);
        x.games++; y.games++; x.hearts--; // force a reset at every size
        refs.set("W:" + node, y); refs.set("L:" + node, x);
      }
      for (const ref of rests[wave] || []) assert.ok(available.delete(refs.get(ref)));
      assert.equal(available.size, 0);
    }
    assert.ok(seats.every(p => p.games >= 2));
    assert.equal(seats.filter(p => p.hearts).length, 1);
  }
});

test("Only the desk can explicitly close a large field short at the current ready count", () => {
  assert.deepEqual(Object.keys(BRACKETS), ["4", "8", "100", "128"]);
  assert.throws(() => new Sim({ size: 99 }), { code: "size" });
  const small = new Sim({ size: 8 }, 7);
  assert.throws(() => small.host(short(7)), { code: "ready" });
  const s = new Sim({ size: 100 }, 10);
  assert.throws(() => s.draw(), { code: "ready" });
  assert.throws(() => s.as("p1", short(10)), { code: "role" });
  assert.throws(() => s.host(short("10")), { code: "ready" });
  assert.throws(() => s.host(short(9)), { code: "ready" });
  assert.throws(() => s.host({ ...short(10), phrase: " " }), { code: "phrase" });
  s.as("p10", { type: "ready", ready: false });
  assert.throws(() => s.host(short(10)), { code: "ready" });
  s.as("p9", { type: "ready", ready: false });
  assert.throws(() => s.host(short(8)), { code: "ready" });
  assert.equal(s.state.config.size, 100);
  assert.equal(s.state.config.capacity, undefined);
  assert.equal(s.state.phase, "lobby");
});

for (const [capacity, count, reset] of [[100, 99, false], [128, 9, true], [100, 10, false]]) {
  test(`${capacity} seats · ${count} ready · real players only, through ${reset ? "reset" : "final"}`, () => {
    const s = new Sim({ size: capacity }, count + 1), outsider = "p" + (count + 1);
    s.as(outsider, { type: "ready", ready: false });
    const lobby = publicView(s.state);
    assert.equal(lobby.readyCount, count);
    assert.deepEqual(lobby.seats, []);
    assert.equal(lobby.draw.roster, null);
    s.host(short(count));
    s.state = recover(JSON.parse(JSON.stringify(s.state)), s.now).state;
    const v = publicView(s.state), format = getBracket(count);
    assert.equal(v.config.size, count);
    assert.equal(v.config.capacity, capacity);
    assert.equal(v.readyCount, undefined);
    assert.equal(v.boards, Math.floor(count / 2));
    assert.equal(v.draw.commit, lobby.draw.commit);
    assert.equal(v.draw.roster.length, count);
    assert.deepEqual(v.draw.order, drawOrder(v.draw.seed, v.draw.phrase, v.draw.roster));
    assert.equal(v.draw.roster.includes(outsider), false);
    assert.equal(playerView(s.state, outsider).next.kind, "not_drawn");
    assert.throws(() => s.sys({ type: "join", seat: "late", alias: "Late" }), { code: "phase" });
    const rest = count % 2 && v.draw.order.at(-1);
    if (rest) {
      const p = playerView(s.state, rest, null, { compact: true });
      assert.equal(p.me.hearts, 2);
      assert.deepEqual(p.next, { kind: "off", wave: 2, notBefore: null });
      assert.equal(p.matches.length, 0);
    }
    const pauses = [];
    while (s.state.phase !== "finished") {
      if (s.state.phase === "intermission") {
        pauses.push(s.state.wave);
        s.host({ type: "session" });
      }
      if (rest && s.state.wave === 2) {
        const p = playerView(s.state, rest);
        assert.equal(p.next.kind, "checkin");
        assert.equal(p.me.hearts, 2);
      }
      s.start();
      const active = new Set();
      for (const g of s.games("running")) {
        const { slots } = s.state.matches[g.node];
        for (const seat of slots) {
          assert.ok(v.draw.order.includes(seat) && !active.has(seat));
          active.add(seat);
        }
        s.as(slots[reset && g.node === format.final ? 0 : 1], { type: "resign", game: g.id });
      }
      assert.ok(s.next());
    }
    assert.deepEqual(pauses, count === 99 ? [3, 6, 9] : [3]);
    assert.equal(s.state.wave, waveCount(count) - (reset ? 0 : 1));
    assert.equal(Object.keys(s.state.games).length, 2 * count - (reset ? 1 : 2));
    assert.deepEqual(survivors(s.state), [s.state.champion]);
    assert.equal(s.state.seats[s.state.champion].hearts, reset ? 1 : 2);
  });
}

test("A rest alone cannot win an otherwise empty tournament", () => {
  const s = new Sim({ size: 100 }, 9);
  s.host(short(9));
  s.next(); s.next(); s.next();
  assert.equal(s.state.phase, "finished");
  assert.equal(s.state.champion, null);
  assert.deepEqual(survivors(s.state), []);
});

test("pilot stops with the correct survivors and resumes on wave three after restart", () => {
  const s = new Sim({ size: 100, pilot: true });
  s.draw();
  for (let wave = 1; wave <= 2; wave++) {
    assert.equal(s.state.wave, wave);
    s.start();
    assert.equal(s.games("running").length, 50);
    for (const g of s.games("running")) s.as(g.b, { type:"resign", game:g.id });
    s.next();
  }
  assert.equal(s.state.phase, "intermission");
  assert.equal(survivors(s.state).length, 75);
  assert.match(publicView(s.state).note, /playtest/);
  assert.equal(s.next(), false);
  s.state = recover(JSON.parse(JSON.stringify(s.state)), s.now + 10000).state;
  assert.equal(s.state.phase, "intermission");
  s.host({ type:"session" });
  assert.equal(s.state.wave, 3);
  assert.equal(s.games("checkin").length, 37);
});
