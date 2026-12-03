import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "../../dist/assets/core/chess/Chess.js";
import { classifyPattern } from "../../dist/assets/core/learning/patterns.js";
import {
  declaredMaterialDelta,
  validateAuthoredCurriculum,
  validateCurriculum,
} from "../../dist/assets/core/learning/content-validation.js";
import {
  buildCompetencyCoverage,
  competencyCoverage,
  curriculumPositions,
  evidencePolicy,
  positionIdentity,
} from "../../dist/assets/data/curriculum.js";
import { transferPuzzles, validateContent } from "../../dist/assets/data/content.js";

const byId = (id, positions = curriculumPositions) => positions.find((item) => item.id === id);
const clone = (positions = curriculumPositions) => structuredClone(positions);
const replay = (fen, moves) => {
  const initial = new Chess(fen);
  const game = initial.clone();
  for (const move of moves) game.move(move);
  return { initial, game };
};
const hasIssue = (result, code) => result.errors.some((issue) => issue.code === code);

test("Phase 1A inventory has 24 canonical positions and no blocking findings", () => {
  const result = validateAuthoredCurriculum();
  assert.equal(curriculumPositions.length, 24);
  assert.equal(result.checkedPositions, 24);
  assert.equal(result.checkedExercises, 24);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.warnings, [{
    code: "coverage-unsupported",
    message: "tactics.loose-material has no dedicated held-out target response; transfer remains unavailable in Phase 1E.",
  }]);
  assert.ok(result.notes.length > 0);
  assert.equal(curriculumPositions.filter((item) => item.pool === "teaching").length, 8);
  assert.equal(curriculumPositions.filter((item) => item.pool === "cued").length, 3);
  assert.equal(curriculumPositions.filter((item) => item.pool === "held-out").length, 13);
  assert.equal(validateContent(), 32);
});

test("six Foundation references stay canonical and the inherited royal fork is versioned", () => {
  for (const id of ["transfer-hang-1", "transfer-hang-2", "transfer-fork-1", "transfer-fork-2", "transfer-pin-1", "transfer-pin-2"]) {
    const item = byId(id);
    assert.ok(item, id);
    assert.equal(item.provenance.sourceId, id);
    assert.equal(item.fen, transferPuzzles.find((puzzle) => puzzle.id === id).fen);
    assert.equal(item.exactPositionIdentity, positionIdentity(item.fen));
  }
  const corrected = byId("transfer-fork-2");
  assert.equal(corrected.contentVersion, 2);
  assert.equal(corrected.exerciseId, "fork-royal-contrast");
  assert.equal(corrected.pool, "teaching");
  assert.equal(classifyPattern(corrected.fen, "Nc7+"), "fork");
  const { initial, game } = replay(corrected.fen, ["Nc7+", "Qxc7"]);
  assert.equal(game.fen(), "r1b1k2r/ppqp1ppp/2n5/4p3/4P3/8/PPPP1PPP/R1BQKBNR w KQkq - 0 2");
  assert.equal(declaredMaterialDelta(initial, game), -3);
  const inherited = transferPuzzles.find((item) => item.id === "transfer-fork-2");
  assert.match(inherited.title, /could be captured/);
  assert.match(inherited.lesson, /Qxc7/);
  assert.doesNotMatch(inherited.lesson, /rook is lost/);
});

test("the separate positive royal fork converts only along its declared escape", () => {
  const item = byId("fork-royal-apply");
  assert.equal(item.pool, "cued");
  assert.equal(item.positionFamilyId, byId("transfer-fork-2").positionFamilyId);
  assert.equal(item.verification.claim, "material-after-declared-reply");
  assert.equal(item.verification.soundness, "not-assessed");
  const { initial, game } = replay(item.fen, ["Nc7+", "Ke7", "Nxa8"]);
  assert.equal(game.fen(), "N1b4r/pp1pkppp/2n5/4p3/4P3/8/PPPP1PPP/R1BQKBNR b KQ - 0 2");
  assert.equal(declaredMaterialDelta(initial, game), 5);
});

test("forcing replies remain reflections rather than invented soundness verdicts", () => {
  for (const [id, moves, finalFen] of [
    ["assess-fork-new", ["Nf5", "Qg5+"], "6k1/4r3/8/5Nq1/4P3/8/8/6K1 w - - 2 2"],
    ["assess-fork-new-2", ["Be4", "Qg7+"], "r5k1/6q1/8/8/4B3/5P2/8/6K1 w - - 2 2"],
    ["assess-fork-reserve-3", ["Re1", "Rxe1"], "6k1/4q3/8/8/8/8/6K1/4r3 w - - 0 2"],
  ]) {
    const item = byId(id);
    const { game } = replay(item.fen, moves);
    assert.equal(game.fen(), finalFen, id);
    assert.equal(item.verification.soundness, "not-assessed", id);
  }
});

test("Bxb7 is an explicit verified alternative, not a target-pin success", () => {
  const item = byId("assess-pin-new");
  const alternative = item.response.alternatives.find((entry) => entry.move === "Bxb7");
  assert.ok(alternative);
  assert.equal(alternative.demonstratedPattern, "hanging-piece");
  assert.equal(classifyPattern(item.fen, "Bxb7"), "hanging-piece");
  assert.equal(item.response.targetPattern, "pin");
  assert.match(item.response.missesNarrowTask, /only misses this narrow objective/);
});

test("authored families preserve structural siblings and pin teaching overlap", () => {
  for (const [a, b] of [
    ["transfer-hang-1", "ad-defended-contrast"],
    ["assess-loose-new", "assess-defended-new"],
    ["assess-loose-new-2", "assess-defended-new-2"],
    ["assess-capture-loose-3", "assess-capture-defended-3"],
  ]) assert.equal(byId(a).positionFamilyId, byId(b).positionFamilyId, `${a} / ${b}`);
  assert.equal(byId("transfer-pin-1").positionFamilyId, "pin-b5-c6-e8");
  assert.equal(byId("pin-unsound").positionFamilyId, "pin-b5-c6-e8");
  assert.equal(byId("assess-pin-new").positionFamilyId, "pin-b5-c6-e8");
  assert.equal(evidencePolicy.transferred.positionNewFamilyFamiliar, "position-transfer-only");
});

test("supported competencies retain reserves; loose-material transfer is explicitly unsupported", () => {
  assert.deepEqual(competencyCoverage, buildCompetencyCoverage(curriculumPositions));
  for (const coverage of competencyCoverage) {
    assert.ok(coverage.delayedReviewItems.length >= 2, coverage.competency);
    if (!coverage.mixedAssessmentPositions.length) {
      assert.equal(coverage.competency, "tactics.loose-material");
      assert.deepEqual(coverage.transferEligibleFamilies, []);
      continue;
    }
    assert.ok(coverage.transferEligibleFamilies.length >= 3, coverage.competency);
    for (const excluded of coverage.transferEligibleFamilies) {
      assert.ok(coverage.transferEligibleFamilies.filter((family) => family !== excluded).length >= 2, `${coverage.competency}: ${excluded}`);
    }
  }
  const safety = competencyCoverage.find((item) => item.competency === "tactics.safety-counting");
  assert.equal(safety.mixedAssessmentPositions.length, 6);
  assert.equal(safety.transferEligibleFamilies.length, 3);
  const pins = competencyCoverage.find((item) => item.competency === "tactics.pin");
  assert.equal(pins.mixedAssessmentPositions.length, 4);
  assert.equal(pins.transferEligiblePositions.length, 3);
  assert.ok(!pins.transferEligiblePositions.includes("assess-pin-new"));
});

test("capture choices use actual material deltas, including queen losses", () => {
  for (const [id, expected] of [
    ["assess-loose-new", 3],
    ["assess-defended-new", -6],
    ["assess-loose-new-2", 5],
    ["assess-defended-new-2", -4],
    ["assess-capture-loose-3", 3],
    ["assess-capture-defended-3", 0],
  ]) {
    const item = byId(id);
    const { initial, game } = replay(item.fen, [item.response.candidateMove, ...(item.response.declaredReply ? [item.response.declaredReply] : [])]);
    assert.equal(declaredMaterialDelta(initial, game), expected, id);
    assert.equal(item.verification.expectedMaterialDelta, expected, id);
  }
});

test("validator rejects a false material-after-declared-reply tactical explanation", () => {
  const positions = clone();
  const item = byId("transfer-fork-2", positions);
  item.verification.claim = "material-after-declared-reply";
  item.verification.expectedMaterialDelta = 5;
  const result = validateCurriculum(positions);
  assert.ok(hasIssue(result, "false-tactical-explanation"));
  assert.ok(result.errors.some((issue) => issue.positionId === item.id && /produces -3/.test(issue.message)));
});

test("validator rejects an illegal authored continuation", () => {
  const positions = clone();
  byId("fork-unsound", positions).response.continuation = ["Qd9#"];
  assert.ok(hasIssue(validateCurriculum(positions), "invalid-continuation"));
});

test("validator rejects incorrect declared geometry", () => {
  const positions = clone();
  const item = byId("transfer-fork-1", positions);
  item.response.targetPattern = "pin";
  item.verification.geometry = "pin";
  assert.ok(hasIssue(validateCurriculum(positions), "incorrect-geometry"));
});

test("validator rejects accidental exact-position duplication across pools", () => {
  const positions = clone();
  const duplicate = structuredClone(byId("ad-defended-contrast"));
  duplicate.id = "accidental-held-out-copy";
  duplicate.exerciseId = "accidental-held-out-copy";
  duplicate.objectiveId = "objective.accidental-copy";
  duplicate.reviewItemId = "accidental-held-out-copy";
  duplicate.pool = "held-out";
  duplicate.allowedContexts = ["neutral-mixed"];
  positions.push(duplicate);
  const result = validateCurriculum(positions);
  assert.ok(hasIssue(result, "duplicate-exact-position"));
  assert.ok(result.errors.some((issue) => /cross-pool duplication/.test(issue.message)));
});

test("validator rejects contradictory objective and material metadata", () => {
  const positions = clone();
  byId("transfer-hang-1", positions).verification.claim = "candidate-decision";
  assert.ok(hasIssue(validateCurriculum(positions), "contradictory-content-metadata"));
});

test("coverage without a reserve family warns; below the minimum blocks", () => {
  const warningPositions = clone().filter((item) => item.id !== "assess-fork-reserve-3");
  const warning = validateCurriculum(warningPositions);
  assert.deepEqual(warning.errors, []);
  assert.ok(warning.warnings.some((issue) => issue.code === "coverage-review-required" && /tactics.fork/.test(issue.message)));

  const shortagePositions = warningPositions.filter((item) => item.id !== "assess-fork-new-2");
  const shortage = validateCurriculum(shortagePositions);
  assert.ok(shortage.errors.some((issue) => issue.code === "coverage-shortage" && /tactics.fork/.test(issue.message)));
});
