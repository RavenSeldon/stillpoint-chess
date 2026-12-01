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
};

export type AttemptEvidence = {
  correct: boolean;
  key: string;
  outcome?: AttemptOutcome;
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
