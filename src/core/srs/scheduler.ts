import type { AttemptOutcome, ReviewKind } from "../learning/attempts.js";

export type SRS = {
  attempts: number;
  correctCount: number;
  lapseCount: number;
  intervalDays: number;
  easeFactor: number;
  nextDueTimestamp: number;
  masteryPercent: number;
  lastReviewedAt?: number;
  lastReviewKind?: ReviewKind;
  relearning?: boolean;
  reinforcementCount?: number;
  /** Stable lesson-attempt marker used to recover interrupted finalization. */
  lastAttemptId?: string;
};
export const intervals = [0, 1, 3, 7, 14, 30] as const;
export const DAY = 86_400_000;

export function freshSrs(): SRS {
  return { attempts: 0, correctCount: 0, lapseCount: 0, intervalDays: 0, easeFactor: 2.5, nextDueTimestamp: 0, masteryPercent: 0 };
}

export function reviewKind(prev: SRS, now = Date.now()): ReviewKind {
  if (prev.attempts === 0) return "acquisition";
  const last = prev.lastReviewedAt;
  if (last !== undefined && now >= last && now - last < DAY) return "reinforcement";
  if (prev.nextDueTimestamp > 0 && now < prev.nextDueTimestamp) return "reinforcement";
  if (prev.relearning) return "relearning";
  return "delayed";
}

function mastery(correctCount: number, attempts: number, intervalDays: number) {
  return Math.min(100, Math.round((correctCount / Math.max(1, attempts)) * 60 + (Math.log2(intervalDays + 1) / Math.log2(31)) * 40));
}

export type SchedulableOutcome = Extract<AttemptOutcome, "independent" | "corrected" | "assisted" | "revealed" | "unsuccessful">;

/**
 * Only delayed independent recall advances long-term intervals. Repetition in
 * one sitting remains useful reinforcement, but cannot manufacture retention.
 */
export function scheduleReview(prev: SRS, outcome: SchedulableOutcome, now = Date.now()): SRS {
  const kind = reviewKind(prev, now);
  const next: SRS = {
    ...prev,
    attempts: prev.attempts + 1,
    correctCount: prev.correctCount + (outcome === "independent" ? 1 : 0),
    lapseCount: prev.lapseCount + (outcome === "unsuccessful" ? 1 : 0),
    reinforcementCount: (prev.reinforcementCount || 0) + (kind === "reinforcement" ? 1 : 0),
    lastReviewedAt: now,
    lastReviewKind: kind,
  };

  if (outcome === "unsuccessful") {
    next.intervalDays = 1;
    next.easeFactor = Math.max(1.3, prev.easeFactor - 0.2);
    next.relearning = true;
    next.masteryPercent = Math.max(0, prev.masteryPercent - 15);
    next.nextDueTimestamp = now + DAY;
    return next;
  }

  if (outcome !== "independent") {
    next.intervalDays = 1;
    next.easeFactor = Math.max(1.3, prev.easeFactor - (outcome === "assisted" || outcome === "revealed" ? 0.1 : 0.05));
    next.relearning = true;
    next.masteryPercent = prev.masteryPercent;
    next.nextDueTimestamp = now + DAY;
    return next;
  }

  if (kind === "reinforcement") {
    // A same-session success is recorded without moving the long-term due date.
    next.intervalDays = prev.intervalDays;
    next.nextDueTimestamp = prev.nextDueTimestamp;
    next.masteryPercent = prev.masteryPercent;
    next.relearning = prev.relearning;
    return next;
  }

  const position = intervals.findIndex((value) => value >= prev.intervalDays);
  next.intervalDays = intervals[Math.min(intervals.length - 1, Math.max(1, position + 1))];
  next.easeFactor = Math.min(3, prev.easeFactor + 0.04);
  next.relearning = false;
  next.masteryPercent = mastery(next.correctCount, next.attempts, next.intervalDays);
  next.nextDueTimestamp = now + next.intervalDays * DAY;
  return next;
}

/** Backward-compatible API for callers that only have a binary result. */
export function review(prev: SRS, correct: boolean, now = Date.now()): SRS {
  return scheduleReview(prev, correct ? "independent" : "unsuccessful", now);
}

export function due(s: SRS, now = Date.now()) { return s.nextDueTimestamp <= now; }

/** Assisted recall is honest evidence of dependence, never interval advancement. */
export function reviewAssisted(prev: SRS, now = Date.now()): SRS {
  return scheduleReview(prev, "assisted", now);
}
