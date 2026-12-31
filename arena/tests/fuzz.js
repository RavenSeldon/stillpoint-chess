import test from "node:test";
import assert from "node:assert/strict";
import { Sim, REPEAT } from "./helpers.js";
import { colourOf, recover, survivors } from "../core/arena.js";

function mulberry(a) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export const fuzz = (shard) => test(`random events, shard ${shard}: exits, absences, draws, questions, restarts`, () => {
  const tally = { champion: 0, none: 0, reset: 0 };
  const runs = Number(process.env.FUZZ || 600);
  for (let run = shard * runs; run < (shard + 1) * runs; run++) {
    const r = mulberry(run + 1), size = run % 3 ? 8 : 4, rough = run % 2 === 1;
    const s = new Sim({ size }, size); s.draw(); let steps = 0;
    const lost = {};
    while (s.state.phase !== "finished") {
      assert.ok(++steps < 3000, `run ${run} stuck in ${s.state.phase}`);
      if (s.state.phase === "intermission") { s.host({ type: "session" }); continue; }
      const roll = r(); if (!rough) s.checkin();
      if (rough && roll < 0.02) { const ids = survivors(s.state); if (ids.length) s.as(ids[Math.floor(r() * ids.length)], { type: "withdraw" }); }
      else if (rough && roll < 0.03) { s.now += 1000; s.state = recover(s.state, s.now).state; }
      else if (s.games("checkin").length && roll < 0.8) {
        const g = s.games("checkin")[0], id = r() < 0.5 ? g.w : g.b, c = colourOf(g, id);
         
        if (!rough || g.present[c] || r() < 0.05) s.next(); else s.as(id, { type: "ready", game: g.id });
      } else if (s.games("running").length) {
        const g = s.games("running")[Math.floor(r() * s.games("running").length)];
        if (r() < 0.25) s.play(g.id, REPEAT); else s.as(r() < 0.5 ? g.w : g.b, { type: "resign", game: g.id });
      } else {
        const m = Object.values(s.state.matches).find((x) => x.status === "provisional");
        const h = Object.values(s.state.matches).find((x) => x.status === "held");
        if (rough && m && r() < 0.1 && s.state.seats[m.slots[0]]) s.as(m.slots[0], { type: "challenge", node: m.node });
        else if (h && r() < 0.5) s.arb({ type: "ruleMatch", node: h.node, decision: "uphold", why: "ok" });
        else if (!s.next() && h) s.arb({ type: "ruleMatch", node: h.node, decision: "uphold", why: "ok" });
      }
      // never two live games for one person
      const busy = [...s.games("checkin"), ...s.games("running"), ...s.games("held")].flatMap((g) => [g.w, g.b]);
      assert.equal(new Set(busy).size, busy.length);
    }
    for (const m of Object.values(s.state.matches)) if (m.debited) lost[m.loser] = (lost[m.loser] || 0) + 1;
    for (const x of Object.values(s.state.seats)) { assert.equal(2 - x.hearts, lost[x.id] || 0, "one heart per sealed loss"); assert.ok(x.hearts >= 0); }
    assert.ok(survivors(s.state).length <= 1); assert.equal(s.state.champion, survivors(s.state)[0] ?? null);
    if (!rough) { assert.ok(s.state.champion); assert.equal(Object.values(s.state.seats).filter((x) => x.hearts === 0).length, size - 1); }
    s.state.champion ? tally.champion++ : tally.none++;
    if (s.state.matches[size === 8 ? "O" : "G"]) tally.reset++;
  }
  assert.ok(tally.reset > runs / 10); console.log("   ", tally);
});
