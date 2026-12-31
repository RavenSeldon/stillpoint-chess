import test from "node:test";
import assert from "node:assert/strict";
import { Crowd } from "../core/crowd.js";
import { pulse, recap } from "../core/recap.js";
import { publicView } from "../core/views.js";
import { Sim } from "./helpers.js";

function playing() {
  const s = new Sim({ size: 100 });
  s.draw();
  const games = s.games("checkin");
  const absent = games.at(-1);
  s.as(absent.b, { type: "withdraw" });
  for (const g of games.slice(0, -1)) for (const seat of [g.w, g.b]) s.as(seat, { type: "ready", game: g.id });
  assert.equal(publicView(s.state).progress, null, "nothing before the first clock starts");
  s.to(games[0].startsAt);
  return { s, games };
}
const seen = (s) => publicView(s.state).progress;

test("The room sees how many games are done, and nothing about whose or why", () => {
  const { s, games } = playing();
  assert.deepEqual(seen(s), { done: 0, total: 50 }, "an early exit isn't counted");
  const before = publicView(s.state);
  s.as(games[0].w, { type: "resign", game: games[0].id });
  const { progress, ...rest } = publicView(s.state), { progress: _, ...was } = before;
  assert.deepEqual(progress, { done: 1, total: 50 });
  assert.deepEqual(rest, was, "only the count changed");
  s.as(games[0].w, { type: "challenge", node: games[0].node, note: "check" });
  assert.deepEqual(seen(s), { done: 1, total: 50 }, "a question doesn't move the count back");
});

test("The count never claims the wave is complete, and the recap adds up", () => {
  const { s, games } = playing();
  let last = 0;
  for (const g of games.slice(0, -1)) {
    s.as(g.w, { type: "resign", game: g.id });
    const p = seen(s);
    if (p) { assert.ok(p.done >= last && p.done < p.total); last = p.done; }
  }
  assert.equal(last, 49);
  assert.equal(recap(publicView(s.state)), null, "no recap while results are under review");
  s.wait(61_000);
  const v = publicView(s.state), r = recap(v);
  assert.equal(v.wave, 2); assert.equal(v.progress, null);
  assert.deepEqual([r.wave, r.hit, r.out, r.left], [1, 49, 1, 99]);
  assert.equal(r.text, "49 dropped to one heart, 1 finished their run.");
});

test("Small rooms keep the older promise: no count at all", () => {
  const s = new Sim(); s.draw();
  for (const g of s.games("checkin")) for (const seat of [g.w, g.b]) s.as(seat, { type: "ready", game: g.id });
  const g = s.games("checkin")[0]; s.to(g.startsAt);
  assert.equal(seen(s), null);
});

test("Pulse wording, and a repeated vote or idea is still a counted one", () => {
  assert.deepEqual([[0, 50], [10, 50], [25, 50], [46, 50], [49, 50]].map(([done, total]) => pulse({ done, total })),
    ["Games are under way.", "Results will land together.", "Past halfway.", "Down to the last few.", "Waiting on the last result."]);
  const s = new Sim(), crowd = new Crowd();
  s.host({ type: "stage", mode: "vote", options: ["study:a", "study:b"] });
  assert.ok(crowd.vote(s.state, "v", 1)); assert.ok(crowd.vote(s.state, "v", 1));
  assert.deepEqual(crowd.votes(s.state.show), [1, 0]);
  s.wait(10); s.host({ type: "stage", mode: "moment", key: "study:a" });
  assert.ok(crowd.idea(s.state, "v", "a2")); assert.ok(crowd.idea(s.state, "v", "a2"));
  assert.equal(crowd.idea(s.state, "v", "Qh8"), false);
  assert.equal(crowd.ideas(s.state.show, false).count, 1);
});
