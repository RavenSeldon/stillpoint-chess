import { due } from "../srs/scheduler.js";
import { openingSrsEntries } from "../srs/keys.js";
import type { LearningArea, LearningAttempt, SaveState } from "../storage/db.js";
import { baseAttemptKey, independentSuccess, outcomeOf, understandingEvidence } from "./attempts.js";
import { targetPatternForAttempt } from "./competencies.js";
import { demonstratesPattern } from "./patterns.js";

export type LearningTarget = "play" | "openings" | "visualize" | "endgames" | "blunders" | "masters";
export type PracticeMode = "coordinates" | "color" | "knight" | "calculation" | "guess" | "drill";
export type SkillProfile = {
  id: LearningArea;
  label: string;
  score: number;
  confidence: number;
  evidence: number;
  recentChange: number | null;
  status: "Baseline" | "Growth edge" | "Developing" | "Strength";
};
export type Recommendation = {
  area: LearningArea;
  title: string;
  reason: string;
  action: string;
  target: LearningTarget;
  key?: string;
  mode?: PracticeMode;
};
export type LearningProfile = {
  skills: SkillProfile[];
  recommendations: Recommendation[];
  strongest: SkillProfile | null;
  growthEdge: SkillProfile | null;
  recordedAttempts: number;
  recentAttempts: number;
};

export const skillOrder: LearningArea[] = ["play", "openings", "tactics", "visualization", "calculation", "endgames", "study"];
export const skillLabels: Record<LearningArea, string> = {
  play: "Game craft",
  openings: "Openings",
  tactics: "Pattern repair",
  visualization: "Visualization",
  calculation: "Calculation",
  endgames: "Endgames",
  study: "Master study",
};

type Evidence = { value: number; weight: number; timestamp: number };
type LearningState = Pick<SaveState, "games" | "blunders" | "srs" | "stats" | "learning">;
const DAY = 86_400_000;
const clamp = (value: number, min = 0, max = 1) => Math.max(min, Math.min(max, value));

function historyStats(attempts: LearningAttempt[], predicate: (attempt: LearningAttempt) => boolean) {
  const selected = attempts.filter(predicate);
  return {
    attempts: selected.length,
    correct: selected.filter((attempt) => attempt.correct).length,
    latest: selected.reduce((latest, attempt) => Math.max(latest, attempt.timestamp), 0),
  };
}

function aggregate(
  output: Evidence[],
  attempts: number,
  correct: number,
  timestamp: number,
  valueAdjustment = 0,
) {
  if (attempts <= 0) return;
  const accuracy = clamp(correct / attempts);
  output.push({
    value: clamp(accuracy + valueAdjustment),
    weight: Math.min(6, attempts),
    timestamp,
  });
}

function gameValue(result: string, side: "w" | "b") {
  if (result === "1/2-1/2") return 0.5;
  if (result === "1-0") return side === "w" ? 1 : 0;
  if (result === "0-1") return side === "b" ? 1 : 0;
  return 0.5;
}

/**
 * Expected score against each opponent tier. Outcomes are read relative to
 * difficulty, so a win over a strong engine counts more than a win over a
 * novice one; tiers are device-dependent heuristics, not calibrated ratings.
 */
const tierExpectation: Record<number, number> = { 1: 0.85, 2: 0.75, 3: 0.6, 4: 0.45, 5: 0.3, 6: 0.15 };

function contextualGameValue(game: LearningState["games"][number]) {
  const raw = gameValue(game.result, game.playerSide);
  if (!game.strength) return raw;
  return clamp(0.5 + (raw - (tierExpectation[game.strength] ?? 0.5)));
}

function collectEvidence(state: LearningState): Record<LearningArea, Evidence[]> {
  const result = {} as Record<LearningArea, Evidence[]>;
  for (const area of skillOrder) result[area] = [];
  for (const attempt of state.learning) {
    // Lesson evidence is interpreted by the competency projection, not added
    // again to the legacy opening / Blunder Bank readiness aggregate.
    if (attempt.lesson || !understandingEvidence(attempt)) continue;
    const outcome = outcomeOf(attempt);
    const value = outcome === "independent" ? 1 : outcome === "corrected" ? 0.7 : outcome === "assisted" ? 0.45 : 0;
    result[attempt.area].push({ value, weight: outcome === "assisted" ? 0.5 : 1, timestamp: attempt.timestamp });
  }
  for (const game of state.games) {
    if (game.mode && game.mode !== "play") continue;
    result.play.push({ value: contextualGameValue(game), weight: 1, timestamp: game.date });
  }

  for (const [key, srs] of openingSrsEntries(state.srs)) {
    const recorded = historyStats(state.learning, (attempt) => attempt.area === "openings" && (attempt.key === key || attempt.key === key + "#assisted"));
    const residualAttempts = Math.max(0, srs.attempts - recorded.attempts);
    if (residualAttempts > 0) {
      // Old aggregate counters cannot establish assistance status. Preserve a
      // little historical activity without turning it into independent skill.
      result.openings.push({ value: 0.45, weight: Math.min(6, residualAttempts) * 0.5, timestamp: 0 });
    }
  }

  for (const blunder of state.blunders) {
    const recorded = historyStats(state.learning, (attempt) => attempt.area === "tactics" && baseAttemptKey(attempt.key) === blunder.id);
    const residualSolved = Math.max(0, blunder.solved - recorded.correct);
    if (residualSolved > 0)
      result.tactics.push({ value: 0.45, weight: Math.min(6, residualSolved) * 0.5, timestamp: blunder.timestamp || 0 });
  }

  const colors = historyStats(state.learning, (attempt) => attempt.area === "visualization" && attempt.key.startsWith("color:"));
  aggregate(result.visualization, Math.max(0, state.stats.colorAttempts - colors.attempts), Math.max(0, state.stats.colorCorrect - colors.correct), 0);
  const knights = historyStats(state.learning, (attempt) => attempt.area === "visualization" && attempt.key.startsWith("knight:"));
  aggregate(result.visualization, Math.max(0, state.stats.knightSolved - knights.correct), Math.max(0, state.stats.knightSolved - knights.correct), 0);

  const calculations = historyStats(state.learning, (attempt) => attempt.area === "calculation");
  aggregate(result.calculation, Math.max(0, state.stats.calcSolved - calculations.correct), Math.max(0, state.stats.calcSolved - calculations.correct), 0);
  const studies = historyStats(state.learning, (attempt) => attempt.area === "study");
  aggregate(result.study, Math.max(0, state.stats.masterSolved - studies.correct), Math.max(0, state.stats.masterSolved - studies.correct), 0);
  return result;
}

function recentChange(state: LearningState, area: LearningArea, now: number) {
  const events = [
    ...state.learning.filter((attempt) => !attempt.lesson && attempt.area === area && understandingEvidence(attempt)).map((attempt) => {
      const outcome = outcomeOf(attempt);
      return { timestamp: attempt.timestamp, value: outcome === "independent" ? 1 : outcome === "corrected" ? 0.7 : outcome === "assisted" ? 0.45 : 0 };
    }),
    ...(area === "play" ? state.games.filter((game) => !game.mode || game.mode === "play").map((game) => ({ timestamp: game.date, value: contextualGameValue(game) })) : []),
  ].filter((event) => event.timestamp <= now).sort((a, b) => b.timestamp - a.timestamp);
  if (events.length < 4) return null;
  const recent = events.slice(0, Math.min(5, Math.ceil(events.length / 2)));
  const previous = events.slice(recent.length, recent.length * 2);
  if (!previous.length) return null;
  const mean = (items: typeof events) => items.reduce((sum, item) => sum + item.value, 0) / items.length;
  return Math.round((mean(recent) - mean(previous)) * 100);
}

function recommendationFor(area: LearningArea, skill: SkillProfile, key?: string, reason?: string): Recommendation {
  const base = {
    play: { title: "Play a focused game", action: "Enter the practice board", target: "play" },
    openings: { title: "Rehearse an opening", action: "Open recall drill", target: "openings", mode: "drill" },
    tactics: { title: "Repair a pattern", action: "Open Blunder Bank", target: "blunders" },
    visualization: { title: "Train board vision", action: "Open visualization", target: "visualize" },
    calculation: { title: "Hold a sequence in mind", action: "Open calculation", target: "visualize", mode: "calculation" },
    endgames: { title: "Practice an ending", action: "Open endgames", target: "endgames" },
    study: { title: "Learn from a master", action: "Guess a master move", target: "masters", mode: "guess" },
  } as const;
  const selected = base[area];
  let inferredReason = reason || "A balanced next step in your practice.";
  if (!reason && skill.evidence < 2) inferredReason = "Little evidence yet—use this as a gentle baseline.";
  else if (!reason && skill.status === "Strength") inferredReason = "A relative strength; keep it sharp with deliberate practice.";
  else if (!reason && skill.status === "Growth edge") inferredReason = "Your recorded results make this a useful growth edge.";
  const recommendation: Recommendation = { area, ...selected, reason: inferredReason };
  if (key) recommendation.key = key;
  if (area === "visualization" && !recommendation.mode) recommendation.mode = skill.evidence < 2 ? "coordinates" : "knight";
  return recommendation;
}

/**
 * The three outcome measures the project is judged by, computed only from
 * local records. Each counts different evidence so recognition, retention,
 * and transfer stay separate questions with separate answers.
 */
export type LearningEvidence = {
  recall: { independent: number; corrected: number; assisted: number; unsuccessful: number; revealed: number };
  retention: { retained: number; delayed: number };
  /** Only observed-new positions enter the measured transfer fraction. */
  transfer: { transferred: number; attempts: number; unestablished: number };
};

export function buildLearningEvidence(state: Pick<SaveState, "learning" | "blunders">): LearningEvidence {
  const recall = { independent: 0, corrected: 0, assisted: 0, unsuccessful: 0, revealed: 0 };
  const retention = { retained: 0, delayed: 0 };
  const transfer = { transferred: 0, attempts: 0, unestablished: 0 };
  const personal = new Map(
    state.blunders.filter((blunder) => !blunder.starter && blunder.timestamp !== undefined).map((blunder) => [blunder.id, blunder.timestamp!]),
  );
  for (const attempt of state.learning) {
    // A content-addressed secondary record preserves conflicting raw evidence;
    // only the conservatively selected primary record enters aggregate evidence.
    // Curriculum lessons have their own competency projection and are not
    // counted a second time as legacy openings, repairs, retention or transfer.
    if (attempt.mergeConflictOf || attempt.lesson) continue;
    const outcome = outcomeOf(attempt);
    const key = baseAttemptKey(attempt.key);
    if (key.startsWith("transfer:")) {
      if (outcome === "invalid" || outcome === "unverified" || outcome === "skipped" || outcome === "revealed") continue;
      if (attempt.novelty === "new") {
        transfer.attempts += 1;
        if (outcome === "independent" && demonstratesPattern(attempt.demonstratedPattern, targetPatternForAttempt(attempt, state) || undefined)) transfer.transferred += 1;
      } else if (attempt.novelty !== "familiar" && attempt.novelty !== "exact") {
        transfer.unestablished += 1;
      }
      continue;
    }
    if (attempt.area === "openings" || attempt.area === "tactics") {
      if (outcome === "independent") recall.independent += 1;
      else if (outcome === "corrected") recall.corrected += 1;
      else if (outcome === "assisted") recall.assisted += 1;
      else if (outcome === "unsuccessful") recall.unsuccessful += 1;
      else if (outcome === "revealed") recall.revealed += 1;
    }
    const captured = attempt.area === "tactics" ? personal.get(key) : undefined;
    const delayed = attempt.reviewKind === "delayed" || attempt.reviewKind === "relearning" || (attempt.reviewKind === undefined && captured !== undefined && attempt.timestamp >= captured + DAY);
    if (delayed && understandingEvidence(attempt)) {
      retention.delayed += 1;
      if (independentSuccess(attempt)) retention.retained += 1;
    }
  }
  return { recall, retention, transfer };
}

export function buildLearningProfile(state: LearningState, now = Date.now()): LearningProfile {
  const evidence = collectEvidence(state);
  const skills = skillOrder.map((id): SkillProfile => {
    const items = evidence[id];
    const weighted = items.map((item) => {
      const ageDays = item.timestamp > 0 ? Math.max(0, now - item.timestamp) / DAY : 60;
      const recency = item.timestamp > 0 ? 0.6 + 0.4 * Math.exp(-ageDays / 45) : 0.55;
      return { ...item, effectiveWeight: item.weight * recency };
    });
    const totalWeight = weighted.reduce((sum, item) => sum + item.effectiveWeight, 0);
    const observed = weighted.reduce((sum, item) => sum + item.value * item.effectiveWeight, 0);
    const score = Math.round(100 * (1 + observed) / (2 + totalWeight));
    const rawEvidence = items.reduce((sum, item) => sum + item.weight, 0);
    const confidence = Math.min(100, Math.round(rawEvidence / 10 * 100));
    const status = rawEvidence < 2 ? "Baseline" : score >= 72 ? "Strength" : score <= 48 ? "Growth edge" : "Developing";
    return { id, label: skillLabels[id], score, confidence, evidence: Math.round(rawEvidence), recentChange: recentChange(state, id, now), status };
  });
  const informed = skills.filter((skill) => skill.evidence >= 2);
  let strongest: SkillProfile | null = null;
  let growthEdge: SkillProfile | null = null;
  if (informed.length === 1) {
    if (informed[0].status === "Strength") strongest = informed[0];
    if (informed[0].status === "Growth edge") growthEdge = informed[0];
  } else if (informed.length > 1) {
    strongest = [...informed].sort((a, b) => b.score - a.score || b.confidence - a.confidence)[0];
    growthEdge = [...informed].sort((a, b) => a.score - b.score || a.confidence - b.confidence)[0];
  }
  const recommendations: Recommendation[] = [];
  const used = new Set<LearningArea>();
  const add = (area: LearningArea, key?: string, reason?: string) => {
    if (used.has(area) || recommendations.length >= 4) return;
    used.add(area);
    recommendations.push(recommendationFor(area, skills.find((skill) => skill.id === area)!, key, reason));
  };

  const dueOpening = openingSrsEntries(state.srs).filter(([, srs]) => due(srs, now)).sort((a, b) => a[1].nextDueTimestamp - b[1].nextDueTimestamp)[0];
  if (dueOpening) add("openings", dueOpening[0], "Due now for spaced review; revisit before adding new lines.");
  const personalBlunders = state.blunders.filter((blunder) =>
    !blunder.starter
    && !blunder.archived
    && (blunder.deferredUntil === undefined || blunder.deferredUntil <= now),
  );
  const dueBlunder = personalBlunders
    .filter((blunder) => blunder.nextDueTimestamp !== undefined && blunder.nextDueTimestamp <= now)
    .sort((a, b) => a.nextDueTimestamp! - b.nextDueTimestamp!)[0];
  const personalBlunder = dueBlunder || personalBlunders.sort((a, b) => a.solved - b.solved || (b.timestamp || 0) - (a.timestamp || 0))[0];
  if (personalBlunder) add("tactics", personalBlunder.id, dueBlunder
    ? "A repaired pattern is due for spaced review—solve it again without help."
    : "A position from your own games is ready for pattern repair.");
  if (growthEdge) add(growthEdge.id);
  if (strongest && strongest.id !== growthEdge?.id) add(strongest.id);
  for (const skill of [...skills].sort((a, b) => a.confidence - b.confidence || a.score - b.score)) add(skill.id);

  return {
    skills,
    recommendations,
    strongest,
    growthEdge,
    recordedAttempts: state.learning.length,
    recentAttempts: state.learning.filter((attempt) => now - attempt.timestamp >= 0 && now - attempt.timestamp <= 7 * DAY).length,
  };
}
