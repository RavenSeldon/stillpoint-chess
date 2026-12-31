import test from "node:test";
import assert from "node:assert/strict";
import { STUDIES } from "../core/studies.js";
import { boardOutcome, legalUcis, replay } from "../core/chess.js";
import { Crowd } from "../core/crowd.js";
import { deskView, publicView } from "../core/views.js";
import { audience, studyOptions, winningStudy } from "../demo/show.js";
import { Sim } from "./helpers.js";

test("The last square · only the knight mates, all other promotions stalemate", () => {
  const { fen, line } = STUDIES.c;
  assert.deepEqual(replay(line, fen).history(), ["b8=N#"]);
  const moves = legalUcis(replay([], fen));
  assert.deepEqual(moves.filter(m => boardOutcome([m], fen)?.reason === "checkmate"), line);
  for (const piece of ["b", "r", "q"]) {
    assert.equal(boardOutcome(["b7b8" + piece], fen)?.reason, "stalemate");
  }
});

test("An unexpected gift · a unique mate in two, with one legal reply", () => {
  const { fen, line } = STUDIES.d;
  assert.deepEqual(replay(line, fen).history(), ["Qg8+", "Rxg8", "Nf7#"]);
  assert.deepEqual(legalUcis(replay(line.slice(0, 1), fen)), [line[1]]);
  const winning = legalUcis(replay([], fen)).filter(first => {
    const replies = legalUcis(replay([first], fen));
    return replies.length ? replies.every(reply =>
      replay([first, reply], fen).moves().some(san => san.endsWith("#"))
    ) : replay([first], fen).isCheckmate();
  });
  assert.deepEqual(winning, [line[0]]);
});

test("A split room lets one real voter pick any of four positions while submission keys stay on the desk", () => {
  const s = new Sim(), crowd = new Crowd();
  const options = studyOptions.map(o => o.key);
  assert.equal(new Set(options).size, 4);
  s.host({ type: "stage", mode: "vote", options });
  const { show } = s.state;
  audience(show).forEach(({ n }, i) => assert.ok(crowd.vote(s.state, `bot${i}`, n)));
  const room = publicView(s.state, crowd), desk = deskView(s.state, "host", crowd);
  assert.equal(room.pollKeys, undefined);
  assert.ok(room.stage.options.every(o => !("key" in o)));
  assert.deepEqual(desk.pollKeys, options);
  assert.deepEqual(room.stage.votes, [3, 3, 3, 3]);
  assert.equal(winningStudy(show, crowd), options[0]);
  for (const [i, key] of options.entries()) {
    assert.ok(crowd.vote(s.state, "guest", i + 1));
    assert.equal(winningStudy(show, crowd), key);
  }
});

test("All four studies accept twelve legal rehearsal ideas and withhold ideas until the first move", () => {
  const s = new Sim(), crowd = new Crowd();
  for (const { key, title } of studyOptions) {
    s.wait(10);
    s.host({ type: "stage", mode: "moment", key });
    const stage = () => publicView(s.state, crowd).stage;
    audience(s.state.show).forEach(({ text }, i) => assert.ok(crowd.idea(s.state, `bot${i}`, text)));
    assert.equal(stage().title, title);
    assert.equal(stage().thought, null);
    assert.deepEqual(stage().ideas, { count: 12, top: null });
    s.host({ type: "stage", mode: "next" });
    assert.equal(stage().ideas.top, null);
    assert.ok(stage().thought);
    assert.deepEqual(audience(s.state.show), []);
    const study = STUDIES[key.slice(6)];
    for (const move of study.line) {
      assert.equal(stage().more, true);
      s.host({ type: "stage", mode: "next" });
      assert.equal(stage().last, move);
    }
    assert.equal(stage().more, false);
    assert.equal(stage().by, null);
    assert.ok(stage().ideas.top.length);
    assert.equal(stage().fen, replay(study.line, study.fen).fen());
  }
});
