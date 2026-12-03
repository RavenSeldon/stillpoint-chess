import type { PracticeSession, SaveState } from "../storage/db.js";
import { candidateByRef, composePracticeSession, type PracticeDuration, type PracticeGoal } from "./policy.js";

export class PracticeSessionError extends Error {
  constructor(public code: string, message: string) {
    super(message);
    this.name = "PracticeSessionError";
  }
}

function changed(state: SaveState, session: PracticeSession): SaveState {
  return { ...state, practiceSession: session };
}

export function createPracticeSession(state: SaveState, input: {
  id: string;
  goal: PracticeGoal;
  duration: PracticeDuration;
  seed: string;
  now: number;
}): SaveState {
  const candidates = composePracticeSession(state, { goal: input.goal, duration: input.duration, seed: input.seed, now: input.now });
  const session: PracticeSession = {
    schemaVersion: 1,
    id: input.id,
    goal: input.goal,
    duration: input.duration,
    seed: input.seed,
    activities: candidates.map((candidate) => ({ ref: candidate.ref, status: "planned" })),
    currentIndex: 0,
    status: candidates.length ? "active" : "completed",
    createdAt: input.now,
    updatedAt: input.now,
    ...(candidates.length ? {} : { endingReason: "no-eligible-activity" as const }),
  };
  // Only references and estimates are copied. In particular, no exposure or
  // active attempt is created before the learner actually opens an activity.
  return changed(state, session);
}

export function currentPracticeActivity(state: SaveState) {
  const session = state.practiceSession;
  if (!session || session.status !== "active") return null;
  return session.activities[session.currentIndex] || null;
}

/** Called atomically with presentLesson, after that operation has succeeded. */
export function activatePracticeActivity(state: SaveState, ref: string, attemptId: string | undefined, at: number): SaveState {
  const session = state.practiceSession;
  const activity = currentPracticeActivity(state);
  if (!session || !activity || activity.ref !== ref) return state;
  if (activity.status === "active" && activity.attemptId === attemptId) return state;
  if (activity.status !== "planned" && activity.status !== "active") throw new PracticeSessionError("activity-terminal", "A completed or skipped activity cannot be presented again.");
  const next = structuredClone(session);
  const current = next.activities[next.currentIndex];
  current.status = "active";
  if (attemptId) current.attemptId = attemptId;
  next.updatedAt = Math.max(next.updatedAt, at);
  return changed(state, next);
}

function activityAlreadyTerminal(session: PracticeSession, ref: string, attemptId: string | undefined, status: "completed" | "skipped") {
  return session.activities.some((item, index) => index < session.currentIndex && item.ref === ref && item.status === status
    && (attemptId === undefined || item.attemptId === undefined || item.attemptId === attemptId));
}

/** Journal-gated and idempotent: replaying an old lesson completion is a no-op. */
export function completePracticeActivity(state: SaveState, ref: string, at: number, attemptId?: string): SaveState {
  const session = state.practiceSession;
  if (!session || session.status !== "active") return state;
  if (activityAlreadyTerminal(session, ref, attemptId, "completed")) return state;
  const current = currentPracticeActivity(state);
  if (!current || current.ref !== ref || (attemptId && current.attemptId && current.attemptId !== attemptId)) return state;
  const next = structuredClone(session);
  const activity = next.activities[next.currentIndex];
  activity.status = "completed";
  activity.completedAt = at;
  if (attemptId) activity.attemptId = attemptId;
  next.currentIndex += 1;
  next.updatedAt = Math.max(next.updatedAt, at);
  if (next.currentIndex >= next.activities.length) next.status = "completed";
  return changed(state, next);
}

export function skipPracticeActivity(state: SaveState, ref: string, at: number): SaveState {
  const session = state.practiceSession;
  if (!session || session.status !== "active") return state;
  if (activityAlreadyTerminal(session, ref, undefined, "skipped")) return state;
  const current = currentPracticeActivity(state);
  if (!current || current.ref !== ref) return state;
  const nextState = structuredClone(state);
  const next = nextState.practiceSession!;
  const activity = next.activities[next.currentIndex];
  activity.status = "skipped";
  activity.completedAt = at;
  next.currentIndex += 1;
  next.updatedAt = Math.max(next.updatedAt, at);
  if (next.currentIndex >= next.activities.length) next.status = "completed";
  const id = `${next.id}:${next.currentIndex - 1}:${ref}`;
  if (!nextState.practiceSkips.some((item) => item.id === id)) nextState.practiceSkips.unshift({ id, ref, at });
  nextState.practiceSkips = nextState.practiceSkips.slice(0, 100);
  return nextState;
}

/**
 * Revalidate only a planned next activity. An active or suspended attempt keeps
 * its frozen context and is never dynamically replaced by this function.
 */
export function revalidatePracticeSession(state: SaveState, now: number): SaveState {
  const session = state.practiceSession;
  const current = currentPracticeActivity(state);
  if (!session || !current || current.status === "active") return state;
  const options = { goal: session.goal, seed: session.seed, now };
  if (candidateByRef(state, current.ref, options)) return state;
  const used = session.activities.map((item) => item.ref);
  const replacement = composePracticeSession(state, { ...options, duration: session.duration, excludeRefs: used })
    .find((candidate) => !candidate.recentlySkipped)
    || composePracticeSession(state, { ...options, duration: session.duration, excludeRefs: used })[0];
  const next = structuredClone(session);
  if (!replacement) {
    next.status = "completed";
    next.endingReason = "no-eligible-activity";
  } else {
    next.activities[next.currentIndex] = { ref: replacement.ref, status: "planned" };
  }
  next.updatedAt = Math.max(next.updatedAt, now);
  return changed(state, next);
}

export function recoverPracticeSession(state: SaveState, now: number): SaveState {
  const current = currentPracticeActivity(state);
  let recovered = state;
  if (current?.attemptId && state.lessonCompletions[`completion:${current.attemptId}`]) {
    recovered = completePracticeActivity(state, current.ref, now, current.attemptId);
  }
  return revalidatePracticeSession(recovered, now);
}

export function changePracticeGoal(state: SaveState, goal: PracticeGoal, now: number): SaveState {
  const session = state.practiceSession;
  if (!session || session.status !== "active") return state;
  const current = currentPracticeActivity(state);
  const keepActive = current?.status === "active" ? current : null;
  const completedRefs = session.activities.slice(0, session.currentIndex).map((item) => item.ref);
  const excluded = [...completedRefs, ...(keepActive ? [keepActive.ref] : [])];
  const candidates = composePracticeSession(state, { goal, duration: session.duration, seed: session.seed, now, excludeRefs: excluded });
  const next = structuredClone(session);
  next.goal = goal;
  const prefix = next.activities.slice(0, next.currentIndex);
  const future = candidates.map((candidate) => ({ ref: candidate.ref, status: "planned" as const }));
  next.activities = keepActive ? [...prefix, keepActive, ...future.filter((item) => item.ref !== keepActive.ref)] : [...prefix, ...future];
  if (!keepActive) next.currentIndex = prefix.length;
  next.updatedAt = Math.max(next.updatedAt, now);
  if (!next.activities[next.currentIndex]) {
    next.status = "completed";
    next.endingReason = "no-eligible-activity";
  }
  return changed(state, next);
}

export function endPracticeSession(state: SaveState, now: number): SaveState {
  const session = state.practiceSession;
  if (!session || session.status !== "active") return state;
  return changed(state, { ...structuredClone(session), status: "ended", endingReason: "learner-ended", updatedAt: Math.max(session.updatedAt, now) });
}
