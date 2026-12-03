import { positionIdentity } from "../core/learning/exposure.js";
import type { TacticPattern } from "../core/learning/patterns.js";
import { transferPuzzles } from "./content.js";

export { positionIdentity } from "../core/learning/exposure.js";

export const cueTypes = [
  "guided",
  "motif-cued",
  "contextually-cued",
  "neutral-mixed",
  "familiar-mixed",
  "open-exploration",
] as const;
export type CueType = typeof cueTypes[number];
export type CurriculumPool = "teaching" | "cued" | "held-out";
export type ClaimKind =
  | "candidate-decision"
  | "material-after-declared-reply"
  | "immediate-material"
  | "relative-pin-contrast";
export type Soundness =
  | "rules-supported"
  | "rules-refuted"
  | "stockfish-supported"
  | "stockfish-refuted"
  | "unverified"
  | "not-assessed";

export type AlternativeObservation = {
  move: string;
  demonstratedPattern: TacticPattern;
  note: string;
};

export type MoveResponseContract = {
  kind: "move";
  task: string;
  acceptedMoves: string[];
  targetPattern?: TacticPattern;
  /** Authored reflection after the first accepted move, not a best-play claim. */
  continuation?: string[];
  alternatives?: AlternativeObservation[];
  missesNarrowTask: string;
  unresolvedResponses: string;
};

export type CaptureChoiceContract = {
  kind: "capture-choice";
  task: string;
  candidateMove: string;
  declaredReply?: string;
  acceptedChoice: "immediate-gain" | "no-immediate-gain";
  targetPattern?: TacticPattern;
  missesNarrowTask: string;
  unresolvedResponses: string;
};

export type ResponseContract = MoveResponseContract | CaptureChoiceContract;

export type CurriculumPosition = {
  /** Canonical and stable; six Foundation transfer IDs are retained verbatim. */
  id: string;
  contentVersion: number;
  fen: string;
  exactPositionIdentity: string;
  positionFamilyId: string;
  exerciseId: string;
  objectiveId: string;
  reviewItemId: string;
  pool: CurriculumPool;
  allowedContexts: CueType[];
  competencies: CurriculumCompetency[];
  provenance: {
    kind: "foundation-transfer" | "composed" | "opening-sequence";
    detail: string;
    redistribution: "project-authored";
    sourceId?: string;
  };
  response: ResponseContract;
  verification: {
    geometry: TacticPattern | "relative-pin" | "not-applicable";
    objective: "rules-verified" | "authored-relative-contrast";
    soundness: Soundness;
    claim: ClaimKind;
    /** Material change for the initial mover across only the declared sequence. */
    expectedMaterialDelta?: number;
    narrowClaim: string;
  };
};

export const curriculumCompetencies = [
  "tactics.safety-counting",
  "tactics.loose-material",
  "tactics.fork",
  "tactics.pin",
] as const;
export type CurriculumCompetency = typeof curriculumCompetencies[number];

const teaching: CueType[] = ["guided", "familiar-mixed", "open-exploration"];
const cued: CueType[] = ["motif-cued", "contextually-cued", "familiar-mixed", "open-exploration"];
const heldOut: CueType[] = ["contextually-cued", "neutral-mixed", "familiar-mixed"];

function legacy(id: string) {
  const puzzle = transferPuzzles.find((item) => item.id === id);
  if (!puzzle) throw Error("Unknown Foundation transfer position: " + id);
  return puzzle;
}

type PositionInput = Omit<CurriculumPosition, "fen" | "exactPositionIdentity" | "reviewItemId" | "provenance"> & {
  fen?: string;
  provenance?: CurriculumPosition["provenance"];
};

function position(input: PositionInput): CurriculumPosition {
  const fen = input.fen || legacy(input.id).fen;
  return {
    ...input,
    fen,
    exactPositionIdentity: positionIdentity(fen),
    reviewItemId: input.exerciseId,
    provenance: input.provenance || {
      kind: input.fen ? "composed" : "foundation-transfer",
      detail: input.fen
        ? "Composed for this narrow instructional objective; no external puzzle source."
        : `Canonical reference to Foundation ${input.id}; the position is not duplicated.`,
      redistribution: "project-authored",
      ...(input.fen ? {} : { sourceId: input.id }),
    },
  };
}

function moveContract(
  task: string,
  acceptedMove: string,
  targetPattern: TacticPattern | undefined,
  continuation?: string[],
  alternatives?: AlternativeObservation[],
): MoveResponseContract {
  return {
    kind: "move",
    task,
    acceptedMoves: [acceptedMove],
    ...(targetPattern ? { targetPattern } : {}),
    ...(continuation?.length ? { continuation } : {}),
    ...(alternatives?.length ? { alternatives } : {}),
    missesNarrowTask: "Another legal move may be reasonable chess, but if it demonstrates no supported target geometry it only misses this narrow objective.",
    unresolvedResponses: "Legal moves without a supported observation remain unverified; they are not evidence of a chess misunderstanding.",
  };
}

function captureContract(
  candidateMove: string,
  acceptedChoice: CaptureChoiceContract["acceptedChoice"],
  declaredReply?: string,
): CaptureChoiceContract {
  return {
    kind: "capture-choice",
    // The pre-response prompt is identical for defended and undefended items.
    // declaredReply is revealed only by post-response reflection.
    task: `Consider ${candidateMove}. Does this capture gain material after accounting for an immediate legal recapture?`,
    candidateMove,
    ...(declaredReply ? { declaredReply } : {}),
    acceptedChoice,
    ...(acceptedChoice === "immediate-gain" ? { targetPattern: "hanging-piece" as const } : {}),
    missesNarrowTask: "This task judges only the displayed capture and declared recapture, not whether another tactic exists elsewhere.",
    unresolvedResponses: "No position-wide tactical or best-move conclusion is drawn from this choice.",
  };
}

const geometryVerification = (
  geometry: CurriculumPosition["verification"]["geometry"],
  narrowClaim: string,
  soundness: Soundness = "not-assessed",
): CurriculumPosition["verification"] => ({
  geometry,
  objective: geometry === "relative-pin" ? "authored-relative-contrast" : "rules-verified",
  soundness,
  claim: geometry === "relative-pin" ? "relative-pin-contrast" : "candidate-decision",
  narrowClaim,
});

export const curriculumPositions: CurriculumPosition[] = [
  position({
    id: "transfer-hang-1", contentVersion: 1, positionFamilyId: "capture-nxd4-e6",
    exerciseId: "ad-demo", objectiveId: "objective.ad.observe-loose", pool: "teaching", allowedContexts: teaching,
    competencies: ["tactics.loose-material", "tactics.safety-counting"],
    response: moveContract("Observe the attackers and defenders of d4, then experiment with the loose-material capture.", "Nxd4", "hanging-piece"),
    verification: { geometry: "hanging-piece", objective: "rules-verified", soundness: "not-assessed", claim: "immediate-material", expectedMaterialDelta: 3, narrowClaim: "Nxd4 is legal, captures an undefended knight, and gains three material points before any reply." },
  }),
  position({
    id: "ad-defended-contrast", contentVersion: 1,
    fen: "r1bqkb1r/pppp1ppp/8/4p3/3nP3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 1",
    positionFamilyId: "capture-nxd4-e6", exerciseId: "ad-defended-contrast", objectiveId: "objective.ad.defended-contrast",
    pool: "teaching", allowedContexts: teaching, competencies: ["tactics.safety-counting"],
    response: captureContract("Nxd4", "no-immediate-gain", "exd4"),
    verification: { geometry: "not-applicable", objective: "rules-verified", soundness: "rules-refuted", claim: "material-after-declared-reply", expectedMaterialDelta: 0, narrowClaim: "Nxd4 exd4 leaves the initial mover with no net material gain; no other move is evaluated." },
  }),
  position({
    id: "transfer-fork-1", contentVersion: 2, positionFamilyId: "fork-e5-d6-f6", exerciseId: "fork-demo",
    objectiveId: "objective.fork.pawn-geometry", pool: "teaching", allowedContexts: teaching, competencies: ["tactics.fork"],
    response: moveContract("Experiment with one pawn move that creates two attacks, then examine how both targets can join the exchange.", "e5", "fork", ["Nxe5", "Nxe5", "Bxe5"]),
    verification: geometryVerification("fork", "e5 creates a real double attack on d6 and f6. Nxe5 Nxe5 Bxe5 is legal, so the geometry does not guarantee material gain or preserve both targets."),
  }),
  position({
    id: "fork-unsound", contentVersion: 1, fen: "8/3r2k1/8/7q/4N3/8/5PPP/6K1 w - - 0 1",
    positionFamilyId: "fork-nf6-d7-h5", exerciseId: "fork-unsound", objectiveId: "objective.fork.consequence-refutation",
    pool: "teaching", allowedContexts: teaching, competencies: ["tactics.fork"],
    response: moveContract("Find the double attack, then predict the opponent's immediate refutation before reading the explanation.", "Nf6", "fork", ["Qd1#"]),
    verification: geometryVerification("fork", "Nf6 creates a fork, but the declared Qd1# checkmates the mover; geometry does not establish merit.", "rules-refuted"),
  }),
  position({
    id: "transfer-fork-2", contentVersion: 2, positionFamilyId: "fork-nc7-e8-a8", exerciseId: "fork-royal-contrast",
    objectiveId: "objective.fork.royal-capture-contrast", pool: "teaching", allowedContexts: teaching, competencies: ["tactics.fork"],
    response: moveContract("See the royal-fork geometry, then find how Black can answer it. Do not assume the rook must be lost.", "Nc7+", "fork", ["Qxc7"]),
    verification: geometryVerification("fork", "Nc7+ checks and attacks a8, but Qxc7 is legal. The geometry is real; forced rook loss is false. This reply alone does not prove the initial move is globally bad."),
  }),
  position({
    id: "transfer-pin-1", contentVersion: 1, positionFamilyId: "pin-b5-c6-e8", exerciseId: "pin-demo",
    objectiveId: "objective.pin.absolute-geometry", pool: "teaching", allowedContexts: teaching, competencies: ["tactics.pin"],
    response: moveContract("Establish an absolute pin, then test why moving the c6 knight off the ray would expose the king.", "Bb5", "pin"),
    verification: geometryVerification("pin", "Bb5 newly establishes the b5-c6-e8 absolute pin; no material gain is claimed."),
  }),
  position({
    id: "pin-relative-contrast", contentVersion: 1,
    fen: "rnbqkb1r/ppp2ppp/4pn2/3p2B1/2PP4/2N5/PP2PPPP/R2QKBNR b KQkq - 3 4",
    positionFamilyId: "pin-g5-f6-d8", exerciseId: "pin-relative-contrast", objectiveId: "objective.pin.relative-contrast",
    pool: "teaching", allowedContexts: teaching, competencies: ["tactics.pin"],
    provenance: { kind: "opening-sequence", detail: "Reached by d4 d5 c4 e6 Nc3 Nf6 Bg5 from the authored Queen's Gambit line.", redistribution: "project-authored" },
    response: moveContract("Contrast pressure against the queen with an absolute king pin by legally moving the f6 knight.", "Nh5", undefined),
    verification: geometryVerification("relative-pin", "Nh5 is legal: the f6 knight is aligned with the queen, not absolutely pinned to the king."),
  }),
  position({
    id: "pin-unsound", contentVersion: 1, fen: "4k3/8/B1n5/7q/2P5/8/5PPP/6K1 w - - 0 1",
    positionFamilyId: "pin-b5-c6-e8", exerciseId: "pin-unsound", objectiveId: "objective.pin.consequence-refutation",
    pool: "teaching", allowedContexts: teaching, competencies: ["tactics.pin"],
    response: moveContract("Find the absolute pin, then identify the immediate threat it ignores.", "Bb5", "pin", ["Qd1#"]),
    verification: geometryVerification("pin", "Bb5 establishes the same pin family as pin-demo, but Qd1# refutes the move by checkmate.", "rules-refuted"),
  }),

  position({
    id: "transfer-hang-2", contentVersion: 1, positionFamilyId: "capture-qxc4-bishop", exerciseId: "ad-apply",
    objectiveId: "objective.ad.independent-application", pool: "cued", allowedContexts: cued,
    competencies: ["tactics.loose-material", "tactics.safety-counting"],
    response: moveContract("Independently apply loose-material observation to this position.", "Qxc4", "hanging-piece"),
    verification: { geometry: "hanging-piece", objective: "rules-verified", soundness: "not-assessed", claim: "immediate-material", expectedMaterialDelta: 3, narrowClaim: "Qxc4 captures an undefended bishop for an immediate three-point material gain; overall best play is not claimed." },
  }),
  position({
    id: "fork-royal-apply", contentVersion: 1,
    fen: "r1b1k2r/pp1p1ppp/2n5/1N2p3/4P3/8/PPPP1PPP/R1BQKBNR w KQkq - 0 1",
    positionFamilyId: "fork-nc7-e8-a8", exerciseId: "fork-royal-apply", objectiveId: "objective.fork.royal-application",
    pool: "cued", allowedContexts: cued, competencies: ["tactics.fork"],
    response: moveContract("Apply the royal-fork idea, then examine the declared king escape and rook capture.", "Nc7+", "fork", ["Ke7", "Nxa8"]),
    verification: { geometry: "fork", objective: "rules-verified", soundness: "not-assessed", claim: "material-after-declared-reply", expectedMaterialDelta: 5, narrowClaim: "Along the declared Nc7+ Ke7 Nxa8 line, White wins the a8 rook. This is not a claim that Ke7 is forced or that Nc7+ is globally best." },
  }),
  position({
    id: "transfer-pin-2", contentVersion: 1, positionFamilyId: "pin-b4-c3-e1", exerciseId: "pin-apply",
    objectiveId: "objective.pin.independent-application", pool: "cued", allowedContexts: cued, competencies: ["tactics.pin"],
    response: moveContract("Independently establish an absolute pin from Black's side.", "Bb4", "pin"),
    verification: geometryVerification("pin", "Bb4 newly establishes the b4-c3-e1 absolute pin; no further gain is asserted."),
  }),

  position({
    id: "assess-loose-new", contentVersion: 1, fen: "6k1/8/8/8/Qb6/8/8/6K1 w - - 0 1",
    positionFamilyId: "capture-qxb4-c5", exerciseId: "assess-loose-new", objectiveId: "objective.safety.capture-qxb4",
    pool: "held-out", allowedContexts: heldOut, competencies: ["tactics.safety-counting", "tactics.loose-material"],
    response: captureContract("Qxb4", "immediate-gain"),
    verification: { geometry: "hanging-piece", objective: "rules-verified", soundness: "not-assessed", claim: "immediate-material", expectedMaterialDelta: 3, narrowClaim: "Qxb4 immediately wins an undefended bishop; no best-move claim is made." },
  }),
  position({
    id: "assess-defended-new", contentVersion: 1, fen: "6k1/8/8/2p5/Qb6/8/8/6K1 w - - 0 1",
    positionFamilyId: "capture-qxb4-c5", exerciseId: "assess-defended-new", objectiveId: "objective.safety.defended-qxb4",
    pool: "held-out", allowedContexts: heldOut, competencies: ["tactics.safety-counting"],
    response: captureContract("Qxb4", "no-immediate-gain", "cxb4"),
    verification: { geometry: "not-applicable", objective: "rules-verified", soundness: "rules-refuted", claim: "material-after-declared-reply", expectedMaterialDelta: -6, narrowClaim: "After Qxb4 cxb4 the initial mover has a six-point net material loss; this says nothing about other tactics." },
  }),
  position({
    id: "assess-loose-new-2", contentVersion: 1, fen: "6k1/8/8/8/8/r7/8/Q5K1 w - - 0 1",
    positionFamilyId: "capture-qxa3-b4", exerciseId: "assess-loose-new-2", objectiveId: "objective.safety.capture-qxa3",
    pool: "held-out", allowedContexts: heldOut, competencies: ["tactics.safety-counting", "tactics.loose-material"],
    response: captureContract("Qxa3", "immediate-gain"),
    verification: { geometry: "hanging-piece", objective: "rules-verified", soundness: "not-assessed", claim: "immediate-material", expectedMaterialDelta: 5, narrowClaim: "Qxa3 immediately wins an undefended rook; no best-move claim is made." },
  }),
  position({
    id: "assess-defended-new-2", contentVersion: 1, fen: "6k1/8/8/8/1p6/r7/8/Q5K1 w - - 0 1",
    positionFamilyId: "capture-qxa3-b4", exerciseId: "assess-defended-new-2", objectiveId: "objective.safety.defended-qxa3",
    pool: "held-out", allowedContexts: heldOut, competencies: ["tactics.safety-counting"],
    response: captureContract("Qxa3", "no-immediate-gain", "bxa3"),
    verification: { geometry: "not-applicable", objective: "rules-verified", soundness: "rules-refuted", claim: "material-after-declared-reply", expectedMaterialDelta: -4, narrowClaim: "After Qxa3 bxa3 the initial mover has a four-point net material loss; this says nothing about other tactics." },
  }),
  position({
    id: "assess-capture-loose-3", contentVersion: 1, fen: "6k1/8/8/6n1/8/8/8/2B3K1 w - - 0 1",
    positionFamilyId: "capture-bxg5-f6", exerciseId: "assess-capture-loose-3", objectiveId: "objective.safety.capture-bxg5",
    pool: "held-out", allowedContexts: heldOut, competencies: ["tactics.safety-counting", "tactics.loose-material"],
    response: captureContract("Bxg5", "immediate-gain"),
    verification: { geometry: "hanging-piece", objective: "rules-verified", soundness: "not-assessed", claim: "immediate-material", expectedMaterialDelta: 3, narrowClaim: "Bxg5 immediately wins an undefended knight; no best-move claim is made." },
  }),
  position({
    id: "assess-capture-defended-3", contentVersion: 1, fen: "6k1/8/5p2/6n1/8/8/8/2B3K1 w - - 0 1",
    positionFamilyId: "capture-bxg5-f6", exerciseId: "assess-capture-defended-3", objectiveId: "objective.safety.defended-bxg5",
    pool: "held-out", allowedContexts: heldOut, competencies: ["tactics.safety-counting"],
    response: captureContract("Bxg5", "no-immediate-gain", "fxg5"),
    verification: { geometry: "not-applicable", objective: "rules-verified", soundness: "rules-refuted", claim: "material-after-declared-reply", expectedMaterialDelta: 0, narrowClaim: "After Bxg5 fxg5 the initial mover has no net material gain; this says nothing about other tactics." },
  }),
  position({
    id: "assess-fork-new", contentVersion: 1, fen: "6k1/4r3/7q/8/3NP3/8/8/6K1 w - - 0 1",
    positionFamilyId: "fork-nf5-e7-h6", exerciseId: "assess-fork-new", objectiveId: "objective.fork.neutral-nf5",
    pool: "held-out", allowedContexts: heldOut, competencies: ["tactics.fork"],
    response: moveContract("Find a concrete tactical relationship; its type is not named.", "Nf5", "fork", ["Qg5+"]),
    verification: geometryVerification("fork", "Nf5 demonstrates fork geometry. Qg5+ is a legal forcing reply, not by itself proof that Nf5 is unsound."),
  }),
  position({
    id: "assess-fork-new-2", contentVersion: 1, fen: "r5k1/7q/8/8/8/5P2/2B5/6K1 w - - 0 1",
    positionFamilyId: "fork-be4-a8-h7", exerciseId: "assess-fork-new-2", objectiveId: "objective.fork.neutral-be4",
    pool: "held-out", allowedContexts: heldOut, competencies: ["tactics.fork"],
    response: moveContract("Find a concrete tactical relationship; its type is not named.", "Be4", "fork", ["Qg7+"]),
    verification: geometryVerification("fork", "Be4 demonstrates fork geometry. Qg7+ is a legal forcing reply, not by itself proof that Be4 is unsound."),
  }),
  position({
    id: "assess-fork-reserve-3", contentVersion: 1, fen: "6k1/4q3/8/8/8/8/6K1/R6r w - - 0 1",
    positionFamilyId: "fork-re1-e7-h1", exerciseId: "assess-fork-reserve-3", objectiveId: "objective.fork.neutral-re1",
    pool: "held-out", allowedContexts: heldOut, competencies: ["tactics.fork"],
    response: moveContract("Find a concrete tactical relationship; its type is not named.", "Re1", "fork", ["Rxe1"]),
    verification: geometryVerification("fork", "Re1 attacks e7 and h1. Rxe1 is a legal reply and a reflection prompt, not a proof of global unsoundness."),
  }),
  position({
    id: "assess-pin-new", contentVersion: 1, fen: "4k3/1p6/B1n5/8/8/8/5PPP/6K1 w - - 0 1",
    positionFamilyId: "pin-b5-c6-e8", exerciseId: "assess-pin-new", objectiveId: "objective.pin.neutral-bb5",
    pool: "held-out", allowedContexts: heldOut, competencies: ["tactics.pin"],
    response: moveContract("Find a concrete tactical relationship; its type is not named.", "Bb5", "pin", undefined, [
      { move: "Bxb7", demonstratedPattern: "hanging-piece", note: "Bxb7 is a verified loose-material observation. It receives alternative-observation credit, not target-pin credit." },
    ]),
    verification: geometryVerification("pin", "Bb5 establishes the target pin. Bxb7 is separately accepted as verified loose-material geometry; neither observation is a best-move claim."),
  }),
  position({
    id: "assess-pin-new-2", contentVersion: 1, fen: "k7/n7/8/8/8/8/4K3/7R w - - 0 1",
    positionFamilyId: "pin-a1-a7-a8", exerciseId: "assess-pin-new-2", objectiveId: "objective.pin.neutral-ra1",
    pool: "held-out", allowedContexts: heldOut, competencies: ["tactics.pin"],
    response: moveContract("Find a concrete tactical relationship; its type is not named.", "Ra1", "pin"),
    verification: geometryVerification("pin", "Ra1 newly establishes the a1-a7-a8 absolute pin; no material gain is claimed."),
  }),
  position({
    id: "assess-pin-reserve-3", contentVersion: 1, fen: "6k1/5n2/8/8/4B3/8/8/6K1 w - - 0 1",
    positionFamilyId: "pin-d5-f7-g8", exerciseId: "assess-pin-reserve-3", objectiveId: "objective.pin.neutral-bd5",
    pool: "held-out", allowedContexts: heldOut, competencies: ["tactics.pin"],
    response: moveContract("Find a concrete tactical relationship; its type is not named.", "Bd5", "pin"),
    verification: geometryVerification("pin", "Bd5 newly establishes the d5-f7-g8 absolute pin; overall soundness is not assessed."),
  }),
  position({
    id: "assess-pin-reserve-4", contentVersion: 1, fen: "7k/6n1/6Q1/8/8/8/8/6K1 w - - 0 1",
    positionFamilyId: "pin-f6-g7-h8", exerciseId: "assess-pin-reserve-4", objectiveId: "objective.pin.neutral-qf6",
    pool: "held-out", allowedContexts: heldOut, competencies: ["tactics.pin"],
    response: moveContract("Find a concrete tactical relationship; its type is not named.", "Qf6", "pin"),
    verification: geometryVerification("pin", "Qf6 newly establishes the f6-g7-h8 absolute pin; overall soundness is not assessed."),
  }),
];

export const competencyClaims = {
  "tactics.safety-counting": {
    name: "Capture-safety discrimination",
    description: "Evaluate a displayed capture while accounting for an immediate legal recapture. This does not measure independent move generation or a general attacker/defender count.",
  },
  "tactics.loose-material": { name: "Loose-material recognition", description: "Recognize rule-verified loose material in the displayed capture task." },
  "tactics.fork": { name: "Fork geometry", description: "Recognize rule-verified double attacks without inferring soundness." },
  "tactics.pin": { name: "Absolute-pin geometry", description: "Recognize newly established absolute king pins without inferring material gain." },
} satisfies Record<CurriculumCompetency, { name: string; description: string }>;

export const evidencePolicy = {
  independent: { distinctPositions: 2 },
  retained: { distinctDelayedReviewItems: 2 },
  transferred: {
    distinctObservedNewFamilies: 2,
    requiredCue: "neutral-mixed" as const,
    positionNewFamilyFamiliar: "position-transfer-only" as const,
    positionNewDifferentFamily: "eligible" as const,
  },
  dimensionsIndependent: true,
  delayedFailure: "weakens-current-retention-preserves-peak-and-transfer-observations" as const,
  exhaustedContent: "stronger-state-unestablished-not-weakness" as const,
};

export type CompetencyCoverage = {
  competency: CurriculumCompetency;
  teachingItems: string[];
  independentApplications: string[];
  delayedReviewItems: string[];
  mixedAssessmentPositions: string[];
  transferEligiblePositions: string[];
  transferEligibleFamilies: string[];
};

/** Competencies established by a successful authored target response. */
export function assessedResponseCompetencies(content: CurriculumPosition): CurriculumCompetency[] {
  // A capture judgment never establishes independent loose-material generation.
  if (content.response.kind === "capture-choice") return ["tactics.safety-counting"];
  return content.response.targetPattern ? [...content.competencies] : [];
}

export function buildCompetencyCoverage(positions: CurriculumPosition[]): CompetencyCoverage[] {
  return curriculumCompetencies.map((competency) => {
    const relevant = positions.filter((item) => item.competencies.includes(competency));
    const taughtFamilies = new Set(relevant.filter((item) => item.pool === "teaching").map((item) => item.positionFamilyId));
    // Coverage follows the accepted response contract, not historical labels.
    const assessments = positions.filter((item) => item.pool === "held-out"
      && item.allowedContexts.includes("neutral-mixed")
      && assessedResponseCompetencies(item).includes(competency));
    const transferable = assessments.filter((item) => !taughtFamilies.has(item.positionFamilyId));
    return {
      competency,
      teachingItems: relevant.filter((item) => item.pool === "teaching").map((item) => item.exerciseId),
      independentApplications: relevant.filter((item) => item.pool === "cued").map((item) => item.exerciseId),
      delayedReviewItems: [...new Set(relevant.map((item) => item.reviewItemId))],
      mixedAssessmentPositions: assessments.map((item) => item.id),
      transferEligiblePositions: transferable.map((item) => item.id),
      transferEligibleFamilies: [...new Set(transferable.map((item) => item.positionFamilyId))],
    };
  });
}

export const competencyCoverage = buildCompetencyCoverage(curriculumPositions);
