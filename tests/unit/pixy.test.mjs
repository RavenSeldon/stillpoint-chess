import test from "node:test";
import assert from "node:assert/strict";
import { Chess, coord } from "../../dist/assets/core/chess/Chess.js";
import { pixyStudies } from "../../dist/assets/data/pixy.js";

test("each Pixy position has exactly one legal mate, including every promotion choice", () => {
  assert.equal(pixyStudies.length, 6);
  const mates = [];
  for (const { fen, mate, notes } of pixyStudies) {
    const game = new Chess(fen);
    assert.equal(game.result(), null);
    assert.deepEqual(game.attackersOf(coord(game.kingSquare(game.turn === "w" ? "b" : "w")), game.turn), []);
    const solutions = [];
    for (const { uci } of game.moves()) {
      const trial = new Chess(fen);
      const { san } = trial.move(uci);
      if (trial.inCheck() && trial.moves().length === 0) {
        solutions.push(uci);
        mates.push(san);
      }
    }
    assert.deepEqual(solutions, [mate], notes.en[0]);
    for (const lang of ["en", "zh", "fr", "nl"]) {
      assert.equal(notes[lang].length, notes.en.length);
      assert.ok(notes[lang].every(text => text.trim()));
    }
  }
  assert.deepEqual(mates, ["Qg7#", "Rh1#", "Ne7#", "O-O#", "exd6#", "f8=N#"]);
});

test("the Eclipse en passant right comes from the announced two-square move and expires", () => {
  const game = new Chess("8/3p3B/7p/R3P2k/8/7K/8/8 b - - 0 42");
  game.move("d7d5");
  assert.equal(game.fen(), pixyStudies[4].fen);
  assert.equal(game.moves().some(m => m.uci === "e5d6"), true);
  game.move("a5a4");
  assert.equal(game.enPassant, -1);
});
