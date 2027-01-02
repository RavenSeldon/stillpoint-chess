import type { MoveRecord } from "../chess/Chess.js";
import type { SRS } from "../srs/scheduler.js";
import { isValidSrsKey } from "../srs/keys.js";
import { lessonLanguages, type LessonLanguage } from "../learning/languages.js";
import {
  attemptOutcomes,
  lessonPhases,
  type ActiveAttempt,
  type AttemptOutcome,
  type LessonAttemptState,
  type LessonCompletion,
  type LessonContext,
  type LessonFinalEvidence,
  type LessonResponse,
  type Novelty,
  type ReviewKind,
  type TransferType,
  type VerificationStatus,
} from "../learning/attempts.js";
import { positionIdentity, type ExposureSource, type PositionExposure } from "../learning/exposure.js";
import { tacticPatterns, type TacticPattern } from "../learning/patterns.js";
import { MAX_MATCH_MEMORIES, replayChess, validateMatchMemories, type MatchMemory } from "../coach/review.js";

export const themeIds = ["redlight", "indigo", "paper", "forest", "ember", "cosmos"] as const;
export type Theme = typeof themeIds[number];
export const learningAreas = ["play", "openings", "tactics", "visualization", "calculation", "endgames", "study"] as const;
export type LearningArea = typeof learningAreas[number];
export type LearningAttempt = {
  id: string;
  area: LearningArea;
  /** Legacy display/aggregate field; outcome is authoritative when present. */
  correct: boolean;
  timestamp: number;
  /** Administrative finalization time; timestamp remains the response time. */
  finalizedAt?: number;
  key: string;
  outcome?: AttemptOutcome;
  sessionId?: string;
  exerciseId?: string;
  positionId?: string;
  startedAt?: number;
  responseTimeMs?: number;
  hintLevel?: number;
  answerRevealed?: boolean;
  incorrectAttempts?: number;
  invalidAttempts?: number;
  engineVerification?: VerificationStatus;
  reviewKind?: ReviewKind;
  /** Due/review timestamps captured before this response, for real relearning delay. */
  reviewDueTimestamp?: number;
  previousReviewedAt?: number;
  novelty?: Novelty;
  transferType?: TransferType;
  sourceExerciseId?: string;
  /** Rule-verified motif actually demonstrated by the submitted move. */
  demonstratedPattern?: TacticPattern;
  lesson?: LessonFinalEvidence;
  /** Secondary raw record retained during a same-identity backup conflict. */
  mergeConflictOf?: string;
};
export type BlunderOccurrence = { timestamp: number; bad: string; gameId?: string; moveNumber?: number; ply?: number };
export type Blunder = {
  id: string;
  fen: string;
  bad: string;
  best: string;
  solved: number;
  starter: boolean;
  title: string;
  lesson?: string;
  timestamp?: number;
  intervalDays?: number;
  nextDueTimestamp?: number;
  pattern?: TacticPattern;
  archived?: boolean;
  deferredUntil?: number;
  lastReviewedAt?: number;
  relearning?: boolean;
  needsTransfer?: boolean;
  sourceGameId?: string;
  moveNumber?: number;
  phase?: "opening" | "middlegame" | "endgame";
  occurrences?: BlunderOccurrence[];
  evaluation?: { depth: number; alternativeDepth: number; complete: boolean };
};
export type SavedGame = {
  id: string;
  date: number;
  pgn: string;
  result: string;
  playerSide: "w" | "b";
  mode?: "play" | "endgame";
  strength?: number;
};
export type PracticeSessionActivity = {
  ref: string;
  status: "planned" | "active" | "completed" | "skipped" | "replaced";
  attemptId?: string;
  completedAt?: number;
};
export type PracticeSession = {
  schemaVersion: 1;
  id: string;
  goal: "adaptive" | "tactics" | "openings" | "visualization" | "calculation" | "endgames" | "study" | "play";
  duration: 5 | 15 | 30 | "open";
  seed: string;
  activities: PracticeSessionActivity[];
  currentIndex: number;
  status: "active" | "completed" | "ended";
  createdAt: number;
  updatedAt: number;
  endingReason?: "no-eligible-activity" | "learner-ended";
};
export type PracticeSkip = { id: string; ref: string; at: number };
export type SaveState = {
  version: 1;
  seededStarter: boolean;
  games: SavedGame[];
  matchMemories: MatchMemory[];
  blunders: Blunder[];
  srs: Record<string, SRS>;
  learning: LearningAttempt[];
  exposures: Record<string, PositionExposure>;
  exposureTrackingStartedAt: number | null;
  activeAttempts: Record<string, ActiveAttempt>;
  lessonCompletions: Record<string, LessonCompletion>;
  /** Optional for backward-compatible v1 backups; never duplicates learning history. */
  practiceSession?: PracticeSession;
  practiceSkips: PracticeSkip[];
  stats: {
    coordinateBest: number;
    colorCorrect: number;
    colorAttempts: number;
    knightSolved: number;
    calcSolved: number;
    masterSolved: number;
  };
  settings: {
    theme: Theme;
    typography: "fraunces" | "mono";
    coords: boolean;
    sound: boolean;
    guidance: boolean;
    language: LessonLanguage;
    largeText: boolean;
    reduceMotion: boolean;
  };
};

export function freshState(): SaveState {
  return {
    version: 1,
    seededStarter: false,
    games: [],
    matchMemories: [],
    blunders: [],
    srs: {},
    learning: [],
    exposures: {},
    exposureTrackingStartedAt: Date.now(),
    activeAttempts: {},
    lessonCompletions: {},
    practiceSkips: [],
    stats: { coordinateBest: 0, colorCorrect: 0, colorAttempts: 0, knightSolved: 0, calcSolved: 0, masterSolved: 0 },
    settings: { theme: "redlight", typography: "fraunces", coords: true, sound: false, guidance: true, language: "en", largeText: false, reduceMotion: false },
  };
}

function normalizeTheme(value: unknown): Theme {
  const legacy = { dark: "indigo", light: "paper" } as const;
  const candidate = String(value) in legacy ? legacy[String(value) as keyof typeof legacy] : String(value);
  if (!(themeIds as readonly string[]).includes(candidate)) throw Error("Invalid theme");
  return candidate as Theme;
}

function optionalNumber(value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER) {
  return value === undefined || (typeof value === "number" && Number.isFinite(value) && value >= min && value <= max);
}

const novelties: Novelty[] = ["exact", "familiar", "new", "unestablished"];
const lessonPools: LessonContext["pool"][] = ["teaching", "cued", "held-out"];
const lessonCues: LessonContext["cueType"][] = ["guided", "motif-cued", "contextually-cued", "neutral-mixed", "familiar-mixed", "open-exploration"];
const familyNovelties: LessonContext["familyNovelty"][] = ["new", "familiar", "unestablished"];
const lessonResolutions: LessonResponse["resolution"][] = ["target", "alternative", "narrow-miss", "unverified"];

function stringArray(value: unknown, limit = 20): value is string[] {
  return Array.isArray(value) && value.length <= limit && value.every((item) => typeof item === "string" && item.length > 0 && item.length <= 200);
}

function validateLessonContext(raw: unknown): LessonContext {
  const context = raw as LessonContext;
  if (!context || typeof context !== "object" || !Number.isInteger(context.contentVersion) || context.contentVersion < 1
    || typeof context.objectiveId !== "string" || !context.objectiveId || context.objectiveId.length > 200
    || !lessonPools.includes(context.pool) || !lessonCues.includes(context.cueType)
    || (context.assessmentEligible !== undefined && typeof context.assessmentEligible !== "boolean")
    || typeof context.positionFamilyId !== "string" || !context.positionFamilyId || context.positionFamilyId.length > 200
    || !novelties.includes(context.novelty) || !familyNovelties.includes(context.familyNovelty)
    || (context.sourceExerciseId !== undefined && (typeof context.sourceExerciseId !== "string" || context.sourceExerciseId.length > 200))) {
    throw Error("Invalid lesson context");
  }
  return {
    ...context,
    // v1 backups predate this field; cue is the only compatible derivation.
    assessmentEligible: context.assessmentEligible ?? !["guided", "open-exploration"].includes(context.cueType),
  };
}

function validateLessonResponse(raw: unknown): LessonResponse {
  const response = raw as LessonResponse;
  if (!response || typeof response !== "object" || !["move", "capture-choice"].includes(response.kind)
    || typeof response.input !== "string" || !response.input || response.input.length > 200
    || typeof response.timestamp !== "number" || !Number.isFinite(response.timestamp) || response.timestamp < 0
    || typeof response.taskSatisfied !== "boolean" || typeof response.objectiveCompleted !== "boolean"
    || !lessonResolutions.includes(response.resolution)
    || (response.demonstratedPattern !== undefined && !(tacticPatterns as readonly string[]).includes(response.demonstratedPattern))
    || !stringArray(response.targetCompetencies) || !stringArray(response.alternativeCompetencies)
    || typeof response.independentEligible !== "boolean" || typeof response.answerRevealedBefore !== "boolean"
    || (response.answerRevealedBefore && response.independentEligible)) {
    throw Error("Invalid lesson response");
  }
  return { ...response, targetCompetencies: [...response.targetCompetencies], alternativeCompetencies: [...response.alternativeCompetencies] };
}

function validateLessonEvidence(raw: unknown): LessonFinalEvidence {
  const evidence = raw as LessonFinalEvidence;
  if (!evidence || typeof evidence !== "object") throw Error("Invalid lesson evidence");
  return {
    context: validateLessonContext(evidence.context),
    response: validateLessonResponse(evidence.response),
    ...(evidence.firstResponse ? { firstResponse: validateLessonResponse(evidence.firstResponse) } : {}),
  };
}

function validateReviewContext(raw: unknown): NonNullable<LessonAttemptState["reviewContext"]> {
  const context = raw as NonNullable<LessonAttemptState["reviewContext"]>;
  const schedule = context?.schedule;
  const numeric = ["attempts", "correctCount", "lapseCount", "intervalDays", "easeFactor", "nextDueTimestamp", "masteryPercent"] as const;
  if (!context || typeof context !== "object" || !schedule || typeof schedule !== "object"
    || !numeric.every((field) => typeof schedule[field] === "number" && Number.isFinite(schedule[field]))
    || !optionalNumber(schedule.lastReviewedAt) || !optionalNumber(schedule.reinforcementCount)
    || (schedule.relearning !== undefined && typeof schedule.relearning !== "boolean")
    || (schedule.lastAttemptId !== undefined && (typeof schedule.lastAttemptId !== "string" || schedule.lastAttemptId.length > 120))
    || !["acquisition", "reinforcement", "delayed", "relearning", "transfer", "gameplay"].includes(context.reviewKind)) {
    throw Error("Invalid lesson review context");
  }
  return { schedule: { ...schedule }, reviewKind: context.reviewKind };
}

function validateLessonState(raw: unknown): LessonAttemptState {
  const lesson = raw as LessonAttemptState;
  if (!lesson || typeof lesson !== "object" || lesson.schemaVersion !== 1 || !(lessonPhases as readonly string[]).includes(lesson.phase)
    || (lesson.resumePhase !== undefined && (!(lessonPhases as readonly string[]).includes(lesson.resumePhase) || ["completed", "interrupted"].includes(lesson.resumePhase)))
    || (lesson.finalOutcome !== undefined && !(attemptOutcomes as readonly string[]).includes(lesson.finalOutcome))
    || !optionalNumber(lesson.finalizedAt) || typeof lesson.reflectionSeen !== "boolean"
    || (lesson.contextConflict !== undefined && typeof lesson.contextConflict !== "boolean")
    || (lesson.responseConflict !== undefined && typeof lesson.responseConflict !== "boolean")
    || ((lesson.finalizedAt === undefined) !== (lesson.finalOutcome === undefined))
    || (lesson.finalizedAt !== undefined && !lesson.latestResponse && !lesson.firstResponse)
    || (["reflection", "completed"].includes(lesson.phase) && lesson.finalizedAt === undefined)) {
    throw Error("Invalid lesson attempt state");
  }
  return {
    ...lesson,
    context: validateLessonContext(lesson.context),
    ...(lesson.firstResponse ? { firstResponse: validateLessonResponse(lesson.firstResponse) } : {}),
    ...(lesson.latestResponse ? { latestResponse: validateLessonResponse(lesson.latestResponse) } : {}),
    ...(lesson.reviewContext ? { reviewContext: validateReviewContext(lesson.reviewContext) } : {}),
  };
}

function validateLessonCompletions(value: unknown) {
  const completions: Record<string, LessonCompletion> = {};
  if (value === undefined) return completions;
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length > 5000) throw Error("Invalid lesson completions");
  for (const [id, raw] of Object.entries(value)) {
    const completion = raw as LessonCompletion;
    if (!completion || completion.id !== id || id.length > 160 || typeof completion.attemptId !== "string" || completion.attemptId.length > 120
      || typeof completion.exerciseId !== "string" || completion.exerciseId.length > 200
      || typeof completion.completedAt !== "number" || !Number.isFinite(completion.completedAt) || completion.completedAt < 0) {
      throw Error("Invalid lesson completion");
    }
    completions[id] = { ...completion };
  }
  return completions;
}

function validateLearning(value: unknown): LearningAttempt[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 5000) throw Error("Invalid learning history");
  return value.map((raw: unknown) => {
    const attempt = raw as LearningAttempt;
    if (!attempt || typeof attempt.id !== "string" || attempt.id.length > 200 || typeof attempt.key !== "string" || attempt.key.length > 200 || typeof attempt.correct !== "boolean" || typeof attempt.timestamp !== "number" || !Number.isFinite(attempt.timestamp) || attempt.timestamp < 0 || !(learningAreas as readonly string[]).includes(attempt.area)) throw Error("Invalid learning attempt");
    if (attempt.outcome !== undefined && !(attemptOutcomes as readonly string[]).includes(attempt.outcome)) throw Error("Invalid learning outcome");
    for (const field of ["sessionId", "exerciseId", "positionId", "sourceExerciseId", "mergeConflictOf"] as const) {
      if (attempt[field] !== undefined && (typeof attempt[field] !== "string" || attempt[field]!.length > 200)) throw Error("Invalid learning identity");
    }
    if (!optionalNumber(attempt.startedAt) || !optionalNumber(attempt.finalizedAt) || !optionalNumber(attempt.responseTimeMs, 0, 86_400_000) || !optionalNumber(attempt.hintLevel, 0, 5) || !optionalNumber(attempt.incorrectAttempts, 0, 1000) || !optionalNumber(attempt.invalidAttempts, 0, 1000) || !optionalNumber(attempt.reviewDueTimestamp) || !optionalNumber(attempt.previousReviewedAt)) throw Error("Invalid learning evidence");
    if (attempt.answerRevealed !== undefined && typeof attempt.answerRevealed !== "boolean") throw Error("Invalid answer exposure");
    if (attempt.demonstratedPattern !== undefined && !(tacticPatterns as readonly string[]).includes(attempt.demonstratedPattern)) throw Error("Invalid demonstrated pattern");
    return { ...attempt, ...(attempt.lesson ? { lesson: validateLessonEvidence(attempt.lesson) } : {}) };
  });
}

function validateExposures(value: unknown) {
  const exposures: Record<string, PositionExposure> = {};
  if (value === undefined) return exposures;
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length > 10000) throw Error("Invalid exposure history");
  for (const [key, raw] of Object.entries(value)) {
    const exposure = raw as PositionExposure;
    if (!exposure || exposure.positionId !== key || positionIdentity(key) !== key || !Array.isArray(exposure.exerciseIds) || !Array.isArray(exposure.sources) || exposure.exerciseIds.length > 100 || exposure.sources.length > 10 || exposure.exerciseIds.some((id) => typeof id !== "string" || id.length > 200) || exposure.sources.some((source) => !["lesson", "puzzle", "game", "reveal", "transfer"].includes(source)) || !optionalNumber(exposure.firstSeenAt) || !optionalNumber(exposure.lastSeenAt)) throw Error("Invalid position exposure");
    exposures[key] = { ...exposure, exerciseIds: [...exposure.exerciseIds], sources: [...exposure.sources] as ExposureSource[] };
  }
  return exposures;
}

function validateActiveAttempts(value: unknown) {
  const attempts: Record<string, ActiveAttempt> = {};
  if (value === undefined) return attempts;
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length > 100) throw Error("Invalid active attempts");
  for (const [key, raw] of Object.entries(value)) {
    const attempt = raw as ActiveAttempt;
    if (!attempt || typeof attempt.id !== "string" || !attempt.id || attempt.id.length > 120
      || typeof attempt.exerciseId !== "string" || !attempt.exerciseId || attempt.exerciseId.length > 200
      || (attempt.positionId !== undefined && (typeof attempt.positionId !== "string" || attempt.positionId.length > 200))
      || !optionalNumber(attempt.startedAt) || !Number.isInteger(attempt.hintLevel) || attempt.hintLevel < 0 || attempt.hintLevel > 5
      || typeof attempt.answerRevealed !== "boolean" || !Number.isInteger(attempt.incorrectAttempts) || attempt.incorrectAttempts < 0
      || !Number.isInteger(attempt.invalidAttempts) || attempt.invalidAttempts < 0 || !["active", "completed"].includes(attempt.status)
      || (attempt.priorOutcome !== undefined && !(attemptOutcomes as readonly string[]).includes(attempt.priorOutcome))
      || (attempt.lesson !== undefined && key !== `lesson:${attempt.exerciseId}`)) throw Error("Invalid active attempt");
    attempts[key] = { ...attempt, ...(attempt.lesson ? { lesson: validateLessonState(attempt.lesson) } : {}) };
  }
  return attempts;
}

function validatePracticeSkips(value: unknown): PracticeSkip[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 100) throw Error("Invalid practice skips");
  return value.map((raw) => {
    const skip = raw as PracticeSkip;
    if (!skip || typeof skip.id !== "string" || !skip.id || skip.id.length > 240
      || typeof skip.ref !== "string" || !skip.ref || skip.ref.length > 240
      || !optionalNumber(skip.at)) throw Error("Invalid practice skip");
    return { ...skip };
  });
}

function validatePracticeSession(value: unknown): PracticeSession | undefined {
  if (value === undefined) return undefined;
  const session = value as PracticeSession;
  const goals = ["adaptive", "tactics", "openings", "visualization", "calculation", "endgames", "study", "play"];
  if (!session || typeof session !== "object" || session.schemaVersion !== 1
    || typeof session.id !== "string" || !session.id || session.id.length > 160
    || !goals.includes(session.goal) || ![5, 15, 30, "open"].includes(session.duration)
    || typeof session.seed !== "string" || session.seed.length > 160
    || !Array.isArray(session.activities) || session.activities.length > 20
    || !Number.isInteger(session.currentIndex) || session.currentIndex < 0 || session.currentIndex > session.activities.length
    || !["active", "completed", "ended"].includes(session.status)
    || !optionalNumber(session.createdAt) || !optionalNumber(session.updatedAt)
    || (session.endingReason !== undefined && !["no-eligible-activity", "learner-ended"].includes(session.endingReason))
    || (session.status === "active" && session.currentIndex >= session.activities.length)) throw Error("Invalid practice session");
  const refs = new Set<string>();
  session.activities = session.activities.map((raw) => {
    const activity = raw as PracticeSessionActivity;
    if (!activity || typeof activity.ref !== "string" || !activity.ref || activity.ref.length > 240 || refs.has(activity.ref)
      || !["planned", "active", "completed", "skipped", "replaced"].includes(activity.status)
      || (activity.attemptId !== undefined && (typeof activity.attemptId !== "string" || activity.attemptId.length > 120))
      || !optionalNumber(activity.completedAt)) throw Error("Invalid practice session activity");
    refs.add(activity.ref);
    return { ...activity };
  });
  return { ...session };
}

export function validateSave(data: unknown): SaveState {
  return checkSave(data).state;
}

// Each pass builds a fresh index of chess facts in this snapshot only. No IDs,
// mutable input records or scores are trusted. Backups and reads start cold.
type CheckedChess = {
  games: Set<string>;
  histories: Map<string, MoveRecord[]>;
  lines: Map<string, string[]>;
};

function checkSave(data: unknown, previous?: CheckedChess) {
  const checked: CheckedChess = { games: new Set(), histories: new Map(), lines: new Map() };
  const replay: typeof replayChess = {
    history(pgn) {
      const moves = checked.histories.get(pgn) ?? previous?.histories.get(pgn) ?? replayChess.history(pgn);
      checked.histories.set(pgn, moves);
      checked.games.add(pgn);
      return moves;
    },
    line(fen, moves) {
      // Both inputs have already been checked as strings, so this exact tuple
      // distinguishes move boundaries as well as positions without any hashing.
      const key = JSON.stringify([fen, ...moves]);
      const san = checked.lines.get(key) ?? previous?.lines.get(key) ?? replayChess.line(fen, moves);
      checked.lines.set(key, san);
      return san;
    },
  };
  if (!data || typeof data !== "object") throw Error("Backup must be a JSON object");
  const x = data as Record<string, unknown>;
  if (x.version !== 1) throw Error("Unsupported backup version");
  const p = freshState();
  if (x.seededStarter !== undefined && typeof x.seededStarter !== "boolean") throw Error("Invalid starter seeding flag");
  p.seededStarter = x.seededStarter === true;

  if (!Array.isArray(x.games) || x.games.length > 2000) throw Error("Invalid games list");
  // Reviewed games need their moves, ordinary games need just a legality check.
  p.matchMemories = validateMatchMemories(x.matchMemories, replay);
  p.games = x.games.map((raw: unknown) => {
    const g = raw as SavedGame;
    if (!g || typeof g.id !== "string" || typeof g.pgn !== "string" || typeof g.date !== "number" || !["w", "b"].includes(g.playerSide) || typeof g.result !== "string" || (g.mode !== undefined && !["play", "endgame"].includes(g.mode)) || (g.strength !== undefined && (!Number.isInteger(g.strength) || g.strength < 1 || g.strength > 6))) throw Error("Invalid game");
    if (!checked.games.has(g.pgn) && !previous?.games.has(g.pgn)) replayChess.history(g.pgn);
    checked.games.add(g.pgn);
    return { ...g };
  });

  if (!Array.isArray(x.blunders) || x.blunders.length > 3000) throw Error("Invalid blunders");
  p.blunders = x.blunders.map((raw: unknown) => {
    const b = raw as Blunder;
    if (!b || typeof b.id !== "string" || typeof b.fen !== "string" || typeof b.best !== "string" || typeof b.bad !== "string" || !Number.isInteger(b.solved) || b.solved < 0 || typeof b.starter !== "boolean" || typeof b.title !== "string" || (b.lesson !== undefined && (typeof b.lesson !== "string" || b.lesson.length > 1200)) || !optionalNumber(b.intervalDays, 0, 365) || !optionalNumber(b.nextDueTimestamp) || (b.pattern !== undefined && !(tacticPatterns as readonly string[]).includes(b.pattern)) || !optionalNumber(b.deferredUntil) || !optionalNumber(b.lastReviewedAt) || !optionalNumber(b.moveNumber, 1, 1000) || (b.archived !== undefined && typeof b.archived !== "boolean") || (b.relearning !== undefined && typeof b.relearning !== "boolean") || (b.needsTransfer !== undefined && typeof b.needsTransfer !== "boolean") || (b.phase !== undefined && !["opening", "middlegame", "endgame"].includes(b.phase))) throw Error("Invalid blunder");
    if (b.occurrences !== undefined && (!Array.isArray(b.occurrences) || b.occurrences.length > 1000 || b.occurrences.some((item) => !item || !optionalNumber(item.timestamp) || typeof item.bad !== "string" || (item.gameId !== undefined && (typeof item.gameId !== "string" || item.gameId.length > 160)) || !optionalNumber(item.moveNumber, 1, 1000) || !optionalNumber(item.ply, 1, 2000)))) throw Error("Invalid blunder occurrences");
    if (b.evaluation !== undefined && (!optionalNumber(b.evaluation.depth, 0, 99) || !optionalNumber(b.evaluation.alternativeDepth, 0, 99) || typeof b.evaluation.complete !== "boolean")) throw Error("Invalid blunder evaluation");
    replay.line(b.fen, [b.best]);
    replay.line(b.fen, [b.bad]);
    return { ...b };
  });

  if (!x.srs || typeof x.srs !== "object" || Array.isArray(x.srs)) throw Error("Invalid SRS progress");
  p.srs = {};
  for (const [key, value] of Object.entries(x.srs)) {
    const v = value as SRS;
    if (!isValidSrsKey(key) || !v || typeof v !== "object" || !["attempts", "correctCount", "lapseCount", "intervalDays", "easeFactor", "nextDueTimestamp", "masteryPercent"].every((field) => typeof (v as unknown as Record<string, unknown>)[field] === "number" && Number.isFinite((v as unknown as Record<string, number>)[field]))) throw Error("Invalid SRS record");
    if (!optionalNumber(v.lastReviewedAt) || !optionalNumber(v.reinforcementCount) || (v.relearning !== undefined && typeof v.relearning !== "boolean")
      || (v.lastAttemptId !== undefined && (typeof v.lastAttemptId !== "string" || !v.lastAttemptId || v.lastAttemptId.length > 120))) throw Error("Invalid review history");
    p.srs[key] = { ...v };
  }

  p.learning = validateLearning(x.learning);
  p.exposures = validateExposures(x.exposures);
  if (x.exposureTrackingStartedAt === undefined || x.exposureTrackingStartedAt === null) p.exposureTrackingStartedAt = null;
  else if (optionalNumber(x.exposureTrackingStartedAt)) p.exposureTrackingStartedAt = x.exposureTrackingStartedAt as number;
  else throw Error("Invalid exposure tracking date");
  p.activeAttempts = validateActiveAttempts(x.activeAttempts);
  p.lessonCompletions = validateLessonCompletions(x.lessonCompletions);
  const practiceSession = validatePracticeSession(x.practiceSession);
  if (practiceSession) p.practiceSession = practiceSession;
  else delete p.practiceSession;
  p.practiceSkips = validatePracticeSkips(x.practiceSkips);
  if (!x.stats || typeof x.stats !== "object") throw Error("Missing stats");
  for (const key of Object.keys(p.stats) as (keyof SaveState["stats"])[]) {
    const value = (x.stats as Record<string, unknown>)[key];
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) throw Error("Invalid stats");
    p.stats[key] = value;
  }

  if (!x.settings || typeof x.settings !== "object") throw Error("Missing settings");
  const settings = x.settings as Record<string, unknown>;
  if (settings.typography !== undefined && settings.typography !== "fraunces" && settings.typography !== "mono") throw Error("Invalid typography");
  if (typeof settings.coords !== "boolean" || typeof settings.sound !== "boolean" || (settings.guidance !== undefined && typeof settings.guidance !== "boolean") || (settings.language !== undefined && !(lessonLanguages as readonly string[]).includes(String(settings.language))) || (settings.largeText !== undefined && typeof settings.largeText !== "boolean") || (settings.reduceMotion !== undefined && typeof settings.reduceMotion !== "boolean")) throw Error("Invalid settings");
  p.settings = {
    theme: normalizeTheme(settings.theme),
    typography: settings.typography === "mono" ? "mono" : "fraunces",
    coords: settings.coords,
    sound: settings.sound,
    guidance: settings.guidance !== false,
    language: (lessonLanguages as readonly string[]).includes(String(settings.language)) ? settings.language as LessonLanguage : "en",
    largeText: settings.largeText === true,
    reduceMotion: settings.reduceMotion === true,
  };
  return { state: p, checked };
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value as Record<string, unknown>).filter(([, item]) => item !== undefined).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => `${JSON.stringify(key)}:${stableJson(item)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function evidenceHash(value: unknown) {
  const text = stableJson(value);
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

const outcomeStrength: Record<AttemptOutcome, number> = {
  invalid: 0,
  skipped: 1,
  unverified: 2,
  revealed: 3,
  unsuccessful: 4,
  assisted: 5,
  corrected: 6,
  independent: 7,
};

function attemptOutcome(attempt: LearningAttempt): AttemptOutcome {
  if (attempt.outcome) return attempt.outcome;
  if (attempt.key.endsWith("#assisted")) return "assisted";
  return attempt.correct ? "unverified" : "unsuccessful";
}

function weakerOutcome(a: AttemptOutcome, b: AttemptOutcome) {
  return outcomeStrength[a] <= outcomeStrength[b] ? a : b;
}

/** Same-ID contradictions retain the non-selected raw record outside aggregate evidence. */
function mergeLearning(current: LearningAttempt[], imported: LearningAttempt[]) {
  const records = new Map(current.map((attempt) => [attempt.id, structuredClone(attempt)]));
  for (const raw of imported) {
    const incoming = structuredClone(raw);
    const existing = records.get(incoming.id);
    if (!existing) {
      records.set(incoming.id, incoming);
      continue;
    }
    if (stableJson(existing) === stableJson(incoming)) continue;
    const existingOutcome = attemptOutcome(existing);
    const incomingOutcome = attemptOutcome(incoming);
    const selected = existingOutcome === incomingOutcome
      ? (stableJson(existing) <= stableJson(incoming) ? existing : incoming)
      : outcomeStrength[existingOutcome] <= outcomeStrength[incomingOutcome] ? existing : incoming;
    const other = selected === existing ? incoming : existing;
    const conflictId = `${incoming.id}:conflict:${evidenceHash(other)}`;
    records.set(incoming.id, selected);
    if (!records.has(conflictId)) records.set(conflictId, { ...other, id: conflictId, mergeConflictOf: incoming.id });
  }
  return [...records.values()];
}

function mergeSrs(current: Record<string, SRS>, imported: Record<string, SRS>) {
  const records: Record<string, SRS> = structuredClone(current);
  for (const [key, incoming] of Object.entries(imported)) {
    const existing = records[key];
    if (!existing) {
      records[key] = structuredClone(incoming);
      continue;
    }
    const sameAttempt = existing.lastAttemptId !== undefined && existing.lastAttemptId === incoming.lastAttemptId;
    const selected = incoming.attempts !== existing.attempts
      ? (incoming.attempts > existing.attempts ? incoming : existing)
      : sameAttempt && incoming.correctCount !== existing.correctCount
        ? (incoming.correctCount < existing.correctCount ? incoming : existing)
        : sameAttempt && incoming.masteryPercent !== existing.masteryPercent
          ? (incoming.masteryPercent < existing.masteryPercent ? incoming : existing)
          : ((incoming.lastReviewedAt || 0) > (existing.lastReviewedAt || 0) ? incoming : existing);
    const other = selected === incoming ? existing : incoming;
    records[key] = { ...selected, ...(selected.lastAttemptId || other.lastAttemptId ? { lastAttemptId: selected.lastAttemptId || other.lastAttemptId } : {}) };
  }
  return records;
}

function responseEarlier(a: LessonResponse, b: LessonResponse) {
  return a.timestamp === b.timestamp ? (stableJson(a) <= stableJson(b) ? a : b) : a.timestamp < b.timestamp ? a : b;
}

const phaseProgress: Record<LessonAttemptState["phase"], number> = {
  observation: 0,
  explanation: 1,
  experiment: 2,
  contrast: 3,
  application: 4,
  assessment: 4,
  reflection: 5,
  completed: 6,
  interrupted: 4.5,
};

function mergeLessonAttempts(existing: ActiveAttempt, incoming: ActiveAttempt): ActiveAttempt {
  if (existing.id !== incoming.id) return structuredClone(incoming.startedAt > existing.startedAt ? incoming : existing);
  const a = structuredClone(existing);
  const b = structuredClone(incoming);
  const aLesson = a.lesson!;
  const bLesson = b.lesson!;
  const contextConflict = stableJson(aLesson.context) !== stableJson(bLesson.context) || aLesson.contextConflict || bLesson.contextConflict;
  const selected = (aLesson.finalizedAt !== undefined) !== (bLesson.finalizedAt !== undefined)
    ? (aLesson.finalizedAt !== undefined ? a : b)
    : phaseProgress[aLesson.phase] === phaseProgress[bLesson.phase]
      ? (stableJson(a) <= stableJson(b) ? a : b)
      : phaseProgress[aLesson.phase] > phaseProgress[bLesson.phase] ? a : b;
  const merged = structuredClone(selected);
  const lesson = merged.lesson!;
  merged.hintLevel = Math.max(a.hintLevel, b.hintLevel);
  merged.incorrectAttempts = Math.max(a.incorrectAttempts, b.incorrectAttempts);
  merged.invalidAttempts = Math.max(a.invalidAttempts, b.invalidAttempts);
  merged.priorOutcome = a.priorOutcome && b.priorOutcome ? weakerOutcome(a.priorOutcome, b.priorOutcome) : a.priorOutcome || b.priorOutcome;
  lesson.reflectionSeen = aLesson.reflectionSeen || bLesson.reflectionSeen;

  const firstOwners = [a, b].filter((attempt) => attempt.lesson!.firstResponse);
  const firstOwner = firstOwners.length ? firstOwners.reduce((left, right) =>
    responseEarlier(left.lesson!.firstResponse!, right.lesson!.firstResponse!) === left.lesson!.firstResponse ? left : right) : undefined;
  const firstResponse = firstOwner?.lesson!.firstResponse;
  const responseConflict = aLesson.responseConflict || bLesson.responseConflict
    || (!!aLesson.firstResponse && !!bLesson.firstResponse && stableJson(aLesson.firstResponse) !== stableJson(bLesson.firstResponse))
    || (!!aLesson.finalOutcome && !!bLesson.finalOutcome && aLesson.finalOutcome !== bLesson.finalOutcome);
  lesson.firstResponse = firstResponse;
  lesson.reviewContext = structuredClone(firstOwner?.lesson!.reviewContext || aLesson.reviewContext || bLesson.reviewContext);
  lesson.responseConflict = responseConflict || undefined;

  if (contextConflict) {
    merged.status = "completed";
    merged.answerRevealed = a.answerRevealed || b.answerRevealed;
    lesson.phase = "interrupted";
    lesson.resumePhase = undefined;
    lesson.contextConflict = true;
    return merged;
  }

  const finalized = [a, b].filter((attempt) => attempt.lesson!.finalizedAt !== undefined);
  if (finalized.length) {
    const final = finalized.reduce((left, right) => outcomeStrength[left.lesson!.finalOutcome!] <= outcomeStrength[right.lesson!.finalOutcome!] ? left : right);
    const finalLesson = final.lesson!;
    const finalResponse = finalLesson.latestResponse || finalLesson.firstResponse;
    merged.status = "completed";
    lesson.finalOutcome = finalized.map((attempt) => attempt.lesson!.finalOutcome!).reduce(weakerOutcome);
    lesson.finalizedAt = Math.min(...finalized.map((attempt) => attempt.lesson!.finalizedAt!));
    lesson.firstResponse = finalLesson.firstResponse || finalResponse;
    lesson.latestResponse = finalResponse;
    lesson.reviewContext = structuredClone(finalLesson.reviewContext || lesson.reviewContext);
    const abandoned = finalized.some((attempt) => attempt.status === "completed" && attempt.lesson!.phase === "interrupted");
    lesson.phase = abandoned ? "interrupted" : aLesson.phase === "completed" || bLesson.phase === "completed" ? "completed" : "reflection";
    lesson.resumePhase = undefined;
    // Post-final reveal/explanation flags are not pre-response assistance.
    merged.answerRevealed = finalResponse?.answerRevealedBefore || false;
    return merged;
  }

  const latestResponses = [aLesson.latestResponse, bLesson.latestResponse].filter((item): item is LessonResponse => !!item);
  lesson.latestResponse = latestResponses.length ? latestResponses.reduce((left, right) => left.timestamp >= right.timestamp ? left : right) : undefined;
  merged.answerRevealed = a.answerRevealed || b.answerRevealed;
  const abandoned = [a, b].some((attempt) => attempt.status === "completed" && attempt.lesson!.phase === "interrupted");
  if (abandoned) {
    merged.status = "completed";
    lesson.phase = "interrupted";
    lesson.resumePhase = undefined;
  } else {
    merged.status = "active";
  }
  return merged;
}

/** Merge v1 backups without discarding either side's position or attempt context. */
export function mergeSaveStates(current: SaveState, imported: SaveState): SaveState {
  const games = new Map(current.games.map((game) => [game.id, game]));
  const memories = new Map(current.matchMemories.map((memory) => [memory.id, memory]));
  const blunders = new Map(current.blunders.map((blunder) => [blunder.id, blunder]));
  const learning = mergeLearning(current.learning, imported.learning);
  for (const game of imported.games) games.set(game.id, game);
  for (const memory of imported.matchMemories) {
    const existing = memories.get(memory.id);
    if (!existing || memory.updatedAt > existing.updatedAt) memories.set(memory.id, memory);
  }
  for (const blunder of imported.blunders) blunders.set(blunder.id, blunder);

  const exposures: Record<string, PositionExposure> = {};
  for (const source of [current.exposures, imported.exposures]) {
    for (const [positionId, incoming] of Object.entries(source)) {
      const existing = exposures[positionId];
      exposures[positionId] = existing ? {
        positionId,
        exerciseIds: [...new Set([...existing.exerciseIds, ...incoming.exerciseIds])],
        sources: [...new Set([...existing.sources, ...incoming.sources])],
        firstSeenAt: Math.min(existing.firstSeenAt, incoming.firstSeenAt),
        lastSeenAt: Math.max(existing.lastSeenAt, incoming.lastSeenAt),
      } : { ...incoming, exerciseIds: [...incoming.exerciseIds], sources: [...incoming.sources] };
    }
  }

  const activeAttempts = structuredClone(current.activeAttempts);
  for (const [key, raw] of Object.entries(imported.activeAttempts)) {
    const incoming = structuredClone(raw);
    const existing = activeAttempts[key];
    if (!existing) activeAttempts[key] = incoming;
    else if (existing.lesson && incoming.lesson) activeAttempts[key] = mergeLessonAttempts(existing, incoming);
    else {
      const selected = incoming.startedAt > existing.startedAt ? incoming : existing;
      const other = selected === incoming ? existing : incoming;
      activeAttempts[key] = {
        ...selected,
        hintLevel: Math.max(existing.hintLevel, incoming.hintLevel),
        answerRevealed: existing.answerRevealed || incoming.answerRevealed,
        incorrectAttempts: Math.max(existing.incorrectAttempts, incoming.incorrectAttempts),
        invalidAttempts: Math.max(existing.invalidAttempts, incoming.invalidAttempts),
        priorOutcome: selected.priorOutcome || other.priorOutcome,
        status: existing.status === "active" || incoming.status === "active" ? "active" : "completed",
      };
    }
  }
  // A durable final event outranks either mutable active projection. Keep an
  // existing terminal interruption, but never splice in a different response.
  for (const attempt of Object.values(activeAttempts)) {
    if (!attempt.lesson) continue;
    const final = learning.find((item) => item.id === `attempt:${attempt.id}:final` && item.lesson);
    if (!final?.lesson) continue;
    const response = structuredClone(final.lesson.response);
    attempt.status = "completed";
    attempt.answerRevealed = response.answerRevealedBefore;
    attempt.lesson.context = structuredClone(final.lesson.context);
    attempt.lesson.firstResponse = structuredClone(final.lesson.firstResponse || response);
    attempt.lesson.latestResponse = response;
    attempt.lesson.finalOutcome = final.outcome || attempt.lesson.finalOutcome || "unverified";
    attempt.lesson.finalizedAt = final.finalizedAt ?? attempt.lesson.finalizedAt ?? final.timestamp;
    attempt.lesson.phase = attempt.lesson.phase === "interrupted" ? "interrupted"
      : attempt.lesson.phase === "completed" ? "completed" : "reflection";
    attempt.lesson.resumePhase = undefined;
  }

  const lessonCompletions = structuredClone(current.lessonCompletions);
  for (const [id, incoming] of Object.entries(imported.lessonCompletions)) {
    const existing = lessonCompletions[id];
    lessonCompletions[id] = existing ? { ...incoming, completedAt: Math.min(existing.completedAt, incoming.completedAt) } : structuredClone(incoming);
  }
  const exposureTrackingStartedAt = current.exposureTrackingStartedAt === null || imported.exposureTrackingStartedAt === null
    ? null
    : Math.min(current.exposureTrackingStartedAt, imported.exposureTrackingStartedAt);
  const stats = { ...current.stats };
  for (const key of Object.keys(stats) as (keyof SaveState["stats"])[]) stats[key] = Math.max(stats[key], imported.stats[key]);
  return validateSave({
    ...current,
    seededStarter: current.seededStarter || imported.seededStarter,
    games: [...games.values()],
    matchMemories: [...memories.values()].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, MAX_MATCH_MEMORIES),
    blunders: [...blunders.values()],
    learning: learning.sort((a, b) => b.timestamp - a.timestamp).slice(0, 5000),
    srs: mergeSrs(current.srs, imported.srs),
    exposures: Object.fromEntries(Object.entries(exposures).sort((a, b) => b[1].lastSeenAt - a[1].lastSeenAt).slice(0, 10000)),
    exposureTrackingStartedAt,
    activeAttempts: Object.fromEntries(Object.entries(activeAttempts).sort((a, b) => b[1].startedAt - a[1].startedAt).slice(0, 100)),
    lessonCompletions,
    practiceSession: !current.practiceSession ? imported.practiceSession : !imported.practiceSession ? current.practiceSession
      : imported.practiceSession.updatedAt > current.practiceSession.updatedAt ? imported.practiceSession : current.practiceSession,
    practiceSkips: [...new Map([...current.practiceSkips, ...imported.practiceSkips].map((item) => [item.id, item])).values()]
      .sort((a, b) => b.at - a.at).slice(0, 100),
    stats,
    settings: current.settings,
  });
}

export class LocalDatabase {
  private db: IDBDatabase | null = null;
  private checked?: CheckedChess;
  async open(): Promise<void> {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open("zen-chess-lab", 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains("state")) req.result.createObjectStore("state");
      };
      req.onsuccess = () => { this.db = req.result; this.checked = undefined; resolve(); };
      req.onerror = () => reject(req.error);
    });
  }
  async read(): Promise<SaveState> {
    const db = this.db;
    if (!db) throw Error("Database not opened");
    return new Promise((resolve, reject) => {
      const tx = db.transaction("state", "readonly");
      const req = tx.objectStore("state").get("current");
      req.onsuccess = () => {
        try {
          const result = req.result ? checkSave(req.result) : undefined;
          if (this.db === db) this.checked = result?.checked;
          resolve(result?.state ?? freshState());
        } catch (error) { reject(error); }
      };
      req.onerror = () => reject(req.error);
    });
  }
  async write(state: SaveState): Promise<void> {
    const db = this.db;
    if (!db) throw Error("Database not opened");
    const { state: valid, checked } = checkSave(state, this.checked);
    return new Promise((resolve, reject) => {
      const tx = db.transaction("state", "readwrite");
      tx.objectStore("state").put(valid, "current");
      tx.oncomplete = () => {
        if (this.db === db) this.checked = checked;
        resolve();
      };
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }
  async reset() { await this.write(freshState()); }
  async close() { this.db?.close(); this.db = null; this.checked = undefined; }
}
