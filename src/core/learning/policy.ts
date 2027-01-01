import { assessedResponseCompetencies, curriculumPositions, type CurriculumCompetency, type CurriculumPosition } from "../../data/curriculum.js";
import { calculations, endgames, masters, openings } from "../../data/content.js";
import type { Blunder, LearningArea, SaveState } from "../storage/db.js";
import { due } from "../srs/scheduler.js";
import { openingSrsEntries } from "../srs/keys.js";
import { outcomeOf, understandingEvidence } from "./attempts.js";
import { buildCompetencyProfile, type CompetencyProgress } from "./competencies.js";

export const practiceGoals = ["adaptive", "tactics", "openings", "visualization", "calculation", "endgames", "study", "play"] as const;
export type PracticeGoal = typeof practiceGoals[number];
export type PracticeDuration = 5 | 15 | 30 | "open";
export type ActivityDestination = "course" | "blunders" | "openings" | "visualize" | "endgames" | "masters" | "play";
export type ActivityKind = "lesson" | "lesson-review" | "mixed-assessment" | "familiar-practice" | "personal-repair" | "opening" | "visualization" | "calculation" | "endgame" | "master" | "free-play";
export type ReasonCode =
  | "RESUME_ACTIVE" | "DUE_RELEARNING" | "DUE_DELAYED" | "WEAK_RETENTION"
  | "PERSONAL_RECURRENCE" | "PERSONAL_REPAIR" | "PREREQUISITE_REPAIR"
  | "CONTINUE_UNIT" | "ASSISTANCE_DEPENDENCE" | "WEAK_TRANSFER"
  | "SPARSE_EVIDENCE" | "GOAL_PRACTICE" | "FAMILIAR_PRACTICE"
  | "ASSESSMENT_UNAVAILABLE" | "BALANCED_PRACTICE";

/** A delivery-ready activity. No candidate is a prediction of learning benefit. */
export type ActivityCandidate = {
  ref: string;
  kind: ActivityKind;
  destination: ActivityDestination;
  competencyId?: string;
  objectiveId?: string;
  available: true;
  prerequisites: "ready";
  dueAt?: number;
  relearning: boolean;
  estimatedMinutes: number;
  reasonCode: ReasonCode;
  evidenceRefs: string[];
  exposure: {
    exact: "new" | "exact" | "familiar" | "unestablished" | "not-applicable";
    family: "new" | "familiar" | "unestablished" | "not-applicable";
    assessmentEligible: boolean;
    neutral: boolean;
  };
  goal: Exclude<PracticeGoal, "adaptive">;
  priorityBand: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  lastPracticedAt: number;
  recentlySkipped: boolean;
  resume: boolean;
};

export type PolicySignals = { assistance: boolean; recurrence: boolean; retention: boolean };
export type PolicyOptions = {
  now?: number;
  goal?: PracticeGoal;
  seed?: string;
  excludeRefs?: readonly string[];
  signals?: Partial<PolicySignals>;
};

export const guidedCourseUnits = {
  safety: ["ad-demo", "ad-defended-contrast", "ad-apply"],
  fork: ["fork-demo", "fork-royal-contrast", "fork-royal-apply"],
  pin: ["pin-demo", "pin-relative-contrast", "pin-apply"],
} as const;
export type GuidedUnit = keyof typeof guidedCourseUnits;

const DAY = 86_400_000;
const noExposure = { exact: "not-applicable", family: "not-applicable", assessmentEligible: false, neutral: false } as const;
const contentByExercise = (exerciseId: string) => curriculumPositions.find((item) => item.exerciseId === exerciseId);
const competencyForBlunder = (blunder: Blunder) => ({
  "hanging-piece": "tactics.loose-material",
  fork: "tactics.fork",
  pin: "tactics.pin",
  "mate-one": "tactics.mate-one",
} as const)[blunder.pattern || "mate-one"];

function latestPractice(state: SaveState, predicate: (exerciseId: string | undefined, key: string) => boolean) {
  return state.learning.filter((attempt) => !attempt.mergeConflictOf && predicate(attempt.exerciseId, attempt.key))
    .reduce((latest, attempt) => Math.max(latest, attempt.timestamp), 0);
}

function latestSkip(state: SaveState, ref: string) {
  return state.practiceSkips.filter((item) => item.ref === ref).reduce((latest, item) => Math.max(latest, item.at), 0);
}

function stableHash(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function unitFor(content: CurriculumPosition): GuidedUnit {
  if (content.competencies.includes("tactics.fork")) return "fork";
  if (content.competencies.includes("tactics.pin")) return "pin";
  return "safety";
}

function familyExposed(state: SaveState, content: CurriculumPosition) {
  return curriculumPositions.some((item) => item.positionFamilyId === content.positionFamilyId && state.exposures[item.exactPositionIdentity]);
}

function activeRef(state: SaveState, exerciseId: string) {
  const session = state.practiceSession;
  if (session?.status === "active") {
    const current = session.activities[session.currentIndex];
    const active = state.activeAttempts[`lesson:${exerciseId}`];
    if (current?.ref.endsWith(`:${exerciseId}`) && current.attemptId === active?.id) return current.ref;
  }
  const attempt = state.activeAttempts[`lesson:${exerciseId}`];
  const cue = attempt?.lesson?.context.cueType;
  if (cue === "neutral-mixed") return `mixed:${exerciseId}`;
  if (cue === "familiar-mixed" && (state.srs[`lesson:${exerciseId}`]?.attempts || 0) > 0) return `review:${exerciseId}`;
  if (attempt?.lesson?.context.sourceExerciseId) return `repair-lesson:${attempt.lesson.context.sourceExerciseId}:${exerciseId}`;
  return `lesson:${exerciseId}`;
}

function baseCandidate(state: SaveState, now: number, input: Pick<ActivityCandidate, "ref" | "kind" | "destination" | "estimatedMinutes" | "goal"> & Partial<ActivityCandidate>): ActivityCandidate {
  const nowSkipped = latestSkip(state, input.ref);
  return {
    available: true,
    prerequisites: "ready",
    relearning: false,
    reasonCode: "BALANCED_PRACTICE",
    evidenceRefs: [],
    exposure: { ...noExposure },
    priorityBand: 8,
    lastPracticedAt: 0,
    resume: false,
    ...input,
    recentlySkipped: nowSkipped > now - DAY && nowSkipped <= now,
  } as ActivityCandidate;
}

function latestLesson(state: SaveState) {
  return [...state.learning].filter((attempt) => attempt.lesson && !attempt.mergeConflictOf)
    .sort((a, b) => b.timestamp - a.timestamp)[0];
}

function neutralContext(state: SaveState, content: CurriculumPosition) {
  if (state.exposureTrackingStartedAt === null || state.exposures[content.exactPositionIdentity] || familyExposed(state, content)) return false;
  const previous = latestLesson(state);
  if (!previous?.exerciseId) return true;
  const previousContent = contentByExercise(previous.exerciseId);
  if (!previousContent) return true;
  const target = assessedResponseCompetencies(content) as readonly string[];
  return !previousContent.competencies.some((id) => target.includes(id));
}

function makeLessonCandidates(state: SaveState, progress: CompetencyProgress[], options: Required<PolicySignals>, now: number) {
  const result: ActivityCandidate[] = [];
  const excluded = new Set<string>();

  // A suspended presentation remains deliverable even though its own exposure
  // record now exists. Its frozen context, not a fresh eligibility guess, wins.
  for (const attempt of Object.values(state.activeAttempts)) {
    if (!attempt.lesson || (attempt.status === "completed" && ["interrupted", "completed"].includes(attempt.lesson.phase))) continue;
    const content = contentByExercise(attempt.exerciseId);
    if (!content || attempt.lesson.context.contentVersion !== content.contentVersion) continue;
    const ref = activeRef(state, content.exerciseId);
    excluded.add(content.exerciseId);
    result.push(baseCandidate(state, now, {
      ref, kind: attempt.lesson.context.cueType === "neutral-mixed" ? "mixed-assessment" : attempt.lesson.context.cueType === "familiar-mixed" ? "lesson-review" : "lesson",
      destination: "course", competencyId: content.competencies[0], objectiveId: content.objectiveId,
      estimatedMinutes: 3, reasonCode: "RESUME_ACTIVE", evidenceRefs: [attempt.id],
      exposure: { exact: attempt.lesson.context.novelty, family: attempt.lesson.context.familyNovelty, assessmentEligible: attempt.lesson.context.assessmentEligible, neutral: attempt.lesson.context.cueType === "neutral-mixed" },
      goal: "tactics", priorityBand: 1, resume: true, lastPracticedAt: attempt.startedAt,
    }));
  }

  for (const [key, schedule] of Object.entries(state.srs)) {
    if (!key.startsWith("lesson:") || !due(schedule, now)) continue;
    const exerciseId = key.slice("lesson:".length);
    if (excluded.has(exerciseId)) continue;
    const content = contentByExercise(exerciseId);
    if (!content) continue;
    const related = progress.filter((item) => (content.competencies as readonly string[]).includes(item.definition.id));
    const weak = options.retention && related.some((item) => item.signals.weakDelayedRetention);
    result.push(baseCandidate(state, now, {
      ref: `review:${exerciseId}`, kind: "lesson-review", destination: "course",
      competencyId: content.competencies[0], objectiveId: content.objectiveId,
      dueAt: schedule.nextDueTimestamp, relearning: schedule.relearning === true,
      estimatedMinutes: 3, reasonCode: weak ? "WEAK_RETENTION" : schedule.relearning ? "DUE_RELEARNING" : "DUE_DELAYED",
      evidenceRefs: [key, ...(schedule.lastAttemptId ? [schedule.lastAttemptId] : [])],
      exposure: { exact: "exact", family: "familiar", assessmentEligible: true, neutral: false },
      goal: "tactics", priorityBand: schedule.relearning ? 2 : 3,
      lastPracticedAt: schedule.lastReviewedAt || 0,
    }));
    excluded.add(exerciseId);
  }

  for (const [unit, exerciseIds] of Object.entries(guidedCourseUnits) as [GuidedUnit, readonly string[]][]) {
    const completed = new Set(Object.values(state.lessonCompletions).map((item) => item.exerciseId));
    const next = exerciseIds.find((id) => !completed.has(id)) || exerciseIds[0];
    if (excluded.has(next)) continue;
    const content = contentByExercise(next)!;
    const related = progress.filter((item) => (content.competencies as readonly string[]).includes(item.definition.id));
    const assisted = options.assistance && related.some((item) => item.signals.highAssistanceDependence);
    const started = exerciseIds.some((id) => completed.has(id));
    const sparse = related.some((item) => item.signals.sparseEvidence);
    result.push(baseCandidate(state, now, {
      ref: `lesson:${next}`, kind: "lesson", destination: "course",
      competencyId: content.competencies[0], objectiveId: content.objectiveId,
      estimatedMinutes: 6, reasonCode: assisted ? "ASSISTANCE_DEPENDENCE" : started ? "CONTINUE_UNIT" : sparse ? "SPARSE_EVIDENCE" : "BALANCED_PRACTICE",
      evidenceRefs: related.flatMap((item) => [item.definition.id]),
      goal: "tactics", priorityBand: assisted ? 4 : started ? 5 : 7,
      lastPracticedAt: latestPractice(state, (exerciseId) => !!exerciseId && exerciseIds.includes(exerciseId)),
    }));
  }
  return result;
}

function hasProvenance(blunder: Blunder) {
  return !!blunder.sourceGameId || !!blunder.occurrences?.some((item) => item.gameId);
}

function makePersonalCandidates(state: SaveState, progress: CompetencyProgress[], options: Required<PolicySignals>, now: number) {
  return state.blunders.filter((blunder) => !blunder.starter && !blunder.archived && blunder.evaluation?.complete
    && !!blunder.pattern && hasProvenance(blunder)
    && (blunder.deferredUntil === undefined || blunder.deferredUntil <= now)).map((blunder) => {
    const competencyId = competencyForBlunder(blunder);
    const related = progress.find((item) => item.definition.id === competencyId);
    const isDue = blunder.nextDueTimestamp !== undefined && blunder.nextDueTimestamp <= now;
    const recurrence = options.recurrence && related?.signals.recurringRelevantMistakes === true;
    return baseCandidate(state, now, {
      ref: `repair:${blunder.id}`, kind: "personal-repair", destination: "blunders",
      competencyId, dueAt: blunder.nextDueTimestamp, relearning: blunder.relearning === true,
      estimatedMinutes: 5, reasonCode: recurrence ? "PERSONAL_RECURRENCE" : isDue ? "DUE_DELAYED" : "PERSONAL_REPAIR",
      evidenceRefs: [blunder.id, ...(blunder.sourceGameId ? [blunder.sourceGameId] : [])],
      goal: "tactics", priorityBand: isDue || recurrence ? 2 : 5,
      lastPracticedAt: blunder.lastReviewedAt || blunder.timestamp || 0,
    });
  });
}

function makeMixedCandidates(state: SaveState, progress: CompetencyProgress[], now: number) {
  const result: ActivityCandidate[] = [];
  for (const content of curriculumPositions.filter((item) => item.pool === "held-out")) {
    const attempt = state.activeAttempts[`lesson:${content.exerciseId}`];
    if (attempt?.lesson && !(attempt.status === "completed" && ["interrupted", "completed"].includes(attempt.lesson.phase))) continue;
    const assessed = assessedResponseCompetencies(content);
    if (!assessed.length) continue;
    const exactExposure = state.exposures[content.exactPositionIdentity];
    const exposedFamily = familyExposed(state, content);
    const neutral = neutralContext(state, content);
    const eligibleNew = !exactExposure && !exposedFamily && state.exposureTrackingStartedAt !== null;
    const related = progress.filter((item) => (assessed as readonly string[]).includes(item.definition.id));
    const transferNeed = related.find((item) => item.signals.establishedIndependent && item.signals.limitedObservedTransfer);
    const unsuccessful = related.some((item) => item.transferUnsuccessful > 0);
    const unavailable = related.length > 0 && related.every((item) => item.assessment.eligiblePositions === 0);
    if (eligibleNew) {
      result.push(baseCandidate(state, now, {
        ref: `mixed:${content.exerciseId}`, kind: "mixed-assessment", destination: "course",
        competencyId: assessed[0], objectiveId: content.objectiveId, estimatedMinutes: 4,
        reasonCode: transferNeed ? unsuccessful ? "WEAK_TRANSFER" : "SPARSE_EVIDENCE" : "BALANCED_PRACTICE",
        evidenceRefs: related.map((item) => item.definition.id),
        exposure: { exact: "new", family: "new", assessmentEligible: true, neutral },
        goal: "tactics", priorityBand: transferNeed && neutral ? 6 : 8,
        lastPracticedAt: latestPractice(state, (exerciseId) => exerciseId === content.exerciseId),
      }));
    } else if (exactExposure) {
      // Repeating an exposed position remains useful, but it is never sold as
      // renewed novelty or neutral different-family transfer.
      result.push(baseCandidate(state, now, {
        ref: `familiar:${content.exerciseId}`, kind: "familiar-practice", destination: "course",
        competencyId: assessed[0], objectiveId: content.objectiveId, estimatedMinutes: 3,
        reasonCode: unavailable ? "ASSESSMENT_UNAVAILABLE" : "FAMILIAR_PRACTICE",
        evidenceRefs: [exactExposure.positionId],
        exposure: { exact: "exact", family: exposedFamily ? "familiar" : state.exposureTrackingStartedAt === null ? "unestablished" : "new", assessmentEligible: true, neutral: false },
        goal: "tactics", priorityBand: 8,
        lastPracticedAt: latestPractice(state, (exerciseId) => exerciseId === content.exerciseId),
      }));
    }
  }
  return result;
}

function domainEvidence(state: SaveState, area: LearningArea) {
  return state.learning.filter((attempt) => !attempt.lesson && !attempt.mergeConflictOf && attempt.area === area && understandingEvidence(attempt));
}

function makeDomainCandidates(state: SaveState, now: number, goal: PracticeGoal) {
  const result: ActivityCandidate[] = [];
  if (goal === "adaptive" || goal === "openings") {
    const scheduled = new Map(openingSrsEntries(state.srs));
    for (const opening of openings) {
      const schedule = scheduled.get(opening.id);
      const isDue = !!schedule && due(schedule, now);
      const evidence = domainEvidence(state, "openings").filter((attempt) => attempt.key === opening.id);
      result.push(baseCandidate(state, now, {
        ref: `opening:${opening.id}`, kind: "opening", destination: "openings", competencyId: "opening.repertoire",
        dueAt: schedule?.nextDueTimestamp, relearning: schedule?.relearning === true, estimatedMinutes: 6,
        reasonCode: isDue ? schedule?.relearning ? "DUE_RELEARNING" : "DUE_DELAYED" : evidence.length < 2 ? "SPARSE_EVIDENCE" : goal === "openings" ? "GOAL_PRACTICE" : "BALANCED_PRACTICE",
        evidenceRefs: evidence.map((attempt) => attempt.id), goal: "openings", priorityBand: isDue ? schedule?.relearning ? 2 : 3 : 7,
        lastPracticedAt: evidence.reduce((latest, item) => Math.max(latest, item.timestamp), 0),
      }));
    }
  }
  const addSimple = (ref: string, kind: ActivityKind, destination: ActivityDestination, selectedGoal: Exclude<PracticeGoal, "adaptive">, area: LearningArea, competencyId: string, minutes: number) => {
    if (goal !== "adaptive" && goal !== selectedGoal) return;
    const evidence = domainEvidence(state, area).filter(item =>
      kind !== "master" || item.key.startsWith(ref.slice("master:".length) + ":"));
    result.push(baseCandidate(state, now, {
      ref, kind, destination, competencyId, estimatedMinutes: minutes,
      reasonCode: evidence.length < 2 ? "SPARSE_EVIDENCE" : goal === selectedGoal ? "GOAL_PRACTICE" : "BALANCED_PRACTICE",
      evidenceRefs: evidence.slice(0, 4).map((attempt) => attempt.id), goal: selectedGoal, priorityBand: evidence.length < 2 ? 7 : 8,
      lastPracticedAt: evidence.reduce((latest, item) => Math.max(latest, item.timestamp), 0),
    }));
  };
  addSimple("visualization:coordinates", "visualization", "visualize", "visualization", "visualization", "board.coordinates", 3);
  addSimple(`calculation:${calculations[0].id}`, "calculation", "visualize", "calculation", "calculation", "calculation.sequence", 6);
  addSimple(`endgame:${endgames[0].id}`, "endgame", "endgames", "endgames", "endgames", "endgame.objectives", 12);
  // Keep a single master slot in a balanced plan. Dedicated study sessions
  // can rotate through the library and retain an active game on goal changes.
  if (goal === "study" || goal === "adaptive") {
    const current = state.practiceSession;
    const active = current?.status === "active" ? current.activities[current.currentIndex] : undefined;
    const retained = active?.status === "active" && masters.find(game => active.ref === `master:${game.id}`);
    const library = goal === "study" ? masters : [retained || masters[0]];
    for (const game of library)
      addSimple(`master:${game.id}`, "master", "masters", "study", "study", "study.master-decisions", 7);
  }
  if (goal === "adaptive" || goal === "play") result.push(baseCandidate(state, now, {
    ref: "play:free", kind: "free-play", destination: "play", estimatedMinutes: 15,
    reasonCode: goal === "play" ? "GOAL_PRACTICE" : "BALANCED_PRACTICE", goal: "play", priorityBand: 8,
    lastPracticedAt: state.games.reduce((latest, game) => Math.max(latest, game.date), 0),
  }));
  return result;
}

export function buildActivityCandidates(state: SaveState, options: PolicyOptions = {}): ActivityCandidate[] {
  const now = options.now ?? Date.now();
  const goal = options.goal ?? "adaptive";
  const signals: Required<PolicySignals> = { assistance: options.signals?.assistance !== false, recurrence: options.signals?.recurrence !== false, retention: options.signals?.retention !== false };
  const progress = buildCompetencyProfile(state, now);
  const excluded = new Set(options.excludeRefs || []);
  return [
    ...makeLessonCandidates(state, progress, signals, now),
    ...makePersonalCandidates(state, progress, signals, now),
    ...makeMixedCandidates(state, progress, now),
    ...makeDomainCandidates(state, now, goal),
  ].filter((candidate) => !excluded.has(candidate.ref) && (goal === "adaptive" || candidate.goal === goal));
}

export function rankActivityCandidates(candidates: ActivityCandidate[], seed = "") {
  return [...candidates].sort((a, b) =>
    Number(a.recentlySkipped && !a.resume) - Number(b.recentlySkipped && !b.resume)
    || a.priorityBand - b.priorityBand
    || Number(b.reasonCode === "WEAK_RETENTION") - Number(a.reasonCode === "WEAK_RETENTION")
    || (a.dueAt ?? Number.MAX_SAFE_INTEGER) - (b.dueAt ?? Number.MAX_SAFE_INTEGER)
    || a.lastPracticedAt - b.lastPracticedAt
    || (seed ? stableHash(`${seed}:${a.ref}`).localeCompare(stableHash(`${seed}:${b.ref}`)) : a.ref.localeCompare(b.ref))
    || a.ref.localeCompare(b.ref));
}

export function recommendActivities(state: SaveState, options: PolicyOptions & { limit?: number } = {}) {
  return rankActivityCandidates(buildActivityCandidates(state, options), options.seed).slice(0, options.limit ?? 4);
}

/** Shared composer used by Today; planning is read-only and consumes no exposure. */
export function composePracticeSession(state: SaveState, options: PolicyOptions & { duration: PracticeDuration }) {
  const limit = options.duration === 5 ? 1 : options.duration === 15 ? 3 : options.duration === 30 ? 5 : 3;
  const budget = options.duration === "open" ? Number.POSITIVE_INFINITY : options.duration;
  const pool = rankActivityCandidates(buildActivityCandidates(state, options), options.seed);
  const selected: ActivityCandidate[] = [];
  const used = new Set<string>();
  let minutes = 0;
  while (selected.length < limit) {
    const remedial = selected.filter((item) => item.priorityBand <= 3).length;
    const needsDiversity = options.duration !== 5 && remedial >= 2 && selected.length === remedial;
    let candidate = pool.find((item) => !used.has(item.ref) && (!needsDiversity || item.priorityBand > 3));
    candidate ||= pool.find((item) => !used.has(item.ref));
    if (!candidate) break;
    if (selected.length && minutes + candidate.estimatedMinutes > budget) {
      used.add(candidate.ref);
      // A shorter suitable activity may still fit; never force the budget full.
      const shorter = pool.find((item) => !used.has(item.ref) && item.estimatedMinutes + minutes <= budget && (!needsDiversity || item.priorityBand > 3));
      if (!shorter) break;
      candidate = shorter;
    }
    selected.push(candidate);
    used.add(candidate.ref);
    minutes += candidate.estimatedMinutes;
  }
  return selected;
}

export function candidateByRef(state: SaveState, ref: string, options: PolicyOptions = {}) {
  const candidate = buildActivityCandidates(state, options).find((item) => item.ref === ref);
  if (candidate) return candidate;
  const session = state.practiceSession;
  const current = session?.status === "active" ? session.activities[session.currentIndex] : undefined;
  // Goal changes replace only future plans. The already activated destination
  // must remain resolvable even when it belongs to the previous goal.
  if (current?.status === "active" && current.ref === ref) {
    return buildActivityCandidates(state, { ...options, goal: "adaptive" }).find((item) => item.ref === ref);
  }
  return undefined;
}

export function personalLessonRef(blunder: Blunder) {
  if (blunder.starter || !blunder.evaluation?.complete || !blunder.pattern) return null;
  const exerciseId = { "hanging-piece": "ad-apply", fork: "fork-royal-apply", pin: "pin-apply", "mate-one": null }[blunder.pattern];
  return exerciseId ? `repair-lesson:${blunder.id}:${exerciseId}` : null;
}

export function outcomeSummary(attempts: SaveState["learning"]) {
  const counts = { total: 0, correct: 0 };
  for (const attempt of attempts) {
    if (attempt.mergeConflictOf || attempt.lesson || !understandingEvidence(attempt)) continue;
    counts.total += 1;
    if (["independent", "corrected", "assisted"].includes(outcomeOf(attempt))) counts.correct += 1;
  }
  return counts;
}
