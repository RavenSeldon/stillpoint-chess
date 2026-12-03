import type { Novelty } from "./attempts.js";

export type ExposureSource = "lesson" | "puzzle" | "game" | "reveal" | "transfer";

export type PositionExposure = {
  positionId: string;
  exerciseIds: string[];
  sources: ExposureSource[];
  firstSeenAt: number;
  lastSeenAt: number;
};

/** Retain side to move, castling and en passant; clocks do not change identity. */
export function positionIdentity(fen: string) {
  const fields = fen.trim().split(/\s+/);
  if (fields.length < 4) throw Error("A position needs board, turn, castling and en passant fields");
  return fields.slice(0, 4).join(" ");
}

export function addExposure(
  exposures: Record<string, PositionExposure>,
  fen: string,
  exerciseId: string,
  source: ExposureSource,
  timestamp: number,
) {
  const positionId = positionIdentity(fen);
  const current = exposures[positionId];
  if (!current) {
    exposures[positionId] = { positionId, exerciseIds: [exerciseId], sources: [source], firstSeenAt: timestamp, lastSeenAt: timestamp };
    return true;
  }
  let changed = false;
  if (!current.exerciseIds.includes(exerciseId)) { current.exerciseIds.push(exerciseId); changed = true; }
  if (!current.sources.includes(source)) { current.sources.push(source); changed = true; }
  if (timestamp > current.lastSeenAt) { current.lastSeenAt = timestamp; changed = true; }
  return changed;
}

export function observedNovelty(
  fen: string,
  exposures: Record<string, PositionExposure>,
  exposureTrackingStartedAt: number | null,
): Novelty {
  const id = positionIdentity(fen);
  if (exposures[id]) return "familiar";
  return exposureTrackingStartedAt === null ? "unestablished" : "new";
}

export type TransferCandidate = { id: string; fen: string };

/** Shared production eligibility gate for legacy transfer candidates. */
export function transferEligibleCandidates<T extends { pattern?: string; transferEligible?: boolean }>(candidates: T[], pattern: string) {
  return candidates.filter((candidate) => candidate.transferEligible !== false && candidate.pattern === pattern);
}
export type TransferSelection<T extends TransferCandidate> = {
  candidate: T;
  novelty: Novelty;
} | null;

/**
 * Prefer genuinely unexposed positions. A missing exposure record only proves
 * novelty when tracking covers the learner's whole local history.
 */
export function selectTransferCandidate<T extends TransferCandidate>(
  candidates: T[],
  excludeFen: string,
  exposures: Record<string, PositionExposure>,
  exposureTrackingStartedAt: number | null,
): TransferSelection<T> {
  const excluded = positionIdentity(excludeFen);
  const eligible = candidates.filter((candidate) => positionIdentity(candidate.fen) !== excluded);
  const fresh = eligible.find((candidate) => !exposures[positionIdentity(candidate.fen)]);
  if (fresh) return { candidate: fresh, novelty: observedNovelty(fresh.fen, exposures, exposureTrackingStartedAt) };
  const familiar = eligible[0];
  return familiar ? { candidate: familiar, novelty: "familiar" } : null;
}
