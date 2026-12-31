import test from "node:test";
import assert from "node:assert/strict";
import { STUDIES, BREAK_STUDIES } from "../core/studies.js";
import { other, legalUcis, replay } from "../core/chess.js";
import { Crowd } from "../core/crowd.js";
import { deskView, publicView } from "../core/views.js";
import { readFileSync } from "node:fs";
import { Sim } from "./helpers.js";

const additions = Object.values(STUDIES).slice(4);

test("Private puzzles do not give away any stage position", () => {
  const all = [...Object.values(STUDIES), ...BREAK_STUDIES];
  assert.equal(new Set(all.map(s => s.fen.split(" ")[0])).size, all.length);
  const page = readFileSync(new URL("../public/js/arena-ui.js", import.meta.url), "utf8");
  assert.doesNotMatch(page, /[^_]STUDIES\b/, "the lobby and break puzzles never draw on the desk's deck");
  assert.ok(additions.length >= 8 && BREAK_STUDIES.length >= 8);
});

for (const { title, fen, line } of [...additions, ...BREAK_STUDIES]) {
  test(title + " · unique forced mate", () => {
    const game = replay([], fen);
    const king = game.findPiece({ type: "k", color: other(game.turn()) })[0];
    assert.equal(game.isAttacked(king, game.turn()), false);
    assert.ok(line.length === 1 || line.length === 3);
    const result = replay(line, fen);
    assert.ok(result.isCheckmate());
    const isMate = san => san.endsWith("#");
    const immediate = game.moves().filter(isMate);
    if (line.length === 1) return assert.deepEqual(immediate, result.history());

    assert.deepEqual(immediate, []);
    assert.deepEqual(legalUcis(replay([line[0]], fen)), [line[1]]);
    assert.deepEqual(replay(line.slice(0, 2), fen).moves().filter(isMate), [result.history()[2]]);
    const forcing = game.moves().filter(first => {
      game.move(first);
      const replies = game.moves();
      const wins = replies.length && replies.every(reply => {
        game.move(reply);
        const mate = game.moves().some(isMate);
        game.undo();
        return mate;
      });
      game.undo();
      return wins;
    });
    assert.deepEqual(forcing, [result.history()[0]]);
  });
}

test("Special moves have the stated rights and legal history", () => {
  assert.deepEqual(replay(["h1f1"], STUDIES.i.fen).moves(), ["Kg2"]);
  const prior = "8/4NNp1/8/R4P1k/8/7K/8/8 b - - 0 33";
  assert.equal(replay(["g7g5"], prior).fen(), STUDIES.j.fen);
});

test("The desk can poll each study, accept a legal audience idea and reveal its line", () => {
  const s = new Sim(), crowd = new Crowd();
  const keys = Object.keys(STUDIES).map(id => "study:" + id);
  assert.deepEqual(deskView(s.state, "host", crowd).moments.map(m => m.key), keys);
  for (const [i, key] of keys.entries()) {
    s.wait(10);
    const options = [key, keys[(i + 1) % keys.length]];
    s.host({ type: "stage", mode: "vote", options });
    assert.ok(crowd.vote(s.state, "guest", 1));
    assert.deepEqual(publicView(s.state, crowd).stage.votes, [1, 0]);
    s.host({ type: "stage", mode: "moment", key });
    const { fen, line } = STUDIES[key.slice(6)];
    const solution = replay(line, fen);
    assert.ok(crowd.idea(s.state, "guest", solution.history()[0]));
    assert.equal(publicView(s.state, crowd).stage.ideas.top, null);
    s.host({ type: "stage", mode: "next" });
    for (const move of line) {
      s.host({ type: "stage", mode: "next" });
      assert.equal(publicView(s.state, crowd).stage.last, move);
    }
    assert.equal(publicView(s.state, crowd).stage.fen, solution.fen());
  }
});
