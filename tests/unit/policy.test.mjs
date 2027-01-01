import test from "node:test";
import assert from "node:assert/strict";
import {
  buildActivityCandidates,
  candidateByRef,
  composePracticeSession,
  personalLessonRef,
  rankActivityCandidates,
  recommendActivities,
} from "../../dist/assets/core/learning/policy.js";
import { presentLesson, transitionLesson } from "../../dist/assets/core/learning/lessons.js";
import { curriculumPositions } from "../../dist/assets/data/curriculum.js";
import { freshState, validateSave } from "../../dist/assets/core/storage/db.js";
import { DAY } from "../../dist/assets/core/srs/scheduler.js";

const BASE = Date.UTC(2026, 2, 1);
const content = (exerciseId) => {
  const item = curriculumPositions.find((position) => position.exerciseId === exerciseId);
  assert.ok(item, exerciseId);
  return item;
};

function show(state, exerciseId, attemptId, at, mode = "neutral") {
  const cueType = mode === "review" ? "familiar-mixed"
    : mode === "guided" ? "guided"
      : mode === "cued" ? "motif-cued" : "neutral-mixed";
  const selection = mode === "review" ? { kind: "lesson-review" }
    : mode === "guided" ? { kind: "guided-course" }
      : mode === "cued" ? { kind: "motif-practice" } : { kind: "mixed" };
  return presentLesson(state, { exerciseId, attemptId, cueType, selection, at });
}

function finish(state, exerciseId, attemptId, at, mode = "neutral", input, hint = false) {
  const item = content(exerciseId);
  let next = show(state, exerciseId, attemptId, at, mode).state;
  if (next.activeAttempts[`lesson:${exerciseId}`].lesson.phase === "observation") {
    next = transitionLesson(next, attemptId, { type: "explain", at }).state;
    next = transitionLesson(next, attemptId, { type: "apply", at }).state;
  }
  if (hint) next = transitionLesson(next, attemptId, { type: "hint", at: at + 1 }).state;
  const event = item.response.kind === "capture-choice"
    ? { type: "capture", choice: input || item.response.acceptedChoice, at: at + 1000 }
    : { type: "move", move: input || item.response.acceptedMoves[0], at: at + 1000 };
  next = transitionLesson(next, attemptId, event).state;
  next = transitionLesson(next, attemptId, { type: "finalize", at: at + 2000 }).state;
  next = transitionLesson(next, attemptId, { type: "complete", at: at + 3000 }).state;
  return next;
}

function personal(id, extra = {}) {
  return {
    id,
    fen: content("fork-royal-apply").fen,
    bad: "Ke8",
    best: content("fork-royal-apply").response.acceptedMoves[0],
    solved: 0,
    starter: false,
    title: `Personal ${id}`,
    timestamp: BASE - 10 * DAY,
    nextDueTimestamp: BASE + 10 * DAY,
    pattern: "fork",
    sourceGameId: `game-${id}`,
    occurrences: [{ timestamp: BASE - 10 * DAY, bad: "Ke8", gameId: `game-${id}`, ply: 12 }],
    evaluation: { depth: 4, alternativeDepth: 4, complete: true },
    ...extra,
  };
}

const refs = (state, options = {}) => recommendActivities(state, { now: BASE, ...options }).map((item) => item.ref);

test("the fixed 24-position envelope exposes all 13 held-out delivery paths without loose-material invention", () => {
  assert.equal(curriculumPositions.length, 24);
  const heldOut = curriculumPositions.filter((item) => item.pool === "held-out");
  assert.equal(heldOut.length, 13);
  const candidates = buildActivityCandidates(freshState(), { now: BASE, goal: "tactics" });
  for (const item of heldOut) {
    const candidate = candidateByRef(freshState(), `mixed:${item.exerciseId}`, { now: BASE, goal: "tactics" });
    assert.ok(candidate, item.exerciseId);
    assert.equal(candidate.destination, "course");
    assert.equal(candidate.available, true);
    assert.equal(candidate.prerequisites, "ready");
  }
  assert.equal(candidates.filter((item) => item.kind === "mixed-assessment").length, 13);
  assert.equal(candidates.some((item) => item.competencyId === "tactics.loose-material" && item.kind === "mixed-assessment"), false);
});

test("planning consumes no exposure, attempt, response, or schedule evidence", () => {
  const state = freshState();
  const before = structuredClone(state);
  const selected = composePracticeSession(state, { now: BASE, duration: 30, seed: "planning" });
  assert.ok(selected.length > 0);
  assert.deepEqual(state, before);
  assert.equal(Object.keys(state.exposures).length, 0);
  assert.equal(Object.keys(state.activeAttempts).length, 0);
  assert.equal(state.learning.length, 0);
});

test("exact and family exposure remove novelty; a suspended attempt retains its frozen resume ref", () => {
  let state = freshState();
  const first = show(state, "assess-loose-new", "frozen-policy", BASE);
  state = first.state;
  const resumed = candidateByRef(state, "mixed:assess-loose-new", { now: BASE, goal: "tactics" });
  assert.equal(resumed.reasonCode, "RESUME_ACTIVE");
  assert.equal(resumed.exposure.exact, "new");
  assert.equal(resumed.exposure.family, "new");
  assert.equal(resumed.resume, true);

  state = finish(state, "assess-loose-new", "frozen-policy", BASE);
  assert.equal(candidateByRef(state, "mixed:assess-loose-new", { now: BASE, goal: "tactics" }), undefined);
  assert.equal(candidateByRef(state, "familiar:assess-loose-new", { now: BASE, goal: "tactics" }).kind, "familiar-practice");
  assert.equal(candidateByRef(state, "mixed:assess-defended-new", { now: BASE, goal: "tactics" }), undefined);
});

test("a same-competency lead-in removes neutral status without fabricating new exposure", () => {
  let state = finish(freshState(), "fork-royal-apply", "lead-in", BASE, "cued");
  const candidate = candidateByRef(state, "mixed:assess-fork-new", { now: BASE + 10_000, goal: "tactics" });
  assert.equal(candidate.exposure.exact, "new");
  assert.equal(candidate.exposure.family, "new");
  assert.equal(candidate.exposure.neutral, false);
});

test("a due lesson routes to response-first lesson review with the same review identity", () => {
  let state = finish(freshState(), "ad-apply", "due-lesson", BASE, "cued");
  const now = BASE + 2 * DAY;
  const candidate = recommendActivities(state, { now, limit: 20 }).find((item) => item.ref === "review:ad-apply");
  assert.ok(candidate);
  assert.equal(candidate.kind, "lesson-review");
  assert.equal(candidate.destination, "course");
  assert.equal(candidate.objectiveId, content("ad-apply").objectiveId);
  assert.equal(candidate.reasonCode, "DUE_DELAYED");
  assert.equal(candidateByRef(state, "opening:ad-apply", { now }), undefined);
  const review = show(state, "ad-apply", "actual-review", now, "review");
  assert.equal(review.attempt.lesson.phase, "assessment");
  assert.equal(review.attempt.lesson.context.cueType, "familiar-mixed");
});

test("archived, deferred, unverified, provenance-free, and unclassified mistakes are not policy recommendations", () => {
  const state = freshState();
  state.blunders = [
    personal("archived", { archived: true }),
    personal("deferred", { deferredUntil: BASE + DAY }),
    personal("unverified", { evaluation: { depth: 2, alternativeDepth: 2, complete: false } }),
    personal("no-source", { sourceGameId: undefined, occurrences: [{ timestamp: BASE, bad: "Ke8" }] }),
    personal("unclassified", { pattern: undefined }),
    personal("starter", { starter: true }),
  ];
  const candidates = buildActivityCandidates(state, { now: BASE });
  assert.equal(candidates.some((item) => item.kind === "personal-repair"), false);
  assert.equal(personalLessonRef(state.blunders.find((item) => item.id === "unclassified")), null);
});

test("personal referral maps only verified classified motifs and preserves the source id", () => {
  const blunder = personal("source");
  assert.equal(personalLessonRef(blunder), "repair-lesson:source:fork-royal-apply");
  const shown = presentLesson(freshState(), {
    exerciseId: "fork-royal-apply", attemptId: "referral", at: BASE,
    cueType: "contextually-cued", selection: { kind: "personal-repair" }, sourceExerciseId: blunder.id,
  });
  assert.equal(shown.attempt.lesson.context.sourceExerciseId, "source");
  assert.equal(shown.attempt.lesson.context.cueType, "contextually-cued");
});

test("matched 100% histories produce different assistance interventions and ablation changes the choice", () => {
  let assisted = freshState();
  assisted = finish(assisted, "assess-fork-new", "assist-a", BASE, "neutral", undefined, true);
  assisted = finish(assisted, "assess-fork-new-2", "assist-b", BASE + 10_000, "neutral", undefined, true);
  let independent = freshState();
  independent = finish(independent, "assess-fork-new", "independent-a", BASE);
  independent = finish(independent, "assess-fork-new-2", "independent-b", BASE + 10_000);
  assert.equal(assisted.learning.filter((item) => item.id.endsWith(":final")).every((item) => item.correct), true);
  assert.equal(independent.learning.filter((item) => item.id.endsWith(":final")).every((item) => item.correct), true);
  assert.equal(refs(assisted, { now: BASE + 20_000 })[0], "lesson:fork-demo");
  assert.notEqual(refs(independent, { now: BASE + 20_000 })[0], "lesson:fork-demo");
  assert.notEqual(refs(assisted, { now: BASE + 20_000, signals: { assistance: false } })[0], "lesson:fork-demo");
});

test("recurrence uses distinct verified game sources and its ablation changes priority", () => {
  const state = freshState();
  state.blunders = [personal("one"), personal("two")];
  state.srs["lesson:ad-apply"] = {
    attempts: 1, correctCount: 1, lapseCount: 0, intervalDays: 1, easeFactor: 2.5,
    nextDueTimestamp: BASE - DAY, masteryPercent: 50, lastReviewedAt: BASE - 2 * DAY,
  };
  assert.equal(refs(state)[0], "repair:one");
  assert.equal(recommendActivities(state, { now: BASE })[0].reasonCode, "PERSONAL_RECURRENCE");
  const without = recommendActivities(state, { now: BASE, signals: { recurrence: false } });
  assert.equal(without[0].ref, "review:ad-apply");
  state.blunders[1].occurrences = [{ ...state.blunders[1].occurrences[0], gameId: "game-one" }];
  state.blunders[1].sourceGameId = "game-one";
  assert.equal(refs(state)[0], "review:ad-apply");
});

test("retention ablation changes which due review is selected, not merely its explanation", () => {
  let state = freshState();
  state = finish(state, "assess-defended-new", "retained-a", BASE);
  // This different-competency relearning item arose during acquisition, not delayed difficulty.
  state = finish(state, "assess-fork-new", "assisted-b", BASE + 10_000, "neutral", undefined, true);
  state = finish(state, "assess-defended-new", "retained-failure", BASE + 5 * DAY, "review", "immediate-gain");
  const now = BASE + 6 * DAY + 2000;
  const adaptive = recommendActivities(state, { now, limit: 10 });
  assert.equal(adaptive[0].ref, "review:assess-defended-new");
  assert.equal(adaptive[0].reasonCode, "WEAK_RETENTION");
  const ablated = recommendActivities(state, { now, limit: 10, signals: { retention: false } });
  assert.equal(ablated[0].ref, "review:assess-fork-new");
});

test("long sessions bound remedial runs while five-minute practice stays singular", () => {
  const state = freshState();
  for (const item of curriculumPositions.filter((position) => position.pool === "held-out").slice(0, 9)) {
    state.srs[`lesson:${item.exerciseId}`] = {
      attempts: 2, correctCount: 1, lapseCount: 1, intervalDays: 1, easeFactor: 2,
      nextDueTimestamp: BASE - DAY, masteryPercent: 30, lastReviewedAt: BASE - 2 * DAY,
    };
  }
  const long = composePracticeSession(state, { now: BASE, duration: 30, seed: "backlog" });
  assert.equal(long.length, 5);
  assert.ok(long[0].priorityBand <= 3 && long[1].priorityBand <= 3);
  assert.ok(long[2].priorityBand > 3);
  const short = composePracticeSession(state, { now: BASE, duration: 5, seed: "backlog" });
  assert.equal(short.length, 1);
  assert.ok(short[0].priorityBand <= 3);
});

test("recent skips demote rather than ban, and expire after 24 hours", () => {
  const state = freshState();
  const ref = "lesson:ad-demo";
  state.practiceSkips.push({ id: "recent", ref, at: BASE - 3_600_000 });
  let candidate = candidateByRef(state, ref, { now: BASE, goal: "tactics" });
  assert.equal(candidate.recentlySkipped, true);
  assert.ok(candidateByRef(state, ref, { now: BASE, goal: "tactics" }));
  assert.notEqual(rankActivityCandidates(buildActivityCandidates(state, { now: BASE, goal: "tactics" }))[0].ref, ref);
  state.practiceSkips[0].at = BASE - 25 * 3_600_000;
  candidate = candidateByRef(state, ref, { now: BASE, goal: "tactics" });
  assert.equal(candidate.recentlySkipped, false);
  assert.equal(rankActivityCandidates(buildActivityCandidates(state, { now: BASE, goal: "tactics" }))[0].ref, ref);
});

test("session composition honors a selected goal and estimated duration without forcing filler", () => {
  const state = freshState();
  for (const [goal, prefix] of [["openings", "opening:"], ["visualization", "visualization:"], ["calculation", "calculation:"], ["endgames", "endgame:"], ["study", "master:"], ["play", "play:"]]) {
    const selected = composePracticeSession(state, { now: BASE, goal, duration: 15 });
    assert.ok(selected.length > 0, goal);
    assert.ok(selected.every((item) => item.ref.startsWith(prefix) && item.goal === goal));
  }
  const roundTrip = validateSave(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(roundTrip.practiceSkips, []);
});

test("study rotates through master games without multiplying the balanced slot", () => {
  const state = freshState();
  const options = { now: BASE, goal: "study" };
  const pool = buildActivityCandidates(state, options);
  assert.equal(pool.length, 12);
  assert.equal(buildActivityCandidates(state).filter(a => a.kind === "master").length, 1);
  const [first, second] = composePracticeSession(state, { ...options, duration: 15 });
  assert.notEqual(first.ref, second.ref);
  state.learning.push({
    id: "a", area: "study", key: "carlsen-nakamura:22", timestamp: BASE - 100,
    correct: true, outcome: "independent", exerciseId: "master:carlsen-nakamura:22",
  });
  assert.deepEqual(candidateByRef(state, "master:carlsen-nakamura", options).evidenceRefs, ["a"]);
  assert.deepEqual(candidateByRef(state, "master:carlsen", options).evidenceRefs, []);
  assert.notEqual(recommendActivities(state, options)[0].ref, "master:carlsen-nakamura");
});
