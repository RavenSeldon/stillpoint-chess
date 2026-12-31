import assert from "node:assert/strict";
import test from "node:test";
import { copyFileSync, mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { Sim } from "./helpers.js";
import { publicView } from "../core/views.js";

// Browser modules resolve from /js and /core, as in the served and demo builds.
// Exercise them with the same directory layout without requiring a prior build.
async function loadExplorer() {
  const dir = mkdtempSync(join(tmpdir(), "arena-path-"));
  try {
    for (const folder of ["js", "core"]) mkdirSync(join(dir, folder));
    for (const file of ["js/path.js", "js/ui.js", "core/bracket.js"]) {
      const src = file.startsWith("js/") ? "../public/" : "../";
      copyFileSync(new URL(src + file, import.meta.url), join(dir, file));
    }
    globalThis.document = { documentElement: { dataset: {} } }; // theme initialization
    return await import(pathToFileURL(join(dir, "js/path.js")));
  } finally {
    delete globalThis.document;
    rmSync(dir, { recursive: true, force: true });
  }
}
const { bracketModel, tracePath } = await loadExplorer();
const explore = s => bracketModel(publicView(s.state));
const projected = t => t.route.map(r => r.node).join("");

test("unseeded previews trace two routes without inventing players", () => {
  for (const [size, win, comeback] of [[8, "AEKN", "AGILMNO"], [4, "ACF", "ADEFG"]]) {
    const s = new Sim({ size });
    const model = explore(s);
    assert.equal(model.seats.length, size);
    assert.equal(projected(tracePath(model, 1)), win);
    const alternate = tracePath(model, 1, true);
    assert.equal(projected(alternate), comeback);
    assert.deepEqual(alternate.route.filter(r => r.loss), [{ node: "A", loss: true }]);
    assert.equal(tracePath(model, size + 1), null);
    assert.ok(!JSON.stringify(model).includes("Player 1"));
    assert.deepEqual(publicView(s.state).bracket, []);
  }
});

function settle(s, forceReset = false) {
  s.start();
  for (const game of s.games("running")) {
    const match = s.state.matches[game.node];
    const loser = match.slots[forceReset ? 0 : 1];
    s.as(loser, { type: "resign", game: game.id });
  }
  s.wait(s.state.config.reviewMs);
}

test("private provisional results do not change projections, a sealed first loss does", () => {
  const s = new Sim({ size: 8, sessionBreak: false });
  s.draw(); s.start();
  const slot = 2;
  const before = tracePath(explore(s), slot);
  s.as(s.state.draw.order[1], { type: "resign", game: "A1" });
  assert.deepEqual(tracePath(explore(s), slot), before);
  settle(s);
  const after = tracePath(explore(s), slot, true);
  assert.deepEqual(after.history, ["A"]);
  assert.equal(after.canLose, false);
  assert.ok(after.route.every(r => !r.loss));
  assert.equal(projected(after), "GILMNO");
  settle(s);
  const resting = tracePath(explore(s), 1);
  assert.deepEqual(resting.history, ["A", "E"]);
  assert.equal(projected(resting), "KN");
});

test("a reset requires two one-heart finalists, and finished events have no future path", () => {
  for (const forceReset of [false, true]) {
    const s = new Sim({ size: 4 });
    s.draw();
    for (let i = 0; i < 3; i++) settle(s);
    assert.equal(projected(tracePath(explore(s), 1)), "F");
    assert.equal(projected(tracePath(explore(s), 1, true)), "FG");
    settle(s, forceReset);
    if (forceReset) {
      assert.equal(projected(tracePath(explore(s), 1)), "G");
      assert.equal(tracePath(explore(s), 1).canLose, false);
      settle(s);
    }
    assert.equal(s.state.phase, "finished");
    for (let i = 1; i <= 4; i++) assert.deepEqual(tracePath(explore(s), i).route, []);
  }
});

test("a bye projects through the winner's feeder before other results are released", () => {
  const s = new Sim({ size: 4 }); s.draw();
  s.as(s.state.draw.order[0], { type: "withdraw" });
  settle(s);
  const model = explore(s);
  assert.equal(model.byNode.get("D").winner, null);
  assert.equal(model.byNode.get("D").note, "No game needed");
  assert.equal(projected(tracePath(model, 4)), "EFG");
});

test("a withdrawal stays private until review, then removes the projected route", () => {
  const s = new Sim({ size: 4 }); s.draw();
  const seat = s.state.draw.order[0];
  const before = tracePath(explore(s), 1);
  s.as(seat, { type: "withdraw" });
  assert.equal(s.state.seats[seat].status,"left");
  assert.deepEqual(tracePath(explore(s), 1), before, "never disclose a private departure during a provisional match");
  settle(s);
  const model = explore(s);
  assert.equal(model.byNode.get("D").slots[0].empty, true);
  assert.deepEqual(tracePath(model, 1).history, ["A"]);
  assert.deepEqual(tracePath(model, 1).route, []);
});
