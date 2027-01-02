import { Chess, type Color } from "../chess/Chess.js";
import type { Analysis, AnalysisLine } from "../engine/adapter.js";
import { MIN_COMPARABLE_DEPTH } from "../engine/evidence.js";
import { moveAccuracy, whiteScore, type Grade, type Score } from "../eval/math.js";

export const MAX_PV_PLIES = 8;
export const MAX_MATCH_MEMORIES = 100;

export type AlternativeLine = {
  rank: number;
  uci: string;
  san: string;
  score: Score;
  /** White-positive display score; mate remains typed in score. */
  scoreCp: number;
  depth: number;
  nodes: number;
  pvUci: string[];
  pvSan: string[];
};

export type ReviewEntry = {
  ply: number;
  fenBefore: string;
  played: string;
  playedUci: string;
  best: string | null;
  bestUci: string | null;
  loss: number;
  grade: Grade;
  whiteCp: number;
  /** True when any continuation lacks completed, comparable search evidence. */
  unverified?: boolean;
  bestDepth?: number;
  playedDepth?: number;
  alternativeDepth?: number;
  alternatives?: AlternativeLine[];
};

export type SavedGameLike = {
  id: string;
  date: number;
  pgn: string;
  result: string;
  playerSide: Color;
  mode?: "play" | "endgame";
  strength?: number;
};

export type MatchMemory = SavedGameLike & {
  engine: string;
  updatedAt: number;
  reviews: ReviewEntry[];
  totalPlayerMoves: number;
  /** Complete describes reviewed-move coverage, not engine certainty. */
  complete: boolean;
};

export type ReviewSummary = {
  reviewed: number;
  measured: number;
  limited: number;
  meanAccuracy: number | null;
  blunders: number;
};

const grades: Grade[] = ["Best", "Excellent", "Good", "Inaccuracy", "Mistake", "Blunder"];
const results = ["1-0", "0-1", "1/2-1/2", "*"];

function finiteNumber(value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER) {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

function integer(value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER) {
  return Number.isInteger(value) && finiteNumber(value, min, max);
}

function boundedString(value: unknown, max: number, allowEmpty = false) {
  return typeof value === "string" && value.length <= max && (allowEmpty || value.length > 0);
}

function displayCp(score: Score) {
  const white = whiteScore(score);
  return score.kind === "mate"
    ? Math.max(-10000, Math.min(10000, white))
    : white;
}

function validScore(value: unknown): value is Score {
  if (!value || typeof value !== "object") return false;
  const score = value as Score;
  if (!["w", "b"].includes(score.perspective)) return false;
  return score.kind === "cp"
    ? integer(score.value, -100000, 100000)
    : score.kind === "mate" && integer(score.moves, -1000, 1000);
}

/** Only deterministic chess work may be shared across local saves. */
export const replayChess = Object.freeze({
  history(pgn: string) {
    return new Chess().loadPgn(pgn).history;
  },
  line(fen: string, moves: string[]) {
    const game = new Chess(fen);
    return moves.map((move) => game.move(move).san);
  },
});

function convertPv(fen: string, pv: unknown, replay = replayChess) {
  if (!Array.isArray(pv) || pv.length < 1 || pv.length > MAX_PV_PLIES) throw Error("Invalid alternative PV");
  const moves = [...pv];
  if (moves.some((move) => !boundedString(move, 5) || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move))) throw Error("Invalid alternative PV");
  return { pvUci: moves, pvSan: [...replay.line(fen, moves)] };
}

/** Convert only achieved, sufficiently deep engine lines into legal, bounded study lines. */
export function alternativesFromAnalysis(analysis: Analysis): AlternativeLine[] {
  if (!analysis.complete || !analysis.lines) return [];
  const alternatives: AlternativeLine[] = [];
  for (const line of [...analysis.lines].sort((a, b) => a.rank - b.rank).slice(0, 3)) {
    if (!integer(line.rank, 1, 3) || !validScore(line.score)) throw Error("Invalid alternative evidence");
    // A MultiPV row can lag the primary row. It remains available to the engine,
    // but is not promoted into the lesson until its own achieved depth is usable.
    if (line.depth < MIN_COMPARABLE_DEPTH || line.nodes <= 0 || !line.pv.length) continue;
    const { pvUci, pvSan } = convertPv(analysis.fen, line.pv.slice(0, MAX_PV_PLIES));
    alternatives.push({
      rank: line.rank,
      uci: pvUci[0],
      san: pvSan[0],
      score: { ...line.score } as Score,
      scoreCp: displayCp(line.score),
      depth: line.depth,
      nodes: line.nodes,
      pvUci,
      pvSan,
    });
  }
  return alternatives;
}

/** Summaries include only entries whose same-position comparisons passed the evidence gate. */
export function summarizeReviews(reviews: ReviewEntry[]): ReviewSummary {
  const measured = reviews.filter((review) => !review.unverified);
  return {
    reviewed: reviews.length,
    measured: measured.length,
    limited: reviews.length - measured.length,
    meanAccuracy: measured.length
      ? measured.reduce((sum, review) => sum + moveAccuracy(review.loss), 0) / measured.length
      : null,
    blunders: measured.filter((review) => review.grade === "Blunder").length,
  };
}

/** Build a self-contained review snapshot. Reanalysis never needs the original SavedGame. */
export function buildMatchMemory(
  game: SavedGameLike,
  reviews: ReviewEntry[],
  engine: string,
  updatedAt = Date.now(),
): MatchMemory {
  const parsed = new Chess().loadPgn(game.pgn);
  const playerPlies = new Set(parsed.history
    .map((move, index) => ({ move, ply: index + 1 }))
    .filter(({ move }) => move.before.split(" ")[1] === game.playerSide)
    .map(({ ply }) => ply));
  const byPly = new Map<number, ReviewEntry>();
  for (const review of reviews) {
    if (playerPlies.has(review.ply)) byPly.set(review.ply, {
      ...review,
      alternatives: review.alternatives?.map((line) => ({
        ...line,
        score: { ...line.score } as Score,
        pvUci: [...line.pvUci],
        pvSan: [...line.pvSan],
      })),
    });
  }
  const selected = [...byPly.values()].sort((a, b) => a.ply - b.ply);
  return {
    ...game,
    engine,
    updatedAt,
    reviews: selected,
    totalPlayerMoves: playerPlies.size,
    complete: selected.length === playerPlies.size,
  };
}

function validateAlternative(raw: unknown, fen: string, ranks: Set<number>, replay: typeof replayChess): AlternativeLine {
  const line = raw as AlternativeLine;
  if (!line || !integer(line.rank, 1, 3) || ranks.has(line.rank) || !boundedString(line.uci, 5) || !boundedString(line.san, 30) || !validScore(line.score) || !finiteNumber(line.scoreCp, -10000, 10000) || !integer(line.depth, MIN_COMPARABLE_DEPTH, 99) || !integer(line.nodes, 1) || !Array.isArray(line.pvSan) || line.pvSan.length > MAX_PV_PLIES) throw Error("Invalid match-memory alternative");
  ranks.add(line.rank);
  const converted = convertPv(fen, line.pvUci, replay);
  if (line.uci !== converted.pvUci[0] || line.san !== converted.pvSan[0] || line.pvSan.length !== converted.pvSan.length || line.pvSan.some((san, index) => san !== converted.pvSan[index]) || line.scoreCp !== displayCp(line.score)) throw Error("Inconsistent match-memory alternative");
  return { ...line, score: { ...line.score } as Score, ...converted };
}

function validateReview(raw: unknown, played: { before: string; uci: string; san: string }, ply: number, replay: typeof replayChess): ReviewEntry {
  const review = raw as ReviewEntry;
  if (!review || review.ply !== ply || review.fenBefore !== played.before || review.playedUci !== played.uci || review.played !== played.san || !finiteNumber(review.loss, 0, 100) || !grades.includes(review.grade) || !finiteNumber(review.whiteCp, -10000, 10000) || (review.unverified !== undefined && typeof review.unverified !== "boolean")) throw Error("Invalid match-memory review");
  for (const field of ["bestDepth", "playedDepth", "alternativeDepth"] as const) {
    if (review[field] !== undefined && !integer(review[field], 0, 99)) throw Error("Invalid review search depth");
  }
  if ((review.best === null) !== (review.bestUci === null) || (review.best !== null && !boundedString(review.best, 30)) || (review.bestUci !== null && !boundedString(review.bestUci, 5))) throw Error("Invalid preferred move");
  if (review.bestUci) {
    const [preferred] = replay.line(review.fenBefore, [review.bestUci]);
    if (preferred !== review.best) throw Error("Inconsistent preferred move");
  }
  if (review.alternatives !== undefined && (!Array.isArray(review.alternatives) || review.alternatives.length > 3)) throw Error("Invalid alternatives");
  const ranks = new Set<number>();
  const alternatives = review.alternatives?.map((line) => validateAlternative(line, review.fenBefore, ranks, replay));
  return { ...review, alternatives };
}

/** Strict validation for imported or locally persisted self-contained match memories. */
export function validateMatchMemories(value: unknown, replay = replayChess): MatchMemory[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_MATCH_MEMORIES) throw Error("Invalid match memories");
  const ids = new Set<string>();
  return value.map((raw) => {
    const memory = raw as MatchMemory;
    if (!memory || !boundedString(memory.id, 160) || ids.has(memory.id) || !finiteNumber(memory.date) || !finiteNumber(memory.updatedAt) || !boundedString(memory.pgn, 200000) || !results.includes(memory.result) || !["w", "b"].includes(memory.playerSide) || (memory.mode !== undefined && !["play", "endgame"].includes(memory.mode)) || (memory.strength !== undefined && !integer(memory.strength, 1, 6)) || !boundedString(memory.engine, 120) || !Array.isArray(memory.reviews) || memory.reviews.length > 1000 || typeof memory.complete !== "boolean" || !integer(memory.totalPlayerMoves, 0, 1000)) throw Error("Invalid match memory");
    ids.add(memory.id);
    const history = replay.history(memory.pgn);
    const playerMoves = history.filter((move) => move.before.split(" ")[1] === memory.playerSide).length;
    if (memory.totalPlayerMoves !== playerMoves || memory.reviews.length > playerMoves || memory.complete !== (memory.reviews.length === playerMoves)) throw Error("Invalid match-memory coverage");
    let previous = 0;
    const reviews = memory.reviews.map((review) => {
      if (!integer(review?.ply, previous + 1, history.length)) throw Error("Invalid match-memory move order");
      const move = history[review.ply - 1];
      if (move.before.split(" ")[1] !== memory.playerSide) throw Error("Invalid match-memory move order");
      previous = review.ply;
      return validateReview(review, move, review.ply, replay);
    });
    return { ...memory, reviews };
  });
}
