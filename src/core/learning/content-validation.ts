import { Chess, type Color, type PieceType } from "../chess/Chess.js";
import {
  buildCompetencyCoverage,
  competencyCoverage as authoredCoverage,
  cueTypes,
  curriculumCompetencies,
  curriculumPositions,
  positionIdentity,
  type CurriculumPosition,
} from "../../data/curriculum.js";
import { transferPuzzles } from "../../data/content.js";
import { classifyPattern, tacticPatterns, type TacticPattern } from "./patterns.js";

export type ContentIssue = { code: string; message: string; positionId?: string };
export type ContentValidationResult = {
  errors: ContentIssue[];
  warnings: ContentIssue[];
  notes: ContentIssue[];
  checkedPositions: number;
  checkedExercises: number;
};

const pieceValues: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const materialClaims = new Set(["immediate-material", "material-after-declared-reply"]);

function materialTotal(game: Chess, color: Color) {
  return game.board.reduce((sum, piece) => sum + (piece?.color === color ? pieceValues[piece.type] : 0), 0);
}

/** Material gained by the initial mover across exactly the authored sequence. */
export function declaredMaterialDelta(initial: Chess, final: Chess) {
  const mover = initial.turn;
  const opponent: Color = mover === "w" ? "b" : "w";
  const advantage = (game: Chess) => materialTotal(game, mover) - materialTotal(game, opponent);
  return advantage(final) - advantage(initial);
}

/** Legal opponent captures on the displayed candidate's destination square. */
export function legalRecaptures(fen: string, candidateMove: string) {
  const game = new Chess(fen);
  const candidate = game.move(candidateMove);
  const destination = candidate.uci.slice(2, 4);
  return game.legalMoves()
    .filter((move) => game.moveUci(move).slice(2, 4) === destination)
    .map((move) => ({ uci: game.moveUci(move), san: game.moveSan(move) }));
}

function isTacticPattern(value: CurriculumPosition["verification"]["geometry"]): value is TacticPattern {
  return (tacticPatterns as readonly string[]).includes(value);
}

export function validateCurriculum(positions: CurriculumPosition[] = curriculumPositions): ContentValidationResult {
  const errors: ContentIssue[] = [];
  const warnings: ContentIssue[] = [];
  const notes: ContentIssue[] = [];
  const error = (code: string, message: string, positionId?: string) => errors.push({ code, message, ...(positionId ? { positionId } : {}) });
  const ids = new Map<string, CurriculumPosition>();
  const exercises = new Map<string, CurriculumPosition>();
  const objectives = new Set<string>();
  const exactPositions = new Map<string, CurriculumPosition>();

  for (const item of positions) {
    const at = item.id || "unknown";
    if (!item.id || ids.has(item.id)) error("duplicate-canonical-id", `Canonical position ID is missing or duplicated: ${at}`, at);
    else ids.set(item.id, item);
    if (!item.exerciseId || exercises.has(item.exerciseId)) error("duplicate-exercise-id", `Exercise ID is missing or duplicated: ${item.exerciseId}`, at);
    else exercises.set(item.exerciseId, item);
    if (!item.objectiveId || objectives.has(item.objectiveId)) error("duplicate-objective-id", `Objective ID is missing or duplicated: ${item.objectiveId}`, at);
    objectives.add(item.objectiveId);
    if (!Number.isInteger(item.contentVersion) || item.contentVersion < 1) error("contradictory-content-metadata", "Content version must be a positive integer.", at);
    if (!item.positionFamilyId.trim() || !item.reviewItemId.trim()) error("contradictory-content-metadata", "Family and review-item identities are required.", at);
    if (!item.provenance?.redistribution || !item.provenance.detail.trim()) error("missing-provenance", "Every position needs provenance and redistribution metadata.", at);
    if (item.provenance?.sourceId) {
      const source = transferPuzzles.find((puzzle) => puzzle.id === item.provenance.sourceId);
      if (!source || item.provenance.sourceId !== item.id || source.fen !== item.fen) error("canonical-reference-conflict", "The Foundation canonical reference no longer matches its source.", at);
    }

    let initial: Chess;
    try {
      initial = new Chess(item.fen);
      const identity = positionIdentity(item.fen);
      if (item.exactPositionIdentity !== identity) error("position-identity-mismatch", `Expected exact identity ${identity}.`, at);
      const previous = exactPositions.get(identity);
      if (previous) error("duplicate-exact-position", `Exact position is shared by ${previous.id} (${previous.pool}) and ${item.id} (${item.pool}); cross-pool duplication is not allowed.`, at);
      else exactPositions.set(identity, item);
    } catch (cause) {
      error("invalid-fen", cause instanceof Error ? cause.message : "Invalid FEN.", at);
      continue;
    }

    if (!item.allowedContexts.length || item.allowedContexts.some((context) => !(cueTypes as readonly string[]).includes(context))) {
      error("pool-context-conflict", "Every position needs valid presentation contexts.", at);
    }
    for (const context of item.allowedContexts) {
      if ((context === "guided" && item.pool !== "teaching")
        || (context === "motif-cued" && item.pool !== "cued")
        || (context === "neutral-mixed" && item.pool !== "held-out")
        || (context === "open-exploration" && item.pool === "held-out")) {
        error("pool-context-conflict", `${context} is not permitted in the ${item.pool} pool.`, at);
      }
    }
    if (!item.competencies.length || item.competencies.some((competency) => !(curriculumCompetencies as readonly string[]).includes(competency))) {
      error("contradictory-content-metadata", "Competency coverage must use a declared Phase 1A competency.", at);
    }

    const final = initial.clone();
    let sequence: string[] = [];
    let candidate = "";
    if (item.response.kind === "move") {
      if (!item.response.acceptedMoves.length) error("contradictory-content-metadata", "A move task needs an accepted response.", at);
      if (item.response.acceptedMoves.length !== 1 && item.response.continuation?.length) error("ambiguous-continuation", "A shared continuation cannot follow multiple accepted moves.", at);
      candidate = item.response.acceptedMoves[0] || "";
      sequence = [candidate, ...(item.response.continuation || [])];
      const submitted = new Set(item.response.acceptedMoves);
      for (const alternative of item.response.alternatives || []) {
        if (submitted.has(alternative.move)) error("contradictory-content-metadata", "An alternative observation must not duplicate the target response.", at);
        try {
          new Chess(item.fen).move(alternative.move);
        } catch {
          error("invalid-continuation", `Alternative observation ${alternative.move} is illegal.`, at);
        }
        const demonstrated = classifyPattern(item.fen, alternative.move);
        if (demonstrated !== alternative.demonstratedPattern) error("incorrect-alternative-geometry", `${alternative.move} demonstrates ${demonstrated || "no supported geometry"}, not ${alternative.demonstratedPattern}.`, at);
        notes.push({ code: "verified-alternative-observation", message: alternative.note, positionId: at });
      }
    } else {
      candidate = item.response.candidateMove;
      sequence = [candidate, ...(item.response.declaredReply ? [item.response.declaredReply] : [])];
      const expectedClaim = item.response.acceptedChoice === "immediate-gain" ? "immediate-material" : "material-after-declared-reply";
      if (item.verification.claim !== expectedClaim) error("contradictory-content-metadata", `Capture choice ${item.response.acceptedChoice} requires claim ${expectedClaim}.`, at);
      if (item.response.acceptedChoice === "immediate-gain" && item.response.declaredReply) error("contradictory-content-metadata", "An immediate-gain choice cannot include a declared recapture.", at);
      if (item.response.acceptedChoice === "no-immediate-gain" && !item.response.declaredReply) error("contradictory-content-metadata", "A no-immediate-gain choice needs its declared recapture.", at);
    }

    try {
      for (const san of sequence) final.move(san);
    } catch (cause) {
      error("invalid-continuation", cause instanceof Error ? cause.message : "The authored sequence is illegal.", at);
      continue;
    }

    if (item.response.kind === "capture-choice") {
      const recaptures = legalRecaptures(item.fen, candidate);
      if (item.response.acceptedChoice === "immediate-gain" && recaptures.length) {
        error("unexamined-legal-recapture", `The immediate-gain claim has legal recaptures (${recaptures.map((move) => move.san).join(", ")}); absence of an authored reply is not proof of safety.`, at);
      }
      if (item.response.acceptedChoice === "no-immediate-gain") {
        const declared = item.response.declaredReply;
        if (declared && !recaptures.some((move) => move.san === declared)) {
          error("invalid-continuation", `The declared reply ${declared} must legally recapture on the candidate's destination square.`, at);
        }
        if ((item.verification.expectedMaterialDelta ?? 1) > 0) {
          error("false-tactical-explanation", "A no-immediate-gain response cannot have a positive declared material delta.", at);
        }
      }
    }

    const targetPattern = item.response.targetPattern;
    if (targetPattern) {
      const observed = classifyPattern(item.fen, candidate);
      if (observed !== targetPattern) error("incorrect-geometry", `${candidate || "The candidate"} demonstrates ${observed || "no supported geometry"}, not ${targetPattern}.`, at);
    }
    if (isTacticPattern(item.verification.geometry)) {
      if (targetPattern !== item.verification.geometry) error("contradictory-content-metadata", "Verification geometry and response target geometry disagree.", at);
    } else if (targetPattern) {
      error("contradictory-content-metadata", "A target pattern is declared while verification says it is not applicable.", at);
    }
    if ((item.verification.geometry === "relative-pin") !== (item.verification.claim === "relative-pin-contrast" || item.verification.objective === "authored-relative-contrast")) {
      error("contradictory-content-metadata", "Relative-pin geometry and objective metadata disagree.", at);
    }

    const hasMaterialDelta = item.verification.expectedMaterialDelta !== undefined;
    if (materialClaims.has(item.verification.claim) !== hasMaterialDelta) {
      error("contradictory-content-metadata", "Material claims require exactly one expected material delta; other claims must not carry one.", at);
    }
    if (hasMaterialDelta) {
      const actual = declaredMaterialDelta(initial, final);
      if (actual !== item.verification.expectedMaterialDelta) {
        error("false-tactical-explanation", `${item.verification.claim} expects material delta ${item.verification.expectedMaterialDelta}, but the declared sequence produces ${actual}.`, at);
      }
    }
    if (item.verification.claim === "immediate-material" && sequence.length !== 1) {
      error("contradictory-content-metadata", "Immediate material must be measured immediately after the candidate, not after a continuation.", at);
    }
    if (item.verification.claim === "material-after-declared-reply" && (sequence.length < 2 || item.verification.expectedMaterialDelta === undefined)) {
      error("contradictory-content-metadata", "The declared-reply claim requires an authored continuation and an exact material delta for that line only.", at);
    }
    if (item.verification.soundness === "rules-refuted" && item.verification.claim === "candidate-decision") {
      const moverLost = initial.turn === "w" ? "0-1" : "1-0";
      if (final.result() !== moverLost) error("unsupported-soundness-refutation", "A rules-refuted candidate decision needs a declared checkmate against the initial mover.", at);
    }
    if (item.verification.soundness === "not-assessed") notes.push({ code: "intentionally-narrow-claim", message: item.verification.narrowClaim, positionId: at });
  }

  const coverage = buildCompetencyCoverage(positions);
  for (const item of coverage) {
    const prefix = item.competency;
    if (new Set(positions.filter((position) => position.competencies.includes(item.competency)).map((position) => position.id)).size < 2) {
      error("coverage-shortage", `${prefix} cannot supply two distinct independent positions.`);
    }
    if (new Set(item.delayedReviewItems).size < 2) error("coverage-shortage", `${prefix} cannot supply two distinct delayed review items.`);
    if (item.mixedAssessmentPositions.length === 0) {
      // A known unsupported stronger assessment is honest limited coverage, not
      // a reason to invent content or reinterpret a narrower response contract.
      warnings.push({ code: "coverage-unsupported", message: `${prefix} has no dedicated held-out target response; transfer remains unavailable in Phase 1E.` });
    } else if (item.transferEligibleFamilies.length < 2) {
      error("coverage-shortage", `${prefix} has fewer than two transfer-eligible authored families.`);
    } else if (item.transferEligibleFamilies.length === 2) {
      warnings.push({ code: "coverage-review-required", message: `${prefix} meets the two-family minimum but has no reserve family if one becomes unavailable.` });
    }
  }

  return {
    errors,
    warnings,
    notes,
    checkedPositions: positions.length,
    checkedExercises: exercises.size,
  };
}

export function validateAuthoredCurriculum() {
  const result = validateCurriculum(curriculumPositions);
  // Keep the exported matrix honest even if a future caller accidentally
  // validates a differently filtered list before inspecting this snapshot.
  const snapshot = JSON.stringify(authoredCoverage);
  const current = JSON.stringify(buildCompetencyCoverage(curriculumPositions));
  if (snapshot !== current) result.errors.push({ code: "coverage-snapshot-stale", message: "The exported competency coverage matrix is stale." });
  return result;
}
