export const attemptOutcomes = [
  "independent",
  "corrected",
  "assisted",
  "revealed",
  "unsuccessful",
  "skipped",
  "unverified",
  "invalid",
] as const;

export type AttemptOutcome = typeof attemptOutcomes[number];
export type ReviewKind = "acquisition" | "reinforcement" | "delayed" | "relearning" | "transfer" | "gameplay";
export type Novelty = "exact" | "familiar" | "new" | "unestablished";
export type TransferType = "exact-recall" | "familiar-practice" | "cued-transfer" | "uncued-transfer" | "gameplay" | "none";
export type VerificationStatus = "rules" | "stored" | "stockfish" | "limited" | "unverified" | "not-applicable";

export const lessonPhases = [
  "observation",
  "explanation",
  "experiment",
  "contrast",
  "application",
  "assessment",
  "reflection",
  "completed",
  "interrupted",
] as const;
export type LessonPhase = typeof lessonPhases[number];
export type ResumableLessonPhase = Exclude<LessonPhase, "completed" | "interrupted">;
export type LessonPool = "teaching" | "cued" | "held-out";
export type LessonCueType = "guided" | "motif-cued" | "contextually-cued" | "neutral-mixed" | "familiar-mixed" | "open-exploration";
export type FamilyNovelty = "new" | "familiar" | "unestablished";

export type LessonContext = {
  contentVersion: number;
  objectiveId: string;
  pool: LessonPool;
  cueType: LessonCueType;
  /** Whether this presentation can produce independent assessment evidence. */
  assessmentEligible: boolean;
  positionFamilyId: string;
  novelty: Novelty;
  familyNovelty: FamilyNovelty;
  sourceExerciseId?: string;
};

export type LessonResponse = {
  kind: "move" | "capture-choice";
  input: string;
  timestamp: number;
  taskSatisfied: boolean;
  objectiveCompleted: boolean;
  resolution: "target" | "alternative" | "narrow-miss" | "unverified";
  demonstratedPattern?: import("./patterns.js").TacticPattern;
  targetCompetencies: string[];
  alternativeCompetencies: string[];
  /** Assistance state at this response, preserved independently of later reflection. */
  independentEligible: boolean;
  answerRevealedBefore: boolean;
};

export type LessonAttemptState = {
  schemaVersion: 1;
  context: LessonContext;
  phase: LessonPhase;
  resumePhase?: ResumableLessonPhase;
  firstResponse?: LessonResponse;
  latestResponse?: LessonResponse;
  /** Previous review state captured with the first substantive response. */
  reviewContext?: { schedule: import("../srs/scheduler.js").SRS; reviewKind: ReviewKind };
  finalOutcome?: AttemptOutcome;
  /** Administrative finalization time; never used as the retrieval time. */
  finalizedAt?: number;
  reflectionSeen: boolean;
  contextConflict?: boolean;
  responseConflict?: boolean;
};

export type LessonFinalEvidence = {
  context: LessonContext;
  response: LessonResponse;
  /** Durable even when retry cleared the active latest response. */
  firstResponse?: LessonResponse;
};

export type LessonCompletion = {
  id: string;
  attemptId: string;
  exerciseId: string;
  completedAt: number;
};

export type ActiveAttempt = {
  id: string;
  exerciseId: string;
  positionId?: string;
  startedAt: number;
  hintLevel: number;
  answerRevealed: boolean;
  incorrectAttempts: number;
  invalidAttempts: number;
  priorOutcome?: AttemptOutcome;
  status: "active" | "completed";
  lesson?: LessonAttemptState;
};

export type AttemptEvidence = {
  correct: boolean;
  key: string;
  outcome?: AttemptOutcome;
  mergeConflictOf?: string;
};

export function freshActiveAttempt(
  id: string,
  exerciseId: string,
  startedAt: number,
  positionId?: string,
  priorOutcome?: AttemptOutcome,
): ActiveAttempt {
  return {
    id,
    exerciseId,
    positionId,
    startedAt,
    hintLevel: 0,
    answerRevealed: false,
    incorrectAttempts: 0,
    invalidAttempts: 0,
    priorOutcome,
    status: "active",
  };
}

/**
 * Legacy #assisted keys remain readable, but an old successful binary event
 * cannot prove that no hint, reveal, or earlier error occurred. Keep that
 * assistance status unknown instead of promoting it to independent evidence.
 */
export function outcomeOf(attempt: AttemptEvidence): AttemptOutcome {
  if (attempt.outcome && (attemptOutcomes as readonly string[]).includes(attempt.outcome)) return attempt.outcome;
  if (attempt.key.endsWith("#assisted")) return "assisted";
  return attempt.correct ? "unverified" : "unsuccessful";
}

export function baseAttemptKey(key: string) {
  return key.endsWith("#assisted") ? key.slice(0, -"#assisted".length) : key;
}

export function independentSuccess(attempt: AttemptEvidence) {
  return outcomeOf(attempt) === "independent";
}

export function successfulOutcome(outcome: AttemptOutcome) {
  return outcome === "independent" || outcome === "corrected" || outcome === "assisted";
}

export function understandingEvidence(attempt: AttemptEvidence) {
  if (attempt.mergeConflictOf) return false;
  const outcome = outcomeOf(attempt);
  return outcome !== "invalid" && outcome !== "unverified" && outcome !== "skipped" && outcome !== "revealed";
}

export function outcomeLabel(outcome: AttemptOutcome) {
  return {
    independent: "Independent",
    corrected: "Corrected",
    assisted: "Assisted",
    revealed: "Revealed",
    unsuccessful: "Not yet",
    skipped: "Skipped",
    unverified: "Unverified",
    invalid: "Input error",
  }[outcome];
}
