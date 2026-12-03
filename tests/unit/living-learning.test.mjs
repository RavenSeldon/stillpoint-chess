import test from "node:test";
import assert from "node:assert/strict";
import { DAY, freshSrs, scheduleReview } from "../../dist/assets/core/srs/scheduler.js";
import { buildLearningEvidence } from "../../dist/assets/core/learning/engine.js";
import { buildCompetencyProfile } from "../../dist/assets/core/learning/competencies.js";
import { freshActiveAttempt } from "../../dist/assets/core/learning/attempts.js";
import { addExposure, observedNovelty, positionIdentity, selectTransferCandidate } from "../../dist/assets/core/learning/exposure.js";
import { comparableAnalysisSet, usableAnalysis } from "../../dist/assets/core/engine/evidence.js";
import { freshState, mergeSaveStates } from "../../dist/assets/core/storage/db.js";

const attempt = (outcome, key = "italian", extra = {}) => ({
  id: crypto.randomUUID(), area: "openings", correct: outcome === "independent" || outcome === "corrected" || outcome === "assisted",
  key, timestamp: DAY * 3, outcome, ...extra,
});

test("same-session independent success reinforces without advancing the long-term interval", () => {
  const first = scheduleReview(freshSrs(), "independent", 0);
  const repeated = scheduleReview(first, "independent", 1_000);
  assert.equal(first.intervalDays, 1);
  assert.equal(repeated.intervalDays, first.intervalDays);
  assert.equal(repeated.nextDueTimestamp, first.nextDueTimestamp);
  assert.equal(repeated.masteryPercent, first.masteryPercent);
  assert.equal(repeated.reinforcementCount, 1);
  const delayed = scheduleReview(first, "independent", DAY);
  assert.equal(delayed.lastReviewKind, "delayed");
  assert.equal(delayed.intervalDays, 3);
  assert.equal(delayed.nextDueTimestamp, DAY * 4);
});

test("corrected, assisted, and revealed responses all require independent reassessment", () => {
  const base = scheduleReview(scheduleReview(freshSrs(), "independent", 0), "independent", DAY);
  for (const outcome of ["corrected", "assisted", "revealed"]) {
    const next = scheduleReview(base, outcome, base.nextDueTimestamp);
    assert.equal(next.relearning, true);
    assert.equal(next.intervalDays, 1);
    assert.equal(next.correctCount, base.correctCount);
    assert.equal(next.masteryPercent, base.masteryPercent);
    assert.equal(next.nextDueTimestamp, base.nextDueTimestamp + DAY);
  }
});

test("a failed due review enters relearning without becoming a chess input error", () => {
  const base = scheduleReview(freshSrs(), "independent", 0);
  const failed = scheduleReview(base, "unsuccessful", DAY);
  assert.equal(failed.relearning, true);
  assert.equal(failed.lapseCount, 1);
  assert.equal(failed.nextDueTimestamp, DAY * 2);
  assert.ok(failed.masteryPercent < base.masteryPercent);
});

test("invalid, unverified, skipped, and revealed events do not masquerade as chess failures", () => {
  const state = freshState();
  state.learning = ["invalid", "unverified", "skipped", "revealed"].map((outcome) => attempt(outcome));
  const evidence = buildLearningEvidence(state);
  assert.deepEqual(evidence.recall, { independent: 0, corrected: 0, assisted: 0, unsuccessful: 0, revealed: 1 });
  assert.equal(buildCompetencyProfile(state).find((item) => item.definition.id === "opening.repertoire").evidence, 0);
});

test("position identity ignores clocks but preserves side, castling, and en passant", () => {
  const fen = "r3k2r/8/8/3pP3/8/8/8/R3K2R w KQkq d6 12 40";
  const id = positionIdentity(fen);
  assert.equal(id, "r3k2r/8/8/3pP3/8/8/8/R3K2R w KQkq d6");
  assert.equal(positionIdentity(fen.replace("12 40", "99 80")), id);
  assert.notEqual(positionIdentity(fen.replace(" w KQkq ", " b KQkq ")), id);
  assert.notEqual(positionIdentity(fen.replace(" KQkq ", " - ")), id);
  assert.notEqual(positionIdentity(fen.replace(" d6 ", " - ")), id);
});

test("a different exercise ID cannot make an exposed position new", () => {
  const fen = "6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1";
  const exposures = {};
  addExposure(exposures, fen, "exercise-a", "puzzle", 10);
  assert.equal(observedNovelty(fen.replace("0 1", "4 9"), exposures, 1), "familiar");
  const selected = selectTransferCandidate([{ id: "exercise-b", fen }], "8/8/8/8/8/8/4R3/4K3 w - - 0 1", exposures, 1);
  assert.equal(selected.novelty, "familiar");
});

test("novelty stays unestablished when local exposure history is incomplete", () => {
  const fen = "6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1";
  assert.equal(observedNovelty(fen, {}, null), "unestablished");
  assert.equal(observedNovelty(fen, {}, 10), "new");
  const selected = selectTransferCandidate([{ id: "candidate", fen }], "8/8/8/8/8/8/4R3/4K3 w - - 0 1", {}, null);
  assert.equal(selected.novelty, "unestablished");
});

const analysis = (extra = {}) => ({
  fen: "8/8/8/8/8/8/4R3/4K3 w - - 0 1", bestMove: "e1e2", san: "Re2",
  score: { kind: "cp", value: 20, perspective: "w" }, scoreCp: 20,
  depth: 8, nodes: 1000, pv: ["e1e2"], engine: "stockfish-test", complete: true, ...extra,
});

test("incomplete, shallow, empty, or mixed-engine analysis is not comparable evidence", () => {
  assert.equal(usableAnalysis(analysis()), true);
  assert.equal(comparableAnalysisSet([analysis(), analysis({ fen: "other" })]), true);
  assert.equal(comparableAnalysisSet([analysis(), analysis({ depth: 3 })]), false);
  assert.equal(comparableAnalysisSet([analysis(), analysis({ complete: false })]), false);
  assert.equal(comparableAnalysisSet([analysis(), analysis({ nodes: 0 })]), false);
  assert.equal(comparableAnalysisSet([analysis(), analysis({ engine: "other" })]), false);
});

test("legacy and invalid transfer events never count as proven new-position transfer", () => {
  const state = freshState();
  state.learning = [
    attempt("independent", "transfer:fork", { area: "tactics" }),
    attempt("independent", "transfer:mate-one", { area: "tactics", novelty: "unestablished", transferType: "cued-transfer" }),
    attempt("invalid", "transfer:fork", { area: "tactics", novelty: "new", transferType: "cued-transfer" }),
  ];
  assert.deepEqual(buildLearningEvidence(state).transfer, { transferred: 0, attempts: 0, unestablished: 2 });
});

test("backup merge preserves exposure and attempt context and conservatively degrades novelty", () => {
  const current = freshState();
  const imported = freshState();
  const fen = "6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1";
  addExposure(current.exposures, fen, "one", "game", 10);
  addExposure(imported.exposures, fen, "two", "reveal", 20);
  current.exposureTrackingStartedAt = null;
  imported.exposureTrackingStartedAt = 5;
  const older = freshActiveAttempt("old", "blunder:b", 10, positionIdentity(fen));
  older.hintLevel = 1;
  const newer = freshActiveAttempt("new", "blunder:b", 20, positionIdentity(fen));
  newer.hintLevel = 5;
  newer.answerRevealed = true;
  current.activeAttempts["blunder:b"] = older;
  imported.activeAttempts["blunder:b"] = newer;
  current.stats.calcSolved = 4;
  imported.stats.calcSolved = 2;
  const merged = mergeSaveStates(current, imported);
  const id = positionIdentity(fen);
  assert.deepEqual(new Set(merged.exposures[id].exerciseIds), new Set(["one", "two"]));
  assert.equal(merged.exposures[id].firstSeenAt, 10);
  assert.equal(merged.exposures[id].lastSeenAt, 20);
  assert.equal(merged.activeAttempts["blunder:b"].id, "new");
  assert.equal(merged.activeAttempts["blunder:b"].answerRevealed, true);
  assert.equal(merged.exposureTrackingStartedAt, null);
  assert.equal(merged.stats.calcSolved, 4);
});

test("endgame drill completion cannot claim gameplay integration", () => {
  const state = freshState();
  state.learning = [attempt("independent", "mate", { area: "endgames", novelty: "familiar", transferType: "none" })];
  const competency = buildCompetencyProfile(state).find((item) => item.definition.id === "endgame.objectives");
  assert.equal(competency.state, "Recognized");
  assert.equal(competency.independent, 1);
  assert.equal(competency.peakState, "Independent");
  assert.equal(competency.peakInterpretationVersion, 1);
  assert.notEqual(competency.state, "Integrated");
});

test("engine-equivalent tactical success needs demonstrated geometry and two positions for v2 independence", () => {
  const state = freshState();
  state.blunders = [{ id: "own", fen: "6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1", bad: "Re2", best: "Re8#", solved: 1, starter: false, title: "own", pattern: "mate-one" }];
  state.learning = [attempt("independent", "own", { area: "tactics" })];
  let competency = buildCompetencyProfile(state).find((item) => item.definition.id === "tactics.mate-one");
  assert.equal(competency.evidence, 1);
  assert.equal(competency.independent, 0);
  assert.equal(competency.state, "Recognized");
  assert.equal(competency.peakState, "Independent");
  assert.equal(competency.peakInterpretationVersion, 1);
  state.learning[0].demonstratedPattern = "mate-one";
  competency = buildCompetencyProfile(state).find((item) => item.definition.id === "tactics.mate-one");
  assert.equal(competency.independent, 1);
  assert.equal(competency.state, "Recognized");
  state.blunders.push({ ...state.blunders[0], id: "own-2", fen: "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1" });
  state.learning.push(attempt("independent", "own-2", { area: "tactics", demonstratedPattern: "mate-one", timestamp: DAY * 4 }));
  competency = buildCompetencyProfile(state).find((item) => item.definition.id === "tactics.mate-one");
  assert.equal(competency.independent, 2);
  assert.equal(competency.state, "Independent");
});


test("aggregate transfer requires demonstrated motif; v2 transfer remains separate from legacy peaks", () => {
  const state = freshState();
  state.learning = [attempt("independent", "transfer:transfer-pin-1", {
    area: "tactics", novelty: "new", transferType: "cued-transfer",
  })];
  assert.deepEqual(buildLearningEvidence(state).transfer, { transferred: 0, attempts: 1, unestablished: 0 });
  let competency = buildCompetencyProfile(state).find((item) => item.definition.id === "tactics.pin");
  assert.equal(competency.independent, 0);
  state.learning[0].demonstratedPattern = "pin";
  assert.deepEqual(buildLearningEvidence(state).transfer, { transferred: 1, attempts: 1, unestablished: 0 });
  competency = buildCompetencyProfile(state).find((item) => item.definition.id === "tactics.pin");
  assert.equal(competency.independent, 1);
  assert.equal(competency.transferred, 0);
  assert.equal(competency.peakState, "Transferred");
  assert.equal(competency.peakInterpretationVersion, 1);
});
