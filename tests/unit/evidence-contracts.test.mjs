import test from "node:test";
import assert from "node:assert/strict";
import {
  presentLesson,
  transitionLesson,
} from "../../dist/assets/core/learning/lessons.js";
import {
  assessmentAvailability,
  buildCompetencyProfile,
} from "../../dist/assets/core/learning/competencies.js";
import {
  assessedResponseCompetencies,
  competencyCoverage,
  curriculumPositions,
} from "../../dist/assets/data/curriculum.js";
import { freshState } from "../../dist/assets/core/storage/db.js";

const DAY = 86_400_000;
const BASE = Date.UTC(2026, 1, 1);
const content = (exerciseId) => {
  const item = curriculumPositions.find((position) => position.exerciseId === exerciseId);
  assert.ok(item, exerciseId);
  return item;
};
const competency = (state, id, now = BASE + 40 * DAY) => {
  const item = buildCompetencyProfile(state, now).find((progress) => progress.definition.id === id);
  assert.ok(item, id);
  return item;
};

function show(state, exerciseId, attemptId, at, mode = "neutral") {
  const item = content(exerciseId);
  const cueType = mode === "review" ? "familiar-mixed"
    : mode === "guided" ? "guided"
      : mode === "cued" ? "motif-cued"
        : mode === "explore" ? "open-exploration" : "neutral-mixed";
  const selection = mode === "review" ? { kind: "lesson-review" }
    : mode === "guided" ? { kind: "guided-course" }
      : mode === "cued" ? { kind: "motif-practice" }
        : mode === "explore" ? { kind: "exploration" } : { kind: "mixed" };
  return presentLesson(state, { exerciseId, attemptId, cueType, selection, at });
}

function respond(state, attemptId, at, input) {
  const attempt = Object.values(state.activeAttempts).find((item) => item.id === attemptId);
  assert.ok(attempt, attemptId);
  if (attempt.lesson.phase === "observation") {
    state = transitionLesson(state, attemptId, { type: "explain", at }).state;
    state = transitionLesson(state, attemptId, { type: "apply", at }).state;
  }
  const item = content(attempt.exerciseId);
  const event = item.response.kind === "capture-choice"
    ? { type: "capture", choice: input, at }
    : { type: "move", move: input, at };
  return transitionLesson(state, attemptId, event);
}

function finish(state, exerciseId, attemptId, at, mode = "neutral", input) {
  const item = content(exerciseId);
  const shown = show(state, exerciseId, attemptId, at, mode);
  const answered = respond(shown.state, attemptId, at + 1000, input || (item.response.kind === "capture-choice" ? item.response.acceptedChoice : item.response.acceptedMoves[0]));
  assert.equal(answered.inputError, undefined);
  const finalized = transitionLesson(answered.state, attemptId, { type: "finalize", at: at + 2000 });
  const completed = transitionLesson(finalized.state, attemptId, { type: "complete", at: at + 3000 });
  return completed.state;
}

test("actual guided, exploratory and exposure-only histories have distinct meanings", () => {
  const guided = finish(freshState(), "ad-demo", "actual-guided", BASE, "guided");
  assert.equal(guided.learning.find((item) => item.exerciseId === "ad-demo").outcome, "assisted");
  assert.equal(competency(guided, "tactics.loose-material").state, "Recognized");
  assert.equal(competency(guided, "tactics.loose-material").independent, 0);
  assert.equal(competency(guided, "tactics.loose-material").signals.highAssistanceDependence, false);

  const explored = finish(freshState(), "ad-demo", "actual-explore", BASE, "explore");
  assert.equal(explored.learning.find((item) => item.exerciseId === "ad-demo").outcome, "unverified");
  assert.equal(competency(explored, "tactics.loose-material").state, "Introduced");

  const exposed = show(freshState(), "assess-fork-new", "exposure-only", BASE).state;
  const fork = competency(exposed, "tactics.fork");
  assert.equal(fork.exposed, true);
  assert.equal(fork.evidence, 0);
  assert.equal(fork.state, "Introduced");
});

test("actual core responses establish narrow independence and two-family fork transfer", () => {
  let looseState = freshState();
  looseState = finish(looseState, "ad-apply", "loose-application", BASE, "cued");
  looseState = finish(looseState, "assess-pin-new", "loose-alternative", BASE + 10_000, "neutral", "Bxb7");
  const loose = competency(looseState, "tactics.loose-material");
  assert.equal(loose.independent, 2);
  assert.equal(loose.state, "Independent");
  assert.equal(loose.transferred, 0);
  assert.equal(competency(looseState, "tactics.pin").independent, 0);

  let forkState = freshState();
  forkState = finish(forkState, "assess-fork-new", "fork-new-a", BASE);
  forkState = finish(forkState, "assess-fork-new-2", "fork-new-b", BASE + 10_000);
  const fork = competency(forkState, "tactics.fork");
  assert.equal(fork.independent, 2);
  assert.equal(fork.transferred, 2);
  assert.equal(fork.retained, 0);
  assert.equal(fork.state, "Transferred");
});

test("actual response-first lesson reviews establish retention on two review items", () => {
  let state = freshState();
  for (const [index, exerciseId] of ["assess-defended-new", "assess-defended-new-2"].entries()) {
    state = finish(state, exerciseId, `acquisition-${index}`, BASE + index * 10_000);
  }
  for (const [index, exerciseId] of ["assess-defended-new", "assess-defended-new-2"].entries()) {
    state = finish(state, exerciseId, `delayed-${index}`, BASE + 2 * DAY + index * 10_000, "review");
  }
  const safety = competency(state, "tactics.safety-counting");
  assert.equal(safety.independent, 2);
  assert.equal(safety.retained, 2);
  assert.equal(safety.currentRetained, 2);
  // The two initial neutral families also establish transfer; retention remains
  // an independently verified pair of delayed review items.
  assert.equal(safety.state, "Transferred");
  for (const id of ["delayed-0", "delayed-1"]) {
    const record = state.learning.find((item) => item.sessionId === id && item.id.endsWith(":final"));
    assert.equal(record.reviewKind, "delayed");
    assert.equal(record.lesson.context.cueType, "familiar-mixed");
    assert.equal(record.lesson.context.novelty, "exact");
  }
});

test("invalid input and immediate reacquisition cannot regress or restore delayed retention", () => {
  let state = freshState();
  for (const [index, exerciseId] of ["assess-defended-new", "assess-defended-new-2"].entries()) {
    state = finish(state, exerciseId, `keep-acquisition-${index}`, BASE + index * 10_000);
    state = finish(state, exerciseId, `keep-delayed-${index}`, BASE + 2 * DAY + index * 10_000, "review");
  }
  assert.equal(competency(state, "tactics.safety-counting").currentRetained, 2);

  // A legal wrong capture judgment is substantive delayed difficulty.
  state = finish(state, "assess-defended-new", "delayed-failure", BASE + 5 * DAY, "review", "immediate-gain");
  let safety = competency(state, "tactics.safety-counting");
  assert.equal(safety.currentRetained, 1);
  assert.equal(safety.regressed, true);
  assert.equal(safety.signals.weakDelayedRetention, true);

  // Immediate independent reacquisition is reinforcement, not delayed retrieval.
  state = finish(state, "assess-defended-new", "immediate-reacquisition", BASE + 5 * DAY + 3_600_000, "review");
  let record = state.learning.find((item) => item.sessionId === "immediate-reacquisition" && item.id.endsWith(":final"));
  assert.equal(record.reviewKind, "reinforcement");
  safety = competency(state, "tactics.safety-counting");
  assert.equal(safety.currentRetained, 1);
  assert.equal(safety.regressed, true);

  // Once the new due interval and a real day have elapsed, relearning restores it.
  state = finish(state, "assess-defended-new", "delayed-relearning", BASE + 6 * DAY + 7_200_000, "review");
  record = state.learning.find((item) => item.sessionId === "delayed-relearning" && item.id.endsWith(":final"));
  assert.equal(record.reviewKind, "relearning");
  assert.ok(record.timestamp >= record.reviewDueTimestamp);
  assert.ok(record.timestamp >= record.previousReviewedAt + DAY);
  safety = competency(state, "tactics.safety-counting");
  assert.equal(safety.currentRetained, 2);
  assert.equal(safety.regressed, false);
  assert.equal(safety.signals.weakDelayedRetention, false);

  const review = show(state, "assess-defended-new", "invalid-only", BASE + 20 * DAY, "review");
  const invalid = respond(review.state, "invalid-only", BASE + 20 * DAY + 1000, "not-a-move");
  assert.equal(invalid.inputError, true);
  assert.equal(invalid.state.learning.at(-1).outcome, "invalid");
  assert.equal(competency(invalid.state, "tactics.safety-counting").currentRetained, 2);
});

test("accepted response contracts expose the loose-material transfer limitation and deliver every held-out target", () => {
  const looseCoverage = competencyCoverage.find((item) => item.competency === "tactics.loose-material");
  assert.deepEqual(looseCoverage.mixedAssessmentPositions, []);
  assert.deepEqual(looseCoverage.transferEligibleFamilies, []);
  const looseSupply = assessmentAvailability(freshState(), "tactics.loose-material");
  assert.equal(looseSupply.authoredPositions, 0);
  assert.equal(looseSupply.qualifyingTransferPositions, 0);

  const heldOut = curriculumPositions.filter((item) => item.pool === "held-out");
  assert.equal(heldOut.length, 13);
  for (const item of heldOut) {
    assert.ok(assessedResponseCompetencies(item).length > 0, item.exerciseId);
    const state = finish(freshState(), item.exerciseId, `delivery-${item.exerciseId}`, BASE);
    const record = state.learning.find((attempt) => attempt.exerciseId === item.exerciseId && attempt.id.endsWith(":final"));
    assert.equal(record.outcome, "independent", item.exerciseId);
    assert.equal(record.lesson.context.cueType, "neutral-mixed", item.exerciseId);
  }
});
