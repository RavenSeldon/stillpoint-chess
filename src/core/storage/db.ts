import { Chess } from "../chess/Chess.js";
import type { SRS } from "../srs/scheduler.js";
import { lessonLanguages, type LessonLanguage } from "../learning/languages.js";
import {
  attemptOutcomes,
  type ActiveAttempt,
  type AttemptOutcome,
  type Novelty,
  type ReviewKind,
  type TransferType,
  type VerificationStatus,
} from "../learning/attempts.js";
import { positionIdentity, type ExposureSource, type PositionExposure } from "../learning/exposure.js";
import { tacticPatterns, type TacticPattern } from "../learning/patterns.js";
import { MAX_MATCH_MEMORIES, validateMatchMemories, type MatchMemory } from "../coach/review.js";

export const themeIds = ["indigo", "paper", "forest", "ember"] as const;
export type Theme = typeof themeIds[number];
export const learningAreas = ["play", "openings", "tactics", "visualization", "calculation", "endgames", "study"] as const;
export type LearningArea = typeof learningAreas[number];
export type LearningAttempt = {
  id: string;
  area: LearningArea;
  /** Legacy display/aggregate field; outcome is authoritative when present. */
  correct: boolean;
  timestamp: number;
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
  engineVerification?: VerificationStatus;
  reviewKind?: ReviewKind;
  novelty?: Novelty;
  transferType?: TransferType;
  sourceExerciseId?: string;
  /** Rule-verified motif actually demonstrated by the submitted move. */
  demonstratedPattern?: TacticPattern;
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
    stats: { coordinateBest: 0, colorCorrect: 0, colorAttempts: 0, knightSolved: 0, calcSolved: 0, masterSolved: 0 },
    settings: { theme: "indigo", coords: true, sound: false, guidance: true, language: "en", largeText: false, reduceMotion: false },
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

function validateLearning(value: unknown): LearningAttempt[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 5000) throw Error("Invalid learning history");
  return value.map((raw: unknown) => {
    const attempt = raw as LearningAttempt;
    if (!attempt || typeof attempt.id !== "string" || attempt.id.length > 160 || typeof attempt.key !== "string" || attempt.key.length > 200 || typeof attempt.correct !== "boolean" || typeof attempt.timestamp !== "number" || !Number.isFinite(attempt.timestamp) || attempt.timestamp < 0 || !(learningAreas as readonly string[]).includes(attempt.area)) throw Error("Invalid learning attempt");
    if (attempt.outcome !== undefined && !(attemptOutcomes as readonly string[]).includes(attempt.outcome)) throw Error("Invalid learning outcome");
    for (const field of ["sessionId", "exerciseId", "positionId", "sourceExerciseId"] as const) {
      if (attempt[field] !== undefined && (typeof attempt[field] !== "string" || attempt[field]!.length > 200)) throw Error("Invalid learning identity");
    }
    if (!optionalNumber(attempt.startedAt) || !optionalNumber(attempt.responseTimeMs, 0, 86_400_000) || !optionalNumber(attempt.hintLevel, 0, 5) || !optionalNumber(attempt.incorrectAttempts, 0, 1000)) throw Error("Invalid learning evidence");
    if (attempt.answerRevealed !== undefined && typeof attempt.answerRevealed !== "boolean") throw Error("Invalid answer exposure");
    if (attempt.demonstratedPattern !== undefined && !(tacticPatterns as readonly string[]).includes(attempt.demonstratedPattern)) throw Error("Invalid demonstrated pattern");
    return { ...attempt };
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
    if (!attempt || attempt.id.length > 160 || typeof attempt.id !== "string" || typeof attempt.exerciseId !== "string" || attempt.exerciseId.length > 200 || !optionalNumber(attempt.startedAt) || !Number.isInteger(attempt.hintLevel) || attempt.hintLevel < 0 || attempt.hintLevel > 5 || typeof attempt.answerRevealed !== "boolean" || !Number.isInteger(attempt.incorrectAttempts) || !Number.isInteger(attempt.invalidAttempts) || !["active", "completed"].includes(attempt.status) || (attempt.priorOutcome !== undefined && !(attemptOutcomes as readonly string[]).includes(attempt.priorOutcome))) throw Error("Invalid active attempt");
    attempts[key] = { ...attempt };
  }
  return attempts;
}

export function validateSave(data: unknown): SaveState {
  if (!data || typeof data !== "object") throw Error("Backup must be a JSON object");
  const x = data as Record<string, unknown>;
  if (x.version !== 1) throw Error("Unsupported backup version");
  const p = freshState();
  if (x.seededStarter !== undefined && typeof x.seededStarter !== "boolean") throw Error("Invalid starter seeding flag");
  p.seededStarter = x.seededStarter === true;

  if (!Array.isArray(x.games) || x.games.length > 2000) throw Error("Invalid games list");
  p.games = x.games.map((raw: unknown) => {
    const g = raw as SavedGame;
    if (!g || typeof g.id !== "string" || typeof g.pgn !== "string" || typeof g.date !== "number" || !["w", "b"].includes(g.playerSide) || typeof g.result !== "string" || (g.mode !== undefined && !["play", "endgame"].includes(g.mode)) || (g.strength !== undefined && (!Number.isInteger(g.strength) || g.strength < 1 || g.strength > 6))) throw Error("Invalid game");
    new Chess().loadPgn(g.pgn);
    return { ...g };
  });
  p.matchMemories = validateMatchMemories(x.matchMemories);

  if (!Array.isArray(x.blunders) || x.blunders.length > 3000) throw Error("Invalid blunders");
  p.blunders = x.blunders.map((raw: unknown) => {
    const b = raw as Blunder;
    if (!b || typeof b.id !== "string" || typeof b.fen !== "string" || typeof b.best !== "string" || typeof b.bad !== "string" || !Number.isInteger(b.solved) || b.solved < 0 || typeof b.starter !== "boolean" || typeof b.title !== "string" || (b.lesson !== undefined && (typeof b.lesson !== "string" || b.lesson.length > 1200)) || !optionalNumber(b.intervalDays, 0, 365) || !optionalNumber(b.nextDueTimestamp) || (b.pattern !== undefined && !(tacticPatterns as readonly string[]).includes(b.pattern)) || !optionalNumber(b.deferredUntil) || !optionalNumber(b.lastReviewedAt) || !optionalNumber(b.moveNumber, 1, 1000) || (b.archived !== undefined && typeof b.archived !== "boolean") || (b.relearning !== undefined && typeof b.relearning !== "boolean") || (b.needsTransfer !== undefined && typeof b.needsTransfer !== "boolean") || (b.phase !== undefined && !["opening", "middlegame", "endgame"].includes(b.phase))) throw Error("Invalid blunder");
    if (b.occurrences !== undefined && (!Array.isArray(b.occurrences) || b.occurrences.length > 1000 || b.occurrences.some((item) => !item || !optionalNumber(item.timestamp) || typeof item.bad !== "string" || (item.gameId !== undefined && (typeof item.gameId !== "string" || item.gameId.length > 160)) || !optionalNumber(item.moveNumber, 1, 1000) || !optionalNumber(item.ply, 1, 2000)))) throw Error("Invalid blunder occurrences");
    if (b.evaluation !== undefined && (!optionalNumber(b.evaluation.depth, 0, 99) || !optionalNumber(b.evaluation.alternativeDepth, 0, 99) || typeof b.evaluation.complete !== "boolean")) throw Error("Invalid blunder evaluation");
    const test = new Chess(b.fen);
    test.move(b.best);
    new Chess(b.fen).move(b.bad);
    return { ...b };
  });

  if (!x.srs || typeof x.srs !== "object" || Array.isArray(x.srs)) throw Error("Invalid SRS progress");
  p.srs = {};
  for (const [key, value] of Object.entries(x.srs)) {
    const v = value as SRS;
    if (!/^[a-z-]{1,40}$/.test(key) || !v || typeof v !== "object" || !["attempts", "correctCount", "lapseCount", "intervalDays", "easeFactor", "nextDueTimestamp", "masteryPercent"].every((field) => typeof (v as unknown as Record<string, unknown>)[field] === "number" && Number.isFinite((v as unknown as Record<string, number>)[field]))) throw Error("Invalid SRS record");
    if (!optionalNumber(v.lastReviewedAt) || !optionalNumber(v.reinforcementCount) || (v.relearning !== undefined && typeof v.relearning !== "boolean")) throw Error("Invalid review history");
    p.srs[key] = { ...v };
  }

  p.learning = validateLearning(x.learning);
  p.exposures = validateExposures(x.exposures);
  if (x.exposureTrackingStartedAt === undefined || x.exposureTrackingStartedAt === null) p.exposureTrackingStartedAt = null;
  else if (optionalNumber(x.exposureTrackingStartedAt)) p.exposureTrackingStartedAt = x.exposureTrackingStartedAt as number;
  else throw Error("Invalid exposure tracking date");
  p.activeAttempts = validateActiveAttempts(x.activeAttempts);
  if (!x.stats || typeof x.stats !== "object") throw Error("Missing stats");
  for (const key of Object.keys(p.stats) as (keyof SaveState["stats"])[]) {
    const value = (x.stats as Record<string, unknown>)[key];
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) throw Error("Invalid stats");
    p.stats[key] = value;
  }

  if (!x.settings || typeof x.settings !== "object") throw Error("Missing settings");
  const settings = x.settings as Record<string, unknown>;
  if (typeof settings.coords !== "boolean" || typeof settings.sound !== "boolean" || (settings.guidance !== undefined && typeof settings.guidance !== "boolean") || (settings.language !== undefined && !(lessonLanguages as readonly string[]).includes(String(settings.language))) || (settings.largeText !== undefined && typeof settings.largeText !== "boolean") || (settings.reduceMotion !== undefined && typeof settings.reduceMotion !== "boolean")) throw Error("Invalid settings");
  p.settings = {
    theme: normalizeTheme(settings.theme),
    coords: settings.coords,
    sound: settings.sound,
    guidance: settings.guidance !== false,
    language: (lessonLanguages as readonly string[]).includes(String(settings.language)) ? settings.language as LessonLanguage : "en",
    largeText: settings.largeText === true,
    reduceMotion: settings.reduceMotion === true,
  };
  return p;
}

/** Merge v1 backups without discarding either side's position or attempt context. */
export function mergeSaveStates(current: SaveState, imported: SaveState): SaveState {
  const games = new Map(current.games.map((game) => [game.id, game]));
  const memories = new Map(current.matchMemories.map((memory) => [memory.id, memory]));
  const blunders = new Map(current.blunders.map((blunder) => [blunder.id, blunder]));
  const learning = new Map(current.learning.map((attempt) => [attempt.id, attempt]));
  for (const game of imported.games) games.set(game.id, game);
  for (const memory of imported.matchMemories) {
    const existing = memories.get(memory.id);
    if (!existing || memory.updatedAt > existing.updatedAt) memories.set(memory.id, memory);
  }
  for (const blunder of imported.blunders) blunders.set(blunder.id, blunder);
  for (const attempt of imported.learning) learning.set(attempt.id, attempt);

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

  const activeAttempts = { ...current.activeAttempts };
  for (const [exerciseId, incoming] of Object.entries(imported.activeAttempts)) {
    const existing = activeAttempts[exerciseId];
    if (!existing) {
      activeAttempts[exerciseId] = { ...incoming };
      continue;
    }
    const selected = incoming.startedAt > existing.startedAt ? incoming : existing;
    const other = selected === incoming ? existing : incoming;
    activeAttempts[exerciseId] = {
      ...selected,
      hintLevel: Math.max(existing.hintLevel, incoming.hintLevel),
      answerRevealed: existing.answerRevealed || incoming.answerRevealed,
      incorrectAttempts: Math.max(existing.incorrectAttempts, incoming.incorrectAttempts),
      invalidAttempts: Math.max(existing.invalidAttempts, incoming.invalidAttempts),
      priorOutcome: selected.priorOutcome || other.priorOutcome,
      status: existing.status === "active" || incoming.status === "active" ? "active" : "completed",
    };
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
    learning: [...learning.values()].sort((a, b) => b.timestamp - a.timestamp).slice(0, 5000),
    srs: { ...current.srs, ...imported.srs },
    exposures: Object.fromEntries(Object.entries(exposures).sort((a, b) => b[1].lastSeenAt - a[1].lastSeenAt).slice(0, 10000)),
    exposureTrackingStartedAt,
    activeAttempts: Object.fromEntries(Object.entries(activeAttempts).sort((a, b) => b[1].startedAt - a[1].startedAt).slice(0, 100)),
    stats,
    settings: current.settings,
  });
}

export class LocalDatabase {
  private db: IDBDatabase | null = null;
  async open(): Promise<void> {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open("zen-chess-lab", 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains("state")) req.result.createObjectStore("state");
      };
      req.onsuccess = () => { this.db = req.result; resolve(); };
      req.onerror = () => reject(req.error);
    });
  }
  async read(): Promise<SaveState> {
    if (!this.db) throw Error("Database not opened");
    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction("state", "readonly");
      const req = tx.objectStore("state").get("current");
      req.onsuccess = () => {
        try { resolve(req.result ? validateSave(req.result) : freshState()); } catch (error) { reject(error); }
      };
      req.onerror = () => reject(req.error);
    });
  }
  async write(state: SaveState): Promise<void> {
    const valid = validateSave(state);
    if (!this.db) throw Error("Database not opened");
    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction("state", "readwrite");
      tx.objectStore("state").put(valid, "current");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }
  async reset() { await this.write(freshState()); }
  async close() { this.db?.close(); this.db = null; }
}
