import test from "node:test";
import assert from "node:assert/strict";
import {
  isLessonSrsKey,
  isOpeningSrsKey,
  isValidSrsKey,
  lessonSrsKey,
  openingSrsEntries,
} from "../../dist/assets/core/srs/keys.js";
import { freshSrs } from "../../dist/assets/core/srs/scheduler.js";
import { freshState, mergeSaveStates, validateSave } from "../../dist/assets/core/storage/db.js";
import { buildLearningProfile } from "../../dist/assets/core/learning/engine.js";
import { buildCompetencyProfile } from "../../dist/assets/core/learning/competencies.js";

const now = Date.UTC(2026, 10, 3, 12);
const dueRecord = (attempts = 1) => ({
  ...freshSrs(),
  attempts,
  correctCount: attempts,
  masteryPercent: 60,
  nextDueTimestamp: now - 1,
  lastReviewedAt: now - 86_400_000,
});

test("legacy opening keys and strict lesson keys coexist", () => {
  assert.equal(isOpeningSrsKey("italian"), true);
  assert.equal(isOpeningSrsKey("lesson:ad-demo"), false);
  assert.equal(isLessonSrsKey("lesson:ad-demo"), true);
  assert.equal(isValidSrsKey("lesson:assess-pin-new-2"), true);
  assert.equal(lessonSrsKey("ad-demo"), "lesson:ad-demo");
  for (const invalid of ["lesson:", "lesson:UPPER", "lesson:has_underline", "other:ad-demo", "ITALIAN"]) {
    assert.equal(isValidSrsKey(invalid), false, invalid);
  }
  assert.throws(() => lessonSrsKey("bad_id"));
  assert.deepEqual(openingSrsEntries({ italian: 1, "lesson:ad-demo": 2 }), [["italian", 1]]);
});

test("old and new backup fixtures validate and merge without rewriting keys", () => {
  const legacy = freshState();
  legacy.srs.italian = dueRecord(2);
  const current = freshState();
  current.srs["lesson:ad-demo"] = dueRecord(3);
  const imported = validateSave({ ...legacy, srs: { ...legacy.srs, "lesson:pin-demo": dueRecord(4) } });
  const merged = mergeSaveStates(validateSave(current), imported);
  assert.equal(merged.srs.italian.attempts, 2);
  assert.equal(merged.srs["lesson:ad-demo"].attempts, 3);
  assert.equal(merged.srs["lesson:pin-demo"].attempts, 4);
  assert.equal(isLessonSrsKey("lesson:ad-demo"), true);
  assert.throws(() => validateSave({ ...freshState(), srs: { "lesson:bad_id": dueRecord() } }), /Invalid SRS record/);
});

test("a due tactical lesson never becomes a due opening recommendation", () => {
  const state = freshState();
  state.srs["lesson:ad-demo"] = dueRecord(5);
  const profile = buildLearningProfile(state, now);
  const opening = profile.recommendations.find((item) => item.area === "openings");
  assert.ok(opening);
  assert.equal(opening.key, undefined);
  assert.doesNotMatch(opening.reason, /Due now/);
  assert.ok(profile.recommendations.every((item) => item.key !== "lesson:ad-demo"));
});

test("lesson counters cannot inflate opening readiness", () => {
  const empty = freshState();
  const lessons = freshState();
  lessons.srs["lesson:ad-demo"] = dueRecord(8);
  lessons.srs["lesson:pin-demo"] = dueRecord(7);
  const baseline = buildLearningProfile(empty, now).skills.find((item) => item.id === "openings");
  const withLessons = buildLearningProfile(lessons, now).skills.find((item) => item.id === "openings");
  assert.equal(withLessons.score, baseline.score);
  assert.equal(withLessons.evidence, baseline.evidence);
  assert.equal(withLessons.confidence, baseline.confidence);
});

test("opening competency due state ignores lessons but retains legacy openings", () => {
  const state = freshState();
  state.srs["lesson:ad-demo"] = dueRecord();
  const openingDue = () => buildCompetencyProfile(state, now).find((item) => item.definition.id === "opening.repertoire").due;
  assert.equal(openingDue(), false);
  state.srs.italian = dueRecord();
  assert.equal(openingDue(), true);
});
