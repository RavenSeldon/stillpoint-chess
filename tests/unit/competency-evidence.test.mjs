import test from "node:test";
import assert from "node:assert/strict";
import {
  assessmentAvailability,
  buildCompetencyProfile,
  competencyIdsForAttempt,
} from "../../dist/assets/core/learning/competencies.js";
import { buildLearningEvidence, buildLearningProfile } from "../../dist/assets/core/learning/engine.js";
import { freshSrs } from "../../dist/assets/core/srs/scheduler.js";
import { curriculumPositions } from "../../dist/assets/data/curriculum.js";
import { freshState } from "../../dist/assets/core/storage/db.js";

const DAY = 86_400_000;
const BASE = Date.UTC(2026, 0, 1);
const content = (exerciseId) => {
  const item = curriculumPositions.find((position) => position.exerciseId === exerciseId);
  assert.ok(item, `known curriculum position: ${exerciseId}`);
  return item;
};
const competency = (state, id, now = BASE + 40 * DAY) => {
  const item = buildCompetencyProfile(state, now).find((progress) => progress.definition.id === id);
  assert.ok(item, `known competency: ${id}`);
  return item;
};

function lessonAttempt(exerciseId, options = {}) {
  const item = content(exerciseId);
  const contract = item.response;
  const resolution = options.resolution || "target";
  const taskSatisfied = options.taskSatisfied ?? true;
  const timestamp = options.timestamp ?? BASE;
  const response = {
    kind: contract.kind,
    input: options.input || (contract.kind === "move" ? contract.acceptedMoves[0] : contract.acceptedChoice),
    timestamp,
    taskSatisfied,
    objectiveCompleted: options.objectiveCompleted ?? resolution === "target",
    resolution,
    ...(options.demonstratedPattern || contract.targetPattern ? { demonstratedPattern: options.demonstratedPattern || contract.targetPattern } : {}),
    targetCompetencies: options.targetCompetencies || (resolution === "target" && taskSatisfied
      ? contract.kind === "capture-choice" ? ["tactics.safety-counting"] : contract.targetPattern ? [...item.competencies] : []
      : []),
    alternativeCompetencies: options.alternativeCompetencies || [],
    independentEligible: options.independentEligible ?? true,
    answerRevealedBefore: options.answerRevealedBefore ?? false,
  };
  const cueType = options.cueType || (item.pool === "teaching" ? "guided" : item.pool === "held-out" ? "neutral-mixed" : "motif-cued");
  const context = {
    contentVersion: item.contentVersion,
    objectiveId: item.objectiveId,
    pool: item.pool,
    cueType,
    assessmentEligible: options.assessmentEligible ?? !["guided", "open-exploration"].includes(cueType),
    positionFamilyId: item.positionFamilyId,
    novelty: options.novelty || (cueType === "neutral-mixed" ? "new" : "familiar"),
    familyNovelty: options.familyNovelty || (cueType === "neutral-mixed" ? "new" : "familiar"),
  };
  const outcome = options.outcome || "independent";
  return {
    id: options.id || crypto.randomUUID(),
    area: "tactics",
    correct: taskSatisfied,
    timestamp,
    ...(options.finalizedAt !== undefined ? { finalizedAt: options.finalizedAt } : {}),
    key: `lesson:${item.reviewItemId}`,
    outcome,
    sessionId: options.sessionId || crypto.randomUUID(),
    exerciseId,
    positionId: item.exactPositionIdentity,
    startedAt: timestamp - 1000,
    hintLevel: 0,
    answerRevealed: false,
    incorrectAttempts: taskSatisfied ? 0 : 1,
    invalidAttempts: 0,
    engineVerification: "rules",
    reviewKind: options.reviewKind || (cueType === "neutral-mixed" ? "transfer" : "acquisition"),
    reviewDueTimestamp: options.reviewDueTimestamp,
    previousReviewedAt: options.previousReviewedAt,
    novelty: context.novelty,
    transferType: cueType === "neutral-mixed" && context.familyNovelty === "new" ? "uncued-transfer" : "none",
    lesson: {
      context,
      response,
      firstResponse: options.firstResponse || response,
    },
    ...(options.mergeConflictOf ? { mergeConflictOf: options.mergeConflictOf } : {}),
  };
}

function alternativePinAttempt(options = {}) {
  return lessonAttempt("assess-pin-new", {
    input: "Bxb7",
    resolution: "alternative",
    objectiveCompleted: false,
    demonstratedPattern: "hanging-piece",
    targetCompetencies: [],
    alternativeCompetencies: ["tactics.loose-material"],
    ...options,
  });
}

test("1. a capture judgment establishes safety discrimination, not loose-material move generation", () => {
  const state = freshState();
  state.learning = [lessonAttempt("assess-loose-new")];
  assert.deepEqual(competencyIdsForAttempt(state.learning[0], state), ["tactics.safety-counting"]);
  assert.equal(competency(state, "tactics.safety-counting").independent, 1);
  assert.equal(competency(state, "tactics.loose-material").independent, 0);
  assert.equal(competency(state, "tactics.loose-material").evidence, 0);
});

test("2. genuine fork geometry does not claim sound tactical judgment or another motif", () => {
  const state = freshState();
  state.learning = [lessonAttempt("fork-unsound", { cueType: "motif-cued" })];
  const fork = competency(state, "tactics.fork");
  assert.equal(fork.independent, 1);
  assert.match(fork.definition.description, /without inferring tactical soundness/);
  assert.equal(content("fork-unsound").verification.soundness, "rules-refuted");
  assert.equal(competency(state, "tactics.pin").evidence, 0);
  assert.equal(competency(state, "tactics.loose-material").evidence, 0);
});

test("3. Bxb7 receives only narrow loose-material alternative evidence", () => {
  const state = freshState();
  state.learning = [alternativePinAttempt()];
  const pin = competency(state, "tactics.pin");
  const loose = competency(state, "tactics.loose-material");
  assert.equal(pin.evidence, 0);
  assert.equal(pin.independent, 0);
  assert.equal(loose.independent, 1);
  assert.equal(loose.transferred, 0);
  assert.equal(loose.state, "Recognized");
});

test("4. one correct response cannot satisfy the two-position independence threshold", () => {
  const state = freshState();
  state.learning = [lessonAttempt("ad-apply")];
  const loose = competency(state, "tactics.loose-material");
  assert.equal(loose.independent, 1);
  assert.equal(loose.state, "Recognized");
  assert.equal(loose.signals.sparseEvidence, true);
  state.learning.push(lessonAttempt("fork-royal-apply"));
  assert.equal(competency(state, "tactics.fork").state, "Recognized");
});

test("5. repeated success on one position cannot inflate distinct-position or review-item counts", () => {
  const state = freshState();
  state.learning = [
    lessonAttempt("assess-fork-new", { reviewKind: "delayed", timestamp: BASE + DAY }),
    lessonAttempt("assess-fork-new", { reviewKind: "delayed", timestamp: BASE + 2 * DAY }),
  ];
  const fork = competency(state, "tactics.fork");
  assert.equal(fork.independent, 1);
  assert.equal(fork.retained, 1);
  assert.equal(fork.currentRetained, 1);
  assert.equal(fork.transferred, 1);
  assert.equal(fork.state, "Recognized");
});

test("6. two siblings satisfy positions but not different-family transfer", () => {
  const state = freshState();
  state.learning = [lessonAttempt("assess-loose-new"), lessonAttempt("assess-defended-new")];
  const safety = competency(state, "tactics.safety-counting");
  assert.equal(safety.independent, 2);
  assert.equal(safety.transferred, 1);
  assert.equal(safety.state, "Independent");
  assert.equal(safety.signals.limitedObservedTransfer, true);
});

test("7. neutral family-familiar novelty stays distinct from different-family and motif-cued evidence", () => {
  const familiar = freshState();
  familiar.learning = [lessonAttempt("assess-fork-new", { novelty: "new", familyNovelty: "familiar" })];
  assert.equal(competency(familiar, "tactics.fork").independent, 1);
  assert.equal(competency(familiar, "tactics.fork").transferred, 0);
  assert.equal(familiar.learning[0].lesson.context.cueType, "neutral-mixed");

  const cued = freshState();
  cued.learning = [lessonAttempt("assess-fork-new", { cueType: "motif-cued", novelty: "new", familyNovelty: "new" })];
  assert.equal(competency(cued, "tactics.fork").independent, 1);
  assert.equal(competency(cued, "tactics.fork").transferred, 0);
});

test("8. guided and exploratory records cannot establish independence even with conflicting labels", () => {
  const state = freshState();
  state.learning = [
    lessonAttempt("ad-demo", { cueType: "guided", assessmentEligible: true }),
    lessonAttempt("ad-demo", { cueType: "open-exploration", assessmentEligible: true }),
  ];
  const loose = competency(state, "tactics.loose-material");
  assert.equal(loose.independent, 0);
  assert.equal(loose.state, "Recognized");
  assert.equal(loose.signals.establishedIndependent, false);
});

test("9. assisted correction preserves the original response and does not create independent evidence", () => {
  const original = lessonAttempt("assess-fork-new", {
    input: "Kg2", outcome: "unsuccessful", taskSatisfied: false,
    resolution: "narrow-miss", objectiveCompleted: false, targetCompetencies: [],
    demonstratedPattern: null, timestamp: BASE,
  });
  const corrected = lessonAttempt("assess-fork-new", {
    outcome: "corrected", timestamp: BASE + 1000,
    firstResponse: original.lesson.response,
  });
  const state = freshState();
  state.learning = [original, corrected];
  const fork = competency(state, "tactics.fork");
  assert.equal(fork.unsuccessful, 1);
  assert.equal(fork.corrected, 1);
  assert.equal(fork.independent, 0);
  assert.equal(corrected.lesson.firstResponse.input, "Kg2");
  assert.equal(corrected.lesson.response.input, "Nf5");
});

test("10. administrative finalization after a delay does not make an immediate response retained", () => {
  const state = freshState();
  state.learning = [lessonAttempt("ad-apply", {
    timestamp: BASE, finalizedAt: BASE + 30 * DAY, reviewKind: "acquisition",
  })];
  const loose = competency(state, "tactics.loose-material");
  assert.equal(loose.independent, 1);
  assert.equal(loose.delayed, 0);
  assert.equal(loose.retained, 0);
  assert.equal(loose.currentRetained, 0);
});

test("11. transfer can be established before delayed retention", () => {
  const state = freshState();
  state.learning = [
    lessonAttempt("assess-fork-new", { timestamp: BASE }),
    lessonAttempt("assess-fork-new-2", { timestamp: BASE + 1000 }),
  ];
  const fork = competency(state, "tactics.fork");
  assert.equal(fork.independent, 2);
  assert.equal(fork.transferred, 2);
  assert.equal(fork.retained, 0);
  assert.equal(fork.delayed, 0);
  assert.equal(fork.state, "Transferred");
  assert.equal(fork.nextPractice, "delayed-review");
});

test("12. contradictory delayed records preserve transfer, but only genuinely delayed relearning restores retention", () => {
  // Deliberately contradictory synthetic raw history: motif-cued teaching-pool
  // review and separate correction records are not claimed as reachable core
  // presentations. Reachable histories are covered in evidence-contracts.test.
  const state = freshState();
  state.learning = [
    lessonAttempt("assess-fork-new", { timestamp: BASE }),
    lessonAttempt("assess-fork-new-2", { timestamp: BASE + 1000 }),
    lessonAttempt("fork-demo", { cueType: "motif-cued", reviewKind: "delayed", timestamp: BASE + 3 * DAY }),
    lessonAttempt("fork-royal-contrast", { cueType: "motif-cued", reviewKind: "delayed", timestamp: BASE + 4 * DAY }),
  ];
  let fork = competency(state, "tactics.fork");
  assert.equal(fork.retained, 2);
  assert.equal(fork.currentRetained, 2);
  assert.equal(fork.transferred, 2);

  state.learning.push(lessonAttempt("fork-demo", {
    cueType: "motif-cued", reviewKind: "delayed", timestamp: BASE + 5 * DAY,
    input: "Ke2", outcome: "unsuccessful", taskSatisfied: false,
    resolution: "narrow-miss", objectiveCompleted: false, targetCompetencies: [], demonstratedPattern: null,
  }));
  fork = competency(state, "tactics.fork");
  assert.equal(fork.retained, 2);
  assert.equal(fork.currentRetained, 1);
  assert.equal(fork.regressed, true);
  assert.equal(fork.signals.weakDelayedRetention, true);
  assert.equal(fork.transferred, 2);
  assert.equal(fork.independent, 4);
  assert.equal(fork.state, "Transferred");

  state.learning.push(lessonAttempt("fork-demo", {
    cueType: "motif-cued", reviewKind: "relearning", timestamp: BASE + 5 * DAY + 1000,
  }));
  fork = competency(state, "tactics.fork");
  assert.equal(fork.currentRetained, 1);
  assert.equal(fork.regressed, true);

  state.learning.push(lessonAttempt("fork-demo", {
    cueType: "motif-cued", reviewKind: "relearning", timestamp: BASE + 6 * DAY,
    reviewDueTimestamp: BASE + 6 * DAY, previousReviewedAt: BASE + 5 * DAY,
  }));
  fork = competency(state, "tactics.fork");
  assert.equal(fork.currentRetained, 2);
  assert.equal(fork.regressed, false);
  assert.equal(fork.transferred, 2);
});

test("13. exhausted assessment supply is neither demonstrated weakness nor lack of exposure", () => {
  const state = freshState();
  for (const item of curriculumPositions) state.exposures[item.exactPositionIdentity] = {
    firstSeenAt: BASE, lastSeenAt: BASE, exerciseIds: [item.exerciseId], sources: ["lesson"],
  };
  const safety = competency(state, "tactics.safety-counting");
  assert.equal(safety.assessment.status, "exhausted");
  assert.equal(safety.assessment.eligiblePositions, 0);
  assert.equal(safety.assessment.deliverablePositions, 0);
  assert.equal(safety.signals.assessmentContentUnavailable, true);
  assert.equal(safety.signals.weakDelayedRetention, false);
  assert.equal(safety.unsuccessful, 0);
  assert.equal(safety.exposed, true);
  assert.equal(safety.state, "Introduced");

  const partial = freshState();
  const used = content("assess-fork-new");
  partial.exposures[used.exactPositionIdentity] = state.exposures[used.exactPositionIdentity];
  const supply = assessmentAvailability(partial, "tactics.fork");
  assert.equal(supply.authoredPositions, 3);
  assert.equal(supply.eligiblePositions, 2);
  assert.equal(supply.deliverablePositions, 2);
  assert.equal(supply.qualifyingTransferPositions, 2);
  assert.equal(supply.status, "available");
});

test("14. explicit v1 independent evidence keeps its historical meaning without satisfying v2", () => {
  const state = freshState();
  state.blunders = [{
    id: "old-pin", fen: content("pin-demo").fen, bad: "Kg2", best: "Bb5", solved: 1,
    starter: false, title: "Old pin", pattern: "pin", timestamp: BASE - 10 * DAY,
  }];
  state.learning = [{
    id: "old-independent", area: "tactics", correct: true, key: "old-pin", outcome: "independent",
    timestamp: BASE, reviewKind: "delayed",
  }];
  const pin = competency(state, "tactics.pin");
  assert.equal(pin.independent, 0);
  assert.equal(pin.state, "Recognized");
  assert.equal(pin.peakState, "Retained");
  assert.equal(pin.peakInterpretationVersion, 1);
});

test("15. merge-conflict secondary records inflate neither competency nor aggregate counts", () => {
  const state = freshState();
  const primary = lessonAttempt("assess-fork-new", { id: "primary" });
  const secondary = lessonAttempt("assess-fork-new-2", { id: "secondary", mergeConflictOf: "primary" });
  const opening = { id: "opening-primary", area: "openings", correct: true, key: "italian", outcome: "independent", timestamp: BASE };
  const openingConflict = { ...opening, id: "opening-secondary", outcome: "unsuccessful", correct: false, mergeConflictOf: "opening-primary" };
  state.learning = [primary, secondary, opening, openingConflict];
  assert.equal(competency(state, "tactics.fork").evidence, 1);
  assert.equal(competency(state, "tactics.fork").independent, 1);
  assert.equal(buildLearningEvidence(state).recall.independent, 1);
  assert.equal(buildLearningEvidence(state).recall.unsuccessful, 0);
  assert.equal(buildLearningProfile(state, BASE + DAY).skills.find((skill) => skill.id === "openings").evidence, 1);
  assert.equal(buildLearningProfile(state, BASE + DAY).recordedAttempts, 4);
});

test("16. one lesson event enters competency evidence once and never the legacy measures", () => {
  const state = freshState();
  state.learning = [lessonAttempt("assess-fork-new")];
  const fork = competency(state, "tactics.fork");
  assert.equal(fork.evidence, 1);
  assert.equal(fork.independent, 1);
  assert.deepEqual(buildLearningEvidence(state), {
    recall: { independent: 0, corrected: 0, assisted: 0, unsuccessful: 0, revealed: 0 },
    retention: { retained: 0, delayed: 0 },
    transfer: { transferred: 0, attempts: 0, unestablished: 0 },
  });
  assert.equal(buildLearningProfile(state, BASE + DAY).skills.find((skill) => skill.id === "tactics").evidence, 0);
  assert.equal(buildLearningProfile(state, BASE + DAY).recordedAttempts, 1);
});

test("17. lesson SRS records remain isolated from opening evidence and scheduling", () => {
  const state = freshState();
  state.learning = [lessonAttempt("assess-fork-new")];
  state.srs["lesson:assess-fork-new"] = { ...freshSrs(), attempts: 1, nextDueTimestamp: BASE - 1 };
  state.srs.italian = { ...freshSrs(), attempts: 2, correctCount: 2, nextDueTimestamp: BASE + 100 * DAY };
  assert.equal(competency(state, "opening.repertoire").due, false);
  assert.equal(competency(state, "tactics.fork").due, true);
  assert.equal(buildLearningEvidence(state).recall.independent, 0);
  assert.equal(buildLearningProfile(state, BASE).skills.find((skill) => skill.id === "openings").evidence, 1);
});
