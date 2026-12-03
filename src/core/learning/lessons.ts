import { Chess } from "../chess/Chess.js";
import {
  assessedResponseCompetencies,
  curriculumPositions,
  type CueType,
  type CurriculumCompetency,
  type CurriculumPosition,
} from "../../data/curriculum.js";
import {
  freshActiveAttempt,
  type ActiveAttempt,
  type AttemptOutcome,
  type LessonCompletion,
  type LessonContext,
  type LessonPhase,
  type LessonResponse,
  type ResumableLessonPhase,
} from "./attempts.js";
import { addExposure, observedNovelty, positionIdentity } from "./exposure.js";
import { classifyPattern, type TacticPattern } from "./patterns.js";
import { freshSrs, reviewKind as scheduledReviewKind, scheduleReview, type SRS } from "../srs/scheduler.js";
import { lessonSrsKey } from "../srs/keys.js";
import type { LearningAttempt, SaveState } from "../storage/db.js";

export class LessonTransitionError extends Error {
  constructor(public code: string, message: string) {
    super(message);
    this.name = "LessonTransitionError";
  }
}

export type LessonEffect =
  | { type: "persist-attempt"; attemptId: string }
  | { type: "record-exposure"; positionId: string }
  | { type: "record-learning"; learningAttemptId: string }
  | { type: "schedule-review"; key: string; attemptId: string }
  | { type: "complete-lesson"; completionId: string };

export type LessonTransition = {
  state: SaveState;
  attempt: ActiveAttempt;
  effects: LessonEffect[];
  evaluation?: LessonResponse;
  resumed?: boolean;
  inputError?: boolean;
};

export type PresentationSelection = {
  kind: "guided-course" | "motif-practice" | "personal-repair" | "lesson-review" | "mixed" | "exploration";
  precedingCompetencies?: CurriculumCompetency[];
  recommendationCompetencies?: CurriculumCompetency[];
};

export type PresentLessonInput = {
  exerciseId: string;
  attemptId: string;
  cueType: CueType;
  selection: PresentationSelection;
  at: number;
  sourceExerciseId?: string;
  restartOnContentChange?: boolean;
};

export type LessonEvent =
  | { type: "explain" | "experiment" | "contrast" | "apply" | "suspend" | "resume" | "retry" | "reflect"; at: number }
  | { type: "hint"; at: number; level?: number }
  | { type: "reveal" | "finalize" | "complete" | "abandon"; at: number }
  | { type: "move"; move: string; at: number }
  | { type: "capture"; choice: "immediate-gain" | "no-immediate-gain"; at: number };

const activeKey = (exerciseId: string) => `lesson:${exerciseId}`;
const learningId = (attemptId: string) => `attempt:${attemptId}:final`;
const completionId = (attemptId: string) => `completion:${attemptId}`;
const cloneState = (state: SaveState) => structuredClone(state);
const persist = (attemptId: string): LessonEffect => ({ type: "persist-attempt", attemptId });

function contentForExercise(exerciseId: string) {
  const content = curriculumPositions.find((item) => item.exerciseId === exerciseId);
  if (!content) throw new LessonTransitionError("unknown-exercise", "Unknown lesson exercise: " + exerciseId);
  return content;
}

function findLessonAttempt(state: SaveState, attemptId: string) {
  const attempt = Object.values(state.activeAttempts).find((item) => item.id === attemptId && item.lesson);
  if (!attempt) throw new LessonTransitionError("unknown-attempt", "Unknown lesson attempt: " + attemptId);
  return attempt;
}

function resolveContent(attempt: ActiveAttempt) {
  const content = contentForExercise(attempt.exerciseId);
  if (attempt.lesson?.contextConflict || attempt.lesson?.context.contentVersion !== content.contentVersion) {
    throw new LessonTransitionError("content-version-changed", "The active attempt cannot be silently reinterpreted under a different content version.");
  }
  if (attempt.positionId !== content.exactPositionIdentity) {
    throw new LessonTransitionError("position-changed", "The active attempt's exact position no longer matches its canonical content.");
  }
  return content;
}

function saveAttempt(state: SaveState, attempt: ActiveAttempt) {
  state.activeAttempts[activeKey(attempt.exerciseId)] = attempt;
}

function unchanged(state: SaveState, attempt: ActiveAttempt, resumed = false): LessonTransition {
  return { state, attempt, effects: [], ...(resumed ? { resumed: true } : {}) };
}

function familyNovelty(state: SaveState, content: CurriculumPosition): LessonContext["familyNovelty"] {
  const exposed = curriculumPositions.some((item) => item.positionFamilyId === content.positionFamilyId && state.exposures[item.exactPositionIdentity]);
  if (exposed) return "familiar";
  return state.exposureTrackingStartedAt === null ? "unestablished" : "new";
}

function validatePresentationContext(content: CurriculumPosition, input: PresentLessonInput) {
  if (!content.allowedContexts.includes(input.cueType)) {
    throw new LessonTransitionError("pool-context-conflict", `${input.cueType} is not allowed for ${content.pool} content.`);
  }
  if (input.cueType !== "neutral-mixed") return;
  const leaked = [
    ...(input.selection.precedingCompetencies || []),
    ...(input.selection.recommendationCompetencies || []),
  ].some((competency) => content.competencies.includes(competency));
  if (input.selection.kind !== "mixed" || leaked) {
    throw new LessonTransitionError("cue-context-conflict", "Neutral-mixed evidence requires an actual mixed pool and no same-competency lead-in or recommendation.");
  }
}

function abandonInPlace(state: SaveState, attempt: ActiveAttempt, at: number, suffix = "abandoned") {
  const lesson = attempt.lesson!;
  const response = lesson.latestResponse || lesson.firstResponse;
  if (response) {
    // Leaving after a substantive answer finalizes that answer; it is not a skip.
    const effects = finalizeInPlace(state, attempt, at);
    attempt.status = "completed";
    lesson.phase = "interrupted";
    lesson.resumePhase = undefined;
    saveAttempt(state, attempt);
    return effects;
  }

  const id = `attempt:${attempt.id}:${suffix}`;
  const outcome: AttemptOutcome = attempt.answerRevealed ? "revealed" : "skipped";
  const effects: LessonEffect[] = [persist(attempt.id)];
  if (!state.learning.some((item) => item.id === id)) {
    const event: LearningAttempt = {
      id,
      area: "tactics",
      correct: false,
      timestamp: at,
      key: lessonSrsKey(attempt.exerciseId),
      outcome,
      sessionId: attempt.id,
      exerciseId: attempt.exerciseId,
      positionId: attempt.positionId,
      startedAt: attempt.startedAt,
      hintLevel: attempt.hintLevel,
      answerRevealed: attempt.answerRevealed,
      incorrectAttempts: attempt.incorrectAttempts,
      invalidAttempts: attempt.invalidAttempts,
      novelty: lesson.context.novelty,
      transferType: "none",
      sourceExerciseId: lesson.context.sourceExerciseId,
      engineVerification: "not-applicable",
    };
    state.learning.push(event);
    effects.push({ type: "record-learning", learningAttemptId: id });
  }
  attempt.status = "completed";
  lesson.phase = "interrupted";
  lesson.resumePhase = undefined;
  saveAttempt(state, attempt);
  return effects;
}

function assessmentEligible(cueType: CueType) {
  return cueType !== "guided" && cueType !== "open-exploration";
}

function assertIdentityAvailable(state: SaveState, input: PresentLessonInput, existing: ActiveAttempt | undefined) {
  const active = Object.values(state.activeAttempts).find((item) => item.lesson && item.id === input.attemptId);
  const historical = state.learning.some((item) => item.sessionId === input.attemptId)
    || Object.values(state.lessonCompletions).some((item) => item.attemptId === input.attemptId)
    || Object.values(state.srs).some((item) => item.lastAttemptId === input.attemptId);
  const sameCurrent = existing?.id === input.attemptId;
  if ((active && active.exerciseId !== input.exerciseId) || ((active || historical) && !sameCurrent)) {
    throw new LessonTransitionError("attempt-id-collision", "An attempt ID cannot identify a different or historical presentation.");
  }
}

function reconciledCue(current: CueType, incoming: CueType): CueType {
  // A neutral presentation cannot erase a cue already encountered. Any other
  // pre-response context is retained conservatively as the new actual context.
  return incoming === "neutral-mixed" && current !== "neutral-mixed" ? current : incoming;
}

/** Resolve content, freeze pre-presentation novelty, and persist attempt + exposure together. */
export function presentLesson(state: SaveState, input: PresentLessonInput): LessonTransition {
  if (!input.attemptId.trim() || input.attemptId.length > 120 || !Number.isFinite(input.at) || input.at < 0) {
    throw new LessonTransitionError("invalid-presentation", "A stable attempt ID of at most 120 characters and a finite nonnegative timestamp are required.");
  }
  const content = contentForExercise(input.exerciseId);
  const key = activeKey(content.exerciseId);
  const existing = state.activeAttempts[key];
  validatePresentationContext(content, input);
  assertIdentityAvailable(state, input, existing);
  const working = cloneState(state);
  const restartEffects: LessonEffect[] = [];
  if (existing?.lesson && existing.id === input.attemptId) {
    resolveContent(existing);
    if (existing.status === "completed" && existing.lesson.phase === "interrupted") {
      throw new LessonTransitionError("attempt-abandoned", "An abandoned attempt needs a new attempt ID.");
    }
    if (!existing.lesson.firstResponse && existing.status === "active") {
      const cueType = reconciledCue(existing.lesson.context.cueType, input.cueType);
      if (cueType !== existing.lesson.context.cueType) {
        const attempt = findLessonAttempt(working, existing.id);
        attempt.lesson!.context.cueType = cueType;
        attempt.lesson!.context.assessmentEligible = assessmentEligible(cueType);
        saveAttempt(working, attempt);
        return { state: working, attempt, effects: [persist(attempt.id)] };
      }
    }
    // Presentation is idempotent but does not implicitly resume a suspension.
    return unchanged(state, existing, true);
  }

  if (existing?.lesson && existing.status === "active") {
    if (existing.lesson.context.contentVersion !== content.contentVersion) {
      if (!input.restartOnContentChange) throw new LessonTransitionError("content-version-changed", "Explicit restart is required after an incompatible content-version change.");
      restartEffects.push(...abandonInPlace(working, findLessonAttempt(working, existing.id), input.at, "content-restart"));
    } else {
      // Replacing an active attempt must not erase a response that only lived in
      // the active record. Preserve it through the normal abandonment contract.
      restartEffects.push(...abandonInPlace(working, findLessonAttempt(working, existing.id), input.at, "replaced"));
    }
  }

  const exact = content.exactPositionIdentity;
  const priorExposure = working.exposures[exact];
  const novelty = priorExposure?.exerciseIds.includes(content.exerciseId)
    ? "exact"
    : observedNovelty(content.fen, working.exposures, working.exposureTrackingStartedAt);
  const context: LessonContext = {
    contentVersion: content.contentVersion,
    objectiveId: content.objectiveId,
    pool: content.pool,
    cueType: input.cueType,
    assessmentEligible: assessmentEligible(input.cueType),
    positionFamilyId: content.positionFamilyId,
    novelty,
    familyNovelty: familyNovelty(working, content),
    ...(input.sourceExerciseId ? { sourceExerciseId: input.sourceExerciseId } : {}),
  };
  const attempt = freshActiveAttempt(input.attemptId, content.exerciseId, input.at, exact);
  // A familiar-mixed lesson review is a response-first retrieval presentation,
  // even for formerly guided teaching content. No earlier explanation is shown.
  const phase: LessonPhase = input.selection.kind === "lesson-review" || content.pool === "held-out"
    ? "assessment"
    : content.pool === "teaching" ? "observation" : "application";
  attempt.lesson = { schemaVersion: 1, context, phase, reflectionSeen: false };
  saveAttempt(working, attempt);
  const exposureChanged = addExposure(
    working.exposures,
    content.fen,
    content.exerciseId,
    content.pool === "held-out" ? "transfer" : "lesson",
    input.at,
  );
  const effects: LessonEffect[] = [...restartEffects, persist(attempt.id)];
  if (exposureChanged) effects.push({ type: "record-exposure", positionId: exact });
  return { state: working, attempt, effects };
}

/** Resume the persisted attempt, including its original novelty and content version. */
export function resumeLesson(state: SaveState, exerciseId: string, at: number): LessonTransition {
  const attempt = state.activeAttempts[activeKey(exerciseId)];
  if (!attempt?.lesson) throw new LessonTransitionError("unknown-attempt", "No persisted lesson attempt for " + exerciseId);
  resolveContent(attempt);
  if (attempt.status === "completed" && attempt.lesson.phase === "interrupted") {
    throw new LessonTransitionError("attempt-abandoned", "An abandoned attempt cannot be resumed as active.");
  }
  if (attempt.status === "active" && attempt.lesson.phase === "interrupted") {
    return transitionLesson(state, attempt.id, { type: "resume", at });
  }
  return unchanged(state, attempt, true);
}

function alternativeCompetencies(pattern: TacticPattern | null): string[] {
  if (pattern === "hanging-piece") return ["tactics.loose-material"];
  if (pattern === "fork") return ["tactics.fork"];
  if (pattern === "pin") return ["tactics.pin"];
  return [];
}

function responseIndependence(attempt: ActiveAttempt) {
  return attempt.lesson?.context.assessmentEligible === true
    && attempt.hintLevel === 0
    && !attempt.answerRevealed
    && attempt.incorrectAttempts === 0
    && attempt.priorOutcome !== "assisted"
    && attempt.priorOutcome !== "revealed"
    && attempt.priorOutcome !== "unsuccessful";
}

function sameResponse(a: LessonResponse, b: LessonResponse) {
  return a.kind === b.kind && a.input === b.input && a.timestamp === b.timestamp;
}

function attachResponse(state: SaveState, attempt: ActiveAttempt, content: CurriculumPosition, response: LessonResponse) {
  const lesson = attempt.lesson!;
  if (lesson.latestResponse) {
    throw new LessonTransitionError("response-already-recorded", "Retry or finalize the recorded response before submitting another one.");
  }
  if (!lesson.firstResponse) {
    const schedule = structuredClone(state.srs[lessonSrsKey(content.reviewItemId)] || freshSrs());
    lesson.firstResponse = response;
    lesson.reviewContext = { schedule, reviewKind: scheduledReviewKind(schedule, response.timestamp) };
  }
  lesson.latestResponse = response;
  if (!response.taskSatisfied && response.resolution !== "unverified") attempt.incorrectAttempts += 1;
}

function evaluateMove(attempt: ActiveAttempt, content: CurriculumPosition, input: string, at: number): LessonResponse | null {
  if (content.response.kind !== "move") throw new LessonTransitionError("response-format", "This lesson expects a capture judgment, not a move.");
  let san: string;
  try { san = new Chess(content.fen).move(input).san; } catch { return null; }
  const independentEligible = responseIndependence(attempt);
  const answerRevealedBefore = attempt.answerRevealed;
  const target = content.response.acceptedMoves.includes(san);
  const explicit = content.response.alternatives?.find((item) => item.move === san);
  const demonstrated = target ? content.response.targetPattern || classifyPattern(content.fen, san) || undefined : explicit?.demonstratedPattern || classifyPattern(content.fen, san) || undefined;
  const neutralAlternative = !target && content.pool === "held-out" && demonstrated !== undefined;
  const alternative = !target && (explicit !== undefined || neutralAlternative);
  return {
    kind: "move",
    input: san,
    timestamp: at,
    taskSatisfied: target || alternative,
    objectiveCompleted: target,
    resolution: target ? "target" : alternative ? "alternative" : "unverified",
    ...(demonstrated ? { demonstratedPattern: demonstrated } : {}),
    targetCompetencies: target && content.response.targetPattern ? [...content.competencies] : [],
    alternativeCompetencies: alternative ? alternativeCompetencies(demonstrated || null) : [],
    independentEligible,
    answerRevealedBefore,
  };
}

function evaluateCapture(attempt: ActiveAttempt, content: CurriculumPosition, choice: string, at: number): LessonResponse | null {
  if (content.response.kind !== "capture-choice") throw new LessonTransitionError("response-format", "This lesson expects a move, not a capture judgment.");
  if (choice !== "immediate-gain" && choice !== "no-immediate-gain") return null;
  const correct = choice === content.response.acceptedChoice;
  return {
    kind: "capture-choice",
    input: choice,
    timestamp: at,
    taskSatisfied: correct,
    objectiveCompleted: correct,
    resolution: correct ? "target" : "narrow-miss",
    // A choice demonstrates capture-safety discrimination, not move discovery.
    targetCompetencies: correct ? ["tactics.safety-counting"] : [],
    alternativeCompetencies: [],
    independentEligible: responseIndependence(attempt),
    answerRevealedBefore: attempt.answerRevealed,
  };
}

function responseOutcome(attempt: ActiveAttempt, response: LessonResponse): AttemptOutcome {
  const lesson = attempt.lesson!;
  if (lesson.context.cueType === "open-exploration") return "unverified";
  if (!response.taskSatisfied) return response.resolution === "unverified" ? "unverified" : "unsuccessful";
  const first = lesson.firstResponse!;
  if (!sameResponse(first, response)) return "corrected";
  if (response.independentEligible && !lesson.responseConflict) return "independent";
  return "assisted";
}

function schedulable(outcome: AttemptOutcome): outcome is "independent" | "corrected" | "assisted" | "revealed" | "unsuccessful" {
  return ["independent", "corrected", "assisted", "revealed", "unsuccessful"].includes(outcome);
}

function transferType(context: LessonContext): LearningAttempt["transferType"] {
  if (context.cueType === "guided" || context.cueType === "open-exploration") return "none";
  if (context.cueType === "neutral-mixed") {
    if (context.novelty === "new" && context.familyNovelty === "new") return "uncued-transfer";
    if (context.familyNovelty === "familiar") return "familiar-practice";
    if (context.novelty === "exact") return "exact-recall";
    return "none";
  }
  if (context.novelty === "new") return "cued-transfer";
  if (context.novelty === "familiar") return "familiar-practice";
  if (context.novelty === "exact") return "exact-recall";
  return "none";
}

function finalizeInPlace(state: SaveState, attempt: ActiveAttempt, at: number): LessonEffect[] {
  const lesson = attempt.lesson!;
  if (lesson.finalizedAt !== undefined) return [];
  const id = learningId(attempt.id);
  const existing = state.learning.find((item) => item.id === id);
  if (existing && !existing.lesson) throw new LessonTransitionError("final-evidence-missing", "An existing final lesson record must carry its authoritative response and context.");
  // Recovery never combines a durable final response with the mutable active one.
  const response = existing?.lesson?.response || lesson.latestResponse || lesson.firstResponse;
  if (!response) throw new LessonTransitionError("missing-response", "A lesson cannot finalize before a meaningful response.");
  if (existing?.lesson) {
    lesson.context = structuredClone(existing.lesson.context);
    lesson.firstResponse = structuredClone(existing.lesson.firstResponse || response);
    lesson.latestResponse = structuredClone(response);
    lesson.contextConflict = undefined;
  }
  lesson.firstResponse ||= structuredClone(response);
  lesson.latestResponse = structuredClone(response);
  const content = resolveContent(attempt);
  const key = lessonSrsKey(content.reviewItemId);
  const previous = lesson.reviewContext?.schedule || state.srs[key] || freshSrs();
  const outcome = existing?.outcome || responseOutcome(attempt, response);
  const kind = existing?.reviewKind || lesson.reviewContext?.reviewKind
    || (previous.lastAttemptId === attempt.id ? previous.lastReviewKind : scheduledReviewKind(previous, response.timestamp));
  const effects: LessonEffect[] = [];
  if (!existing) {
    const event: LearningAttempt = {
      id,
      area: "tactics",
      correct: response.taskSatisfied,
      timestamp: response.timestamp,
      finalizedAt: at,
      key,
      outcome,
      sessionId: attempt.id,
      exerciseId: attempt.exerciseId,
      positionId: attempt.positionId,
      startedAt: attempt.startedAt,
      responseTimeMs: Math.max(0, response.timestamp - attempt.startedAt),
      hintLevel: attempt.hintLevel,
      answerRevealed: attempt.answerRevealed,
      incorrectAttempts: attempt.incorrectAttempts,
      invalidAttempts: attempt.invalidAttempts,
      engineVerification: "rules",
      reviewKind: kind,
      reviewDueTimestamp: previous.nextDueTimestamp,
      previousReviewedAt: previous.lastReviewedAt,
      novelty: lesson.context.novelty,
      transferType: transferType(lesson.context),
      sourceExerciseId: lesson.context.sourceExerciseId,
      demonstratedPattern: response.demonstratedPattern,
      lesson: { context: structuredClone(lesson.context), response: structuredClone(response), firstResponse: structuredClone(lesson.firstResponse || response) },
    };
    state.learning.push(event);
    effects.push({ type: "record-learning", learningAttemptId: id });
  }

  // A verified alternative is evidence for its own observation, not successful
  // recall of this review item's hidden target objective.
  const advancesTargetReview = response.objectiveCompleted || !response.taskSatisfied;
  const alreadyScheduled = previous.lastAttemptId === attempt.id || state.srs[key]?.lastAttemptId === attempt.id;
  if (advancesTargetReview && schedulable(outcome) && !alreadyScheduled) {
    const scheduled: SRS = { ...scheduleReview(previous, outcome, response.timestamp), lastAttemptId: attempt.id };
    state.srs[key] = scheduled;
    effects.push({ type: "schedule-review", key, attemptId: attempt.id });
  }
  attempt.status = "completed";
  lesson.phase = "reflection";
  lesson.finalOutcome = outcome;
  lesson.finalizedAt = existing?.finalizedAt ?? at;
  lesson.resumePhase = undefined;
  saveAttempt(state, attempt);
  effects.push(persist(attempt.id));
  return effects;
}

function phaseTransition(lesson: NonNullable<ActiveAttempt["lesson"]>, event: LessonEvent) {
  const allowed: Partial<Record<LessonEvent["type"], Partial<Record<LessonPhase, LessonPhase>>>> = {
    explain: { observation: "explanation" },
    experiment: { observation: "experiment", explanation: "experiment", contrast: "experiment" },
    contrast: { explanation: "contrast", experiment: "contrast" },
    apply: { explanation: "application", contrast: "application" },
  };
  const next = allowed[event.type]?.[lesson.phase];
  if (!next) throw new LessonTransitionError("invalid-transition", `${event.type} is not valid from ${lesson.phase}.`);
  lesson.phase = next;
}

/** Apply one semantic transition to a cloned save; no DOM or asynchronous work lives here. */
export function transitionLesson(state: SaveState, attemptId: string, event: LessonEvent): LessonTransition {
  if (!Number.isFinite(event.at) || event.at < 0) throw new LessonTransitionError("invalid-event", "A finite nonnegative event timestamp is required.");
  const current = findLessonAttempt(state, attemptId);
  // Terminal abandonment is checked before every other operation, including
  // answered abandonment, which has a final learning event but is not complete.
  if (current.status === "completed" && current.lesson!.phase === "interrupted") {
    if (event.type === "abandon") return unchanged(state, current);
    throw new LessonTransitionError("attempt-abandoned", "An abandoned attempt cannot receive further instructional transitions.");
  }
  if (event.type === "finalize" && current.lesson!.finalizedAt !== undefined) return unchanged(state, current);
  if (event.type === "complete" && current.lesson!.finalizedAt !== undefined) {
    const id = completionId(current.id);
    if (current.lesson!.phase === "completed" && state.lessonCompletions[id]) return unchanged(state, current);
    const next = cloneState(state);
    const attempt = findLessonAttempt(next, attemptId);
    let completion = next.lessonCompletions[id];
    const effects: LessonEffect[] = [];
    if (!completion) {
      completion = { id, attemptId, exerciseId: attempt.exerciseId, completedAt: event.at } satisfies LessonCompletion;
      next.lessonCompletions[id] = completion;
      effects.push({ type: "complete-lesson", completionId: id });
    }
    attempt.lesson!.phase = "completed";
    saveAttempt(next, attempt);
    effects.push(persist(attempt.id));
    return { state: next, attempt, effects };
  }
  if (current.status === "completed" && current.lesson!.finalizedAt === undefined) {
    if (event.type === "abandon") return unchanged(state, current);
    throw new LessonTransitionError("attempt-abandoned", "An abandoned attempt cannot receive further instructional transitions.");
  }

  const next = cloneState(state);
  const attempt = findLessonAttempt(next, attemptId);
  const lesson = attempt.lesson!;
  const content = resolveContent(attempt);

  if (attempt.status === "active" && lesson.phase === "interrupted" && (event.type === "finalize" || event.type === "retry")) {
    throw new LessonTransitionError("invalid-transition", "A suspended attempt must resume before finalization or retry.");
  }
  if (event.type === "finalize") {
    const effects = finalizeInPlace(next, attempt, event.at);
    return { state: next, attempt, effects };
  }
  if (event.type === "abandon") {
    if (lesson.finalizedAt !== undefined) throw new LessonTransitionError("invalid-transition", "A finalized lesson cannot be abandoned or rewritten.");
    const effects = abandonInPlace(next, attempt, event.at);
    return { state: next, attempt, effects };
  }
  if (event.type === "reveal" && lesson.finalizedAt !== undefined) {
    lesson.reflectionSeen = true;
    saveAttempt(next, attempt);
    return { state: next, attempt, effects: [persist(attempt.id)] };
  }
  if (event.type === "reflect") {
    if (lesson.finalizedAt === undefined || lesson.phase !== "reflection") throw new LessonTransitionError("invalid-transition", "Reflection requires a finalized response.");
    lesson.reflectionSeen = true;
    saveAttempt(next, attempt);
    return { state: next, attempt, effects: [persist(attempt.id)] };
  }
  if (attempt.status !== "active") throw new LessonTransitionError("invalid-transition", "A finalized lesson can only reflect or complete.");

  switch (event.type) {
    case "explain":
    case "experiment":
    case "contrast":
    case "apply": {
      if (lesson.context.pool === "held-out") throw new LessonTransitionError("invalid-transition", "Held-out assessment cannot enter guided phases.");
      phaseTransition(lesson, event);
      saveAttempt(next, attempt);
      return { state: next, attempt, effects: [persist(attempt.id)] };
    }
    case "suspend": {
      if (lesson.phase === "interrupted") return unchanged(state, attempt);
      lesson.resumePhase = lesson.phase as ResumableLessonPhase;
      lesson.phase = "interrupted";
      saveAttempt(next, attempt);
      return { state: next, attempt, effects: [persist(attempt.id)] };
    }
    case "resume": {
      if (lesson.phase !== "interrupted" || !lesson.resumePhase) throw new LessonTransitionError("invalid-transition", "Only a suspended attempt can resume.");
      lesson.phase = lesson.resumePhase;
      lesson.resumePhase = undefined;
      saveAttempt(next, attempt);
      return { state: next, attempt, effects: [persist(attempt.id)], resumed: true };
    }
    case "hint": {
      if (["interrupted", "reflection", "completed"].includes(lesson.phase)) throw new LessonTransitionError("invalid-transition", "A hint requires an active instructional or assessment phase.");
      attempt.hintLevel = Math.min(5, Math.max(attempt.hintLevel + 1, event.level ?? 0));
      if (!lesson.firstResponse && (lesson.context.cueType === "neutral-mixed" || lesson.context.cueType === "familiar-mixed")) {
        lesson.context.cueType = "contextually-cued";
        lesson.context.assessmentEligible = true;
      }
      saveAttempt(next, attempt);
      return { state: next, attempt, effects: [persist(attempt.id)] };
    }
    case "reveal": {
      if (["interrupted", "reflection", "completed"].includes(lesson.phase)) throw new LessonTransitionError("invalid-transition", "An answer reveal requires an active response phase.");
      if (!lesson.firstResponse && (lesson.context.cueType === "neutral-mixed" || lesson.context.cueType === "familiar-mixed")) {
        lesson.context.cueType = "contextually-cued";
        lesson.context.assessmentEligible = true;
      }
      attempt.answerRevealed = true;
      const changed = addExposure(next.exposures, content.fen, content.exerciseId, "reveal", event.at);
      saveAttempt(next, attempt);
      const effects: LessonEffect[] = [persist(attempt.id)];
      if (changed) effects.push({ type: "record-exposure", positionId: content.exactPositionIdentity });
      return { state: next, attempt, effects };
    }
    case "retry": {
      if (!lesson.latestResponse || lesson.finalizedAt !== undefined) throw new LessonTransitionError("invalid-transition", "Retry requires an unfinalized response.");
      lesson.latestResponse = undefined;
      saveAttempt(next, attempt);
      return { state: next, attempt, effects: [persist(attempt.id)] };
    }
    case "move":
    case "capture": {
      if (!["experiment", "application", "assessment"].includes(lesson.phase)) throw new LessonTransitionError("invalid-transition", "A response requires experiment, application or assessment.");
      if (lesson.latestResponse) throw new LessonTransitionError("response-already-recorded", "Retry or finalize the recorded response before submitting another one.");
      const evaluation = event.type === "move"
        ? evaluateMove(attempt, content, event.move, event.at)
        : evaluateCapture(attempt, content, event.choice, event.at);
      if (!evaluation) {
        attempt.invalidAttempts += 1;
        const id = `attempt:${attempt.id}:invalid:${attempt.invalidAttempts}`;
        if (!next.learning.some((item) => item.id === id)) {
          next.learning.push({
            id,
            area: "tactics",
            correct: false,
            timestamp: event.at,
            key: lessonSrsKey(content.reviewItemId),
            outcome: "invalid",
            sessionId: attempt.id,
            exerciseId: attempt.exerciseId,
            positionId: attempt.positionId,
            startedAt: attempt.startedAt,
            responseTimeMs: Math.max(0, event.at - attempt.startedAt),
            hintLevel: attempt.hintLevel,
            answerRevealed: attempt.answerRevealed,
            incorrectAttempts: attempt.incorrectAttempts,
            invalidAttempts: attempt.invalidAttempts,
            novelty: lesson.context.novelty,
            transferType: "none",
            engineVerification: "rules",
          });
        }
        saveAttempt(next, attempt);
        return { state: next, attempt, effects: [persist(attempt.id), { type: "record-learning", learningAttemptId: id }], inputError: true };
      }
      attachResponse(next, attempt, content, evaluation);
      saveAttempt(next, attempt);
      return { state: next, attempt, evaluation, effects: [persist(attempt.id)] };
    }
    case "complete":
      throw new LessonTransitionError("invalid-transition", "Completion requires finalization first.");
    default:
      throw new LessonTransitionError("invalid-transition", "Unsupported lesson event.");
  }
}

/** Remaining different-family, exact-unexposed assessment supply; not a recommendation policy. */
export function remainingAssessmentSupply(state: SaveState, competency: CurriculumCompetency) {
  const eligible = curriculumPositions.filter((item) => item.pool === "held-out" && (assessedResponseCompetencies(item) as readonly string[]).includes(competency));
  const remaining = eligible.filter((item) => {
    if (state.exposures[item.exactPositionIdentity]) return false;
    return !curriculumPositions.some((other) => other.positionFamilyId === item.positionFamilyId && state.exposures[other.exactPositionIdentity]);
  });
  return {
    positionIds: remaining.map((item) => item.id),
    familyIds: [...new Set(remaining.map((item) => item.positionFamilyId))],
    status: remaining.length === 0 ? "exhausted" as const : state.exposureTrackingStartedAt === null ? "history-unestablished" as const : "available" as const,
  };
}
