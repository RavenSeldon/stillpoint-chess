import assert from "node:assert/strict";
import test from "node:test";
import { exhibition } from "../demo/roster.js";

// Browser theme initialization is the only DOM access at import.
globalThis.document = { documentElement: { dataset: {} } };
const { threadPath } = await import("../public/js/thread.js");
delete globalThis.document;

const frames = exhibition(100);
const labels = leg => leg.stops.map(s => s.label);

test("one heart keeps the original thread alive, including a wave two comeback", () => {
  const opening = threadPath(frames[0], [1, 2]);
  assert.equal(opening.length, 1);
  assert.equal(opening[0].carry, null);
  assert.deepEqual(labels(opening[0]), ["Loss"]);
  assert.deepEqual(labels(threadPath(frames[1], [1])[0]), ["Loss", "Survived"]);
  assert.deepEqual(labels(threadPath(frames[2], [1])[0]), ["Loss", "Survived", "Win"]);
});

test("only a released second loss offers the actual opponent, with no spoilers when rewinding", () => {
  const slots = [3, 1];
  const [old, next] = threadPath(frames[1], slots);
  assert.deepEqual(labels(old), ["Loss", "Finished"]);
  assert.equal(old.carry.slot, 1);
  assert.equal(next.since, 2);
  assert.deepEqual(next.stops, []);
  assert.equal(threadPath(frames[1], [3, 4]).length, 1);
  assert.equal(threadPath(frames[0], slots).length, 1);
  assert.deepEqual(threadPath(frames[1], [101]), []);
  const view = structuredClone(frames[1]);
  view.bracket.find(m => m.wave === 2 && m.winner === "seat1").status = "playing";
  const route = threadPath(view, slots);
  assert.equal(route.length, 1);
  assert.equal(route[0].carry, null);
  assert.deepEqual(labels(route[0]), ["Loss"]);
});

test("no unplayed pass, vacant slot, departure or shutdown invents a comeback or a new handoff", () => {
  const view = structuredClone(frames[1]);
  const match = view.bracket.find(m => m.wave === 2 && m.winner === "seat1");
  match.note = "Advanced";
  const [beneficiary] = threadPath(view, [1]);
  assert.equal(beneficiary.run, 0);
  assert.deepEqual(labels(beneficiary), ["Loss", "Pass"]);
  assert.equal(threadPath(view, [3])[0].carry, null);
  match.note = match.winner = null;
  for (const slot of [1, 3]) {
    const [closed] = threadPath(view, [slot]);
    assert.deepEqual(labels(closed), ["Loss", "Closed"]);
    assert.equal(closed.carry, null);
  }
  match.winner = "seat1";
  match.note = "No game needed";
  match.slots = [{ empty: true }, { id: "seat1" }];
  assert.deepEqual(labels(threadPath(view, [1])[0]), ["Loss", "Pass"]);
  match.winner = null;
  assert.deepEqual(labels(threadPath(view, [1])[0]), ["Loss", "Pass"]);
  assert.equal(threadPath(view, [3])[0].carry, null);
  assert.equal(threadPath({ ...frames[1], stopped:true }, [3])[0].carry, null);
});

test("all 100 starting seats can pass the thread to the crown without duplicating a wave", () => {
  const final = frames.at(-1);
  for (const start of final.seats) {
    const slots = [start.slot];
    let path = threadPath(final, slots);
    while (path.at(-1).carry) {
      slots.push(path.at(-1).carry.slot);
      assert.ok(slots.length <= final.wave + 1);
      path = threadPath(final, slots);
    }
    assert.equal(path.at(-1).seat.alias, final.champion);
    const waves = path.flatMap(leg => leg.stops.map(s => s.wave));
    assert.ok(waves.every((w, i) => !i || w > waves[i - 1]));
  }
  assert.equal(labels(threadPath(final, [3, 1]).at(-1)).at(-1), "Crown");
});
