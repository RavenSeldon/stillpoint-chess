import { mkdir, writeFile } from "node:fs/promises";
import {
  buildActivityCandidates,
  composePracticeSession,
  recommendActivities,
} from "../dist/assets/core/learning/policy.js";
import { presentLesson, transitionLesson } from "../dist/assets/core/learning/lessons.js";
import { curriculumPositions } from "../dist/assets/data/curriculum.js";
import { freshState } from "../dist/assets/core/storage/db.js";
import { DAY } from "../dist/assets/core/srs/scheduler.js";

const BASE = Date.UTC(2026, 2, 1);
const content = (id) => curriculumPositions.find((item) => item.exerciseId === id);
const finalRecords = (state) => state.learning.filter((item) => item.id.endsWith(":final"));
const accuracy = (state) => {
  const records = finalRecords(state);
  return records.length ? records.filter((item) => item.correct).length / records.length : null;
};

function finish(state, exerciseId, attemptId, at, mode = "neutral", input, hint = false) {
  const item = content(exerciseId);
  const cueType = mode === "review" ? "familiar-mixed" : mode === "guided" ? "guided" : mode === "cued" ? "motif-cued" : "neutral-mixed";
  const kind = mode === "review" ? "lesson-review" : mode === "guided" ? "guided-course" : mode === "cued" ? "motif-practice" : "mixed";
  let next = presentLesson(state, { exerciseId, attemptId, cueType, selection: { kind }, at }).state;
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
  return transitionLesson(next, attemptId, { type: "complete", at: at + 3000 }).state;
}

function personal(id, gameId = `game-${id}`) {
  return {
    id, fen: content("fork-royal-apply").fen, bad: "Ke8", best: "Nc7+", solved: 0,
    starter: false, title: `Personal ${id}`, timestamp: BASE - 10 * DAY,
    nextDueTimestamp: BASE + 10 * DAY, pattern: "fork", sourceGameId: gameId,
    occurrences: [{ timestamp: BASE - 10 * DAY, bad: "Ke8", gameId, ply: 12 }],
    evaluation: { depth: 4, alternativeDepth: 4, complete: true },
  };
}

function dueSchedule(nextDueTimestamp = BASE - DAY) {
  return { attempts: 1, correctCount: 1, lapseCount: 0, intervalDays: 1, easeFactor: 2.5, nextDueTimestamp, masteryPercent: 50, lastReviewedAt: nextDueTimestamp - DAY };
}

let assisted = freshState();
assisted = finish(assisted, "assess-fork-new", "assist-a", BASE, "neutral", undefined, true);
assisted = finish(assisted, "assess-fork-new-2", "assist-b", BASE + 10_000, "neutral", undefined, true);
let independent = freshState();
independent = finish(independent, "assess-fork-new", "independent-a", BASE);
independent = finish(independent, "assess-fork-new-2", "independent-b", BASE + 10_000);

const recurrent = freshState();
recurrent.blunders = [personal("one"), personal("two")];
recurrent.srs["lesson:ad-apply"] = dueSchedule();
const single = freshState();
single.blunders = [personal("one")];
single.srs["lesson:ad-apply"] = dueSchedule();

function retentionHistory(delayedFailure) {
  let state = freshState();
  state = finish(state, "assess-pin-new", "pin-a", BASE - 30_000);
  state = finish(state, "assess-pin-new-2", "pin-b", BASE - 20_000);
  state = finish(state, "assess-fork-new", "fork-assisted", BASE + 10_000, "neutral", undefined, true);
  if (delayedFailure) {
    state = finish(state, "assess-defended-new", "safety-acquisition", BASE);
    state = finish(state, "assess-defended-new", "safety-delayed-failure", BASE + 5 * DAY, "review", "immediate-gain");
  } else {
    state = finish(state, "assess-defended-new-2", "safety-independent", BASE);
    state = finish(state, "assess-defended-new", "safety-acquisition-failure", BASE + 20_000, "neutral", "immediate-gain");
  }
  return state;
}
const retention = retentionHistory(true);
const acquisitionFailure = retentionHistory(false);

const backlog = freshState();
for (const item of curriculumPositions.filter((position) => position.pool === "held-out").slice(0, 9)) {
  backlog.srs[`lesson:${item.exerciseId}`] = { ...dueSchedule(), lapseCount: 1, relearning: true };
}
const skipped = freshState();
skipped.practiceSkips.push({ id: "recent-skip", ref: "lesson:ad-demo", at: BASE - 3_600_000 });
const exhausted = freshState();
for (const item of curriculumPositions.filter((position) => position.pool === "held-out")) {
  exhausted.exposures[item.exactPositionIdentity] = {
    positionId: item.exactPositionIdentity, exerciseIds: [item.exerciseId], sources: ["game"],
    firstSeenAt: BASE - DAY, lastSeenAt: BASE - DAY,
  };
}

const scenarios = [
  { id: "assistance-dependence", state: assisted, now: BASE + 20_000, pair: "assistance", desired: "lesson:fork-demo", reason: "ASSISTANCE_DEPENDENCE" },
  // Any sparse-evidence lesson outside the already independent fork area is an
  // appropriate control; ad-demo and pin-demo are equivalent deterministic ties.
  { id: "independent-matched", state: independent, now: BASE + 20_000, pair: "assistance", desiredNot: "lesson:fork-demo", desiredKind: "lesson", reason: "SPARSE_EVIDENCE" },
  { id: "personal-recurrence", state: recurrent, now: BASE, pair: "recurrence", desired: "repair:one", reason: "PERSONAL_RECURRENCE" },
  { id: "single-mistake-matched", state: single, now: BASE, pair: "recurrence", desired: "review:ad-apply", reason: "DUE_DELAYED" },
  { id: "delayed-difficulty", state: retention, now: BASE + 6 * DAY + 2000, pair: "retention", desired: "review:assess-defended-new", reason: "WEAK_RETENTION" },
  { id: "acquisition-failure-matched", state: acquisitionFailure, now: BASE + 6 * DAY + 2000, pair: "retention", desired: "review:assess-fork-new", reason: "DUE_RELEARNING" },
  { id: "recent-skip", state: skipped, now: BASE, desiredNot: "lesson:ad-demo" },
];

function hash(value) {
  let result = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
}

function competencyAccuracy(state, competencyId) {
  const records = finalRecords(state).filter((attempt) => attempt.lesson?.response.targetCompetencies.includes(competencyId)
    || attempt.lesson?.response.alternativeCompetencies.includes(competencyId));
  if (!records.length) return 0;
  return records.filter((item) => item.correct).length / records.length;
}

const fixedRefs = [
  "lesson:ad-demo", "lesson:ad-defended-contrast", "lesson:ad-apply",
  "lesson:fork-demo", "lesson:fork-royal-contrast", "lesson:fork-royal-apply",
  "lesson:pin-demo", "lesson:pin-relative-contrast", "lesson:pin-apply",
  ...curriculumPositions.filter((item) => item.pool === "held-out").map((item) => `mixed:${item.exerciseId}`),
];

function ranked(policy, state, now, seed = "evaluation") {
  const candidates = buildActivityCandidates(state, { now, goal: "tactics", seed });
  if (policy === "adaptive") return recommendActivities(state, { now, goal: "tactics", seed, limit: candidates.length });
  return [...candidates].sort((a, b) => {
    if (policy === "suitable-random") return hash(`${seed}:${a.ref}`) - hash(`${seed}:${b.ref}`) || a.ref.localeCompare(b.ref);
    if (policy === "lowest-accuracy") return competencyAccuracy(state, a.competencyId) - competencyAccuracy(state, b.competencyId) || a.ref.localeCompare(b.ref);
    if (policy === "due-first") return (a.dueAt ?? Number.MAX_SAFE_INTEGER) - (b.dueAt ?? Number.MAX_SAFE_INTEGER) || a.ref.localeCompare(b.ref);
    const ai = fixedRefs.indexOf(a.ref), bi = fixedRefs.indexOf(b.ref);
    return (ai < 0 ? 1000 : ai) - (bi < 0 ? 1000 : bi) || a.ref.localeCompare(b.ref);
  });
}

const policies = ["adaptive", "suitable-random", "lowest-accuracy", "due-first", "fixed-order"];
const rows = [];
for (const scenario of scenarios) {
  for (const policy of policies) {
    const candidate = ranked(policy, scenario.state, scenario.now)[0];
    const appropriate = candidate && (scenario.desired
      ? candidate.ref === scenario.desired
      : candidate.ref !== scenario.desiredNot && (!scenario.desiredKind || candidate.kind === scenario.desiredKind));
    rows.push({
      scenario: scenario.id, pair: scenario.pair || null, policy,
      selected: candidate?.ref || null, reason: candidate?.reasonCode || null,
      appropriate: Boolean(appropriate),
      reasonFidelity: scenario.reason ? candidate?.reasonCode === scenario.reason : null,
      invalid: !candidate || !candidate.available || candidate.prerequisites !== "ready",
      accuracy: accuracy(scenario.state),
    });
  }
}

const backlogRow = (policy) => {
  const activities = policy === "adaptive"
    ? composePracticeSession(backlog, { now: BASE, duration: 30, goal: "tactics", seed: "backlog" })
    : ranked(policy, backlog, BASE, "backlog").slice(0, 5);
  return {
    policy, refs: activities.map((item) => item.ref),
    nonRemedialAfterTwo: activities[2]?.priorityBand > 3 || false,
    plannedExposureWrites: 0,
    neutralCueViolations: activities.filter((item) => item.exposure.neutral && !item.exposure.assessmentEligible).length,
  };
};
const backlogRows = policies.map(backlogRow);

const skipRows = [];
for (const policy of policies) {
  const state = freshState();
  let previous = null;
  let repeats = 0;
  const selected = [];
  for (let index = 0; index < 3; index += 1) {
    const now = BASE + index * 3_600_000;
    const candidate = ranked(policy, state, now, `skip-${index}`)[0];
    if (!candidate) break;
    if (candidate.ref === previous) repeats += 1;
    selected.push(candidate.ref);
    state.practiceSkips.unshift({ id: `skip-${index}`, ref: candidate.ref, at: now });
    previous = candidate.ref;
  }
  skipRows.push({ policy, selected, repeatedSkippedRecommendations: repeats });
}

const exhaustedRows = policies.map((policy) => {
  const selected = ranked(policy, exhausted, BASE).slice(0, 10);
  return {
    policy,
    impossibleMixedRecommendations: selected.filter((item) => item.kind === "mixed-assessment").length,
    familiarAlternatives: selected.filter((item) => item.kind === "familiar-practice").length,
  };
});

const ablations = {
  assistance: {
    full: ranked("adaptive", assisted, BASE + 20_000)[0].ref,
    ablated: recommendActivities(assisted, { now: BASE + 20_000, goal: "tactics", signals: { assistance: false }, limit: 1 })[0].ref,
  },
  recurrence: {
    full: ranked("adaptive", recurrent, BASE)[0].ref,
    ablated: recommendActivities(recurrent, { now: BASE, goal: "tactics", signals: { recurrence: false }, limit: 1 })[0].ref,
  },
  retention: {
    full: ranked("adaptive", retention, BASE + 6 * DAY + 2000)[0].ref,
    ablated: recommendActivities(retention, { now: BASE + 6 * DAY + 2000, goal: "tactics", signals: { retention: false }, limit: 1 })[0].ref,
  },
};
for (const value of Object.values(ablations)) value.changedDestination = value.full !== value.ablated;

const summary = Object.fromEntries(policies.map((policy) => {
  const selected = rows.filter((row) => row.policy === policy);
  const pairs = [...new Set(selected.map((row) => row.pair).filter(Boolean))];
  const differentiatedPairs = pairs.filter((pair) => new Set(selected.filter((row) => row.pair === pair).map((row) => row.selected)).size > 1).length;
  const reasonRows = selected.filter((row) => row.reasonFidelity !== null);
  return [policy, {
    appropriate: `${selected.filter((row) => row.appropriate).length}/${selected.length}`,
    differentiatedPairs: `${differentiatedPairs}/${pairs.length}`,
    invalidRate: selected.filter((row) => row.invalid).length / selected.length,
    reasonFidelity: `${reasonRows.filter((row) => row.reasonFidelity).length}/${reasonRows.length}`,
    repeatedSkippedRecommendations: skipRows.find((row) => row.policy === policy).repeatedSkippedRecommendations,
    nonRemedialAfterTwo: backlogRows.find((row) => row.policy === policy).nonRemedialAfterTwo,
    impossibleMixedRecommendations: exhaustedRows.find((row) => row.policy === policy).impossibleMixedRecommendations,
  }];
}));

const report = {
  scope: "Behavior against declared scenario rules only; no claim of improved human learning outcomes.",
  matchedAccuracy: Object.fromEntries(scenarios.filter((scenario) => scenario.pair).map((scenario) => [scenario.id, accuracy(scenario.state)])),
  summary, scenarioRows: rows, backlogRows, skipRows, exhaustedRows, ablations,
};
await mkdir("artifacts", { recursive: true });
await writeFile("artifacts/policy-evaluation.json", JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify({ matchedAccuracy: report.matchedAccuracy, summary, ablations }, null, 2));
