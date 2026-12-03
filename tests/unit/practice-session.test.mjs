import test from "node:test";
import assert from "node:assert/strict";
import {
  activatePracticeActivity,
  changePracticeGoal,
  completePracticeActivity,
  createPracticeSession,
  currentPracticeActivity,
  endPracticeSession,
  recoverPracticeSession,
  revalidatePracticeSession,
  skipPracticeActivity,
} from "../../dist/assets/core/learning/session.js";
import { presentLesson, transitionLesson } from "../../dist/assets/core/learning/lessons.js";
import { candidateByRef } from "../../dist/assets/core/learning/policy.js";
import { addExposure } from "../../dist/assets/core/learning/exposure.js";
import { curriculumPositions } from "../../dist/assets/data/curriculum.js";
import { openings } from "../../dist/assets/data/content.js";
import { freshState, mergeSaveStates, validateSave } from "../../dist/assets/core/storage/db.js";

const BASE = Date.UTC(2026, 3, 1);
const content = (exerciseId) => curriculumPositions.find((item) => item.exerciseId === exerciseId);

function session(state = freshState(), duration = 15, goal = "tactics") {
  return createPracticeSession(state, { id: "practice:test", seed: "fixed-seed", goal, duration, now: BASE });
}

function presentCurrent(state, exerciseId = "ad-demo", attemptId = "lesson-attempt") {
  const item = content(exerciseId);
  const cueType = item.pool === "teaching" ? "guided" : item.pool === "cued" ? "motif-cued" : "neutral-mixed";
  const kind = item.pool === "teaching" ? "guided-course" : item.pool === "cued" ? "motif-practice" : "mixed";
  const presented = presentLesson(state, { exerciseId, attemptId, cueType, selection: { kind }, at: BASE + 1000 });
  return activatePracticeActivity(presented.state, `lesson:${exerciseId}`, attemptId, BASE + 1000);
}

function answer(state, exerciseId = "ad-demo", attemptId = "lesson-attempt", at = BASE + 2000) {
  const item = content(exerciseId);
  let next = state;
  if (next.activeAttempts[`lesson:${exerciseId}`].lesson.phase === "observation") {
    next = transitionLesson(next, attemptId, { type: "explain", at }).state;
    next = transitionLesson(next, attemptId, { type: "apply", at }).state;
  }
  const event = item.response.kind === "capture-choice"
    ? { type: "capture", choice: item.response.acceptedChoice, at }
    : { type: "move", move: item.response.acceptedMoves[0], at };
  return transitionLesson(next, attemptId, event).state;
}

test("planning stores only stable refs and defers exposure until actual presentation", () => {
  const initial = freshState();
  const state = session(initial);
  assert.equal(state.practiceSession.activities.length, 2);
  assert.ok(state.practiceSession.activities.reduce((minutes, item) => minutes + 6, 0) <= 15);
  assert.equal(currentPracticeActivity(state).status, "planned");
  assert.deepEqual(state.exposures, {});
  assert.deepEqual(state.activeAttempts, {});
  assert.equal(state.practiceSession.learning, undefined);
  assert.equal(Object.keys(initial.exposures).length, 0);

  const presented = presentCurrent(state);
  assert.equal(currentPracticeActivity(presented).status, "active");
  assert.equal(currentPracticeActivity(presented).attemptId, "lesson-attempt");
  assert.ok(Object.keys(presented.exposures).length > 0);
});

test("recovery preserves active, answered, and finalized-but-unreflected activity boundaries", () => {
  let state = presentCurrent(session());
  assert.equal(recoverPracticeSession(state, BASE + 3000), state);

  state = answer(state);
  assert.ok(state.activeAttempts["lesson:ad-demo"].lesson.latestResponse);
  assert.equal(state.activeAttempts["lesson:ad-demo"].lesson.finalizedAt, undefined);
  assert.equal(recoverPracticeSession(state, BASE + 3000), state);
  assert.equal(currentPracticeActivity(state).ref, "lesson:ad-demo");

  state = transitionLesson(state, "lesson-attempt", { type: "finalize", at: BASE + 4000 }).state;
  assert.equal(state.activeAttempts["lesson:ad-demo"].lesson.phase, "reflection");
  assert.equal(recoverPracticeSession(state, BASE + 5000), state);
  assert.equal(currentPracticeActivity(state).ref, "lesson:ad-demo");
});

test("completion journal recovers advancement once and replay cannot advance twice", () => {
  let state = presentCurrent(session(freshState(), 5));
  state = answer(state);
  state = transitionLesson(state, "lesson-attempt", { type: "finalize", at: BASE + 3000 }).state;
  state = transitionLesson(state, "lesson-attempt", { type: "complete", at: BASE + 4000 }).state;
  assert.ok(state.lessonCompletions["completion:lesson-attempt"]);
  assert.equal(state.practiceSession.currentIndex, 0);

  const recovered = recoverPracticeSession(state, BASE + 5000);
  assert.equal(recovered.practiceSession.status, "completed");
  assert.equal(recovered.practiceSession.currentIndex, 1);
  assert.equal(recovered.practiceSession.activities[0].status, "completed");
  const replayed = completePracticeActivity(recovered, "lesson:ad-demo", BASE + 6000, "lesson-attempt");
  assert.equal(replayed, recovered);
  assert.equal(recoverPracticeSession(replayed, BASE + 7000), recovered);
});

test("ordinary completion and skip are terminal, idempotent, and keep distinct skip identities", () => {
  let state = session(freshState(), 30);
  const first = currentPracticeActivity(state).ref;
  state = completePracticeActivity(state, first, BASE + 1000);
  assert.equal(state.practiceSession.currentIndex, 1);
  const second = currentPracticeActivity(state).ref;
  state = skipPracticeActivity(state, second, BASE + 2000);
  assert.equal(state.practiceSession.currentIndex, 2);
  assert.equal(state.practiceSkips.length, 1);
  assert.equal(skipPracticeActivity(state, second, BASE + 3000), state);
  assert.equal(state.practiceSkips.length, 1);
  let completedAt = BASE + 4000;
  while (currentPracticeActivity(state)) {
    state = completePracticeActivity(state, currentPracticeActivity(state).ref, completedAt);
    completedAt += 1000;
  }
  assert.equal(state.practiceSession.status, "completed");
  assert.equal(endPracticeSession(state, completedAt), state);
});

test("answered abandonment records final evidence but skips rather than completes instruction", () => {
  let state = presentCurrent(session(freshState(), 5));
  state = answer(state);
  state = transitionLesson(state, "lesson-attempt", { type: "abandon", at: BASE + 3000 }).state;
  assert.ok(state.learning.some((item) => item.id === "attempt:lesson-attempt:final"));
  assert.equal(state.lessonCompletions["completion:lesson-attempt"], undefined);
  state = skipPracticeActivity(state, "lesson:ad-demo", BASE + 3000);
  assert.equal(state.practiceSession.activities[0].status, "skipped");
  assert.equal(state.practiceSession.status, "completed");
  assert.equal(recoverPracticeSession(state, BASE + 4000), state);
});

test("revalidation substitutes a newly exposed planned mixed position without touching history", () => {
  let state = session(freshState(), 5);
  state.practiceSession.activities = [{ ref: "mixed:assess-fork-new", status: "planned" }];
  const item = content("assess-fork-new");
  addExposure(state.exposures, item.fen, "free-game", "game", BASE + 500);
  const next = revalidatePracticeSession(state, BASE + 1000);
  assert.notEqual(currentPracticeActivity(next).ref, "mixed:assess-fork-new");
  assert.equal(currentPracticeActivity(next).status, "planned");
  assert.equal(next.practiceSession.status, "active");
  assert.equal(next.exposures, state.exposures);
  assert.doesNotThrow(() => validateSave(next));
});

test("an active activity is never dynamically replaced even if its ref becomes invalid", () => {
  const state = session(freshState(), 5, "calculation");
  state.practiceSession.activities = [{ ref: "calculation:no-longer-authored", status: "active" }];
  assert.equal(revalidatePracticeSession(state, BASE + 1000), state);
});

test("an invalid planned activity with no unused replacement ends honestly", () => {
  const state = session(freshState(), 15, "calculation");
  state.practiceSession.activities = [
    { ref: "calculation:calc1", status: "completed", completedAt: BASE },
    { ref: "calculation:no-longer-authored", status: "planned" },
  ];
  state.practiceSession.currentIndex = 1;
  const next = revalidatePracticeSession(state, BASE + 1000);
  assert.equal(next.practiceSession.status, "completed");
  assert.equal(next.practiceSession.endingReason, "no-eligible-activity");
  assert.equal(next.practiceSession.currentIndex, 1);
});

test("goal changes preserve any active destination and exclude completed refs from future activities", () => {
  let state = presentCurrent(session());
  state = changePracticeGoal(state, "openings", BASE + 2000);
  assert.equal(currentPracticeActivity(state).ref, "lesson:ad-demo");
  assert.equal(currentPracticeActivity(state).status, "active");
  assert.equal(candidateByRef(state, currentPracticeActivity(state).ref, { goal: "openings", now: BASE + 2000 })?.ref, "lesson:ad-demo");
  assert.ok(state.practiceSession.activities.slice(1).every((item) => item.ref.startsWith("opening:")));
  assert.doesNotThrow(() => validateSave(state));

  const activeOpening = session(freshState(), 15, "openings");
  activeOpening.practiceSession.activities = [{ ref: `opening:${openings[0].id}`, status: "active" }];
  const changedOpening = changePracticeGoal(activeOpening, "tactics", BASE + 2000);
  assert.equal(candidateByRef(changedOpening, `opening:${openings[0].id}`, { goal: "tactics", now: BASE + 2000 })?.destination, "openings");

  const reopened = session(freshState(), 15, "openings");
  reopened.practiceSession.activities = [
    { ref: `opening:${openings[0].id}`, status: "completed", completedAt: BASE },
    { ref: `opening:${openings[1].id}`, status: "planned" },
  ];
  reopened.practiceSession.currentIndex = 1;
  const changed = changePracticeGoal(reopened, "openings", BASE + 2000);
  const refs = changed.practiceSession.activities.map((item) => item.ref);
  assert.equal(new Set(refs).size, refs.length);
  assert.equal(refs.includes(`opening:${openings[0].id}`), true);
  assert.equal(refs.slice(1).includes(`opening:${openings[0].id}`), false);
  assert.doesNotThrow(() => validateSave(changed));
});

test("legacy absent sessions round-trip; merge selects newest session without replacing learning or settings", () => {
  const legacy = freshState();
  delete legacy.practiceSession;
  const restored = validateSave(JSON.parse(JSON.stringify(legacy)));
  assert.equal(Object.hasOwn(restored, "practiceSession"), false);
  assert.deepEqual(restored.practiceSkips, []);

  const current = session();
  current.settings.language = "zh";
  current.learning.push({ id: "newer-learning", area: "tactics", correct: true, key: "current", timestamp: BASE + 9000, outcome: "independent" });
  current.practiceSession.updatedAt = BASE + 9000;
  current.practiceSkips.push({ id: "shared-skip", ref: "lesson:ad-demo", at: BASE + 1000 });
  const imported = session();
  imported.practiceSession.id = "practice:older";
  imported.practiceSession.updatedAt = BASE + 1000;
  imported.practiceSkips.push({ id: "shared-skip", ref: "lesson:ad-demo", at: BASE + 1000 });
  const merged = mergeSaveStates(current, imported);
  assert.equal(merged.practiceSession.id, "practice:test");
  assert.equal(merged.settings.language, "zh");
  assert.ok(merged.learning.some((item) => item.id === "newer-learning"));
  assert.equal(merged.practiceSkips.filter((item) => item.id === "shared-skip").length, 1);
  assert.doesNotThrow(() => validateSave(merged));
});

test("strict session validation rejects duplicate refs and malformed advancement", () => {
  const state = session();
  state.practiceSession.activities[1].ref = state.practiceSession.activities[0].ref;
  assert.throws(() => validateSave(state), /Invalid practice session activity/);
  const malformed = session();
  malformed.practiceSession.currentIndex = 99;
  assert.throws(() => validateSave(malformed), /Invalid practice session/);
});
