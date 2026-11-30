import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "../../dist/assets/core/chess/Chess.js";
import { parseUciInfo } from "../../dist/assets/core/engine/adapter.js";
import {
  alternativesFromAnalysis,
  buildMatchMemory,
  summarizeReviews,
  validateMatchMemories,
} from "../../dist/assets/core/coach/review.js";
import { freshState, mergeSaveStates, validateSave } from "../../dist/assets/core/storage/db.js";

const source = {
  id: "game-1",
  date: 100,
  pgn: "1. e4 e5 2. Nf3 *",
  result: "*",
  playerSide: "w",
  mode: "play",
  strength: 3,
};

function makeReview(parsed, ply) {
  const played = parsed.history[ply - 1];
  const position = new Chess(played.before);
  const preferred = position.legalMoves()[0];
  const bestUci = position.moveUci(preferred);
  const best = position.moveSan(preferred);
  const lineGame = new Chess(played.before);
  const pvUci = [bestUci];
  const pvSan = [lineGame.move(bestUci).san];
  for (let i = 0; i < 2; i++) {
    const next = lineGame.legalMoves()[0];
    const uci = lineGame.moveUci(next);
    pvUci.push(uci);
    pvSan.push(lineGame.move(uci).san);
  }
  const perspective = played.before.split(" ")[1];
  return {
    ply,
    fenBefore: played.before,
    played: played.san,
    playedUci: played.uci,
    best,
    bestUci,
    loss: 0,
    grade: "Best",
    whiteCp: 20,
    bestDepth: 8,
    playedDepth: 8,
    alternativeDepth: 8,
    alternatives: [{
      rank: 1,
      uci: bestUci,
      san: best,
      score: { kind: "cp", value: 20, perspective },
      scoreCp: perspective === "w" ? 20 : -20,
      depth: 8,
      nodes: 5000,
      pvUci,
      pvSan,
    }],
  };
}

test("MultiPV parser keeps ranks and typed scores independent", () => {
  const first = parseUciInfo("info depth 9 multipv 1 nodes 9000 score cp 31 pv e2e4 e7e5", "w");
  const second = parseUciInfo("info depth 7 multipv 2 nodes 9000 score mate -3 pv d2d4 d7d5", "w");
  assert.equal(first.multipv, 1);
  assert.equal(second.multipv, 2);
  assert.deepEqual(first.score, { kind: "cp", value: 31, perspective: "w" });
  assert.deepEqual(second.score, { kind: "mate", moves: -3, perspective: "w" });
  assert.equal(first.depth, 9);
  assert.equal(second.depth, 7);
  assert.notDeepEqual(first.pv, second.pv);
});

test("alternative PVs become bounded legal SAN and retain mate scores", () => {
  const analysis = {
    fen: new Chess().fen(), bestMove: "e2e4", san: "e4",
    score: { kind: "cp", value: 30, perspective: "w" }, scoreCp: 30,
    depth: 10, nodes: 10000, pv: ["e2e4"], engine: "test", complete: true,
    lines: [
      { rank: 1, score: { kind: "cp", value: 30, perspective: "w" }, scoreCp: 30, depth: 10, nodes: 10000, pv: ["e2e4", "e7e5", "g1f3"] },
      { rank: 2, score: { kind: "mate", moves: -4, perspective: "w" }, scoreCp: -9960, depth: 8, nodes: 9000, pv: ["d2d4", "d7d5"] },
      { rank: 3, score: { kind: "cp", value: 10, perspective: "w" }, scoreCp: 10, depth: 3, nodes: 8000, pv: ["c2c4"] },
    ],
  };
  const alternatives = alternativesFromAnalysis(analysis);
  assert.equal(alternatives.length, 2, "shallow rank 3 is not promoted as evidence");
  assert.deepEqual(alternatives[0].pvSan, ["e4", "e5", "Nf3"]);
  assert.deepEqual(alternatives[1].score, { kind: "mate", moves: -4, perspective: "w" });
  assert.throws(() => alternativesFromAnalysis({ ...analysis, lines: [{ ...analysis.lines[0], pv: ["e2e5"] }] }), /Invalid|Illegal/);
});

test("match coverage is structural and limited evidence stays out of measured claims", () => {
  const parsed = new Chess().loadPgn(source.pgn);
  const first = makeReview(parsed, 1);
  const second = makeReview(parsed, 3);
  const partial = buildMatchMemory(source, [second, first, { ...first, loss: 9 }], "test", 200);
  assert.equal(partial.reviews.length, 2, "duplicate plies are replaced");
  assert.equal(partial.totalPlayerMoves, 2);
  assert.equal(partial.complete, true);
  assert.deepEqual(partial.reviews.map((review) => review.ply), [1, 3]);
  const missing = buildMatchMemory(source, [first], "test", 200);
  assert.equal(missing.complete, false);
  const summary = summarizeReviews([first, { ...second, ply: 3, grade: "Blunder", loss: 80, unverified: true }]);
  assert.equal(summary.reviewed, 2);
  assert.equal(summary.measured, 1);
  assert.equal(summary.blunders, 0);
  assert.ok(Math.abs(summary.meanAccuracy - 100) < 0.001);
  assert.equal(summarizeReviews([{ ...first, unverified: true }]).meanAccuracy, null);
});

test("standalone memory validation rejects tampered FEN, PV, SAN, and score data", () => {
  const parsed = new Chess().loadPgn(source.pgn);
  const memory = buildMatchMemory(source, [makeReview(parsed, 1)], "test", 200);
  assert.equal(validateMatchMemories([memory])[0].reviews.length, 1);
  const wrongFen = structuredClone(memory);
  wrongFen.reviews[0].fenBefore = new Chess().fen().replace(" w ", " b ");
  assert.throws(() => validateMatchMemories([wrongFen]));
  const wrongPv = structuredClone(memory);
  wrongPv.reviews[0].alternatives[0].pvUci[1] = "e2e4";
  assert.throws(() => validateMatchMemories([wrongPv]));
  const wrongSan = structuredClone(memory);
  wrongSan.reviews[0].alternatives[0].pvSan[0] = "Qh5#";
  assert.throws(() => validateMatchMemories([wrongSan]));
  const wrongScore = structuredClone(memory);
  wrongScore.reviews[0].alternatives[0].score.value = 99;
  assert.throws(() => validateMatchMemories([wrongScore]));
  const wrongCoverage = structuredClone(memory);
  wrongCoverage.complete = true;
  assert.throws(() => validateMatchMemories([wrongCoverage]));
});

test("legacy v1 imports default to no memories and merge selects the newest", () => {
  const legacy = freshState();
  delete legacy.matchMemories;
  assert.deepEqual(validateSave(legacy).matchMemories, []);
  const parsed = new Chess().loadPgn(source.pgn);
  const older = buildMatchMemory(source, [makeReview(parsed, 1)], "test", 200);
  const newer = buildMatchMemory(source, [makeReview(parsed, 1), makeReview(parsed, 3)], "test", 300);
  const current = { ...freshState(), games: [source], matchMemories: [older] };
  const imported = { ...freshState(), games: [source], matchMemories: [newer] };
  const merged = mergeSaveStates(current, imported);
  assert.equal(merged.matchMemories.length, 1);
  assert.equal(merged.matchMemories[0].updatedAt, 300);
  assert.equal(merged.matchMemories[0].reviews.length, 2);
  assert.equal(merged.matchMemories[0].complete, true);
});
