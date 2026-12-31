import test from "node:test";
import assert from "node:assert/strict";
import { Crowd } from "../core/crowd.js";
import { Chess } from "../core/chess.js";
import { Sim } from "./helpers.js";

test("one legal move generation per shared position, including a full room and invalid suggestions", t => {
  const s = new Sim(), crowd = new Crowd();
  s.host({ type: "stage", mode: "moment", key: "study:d" });
  const moves = t.mock.method(Chess.prototype, "moves");
  const submit = (who, text) => crowd.idea(s.state, who, text);
  for (let i = 0; i < 500; i++) assert.equal(submit(i, "wrong" + i), false);
  for (let i = 0; i < 20_000; i++) assert.ok(submit(i, i % 2 ? " Qg8+ " : "e6g8"));
  assert.equal(moves.mock.callCount(), 1);
  assert.equal(submit("extra", "Qf7"), false);
  assert.equal(submit(1, "Qg8"), true, "same move in another spelling is accepted and still counted once");
  assert.equal(submit(1, "Nf7+"), true, "a returning viewer can change a full room's tally");
  assert.deepEqual(crowd.ideas(s.state.show, false), { count: 20_000, top: null });
  assert.deepEqual(crowd.ideas(s.state.show, true).top, [
    { uci: "e6g8", count: 19_999 }, { uci: "h6f7", count: 1 },
  ]);
  s.host({ type: "stage", mode: "next" });
  assert.equal(submit(1, "Qf7"), false, "the clue closes submissions");
  // The test clock has not advanced. A different position must invalidate the
  // previous show even if both commands have an identical timestamp.
  s.host({ type: "stage", mode: "moment", key: "study:c" });
  assert.equal(submit("guest", "Qg8+"), false);
  assert.ok(submit("guest", "b8=N#"));
  assert.equal(moves.mock.callCount(), 2);
  assert.deepEqual(crowd.ideas(s.state.show, true), { count: 1, top: [{ uci: "b7b8n", count: 1 }] });
  s.wait(5);
  s.host({ type: "stage", mode: "moment", key: "study:c" });
  assert.equal(crowd.ideas(s.state.show, false).count, 0);
  assert.ok(submit("guest", "b8=N#"));
  assert.equal(moves.mock.callCount(), 3);
});

test("bounded spelling cache keeps accepting fresh ideas and rejects malformed input", () => {
  const s = new Sim(), crowd = new Crowd();
  s.host({ type: "stage", mode: "moment", key: "study:d" });
  const submit = (who, text) => crowd.idea(s.state, who, text);
  for (const malformed of [null, ["Qg8"], {}, "", "Qg8" + "!".repeat(100)]) assert.equal(submit("bad", malformed), false);
  for (let i = 0; i < 300; i++) {
    const marks = i.toString(2).replaceAll("0", "!").replaceAll("1", "?");
    assert.ok(submit(i, "Qg8" + marks));
  }
  assert.ok(submit("later", "Nf7+"));
  assert.ok(crowd.forget("later"));
  assert.deepEqual(crowd.ideas(s.state.show, true).top, [{ uci: "e6g8", count: 300 }]);
});
