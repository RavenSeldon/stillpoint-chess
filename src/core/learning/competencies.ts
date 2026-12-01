import type { LearningArea, LearningAttempt, SaveState } from "../storage/db.js";
import { baseAttemptKey, independentSuccess, outcomeOf, understandingEvidence } from "./attempts.js";
import { due } from "../srs/scheduler.js";
import { transferPuzzles } from "../../data/content.js";
import { demonstratesPattern, tacticPatterns, type TacticPattern } from "./patterns.js";

export const competencyStates = ["Unexplored", "Introduced", "Recognized", "Independent", "Retained", "Transferred", "Integrated"] as const;
export type CompetencyState = typeof competencyStates[number];

export type CompetencyDefinition = {
  id: string;
  name: string;
  description: string;
  domain: LearningArea;
  prerequisites: string[];
  difficulty: [number, number];
  exerciseTypes: string[];
  successCriteria: string;
  reinforcement: string;
  advancementEvidence: string;
};

/** Only competencies with real, currently playable instructional coverage. */
export const competencies: CompetencyDefinition[] = [
  { id: "board.coordinates", name: "Coordinate fluency", description: "Locate squares accurately from either side of the board.", domain: "visualization", prerequisites: [], difficulty: [1, 2], exerciseTypes: ["coordinate-sprint"], successCriteria: "The named square is selected on the first response.", reinforcement: "Short mixed-orientation coordinate practice.", advancementEvidence: "Independent responses across different squares and orientations." },
  { id: "board.square-color", name: "Square-color sense", description: "Know a square's color without seeing the board.", domain: "visualization", prerequisites: ["board.coordinates"], difficulty: [1, 2], exerciseTypes: ["square-color"], successCriteria: "The color is identified using file and rank parity.", reinforcement: "Boardless square-color prompts.", advancementEvidence: "Independent responses on varied coordinates." },
  { id: "calculation.knight-path", name: "Knight-path visualization", description: "Hold a shortest legal knight route in mind.", domain: "calculation", prerequisites: ["board.coordinates"], difficulty: [2, 4], exerciseTypes: ["knight-path"], successCriteria: "Both the minimum distance and a complete legal shortest path are supplied.", reinforcement: "A new start and target square without a visible route.", advancementEvidence: "Exact independent solutions on varied square pairs." },
  { id: "opening.repertoire", name: "Repertoire recall", description: "Retrieve authored opening moves and explain their purposes.", domain: "openings", prerequisites: ["board.coordinates"], difficulty: [1, 4], exerciseTypes: ["opening-recall"], successCriteria: "The complete line is recalled without hints or incorrect moves.", reinforcement: "A delayed recall drill, not another immediate replay.", advancementEvidence: "Independent delayed recall; immediate repetitions do not establish retention." },
  { id: "calculation.sequence", name: "Opening-sequence visualization", description: "Imagine a short legal opening sequence and its resulting continuation.", domain: "calculation", prerequisites: ["board.coordinates"], difficulty: [2, 4], exerciseTypes: ["mental-replay"], successCriteria: "The authored continuation is entered against the imagined position.", reinforcement: "A different unexposed sequence, with the visible board held still.", advancementEvidence: "Independent responses; these sequences are not claimed to be unique tactical puzzles." },
  { id: "tactics.mate-one", name: "Mate-in-one recognition", description: "See a legal move that ends the game immediately.", domain: "tactics", prerequisites: ["board.coordinates"], difficulty: [1, 3], exerciseTypes: ["blunder-repair", "transfer"], successCriteria: "A rule-verified checkmate is played without assistance.", reinforcement: "Delayed repair, then the same idea in an unexposed position.", advancementEvidence: "Independent repair, delayed recall, and verified transfer are separate milestones." },
  { id: "tactics.loose-material", name: "Loose-material awareness", description: "Notice material that can be captured without a verified defender.", domain: "tactics", prerequisites: ["board.coordinates"], difficulty: [1, 4], exerciseTypes: ["blunder-repair", "transfer"], successCriteria: "The verified capture is played; an equivalent move alone does not establish loose-material recognition.", reinforcement: "Contrast loose pieces with defended lookalikes.", advancementEvidence: "Independent repair and independent application in an observed-new position." },
  { id: "tactics.fork", name: "Fork recognition", description: "See one moved piece creating two relevant attacks.", domain: "tactics", prerequisites: ["board.coordinates"], difficulty: [2, 5], exerciseTypes: ["blunder-repair", "transfer"], successCriteria: "A rule-verified fork is played; an equivalent move alone does not establish fork recognition.", reinforcement: "Cued practice followed by mixed, unlabelled transfer when available.", advancementEvidence: "Geometric verification plus independent delayed and transfer evidence." },
  { id: "tactics.pin", name: "Absolute-pin recognition", description: "See a line piece preventing an enemy defender from exposing its king.", domain: "tactics", prerequisites: ["board.coordinates"], difficulty: [2, 4], exerciseTypes: ["blunder-repair", "transfer"], successCriteria: "A move creates a rule-verified absolute pin to the enemy king.", reinforcement: "Compare absolute pins with relative pressure and defended lookalikes.", advancementEvidence: "Geometric verification plus independent delayed and observed-new transfer evidence." },
  { id: "endgame.objectives", name: "Endgame objective play", description: "Pursue a concrete promotion, mate, draw, or win objective against local opposition.", domain: "endgames", prerequisites: ["board.coordinates"], difficulty: [2, 6], exerciseTypes: ["endgame-sparring"], successCriteria: "The drill's stated objective is achieved in actual play.", reinforcement: "Replay the objective later from the original position.", advancementEvidence: "Objective completion; no theoretical tablebase claim is inferred." },
  { id: "study.master-decisions", name: "Master-move recognition", description: "Consider annotated historical decisions in their actual positions.", domain: "study", prerequisites: ["board.coordinates"], difficulty: [2, 6], exerciseTypes: ["guess-master-move"], successCriteria: "The historical move is identified before its commentary is revealed.", reinforcement: "Study the concrete continuation, then revisit another critical moment.", advancementEvidence: "Independent recognition; this is study evidence, not proof of gameplay integration." },
];

const stateRank = Object.fromEntries(competencyStates.map((state, index) => [state, index])) as Record<CompetencyState, number>;

export function targetPatternForAttempt(attempt: LearningAttempt, state: Pick<SaveState, "blunders">): TacticPattern | null {
  if (attempt.area !== "tactics") return null;
  const key = baseAttemptKey(attempt.key);
  if (key.startsWith("transfer:")) {
    const exerciseId = key.slice("transfer:".length).split(":")[0];
    return transferPuzzles.find((puzzle) => puzzle.id === exerciseId)?.pattern
      || state.blunders.find((blunder) => blunder.id === exerciseId)?.pattern
      || ((tacticPatterns as readonly string[]).includes(exerciseId) ? exerciseId as TacticPattern : null);
  }
  return state.blunders.find((item) => item.id === key)?.pattern || null;
}

export function competencyIdsForAttempt(attempt: LearningAttempt, state: Pick<SaveState, "blunders">): string[] {
  const key = baseAttemptKey(attempt.key);
  if (key.startsWith("coordinate:")) return ["board.coordinates"];
  if (key.startsWith("color:")) return ["board.square-color"];
  if (key.startsWith("knight:")) return ["calculation.knight-path"];
  if (attempt.area === "openings") return ["opening.repertoire"];
  if (attempt.area === "calculation") return ["calculation.sequence"];
  if (attempt.area === "endgames") return ["endgame.objectives"];
  if (attempt.area === "study") return ["study.master-decisions"];
  const pattern = targetPatternForAttempt(attempt, state);
  if (pattern === "mate-one") return ["tactics.mate-one"];
  if (pattern === "hanging-piece") return ["tactics.loose-material"];
  if (pattern === "fork") return ["tactics.fork"];
  if (pattern === "pin") return ["tactics.pin"];
  return [];
}

export type CompetencyProgress = {
  definition: CompetencyDefinition;
  state: CompetencyState;
  peakState: CompetencyState;
  confidence: number;
  evidence: number;
  independent: number;
  retained: number;
  transferred: number;
  regressed: boolean;
  due: boolean;
  lastPracticed: number | null;
};

export function buildCompetencyProfile(state: Pick<SaveState, "learning" | "blunders" | "srs">, now = Date.now()): CompetencyProgress[] {
  return competencies.map((definition) => {
    const attempts = state.learning
      .filter((attempt) => competencyIdsForAttempt(attempt, state).includes(definition.id) && understandingEvidence(attempt))
      .sort((a, b) => a.timestamp - b.timestamp);
    const requiredPattern = {
      "tactics.mate-one": "mate-one",
      "tactics.loose-material": "hanging-piece",
      "tactics.fork": "fork",
      "tactics.pin": "pin",
    }[definition.id];
    // Engine equivalence is a successful decision, not proof that the learner
    // demonstrated this position's named motif. New tactical records carry a
    // separate, rule-verified pattern observation for competency credit.
    const independent = attempts.filter((attempt) =>
      independentSuccess(attempt) && (!requiredPattern || demonstratesPattern(attempt.demonstratedPattern, requiredPattern as TacticPattern | undefined)),
    );
    const retained = independent.filter((attempt) => attempt.reviewKind === "delayed" || attempt.reviewKind === "relearning");
    const transferred = independent.filter((attempt) => attempt.novelty === "new" && (attempt.transferType === "cued-transfer" || attempt.transferType === "uncued-transfer"));
    const integrated = independent.filter((attempt) => attempt.transferType === "gameplay");
    const recognized = attempts.filter((attempt) => ["corrected", "assisted"].includes(outcomeOf(attempt)));
    let peak: CompetencyState = "Unexplored";
    if (attempts.length) peak = "Introduced";
    if (recognized.length) peak = "Recognized";
    if (independent.length) peak = "Independent";
    if (retained.length) peak = "Retained";
    if (transferred.length) peak = "Transferred";
    if (integrated.length) peak = "Integrated";
    let current = peak;
    const latest = attempts.at(-1);
    const regressed = stateRank[peak] >= stateRank.Retained && latest?.outcome !== undefined && outcomeOf(latest) === "unsuccessful" && (latest.reviewKind === "delayed" || latest.reviewKind === "relearning");
    if (regressed) current = "Independent";
    const uniqueContexts = new Set(attempts.map((attempt) => attempt.positionId || baseAttemptKey(attempt.key))).size;
    const recency = latest ? Math.max(0, 1 - Math.max(0, now - latest.timestamp) / (90 * 86_400_000)) : 0;
    const confidence = Math.round(Math.min(25, attempts.length * 5) + Math.min(20, uniqueContexts * 5) + Math.min(25, independent.length * 8) + Math.min(20, retained.length * 10) + Math.round(recency * 10));
    const dueOpening = definition.id === "opening.repertoire" && Object.values(state.srs).some((item) => due(item, now));
    const dueTactic = definition.domain === "tactics" && state.blunders.some((item) => !item.archived && competencyIdsForAttempt({ id: "due", area: "tactics", correct: false, key: item.id, timestamp: 0 }, state).includes(definition.id) && item.nextDueTimestamp !== undefined && item.nextDueTimestamp <= now && (item.deferredUntil === undefined || item.deferredUntil <= now));
    return {
      definition,
      state: current,
      peakState: peak,
      confidence: Math.min(100, confidence),
      evidence: attempts.length,
      independent: independent.length,
      retained: retained.length,
      transferred: transferred.length,
      regressed,
      due: dueOpening || dueTactic,
      lastPracticed: latest?.timestamp || null,
    };
  });
}
