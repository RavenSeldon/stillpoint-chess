import assert from "node:assert/strict";
import test from "node:test";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { Chess } from "../core/chess.js";
import { sha256 } from "../core/sha256.js";
import { Sim } from "./helpers.js";

// Mirror the demo build's colocated browser modules without requiring dist-demo.
async function loadChapters() {
  const dir = mkdtempSync(new URL("../.test-comeback-", import.meta.url));
  try {
    for (const path of ["demo/comeback.js", "public/js/board.js", "public/js/ui.js"]) {
      copyFileSync(new URL("../" + path, import.meta.url), join(dir, path.split("/").at(-1)));
    }
    globalThis.document = { documentElement: { dataset: {} } };
    const mod = await import(pathToFileURL(join(dir, "comeback.js")));
    return mod.comebackChapters;
  } finally {
    delete globalThis.document;
    rmSync(dir, { recursive: true, force: true });
  }
}
const chapters = await loadChapters();

test("each comeback puzzle has exactly one mating move", () => {
  assert.equal(chapters.length, 7);
  for (const { line } of chapters) {
    const game = new Chess();
    for (const move of line.split(" ")) game.move(move, { strict: true });
    assert.ok(game.isCheckmate());
    const mate = game.undo();
    assert.deepEqual(game.moves().filter(m => m.endsWith("#")), [mate.san]);
  }
});

test("the seven games run through the actual tournament rules, colours, reset and crown", () => {
  const s = new Sim({ sessionBreak: false });
  s.state.draw.seed = "119";
  s.state.draw.commit = sha256(s.state.draw.seed);
  s.draw();
  const names = ["Nova", "Kitsune", "Midas", "Sol", "Vesper", "Onyx", "Oracle", "Raja"];
  const seats = Object.fromEntries(names.map((name, i) => [name, s.state.draw.order[i]]));
  const otherWinners = { B: "Sol", C: "Vesper", D: "Oracle", E: "Kitsune", F: "Oracle", H: "Onyx", J: "Onyx", K: "Kitsune" };
  for (const [i, chapter] of chapters.entries()) {
    assert.equal(s.state.wave, i + 1);
    s.start();
    const g = s.games("running").find(g => g.node === chapter.node);
    assert.deepEqual(new Set([g.w, g.b]), new Set([seats.Nova, seats[chapter.rival]]));
    const board = new Chess();
    s.play(g.id, chapter.line.split(" ").map(m => board.move(m).lan));
    assert.equal(s.state.matches[g.node].winner, i === 0 ? seats.Kitsune : seats.Nova);
    for (const other of s.games("running")) {
      const expected = seats[otherWinners[other.node]];
      assert.ok([other.w, other.b].includes(expected));
      s.as(other.w === expected ? other.b : other.w, { type: "resign", game: other.id });
    }
    s.wait(s.state.config.reviewMs);
    assert.equal(s.state.seats[seats.Nova].hearts, 1);
    assert.equal(s.state.seats[seats.Kitsune].hearts, i < 5 ? 2 : i === 5 ? 1 : 0);
  }
  assert.equal(s.state.champion, seats.Nova);
});
