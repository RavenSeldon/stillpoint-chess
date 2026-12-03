import test from "node:test";
import assert from "node:assert/strict";
import { freshState, mergeSaveStates, validateSave } from "../../dist/assets/core/storage/db.js";
import {
  LessonTransitionError,
  presentLesson,
  remainingAssessmentSupply,
  resumeLesson,
  transitionLesson,
} from "../../dist/assets/core/learning/lessons.js";
import { legalRecaptures, validateCurriculum } from "../../dist/assets/core/learning/content-validation.js";
import { buildLearningEvidence } from "../../dist/assets/core/learning/engine.js";
import { selectTransferCandidate, transferEligibleCandidates } from "../../dist/assets/core/learning/exposure.js";
import { curriculumPositions } from "../../dist/assets/data/curriculum.js";
import { transferPuzzles } from "../../dist/assets/data/content.js";

const start = Date.UTC(2026, 10, 20, 12);
const byExercise = (exerciseId) => curriculumPositions.find((item) => item.exerciseId === exerciseId);
const finalId = (attemptId) => `attempt:${attemptId}:final`;
const activeOf = (state, exerciseId) => state.activeAttempts[`lesson:${exerciseId}`];
const srsOf = (state, exerciseId) => state.srs[`lesson:${exerciseId}`];

function present(state, exerciseId, attemptId, at = start, cueType) {
  const item = byExercise(exerciseId);
  assert.ok(item, exerciseId);
  const cue = cueType || (item.pool === "teaching" ? "guided" : item.pool === "cued" ? "motif-cued" : "neutral-mixed");
  const kind = item.pool === "held-out" ? "mixed" : item.pool === "cued" ? "motif-practice" : "guided-course";
  return presentLesson(state, { exerciseId, attemptId, cueType: cue, selection: { kind }, at });
}

function act(state, attemptId, type, at, extra = {}) {
  return transitionLesson(state, attemptId, { type, at, ...extra });
}

function targetResponse(state, exerciseId, attemptId, at) {
  const response = byExercise(exerciseId).response;
  return response.kind === "move"
    ? act(state, attemptId, "move", at, { move: response.acceptedMoves[0] })
    : act(state, attemptId, "capture", at, { choice: response.acceptedChoice });
}

function expectCode(code, operation) {
  assert.throws(operation, (error) => error instanceof LessonTransitionError && error.code === code);
}

test("teaching transitions reach application, reflection and one completion", () => {
  let result = present(freshState(), "fork-demo", "full-path");
  assert.equal(result.attempt.lesson.phase, "observation");
  result = act(result.state, "full-path", "explain", start + 1);
  assert.equal(result.attempt.lesson.phase, "explanation");
  result = act(result.state, "full-path", "experiment", start + 2);
  assert.equal(result.attempt.lesson.phase, "experiment");
  result = act(result.state, "full-path", "contrast", start + 3);
  assert.equal(result.attempt.lesson.phase, "contrast");
  result = act(result.state, "full-path", "apply", start + 4);
  assert.equal(result.attempt.lesson.phase, "application");
  result = act(result.state, "full-path", "move", start + 5, { move: "e5" });
  assert.equal(result.evaluation.objectiveCompleted, true);
  result = act(result.state, "full-path", "finalize", start + 6);
  assert.equal(result.attempt.lesson.phase, "reflection");
  assert.equal(result.attempt.lesson.finalOutcome, "assisted");
  result = act(result.state, "full-path", "reflect", start + 7);
  assert.equal(result.attempt.lesson.reflectionSeen, true);
  result = act(result.state, "full-path", "complete", start + 8);
  assert.equal(result.attempt.lesson.phase, "completed");
  assert.ok(result.state.lessonCompletions["completion:full-path"]);
});

test("every authored instructional edge has a real legal transition", () => {
  for (const [path, expected] of [
    [["experiment"], "experiment"],
    [["explain", "experiment"], "experiment"],
    [["explain", "contrast"], "contrast"],
    [["explain", "apply"], "application"],
    [["explain", "contrast", "experiment"], "experiment"],
    [["explain", "contrast", "apply"], "application"],
  ]) {
    let result = present(freshState(), "fork-demo", `edge-${path.join("-")}`);
    for (const [index, type] of path.entries()) result = act(result.state, `edge-${path.join("-")}`, type, start + index + 1);
    assert.equal(result.attempt.lesson.phase, expected, path.join(" -> "));
  }
});

test("invalid transitions and response overwrite are rejected without mutating state", () => {
  const initial = freshState();
  const shown = present(initial, "fork-demo", "invalid-transitions");
  expectCode("invalid-transition", () => act(shown.state, "invalid-transitions", "apply", start + 1));
  expectCode("invalid-transition", () => act(shown.state, "invalid-transitions", "complete", start + 1));
  expectCode("unknown-attempt", () => act(shown.state, "missing", "explain", start + 1));
  const assessment = present(initial, "assess-fork-new", "held-out-transition");
  expectCode("invalid-transition", () => act(assessment.state, "held-out-transition", "explain", start + 1));
  const responded = targetResponse(assessment.state, "assess-fork-new", "held-out-transition", start + 2);
  expectCode("response-already-recorded", () => act(responded.state, "held-out-transition", "move", start + 3, { move: "Nf5" }));
  expectCode("invalid-event", () => act(responded.state, "held-out-transition", "finalize", Number.NaN));
  assert.equal(activeOf(initial, "fork-demo"), undefined);
});

test("new learners can enter application and diagnostic assessment without prior evidence", () => {
  const state = freshState();
  assert.equal(state.learning.length, 0);
  assert.equal(present(state, "ad-apply", "new-application").attempt.lesson.phase, "application");
  assert.equal(present(state, "assess-fork-new", "new-assessment").attempt.lesson.phase, "assessment");
});

test("presentation freezes exact and family novelty across reload and repeated display", () => {
  const shown = present(freshState(), "assess-fork-new", "frozen-novelty");
  assert.equal(shown.attempt.lesson.context.novelty, "new");
  assert.equal(shown.attempt.lesson.context.familyNovelty, "new");
  const repeated = present(shown.state, "assess-fork-new", "frozen-novelty", start + 1);
  assert.equal(repeated.state, shown.state);
  assert.equal(repeated.resumed, true);
  const restored = validateSave(JSON.parse(JSON.stringify(shown.state)));
  const resumed = resumeLesson(restored, "assess-fork-new", start + 2);
  assert.equal(resumed.attempt.lesson.context.novelty, "new");
  assert.equal(resumed.attempt.lesson.context.familyNovelty, "new");
  assert.equal(resumed.effects.length, 0);

  const loose = present(freshState(), "assess-loose-new", "family-one");
  const sibling = present(loose.state, "assess-defended-new", "family-two", start + 1);
  assert.equal(sibling.attempt.lesson.context.novelty, "new");
  assert.equal(sibling.attempt.lesson.context.familyNovelty, "familiar");
});

test("neutral-mixed requires a real mixed selection and no same-competency lead-in", () => {
  const state = freshState();
  assert.throws(() => presentLesson(state, {
    exerciseId: "assess-fork-new", attemptId: "fake-mixed", cueType: "neutral-mixed", selection: { kind: "guided-course" }, at: start,
  }), /actual mixed pool/);
  assert.throws(() => presentLesson(state, {
    exerciseId: "assess-fork-new", attemptId: "leaked-mixed", cueType: "neutral-mixed",
    selection: { kind: "mixed", precedingCompetencies: ["tactics.fork"] }, at: start,
  }), /no same-competency/);
  const honest = presentLesson(state, {
    exerciseId: "assess-fork-new", attemptId: "honest-mixed", cueType: "neutral-mixed",
    selection: { kind: "mixed", precedingCompetencies: ["tactics.pin"], recommendationCompetencies: ["tactics.loose-material"] }, at: start,
  });
  assert.equal(honest.attempt.lesson.context.cueType, "neutral-mixed");
});

test("guided, hinted and revealed successes are assisted; unaided application is independent", () => {
  const independent = targetResponse(present(freshState(), "ad-apply", "independent").state, "ad-apply", "independent", start + 1);
  const independentFinal = act(independent.state, "independent", "finalize", start + 2);
  assert.equal(independentFinal.attempt.lesson.finalOutcome, "independent");

  const hintedShown = present(freshState(), "ad-apply", "hinted");
  const hinted = act(hintedShown.state, "hinted", "hint", start + 1, { level: 1 });
  const hintedResponse = targetResponse(hinted.state, "ad-apply", "hinted", start + 2);
  assert.equal(act(hintedResponse.state, "hinted", "finalize", start + 3).attempt.lesson.finalOutcome, "assisted");

  const revealedShown = present(freshState(), "ad-apply", "revealed");
  const revealed = act(revealedShown.state, "revealed", "reveal", start + 1);
  const revealedResponse = targetResponse(revealed.state, "ad-apply", "revealed", start + 2);
  assert.equal(revealedResponse.evaluation.answerRevealedBefore, true);
  assert.equal(act(revealedResponse.state, "revealed", "finalize", start + 3).attempt.lesson.finalOutcome, "assisted");

  let guided = present(freshState(), "fork-demo", "guided");
  guided = act(guided.state, "guided", "explain", start + 1);
  guided = act(guided.state, "guided", "apply", start + 2);
  guided = targetResponse(guided.state, "fork-demo", "guided", start + 3);
  assert.equal(guided.evaluation.independentEligible, false);
  assert.equal(act(guided.state, "guided", "finalize", start + 4).attempt.lesson.finalOutcome, "assisted");
});

test("illegal input is preserved as an input error, not a chess misunderstanding", () => {
  const shown = present(freshState(), "ad-apply", "illegal-input");
  const invalid = act(shown.state, "illegal-input", "move", start + 1, { move: "Qzz9" });
  assert.equal(invalid.inputError, true);
  assert.equal(invalid.attempt.invalidAttempts, 1);
  assert.equal(invalid.attempt.lesson.firstResponse, undefined);
  assert.equal(invalid.attempt.incorrectAttempts, 0);
  assert.equal(invalid.state.learning[0].outcome, "invalid");
  const correct = targetResponse(invalid.state, "ad-apply", "illegal-input", start + 2);
  const finalized = act(correct.state, "illegal-input", "finalize", start + 3);
  assert.equal(finalized.attempt.lesson.finalOutcome, "independent");
  assert.equal(finalized.attempt.lesson.firstResponse.input, "Qxc4");
});

test("an incorrect legal judgment followed by retry is corrected and retains first response", () => {
  const shown = present(freshState(), "assess-defended-new", "corrected");
  const wrong = act(shown.state, "corrected", "capture", start + 1, { choice: "immediate-gain" });
  assert.equal(wrong.evaluation.taskSatisfied, false);
  assert.equal(wrong.attempt.incorrectAttempts, 1);
  const retry = act(wrong.state, "corrected", "retry", start + 2);
  assert.equal(retry.attempt.lesson.latestResponse, undefined);
  assert.equal(retry.attempt.lesson.firstResponse.input, "immediate-gain");
  const corrected = act(retry.state, "corrected", "capture", start + 3, { choice: "no-immediate-gain" });
  const finalized = act(corrected.state, "corrected", "finalize", start + 4);
  assert.equal(finalized.attempt.lesson.finalOutcome, "corrected");
  assert.equal(finalized.attempt.lesson.firstResponse.input, "immediate-gain");
  assert.equal(finalized.attempt.lesson.latestResponse.input, "no-immediate-gain");
});

test("Bxb7 receives alternative loose-material evidence without target-pin credit or interval advancement", () => {
  const shown = present(freshState(), "assess-pin-new", "alternative");
  const response = act(shown.state, "alternative", "move", start + 1, { move: "Bxb7" });
  assert.equal(response.evaluation.taskSatisfied, true);
  assert.equal(response.evaluation.objectiveCompleted, false);
  assert.equal(response.evaluation.resolution, "alternative");
  assert.equal(response.evaluation.demonstratedPattern, "hanging-piece");
  assert.deepEqual(response.evaluation.targetCompetencies, []);
  assert.deepEqual(response.evaluation.alternativeCompetencies, ["tactics.loose-material"]);
  const finalized = act(response.state, "alternative", "finalize", start + 2);
  const event = finalized.state.learning.find((item) => item.id === finalId("alternative"));
  assert.equal(event.outcome, "independent");
  assert.deepEqual(event.lesson.response.targetCompetencies, []);
  assert.deepEqual(event.lesson.response.alternativeCompetencies, ["tactics.loose-material"]);
  assert.equal(srsOf(finalized.state, "assess-pin-new"), undefined);
});

test("capture prompts are neutral and an unexamined legal recapture blocks a positive claim", () => {
  const loose = byExercise("assess-loose-new");
  const defended = byExercise("assess-defended-new");
  assert.equal(loose.response.task, defended.response.task);
  assert.doesNotMatch(defended.response.task, /cxb4|defended|no-immediate/);
  assert.deepEqual(legalRecaptures(defended.fen, "Qxb4").map((move) => move.san), ["cxb4"]);

  const positions = structuredClone(curriculumPositions);
  const item = positions.find((position) => position.id === "assess-defended-new");
  item.response.acceptedChoice = "immediate-gain";
  delete item.response.declaredReply;
  item.response.targetPattern = "hanging-piece";
  item.verification.geometry = "hanging-piece";
  item.verification.claim = "immediate-material";
  item.verification.expectedMaterialDelta = 3;
  const result = validateCurriculum(positions);
  assert.ok(result.errors.some((issue) => issue.code === "unexamined-legal-recapture" && issue.positionId === item.id));
});

test("suspend, reload and resume preserve assistance and the recorded response", () => {
  const shown = present(freshState(), "ad-apply", "resume-assistance");
  const hinted = act(shown.state, "resume-assistance", "hint", start + 1, { level: 2 });
  const suspended = act(hinted.state, "resume-assistance", "suspend", start + 2);
  assert.equal(suspended.attempt.lesson.phase, "interrupted");
  assert.equal(suspended.attempt.lesson.resumePhase, "application");
  const restored = validateSave(JSON.parse(JSON.stringify(suspended.state)));
  const resumed = resumeLesson(restored, "ad-apply", start + 3);
  assert.equal(resumed.attempt.lesson.phase, "application");
  assert.equal(resumed.attempt.hintLevel, 2);
  const responded = targetResponse(resumed.state, "ad-apply", "resume-assistance", start + 4);
  const reloaded = resumeLesson(validateSave(JSON.parse(JSON.stringify(responded.state))), "ad-apply", start + 5);
  assert.equal(reloaded.attempt.lesson.latestResponse.input, "Qxc4");
  assert.equal(act(reloaded.state, "resume-assistance", "finalize", start + 6).attempt.lesson.finalOutcome, "assisted");
});

test("rapid duplicate finalization and completion create one event and one SRS advancement", () => {
  const shown = present(freshState(), "ad-apply", "idempotent");
  const responded = targetResponse(shown.state, "ad-apply", "idempotent", start + 1);
  const finalized = act(responded.state, "idempotent", "finalize", start + 2);
  const duplicate = act(finalized.state, "idempotent", "finalize", start + 3);
  assert.equal(duplicate.state, finalized.state);
  assert.equal(duplicate.effects.length, 0);
  assert.equal(duplicate.state.learning.filter((item) => item.id === finalId("idempotent")).length, 1);
  assert.equal(srsOf(duplicate.state, "ad-apply").attempts, 1);
  const completed = act(finalized.state, "idempotent", "complete", start + 4);
  const completedAgain = act(completed.state, "idempotent", "complete", start + 5);
  assert.equal(completedAgain.state, completed.state);
  assert.equal(Object.keys(completedAgain.state.lessonCompletions).length, 1);
  expectCode("invalid-transition", () => act(completed.state, "idempotent", "abandon", start + 6));
});

test("recovery after learning write but before SRS write schedules exactly once", () => {
  const shown = present(freshState(), "ad-apply", "crash-before-srs");
  const responded = targetResponse(shown.state, "ad-apply", "crash-before-srs", start + 1);
  const finalized = act(responded.state, "crash-before-srs", "finalize", start + 2);
  const interrupted = structuredClone(responded.state);
  interrupted.learning = structuredClone(finalized.state.learning);
  const recovered = act(interrupted, "crash-before-srs", "finalize", start + 2);
  assert.equal(recovered.state.learning.filter((item) => item.id === finalId("crash-before-srs")).length, 1);
  assert.equal(srsOf(recovered.state, "ad-apply").attempts, 1);
  assert.equal(recovered.effects.some((effect) => effect.type === "record-learning"), false);
  assert.equal(recovered.effects.filter((effect) => effect.type === "schedule-review").length, 1);
  assert.deepEqual(act(recovered.state, "crash-before-srs", "finalize", start + 3).state, recovered.state);
});

test("recovery after SRS write but before active marker does not schedule twice", () => {
  const shown = present(freshState(), "ad-apply", "crash-before-marker");
  const responded = targetResponse(shown.state, "ad-apply", "crash-before-marker", start + 1);
  const finalized = act(responded.state, "crash-before-marker", "finalize", start + 2);
  const interrupted = structuredClone(responded.state);
  interrupted.srs = structuredClone(finalized.state.srs);
  interrupted.lessonCompletions = structuredClone(finalized.state.lessonCompletions);
  const recovered = act(interrupted, "crash-before-marker", "finalize", start + 2);
  assert.equal(srsOf(recovered.state, "ad-apply").attempts, 1);
  assert.equal(recovered.effects.some((effect) => effect.type === "schedule-review"), false);
  assert.equal(recovered.state.learning.filter((item) => item.id === finalId("crash-before-marker")).length, 1);
  const completion = recovered.state.lessonCompletions["completion:crash-before-marker"] = {
    id: "completion:crash-before-marker", attemptId: "crash-before-marker", exerciseId: "ad-apply", completedAt: start + 3,
  };
  assert.ok(completion);
  const restoredCompletion = act(recovered.state, "crash-before-marker", "complete", start + 4);
  assert.equal(restoredCompletion.effects.some((effect) => effect.type === "complete-lesson"), false);
  assert.equal(Object.keys(restoredCompletion.state.lessonCompletions).length, 1);
});

test("post-final reveal and reflection cannot rewrite an independent result", () => {
  const shown = present(freshState(), "ad-apply", "post-final");
  const responded = targetResponse(shown.state, "ad-apply", "post-final", start + 1);
  const finalized = act(responded.state, "post-final", "finalize", start + 2);
  const before = JSON.stringify(finalized.state.learning);
  const reflected = act(finalized.state, "post-final", "reveal", start + 3);
  assert.equal(reflected.attempt.lesson.finalOutcome, "independent");
  assert.equal(reflected.attempt.answerRevealed, false);
  assert.equal(reflected.attempt.lesson.reflectionSeen, true);
  assert.equal(JSON.stringify(reflected.state.learning), before);
});

test("abandonment is stable and a new attempt cannot recover observed-new status", () => {
  const shown = present(freshState(), "assess-fork-new", "abandoned");
  const abandoned = act(shown.state, "abandoned", "abandon", start + 1);
  assert.equal(abandoned.attempt.status, "completed");
  assert.equal(abandoned.attempt.lesson.phase, "interrupted");
  assert.equal(abandoned.state.learning[0].outcome, "skipped");
  assert.equal(srsOf(abandoned.state, "assess-fork-new"), undefined);
  expectCode("attempt-abandoned", () => resumeLesson(abandoned.state, "assess-fork-new", start + 2));
  expectCode("attempt-abandoned", () => present(abandoned.state, "assess-fork-new", "abandoned", start + 2));
  const next = present(abandoned.state, "assess-fork-new", "after-abandon", start + 3);
  assert.equal(next.attempt.lesson.context.novelty, "exact");
  assert.equal(next.attempt.lesson.context.familyNovelty, "familiar");
  assert.equal(next.state.learning.filter((item) => item.id === "attempt:abandoned:abandoned").length, 1);
});

test("incompatible content requires explicit restart and preserves the old interruption", () => {
  const shown = present(freshState(), "fork-demo", "old-version");
  shown.attempt.lesson.context.contentVersion = 1;
  expectCode("content-version-changed", () => resumeLesson(shown.state, "fork-demo", start + 1));
  expectCode("content-version-changed", () => present(shown.state, "fork-demo", "new-version", start + 1));
  const restarted = presentLesson(shown.state, {
    exerciseId: "fork-demo", attemptId: "new-version", cueType: "guided", selection: { kind: "guided-course" }, at: start + 2, restartOnContentChange: true,
  });
  assert.equal(restarted.attempt.id, "new-version");
  assert.equal(restarted.attempt.lesson.context.contentVersion, 2);
  assert.equal(restarted.attempt.lesson.context.novelty, "exact");
  assert.equal(restarted.attempt.lesson.context.familyNovelty, "familiar");
  assert.equal(restarted.state.learning.filter((item) => item.id === "attempt:old-version:content-restart").length, 1);
  assert.equal(restarted.state.learning[0].outcome, "skipped");
});

test("held-out supply shrinks by family and exhaustion is distinct from learning failure", () => {
  let state = freshState();
  assert.deepEqual(remainingAssessmentSupply(state, "tactics.safety-counting").familyIds.length, 3);
  for (const [index, exerciseId] of ["assess-loose-new", "assess-loose-new-2", "assess-capture-loose-3"].entries()) {
    const attemptId = `supply-${index}`;
    const shown = present(state, exerciseId, attemptId, start + index * 10);
    const wrong = act(shown.state, attemptId, "capture", start + index * 10 + 1, { choice: "no-immediate-gain" });
    const finalized = act(wrong.state, attemptId, "finalize", start + index * 10 + 2);
    assert.equal(finalized.attempt.lesson.finalOutcome, "unsuccessful");
    state = finalized.state;
    const remaining = remainingAssessmentSupply(state, "tactics.safety-counting");
    assert.equal(remaining.familyIds.length, 2 - index);
    assert.equal(remaining.status, index === 2 ? "exhausted" : "available");
  }
  assert.equal(state.learning.filter((item) => item.outcome === "unsuccessful").length, 3);
});

test("v1 round-trip and merge retain completions but conservatively resolve same-ID outcomes", () => {
  const independentShown = present(freshState(), "ad-apply", "merge-outcome");
  const independentResponse = targetResponse(independentShown.state, "ad-apply", "merge-outcome", start + 1);
  const independent = act(independentResponse.state, "merge-outcome", "finalize", start + 2).state;
  const assistedShown = present(freshState(), "ad-apply", "merge-outcome");
  const assistedHint = act(assistedShown.state, "merge-outcome", "hint", start + 0.5, { level: 1 });
  const assistedResponse = targetResponse(assistedHint.state, "ad-apply", "merge-outcome", start + 1);
  const assisted = act(assistedResponse.state, "merge-outcome", "finalize", start + 2).state;
  const merged = mergeSaveStates(independent, assisted);
  const primary = merged.learning.find((item) => item.id === finalId("merge-outcome"));
  const secondary = merged.learning.find((item) => item.mergeConflictOf === finalId("merge-outcome"));
  assert.equal(primary.outcome, "assisted");
  assert.equal(secondary.outcome, "independent");
  assert.equal(srsOf(merged, "ad-apply").correctCount, 0);
  assert.deepEqual(buildLearningEvidence(merged).recall, {
    independent: 0, corrected: 0, assisted: 0, unsuccessful: 0, revealed: 0,
  });
  assert.equal(mergeSaveStates(merged, assisted).learning.length, merged.learning.length);

  const completed = mergeSaveStates(merged, act(assisted, "merge-outcome", "complete", start + 3).state);
  assert.ok(completed.lessonCompletions["completion:merge-outcome"]);
  const raw = JSON.parse(JSON.stringify(completed));
  delete raw.lessonCompletions;
  assert.deepEqual(validateSave(raw).lessonCompletions, {});
  assert.deepEqual(JSON.parse(JSON.stringify(validateSave(JSON.parse(JSON.stringify(completed))))), JSON.parse(JSON.stringify(completed)));
});

test("active backup merge ignores post-final exposure but flags real context and response conflicts", () => {
  const shown = present(freshState(), "ad-apply", "merge-active");
  const responded = targetResponse(shown.state, "ad-apply", "merge-active", start + 1);
  const finalized = act(responded.state, "merge-active", "finalize", start + 2).state;
  const postFinal = structuredClone(finalized);
  activeOf(postFinal, "ad-apply").answerRevealed = true;
  activeOf(postFinal, "ad-apply").lesson.reflectionSeen = true;
  const mergedFinal = mergeSaveStates(finalized, postFinal);
  assert.equal(activeOf(mergedFinal, "ad-apply").lesson.finalOutcome, "independent");
  assert.equal(activeOf(mergedFinal, "ad-apply").answerRevealed, false);

  const contextA = present(freshState(), "ad-apply", "merge-context").state;
  const contextB = structuredClone(contextA);
  activeOf(contextB, "ad-apply").lesson.context.cueType = "contextually-cued";
  const contextMerged = mergeSaveStates(contextA, contextB);
  assert.equal(activeOf(contextMerged, "ad-apply").lesson.contextConflict, true);
  assert.equal(activeOf(contextMerged, "ad-apply").status, "completed");
  expectCode("content-version-changed", () => resumeLesson(contextMerged, "ad-apply", start + 1));

  const responseA = present(freshState(), "assess-defended-new", "merge-response");
  const firstA = act(responseA.state, "merge-response", "capture", start + 1, { choice: "no-immediate-gain" }).state;
  const responseB = present(freshState(), "assess-defended-new", "merge-response");
  const firstB = act(responseB.state, "merge-response", "capture", start + 2, { choice: "no-immediate-gain" }).state;
  const responseMerged = mergeSaveStates(firstA, firstB);
  const active = activeOf(responseMerged, "assess-defended-new");
  assert.equal(active.lesson.responseConflict, true);
  assert.equal(active.lesson.firstResponse.timestamp, start + 1);
  assert.notEqual(act(responseMerged, "merge-response", "finalize", start + 3).attempt.lesson.finalOutcome, "independent");
});

test("the actual legacy transfer selector excludes the repurposed royal-fork contrast", () => {
  const origin = transferPuzzles.find((item) => item.id === "transfer-fork-1");
  const allForks = transferPuzzles.filter((item) => item.pattern === "fork");
  const unsafe = selectTransferCandidate(allForks, origin.fen, {}, Date.now());
  assert.equal(unsafe.candidate.id, "transfer-fork-2");
  const eligible = transferEligibleCandidates(transferPuzzles, "fork");
  assert.deepEqual(eligible.map((item) => item.id), ["transfer-fork-1"]);
  assert.equal(selectTransferCandidate(eligible, origin.fen, {}, Date.now()), null);
});


test("retry then abandon finalizes the first substantive response and stays terminal", () => {
  const shown = present(freshState(), "assess-defended-new", "abandon-after-retry");
  const wrong = act(shown.state, "abandon-after-retry", "capture", start + 1000, { choice: "immediate-gain" });
  const retried = act(wrong.state, "abandon-after-retry", "retry", start + 2000);
  const abandoned = act(retried.state, "abandon-after-retry", "abandon", start + 3000);
  const event = abandoned.state.learning.find((item) => item.id === finalId("abandon-after-retry"));
  assert.equal(event.outcome, "unsuccessful");
  assert.equal(event.timestamp, start + 1000);
  assert.equal(event.finalizedAt, start + 3000);
  assert.equal(event.lesson.firstResponse.input, "immediate-gain");
  assert.equal(abandoned.attempt.lesson.firstResponse.input, "immediate-gain");
  assert.equal(abandoned.attempt.lesson.latestResponse.input, "immediate-gain");
  assert.equal(abandoned.attempt.lesson.phase, "interrupted");
  assert.equal(srsOf(abandoned.state, "assess-defended-new").attempts, 1);
  assert.equal(abandoned.state.learning.some((item) => item.id === "attempt:abandon-after-retry:abandoned"), false);
  assert.equal(act(abandoned.state, "abandon-after-retry", "abandon", start + 4000).state, abandoned.state);
  for (const type of ["complete", "reflect", "explain", "resume", "finalize"]) {
    expectCode("attempt-abandoned", () => act(abandoned.state, "abandon-after-retry", type, start + 5000));
  }
  expectCode("attempt-abandoned", () => resumeLesson(abandoned.state, "assess-defended-new", start + 5000));
  const next = present(abandoned.state, "assess-defended-new", "after-retry-abandonment", start + 6000);
  assert.equal(next.state.learning.find((item) => item.id === finalId("abandon-after-retry")).lesson.firstResponse.input, "immediate-gain");
  assert.equal(next.attempt.lesson.context.novelty, "exact");
});

test("independent response then abandon uses the normal final identity and schedule", () => {
  const shown = present(freshState(), "ad-apply", "answered-abandon");
  const response = targetResponse(shown.state, "ad-apply", "answered-abandon", start + 1200);
  const abandoned = act(response.state, "answered-abandon", "abandon", start + 9000);
  const event = abandoned.state.learning.find((item) => item.id === finalId("answered-abandon"));
  assert.equal(event.outcome, "independent");
  assert.equal(event.timestamp, start + 1200);
  assert.equal(event.responseTimeMs, 1200);
  assert.equal(event.finalizedAt, start + 9000);
  assert.equal(event.lesson.firstResponse.input, "Qxc4");
  assert.equal(abandoned.attempt.lesson.phase, "interrupted");
  assert.equal(srsOf(abandoned.state, "ad-apply").lastAttemptId, "answered-abandon");
  expectCode("attempt-abandoned", () => resumeLesson(abandoned.state, "ad-apply", start + 10000));
});

test("attempt identities are unique across active, historical, completed and scheduled records", () => {
  const shown = present(freshState(), "ad-apply", "global-attempt");
  expectCode("attempt-id-collision", () => present(shown.state, "assess-fork-new", "global-attempt", start + 1));
  const responded = targetResponse(shown.state, "ad-apply", "global-attempt", start + 2);
  const finalized = act(responded.state, "global-attempt", "finalize", start + 3);
  assert.equal(present(finalized.state, "ad-apply", "global-attempt", start + 4).state, finalized.state);
  expectCode("attempt-id-collision", () => present(finalized.state, "assess-fork-new", "global-attempt", start + 4));
  const completed = act(finalized.state, "global-attempt", "complete", start + 5);
  expectCode("attempt-id-collision", () => present(completed.state, "assess-fork-new", "global-attempt", start + 6));

  const markerOnly = structuredClone(shown.state);
  delete markerOnly.activeAttempts["lesson:ad-apply"];
  markerOnly.learning = [];
  markerOnly.srs["lesson:other"] = { attempts: 1, correctCount: 1, lapseCount: 0, intervalDays: 1, easeFactor: 2.5, nextDueTimestamp: start, masteryPercent: 20, lastAttemptId: "global-attempt" };
  expectCode("attempt-id-collision", () => present(markerOnly, "assess-fork-new", "global-attempt", start + 7));

  const replacement = present(responded.state, "ad-apply", "replacement-attempt", start + 8);
  assert.equal(replacement.state.learning.find((item) => item.id === finalId("global-attempt")).lesson.firstResponse.input, "Qxc4");
  expectCode("attempt-id-collision", () => present(replacement.state, "assess-fork-new", "global-attempt", start + 9));
});

test("open exploration records activity but no independent evidence or review advancement", () => {
  const shown = present(freshState(), "fork-demo", "open-explore", start, "open-exploration");
  const experimenting = act(shown.state, "open-explore", "experiment", start + 1);
  const response = act(experimenting.state, "open-explore", "move", start + 2, { move: "e5" });
  assert.equal(response.evaluation.taskSatisfied, true);
  assert.equal(response.evaluation.independentEligible, false);
  assert.equal(response.attempt.lesson.context.assessmentEligible, false);
  const finalized = act(response.state, "open-explore", "finalize", start + 3);
  const event = finalized.state.learning.find((item) => item.id === finalId("open-explore"));
  assert.equal(event.outcome, "unverified");
  assert.equal(event.transferType, "none");
  assert.equal(srsOf(finalized.state, "fork-demo"), undefined);
  assert.equal(buildLearningEvidence(finalized.state).recall.independent, 0);
  assert.ok(Object.keys(finalized.state.exposures).length > 0);
});

test("response time and frozen review context survive reload and next-day finalization", () => {
  const DAY = 86_400_000;
  const state = freshState();
  state.srs["lesson:ad-apply"] = {
    attempts: 1, correctCount: 1, lapseCount: 0, intervalDays: 3, easeFactor: 2.5,
    nextDueTimestamp: start + 5 * DAY, masteryPercent: 50, lastReviewedAt: start - 2 * 60 * 60 * 1000,
    lastReviewKind: "delayed", lastAttemptId: "earlier-attempt",
  };
  const shown = present(state, "ad-apply", "controlled-time", start);
  const responded = targetResponse(shown.state, "ad-apply", "controlled-time", start + 1500);
  assert.equal(responded.attempt.lesson.reviewContext.reviewKind, "reinforcement");
  const restored = validateSave(JSON.parse(JSON.stringify(responded.state)));
  // A later unrelated write cannot change the snapshot captured at response time.
  restored.srs["lesson:ad-apply"] = { attempts: 9, correctCount: 0, lapseCount: 4, intervalDays: 1, easeFactor: 1.3, nextDueTimestamp: 0, masteryPercent: 0 };
  const finalized = act(restored, "controlled-time", "finalize", start + DAY + 5000);
  const event = finalized.state.learning.find((item) => item.id === finalId("controlled-time"));
  assert.equal(event.timestamp, start + 1500);
  assert.equal(event.responseTimeMs, 1500);
  assert.equal(event.finalizedAt, start + DAY + 5000);
  assert.equal(event.reviewKind, "reinforcement");
  assert.equal(finalized.attempt.lesson.finalizedAt, start + DAY + 5000);
  assert.equal(srsOf(finalized.state, "ad-apply").lastReviewedAt, start + 1500);
  assert.equal(srsOf(finalized.state, "ad-apply").lastReviewKind, "reinforcement");
  assert.equal(srsOf(finalized.state, "ad-apply").intervalDays, 3);
  assert.equal(srsOf(finalized.state, "ad-apply").attempts, 2);
});

test("transfer metadata uses actual cue and family context, never novelty alone", () => {
  const neutralShown = present(freshState(), "assess-fork-new", "neutral-transfer");
  const neutralResponse = targetResponse(neutralShown.state, "assess-fork-new", "neutral-transfer", start + 1);
  const neutral = act(neutralResponse.state, "neutral-transfer", "finalize", start + 2);
  const neutralEvent = neutral.state.learning.find((item) => item.id === finalId("neutral-transfer"));
  assert.equal(neutralEvent.transferType, "uncued-transfer");
  assert.equal(neutralEvent.reviewKind, "acquisition");

  const familyOne = targetResponse(present(freshState(), "assess-loose-new", "family-context-one").state, "assess-loose-new", "family-context-one", start + 1);
  const familyOneFinal = act(familyOne.state, "family-context-one", "finalize", start + 2).state;
  const familyTwoShown = present(familyOneFinal, "assess-defended-new", "family-context-two", start + 3);
  assert.equal(familyTwoShown.attempt.lesson.context.familyNovelty, "familiar");
  const familyTwo = targetResponse(familyTwoShown.state, "assess-defended-new", "family-context-two", start + 4);
  const familyTwoFinal = act(familyTwo.state, "family-context-two", "finalize", start + 5);
  const familyEvent = familyTwoFinal.state.learning.find((item) => item.id === finalId("family-context-two"));
  assert.equal(familyEvent.transferType, "familiar-practice");
  assert.notEqual(familyEvent.transferType, "uncued-transfer");
  assert.notEqual(familyEvent.reviewKind, "transfer");

  const unknown = freshState();
  unknown.exposureTrackingStartedAt = null;
  const unknownShown = present(unknown, "assess-fork-new", "unknown-novelty");
  const unknownResponse = targetResponse(unknownShown.state, "assess-fork-new", "unknown-novelty", start + 1);
  const unknownFinal = act(unknownResponse.state, "unknown-novelty", "finalize", start + 2);
  assert.equal(unknownFinal.state.learning.find((item) => item.id === finalId("unknown-novelty")).transferType, "none");

  const cuedShown = present(freshState(), "ad-apply", "cued-not-uncued");
  const cuedResponse = targetResponse(cuedShown.state, "ad-apply", "cued-not-uncued", start + 1);
  const cuedFinal = act(cuedResponse.state, "cued-not-uncued", "finalize", start + 2);
  assert.equal(cuedFinal.state.learning.find((item) => item.id === finalId("cued-not-uncued")).transferType, "cued-transfer");
});

test("suspended display reconciles only pre-response context and requires explicit resume", () => {
  const shown = present(freshState(), "assess-fork-new", "context-reconcile");
  const suspended = act(shown.state, "context-reconcile", "suspend", start + 1);
  const displayed = presentLesson(suspended.state, {
    exerciseId: "assess-fork-new", attemptId: "context-reconcile", cueType: "contextually-cued", selection: { kind: "mixed" }, at: start + 2,
  });
  assert.equal(displayed.attempt.lesson.phase, "interrupted");
  assert.equal(displayed.attempt.lesson.context.cueType, "contextually-cued");
  assert.equal(displayed.attempt.lesson.context.novelty, "new");
  expectCode("invalid-transition", () => act(displayed.state, "context-reconcile", "finalize", start + 3));
  expectCode("invalid-transition", () => act(displayed.state, "context-reconcile", "retry", start + 3));
  const resumed = resumeLesson(displayed.state, "assess-fork-new", start + 4);
  const responded = targetResponse(resumed.state, "assess-fork-new", "context-reconcile", start + 5);
  const postResponse = presentLesson(responded.state, {
    exerciseId: "assess-fork-new", attemptId: "context-reconcile", cueType: "neutral-mixed", selection: { kind: "mixed" }, at: start + 6,
  });
  assert.equal(postResponse.state, responded.state);
  assert.equal(postResponse.attempt.lesson.context.cueType, "contextually-cued");
  const finalized = act(postResponse.state, "context-reconcile", "finalize", start + 7);
  assert.equal(finalized.state.learning.find((item) => item.id === finalId("context-reconcile")).transferType, "cued-transfer");
});

test("existing final evidence is authoritative over a stale active response projection", () => {
  const shown = present(freshState(), "ad-apply", "authoritative-final");
  const responded = targetResponse(shown.state, "ad-apply", "authoritative-final", start + 1000);
  const finalized = act(responded.state, "authoritative-final", "finalize", start + 2000);
  const recovering = structuredClone(responded.state);
  recovering.learning = structuredClone(finalized.state.learning);
  const active = activeOf(recovering, "ad-apply");
  active.lesson.context.cueType = "open-exploration";
  active.lesson.context.assessmentEligible = false;
  active.lesson.firstResponse = { ...active.lesson.firstResponse, input: "Qb3", taskSatisfied: false, objectiveCompleted: false };
  active.lesson.latestResponse = { ...active.lesson.latestResponse, input: "Qb3", taskSatisfied: false, objectiveCompleted: false };
  const recovered = act(recovering, "authoritative-final", "finalize", start + 3000);
  const event = recovered.state.learning.find((item) => item.id === finalId("authoritative-final"));
  assert.equal(recovered.state.learning.filter((item) => item.id === finalId("authoritative-final")).length, 1);
  assert.equal(event.outcome, "independent");
  assert.equal(event.lesson.response.input, "Qxc4");
  assert.equal(event.lesson.firstResponse.input, "Qxc4");
  assert.equal(recovered.attempt.lesson.latestResponse.input, "Qxc4");
  assert.equal(recovered.attempt.lesson.firstResponse.input, "Qxc4");
  assert.equal(recovered.attempt.lesson.context.cueType, "motif-cued");
  assert.equal(recovered.attempt.lesson.finalizedAt, start + 2000);
  assert.equal(srsOf(recovered.state, "ad-apply").attempts, 1);
});

test("capture choices credit safety discrimination without geometric move discovery", () => {
  const shown = present(freshState(), "assess-loose-new", "capture-metadata");
  const responded = targetResponse(shown.state, "assess-loose-new", "capture-metadata", start + 1);
  assert.equal(responded.evaluation.demonstratedPattern, undefined);
  assert.deepEqual(responded.evaluation.targetCompetencies, ["tactics.safety-counting"]);
  const finalized = act(responded.state, "capture-metadata", "finalize", start + 2);
  const event = finalized.state.learning.find((item) => item.id === finalId("capture-metadata"));
  assert.equal(event.demonstratedPattern, undefined);
  assert.deepEqual(event.lesson.response.targetCompetencies, ["tactics.safety-counting"]);
});

test("pre-response hint or reveal cues neutral assessment without rewriting prior independent evidence", () => {
  for (const type of ["hint", "reveal"]) {
    const shown = present(freshState(), "assess-fork-new", `pre-response-${type}`);
    const assisted = act(shown.state, `pre-response-${type}`, type, start + 1, type === "hint" ? { level: 1 } : {});
    assert.equal(assisted.attempt.lesson.context.cueType, "contextually-cued");
    const responded = targetResponse(assisted.state, "assess-fork-new", `pre-response-${type}`, start + 2);
    const finalized = act(responded.state, `pre-response-${type}`, "finalize", start + 3);
    const event = finalized.state.learning.find((item) => item.id === finalId(`pre-response-${type}`));
    assert.equal(event.outcome, "assisted");
    assert.equal(event.transferType, "cued-transfer");
  }

  const shown = present(freshState(), "assess-fork-new", "post-response-assistance");
  const responded = targetResponse(shown.state, "assess-fork-new", "post-response-assistance", start + 1);
  const laterHint = act(responded.state, "post-response-assistance", "hint", start + 2, { level: 1 });
  assert.equal(laterHint.attempt.lesson.context.cueType, "neutral-mixed");
  const finalized = act(laterHint.state, "post-response-assistance", "finalize", start + 3);
  const event = finalized.state.learning.find((item) => item.id === finalId("post-response-assistance"));
  assert.equal(event.outcome, "independent");
  assert.equal(event.transferType, "uncued-transfer");
});

test("backup merge preserves retry evidence, response snapshots and terminal abandonment", () => {
  const shown = present(freshState(), "assess-defended-new", "merge-retry-abandon");
  const wrong = act(shown.state, "merge-retry-abandon", "capture", start + 1, { choice: "immediate-gain" });
  const retry = act(wrong.state, "merge-retry-abandon", "retry", start + 2);
  const abandoned = act(retry.state, "merge-retry-abandon", "abandon", start + 3).state;
  const merged = mergeSaveStates(shown.state, abandoned);
  const active = activeOf(merged, "assess-defended-new");
  assert.equal(active.lesson.phase, "interrupted");
  assert.equal(active.lesson.firstResponse.input, "immediate-gain");
  assert.equal(active.lesson.latestResponse.input, "immediate-gain");
  assert.equal(active.lesson.reviewContext.reviewKind, "acquisition");
  assert.equal(active.lesson.finalOutcome, "unsuccessful");
  const raw = JSON.parse(JSON.stringify(merged));
  delete raw.activeAttempts["lesson:assess-defended-new"].lesson.context.assessmentEligible;
  const restored = validateSave(raw);
  assert.equal(activeOf(restored, "assess-defended-new").lesson.context.assessmentEligible, true);
});
