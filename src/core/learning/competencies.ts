import type { LearningArea, LearningAttempt, SaveState } from "../storage/db.js";
import { baseAttemptKey, independentSuccess, outcomeOf, understandingEvidence } from "./attempts.js";
import { due } from "../srs/scheduler.js";
import { openingSrsEntries } from "../srs/keys.js";
import { transferPuzzles } from "../../data/content.js";
import { assessedResponseCompetencies, curriculumPositions, type CurriculumPosition } from "../../data/curriculum.js";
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
  { id: "tactics.safety-counting", name: "Capture-safety discrimination", description: "Evaluate a displayed capture while accounting for an immediate legal recapture. This does not measure independent move generation.", domain: "tactics", prerequisites: ["board.coordinates"], difficulty: [1, 3], exerciseTypes: ["capture-choice"], successCriteria: "The material result of the displayed candidate is judged after the verified immediate reply.", reinforcement: "Contrast defended and undefended candidates without revealing the judgment beforehand.", advancementEvidence: "Two independent judgments on distinct positions; delayed and transfer evidence remain separate." },
  { id: "tactics.loose-material", name: "Loose-material awareness", description: "Notice material that can be captured without a verified defender.", domain: "tactics", prerequisites: ["board.coordinates"], difficulty: [1, 4], exerciseTypes: ["blunder-repair", "transfer", "lesson-move"], successCriteria: "The verified capture is played; judging a displayed capture does not establish independent move generation.", reinforcement: "Contrast loose pieces with defended lookalikes.", advancementEvidence: "Independent move observations on distinct positions; delayed and neutral different-family evidence are separate." },
  { id: "tactics.fork", name: "Fork recognition", description: "See one moved piece creating two relevant attacks, without inferring tactical soundness or forced gain.", domain: "tactics", prerequisites: ["board.coordinates"], difficulty: [2, 5], exerciseTypes: ["blunder-repair", "transfer", "lesson-move"], successCriteria: "A rule-verified fork is played; an equivalent move alone does not establish fork recognition.", reinforcement: "Cued practice followed by neutral, unlabelled transfer when available.", advancementEvidence: "Two independent geometric observations on distinct positions; delayed and different-family evidence are separate." },
  { id: "tactics.pin", name: "Absolute-pin recognition", description: "See a line piece preventing an enemy defender from exposing its king.", domain: "tactics", prerequisites: ["board.coordinates"], difficulty: [2, 4], exerciseTypes: ["blunder-repair", "transfer", "lesson-move"], successCriteria: "A move creates a rule-verified absolute pin to the enemy king.", reinforcement: "Compare absolute pins with relative pressure and defended lookalikes.", advancementEvidence: "Two independent geometric observations on distinct positions; delayed and observed-new different-family evidence are separate." },
  { id: "endgame.objectives", name: "Endgame objective play", description: "Pursue a concrete promotion, mate, draw, or win objective against local opposition.", domain: "endgames", prerequisites: ["board.coordinates"], difficulty: [2, 6], exerciseTypes: ["endgame-sparring"], successCriteria: "The drill's stated objective is achieved in actual play.", reinforcement: "Replay the objective later from the original position.", advancementEvidence: "Objective completion; no theoretical tablebase claim is inferred." },
  { id: "study.master-decisions", name: "Master-move recognition", description: "Consider annotated historical decisions in their actual positions.", domain: "study", prerequisites: ["board.coordinates"], difficulty: [2, 6], exerciseTypes: ["guess-master-move"], successCriteria: "The historical move is identified before its commentary is revealed.", reinforcement: "Study the concrete continuation, then revisit another critical moment.", advancementEvidence: "Independent recognition; this is study evidence, not proof of gameplay integration." },
];

const stateRank = Object.fromEntries(competencyStates.map((state, index) => [state, index])) as Record<CompetencyState, number>;
const DAY = 86_400_000;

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

function lessonContent(attempt: LearningAttempt): CurriculumPosition | undefined {
  return curriculumPositions.find((item) => item.exerciseId === attempt.exerciseId);
}

/**
 * One shared mapping from an actual response to relevant competencies. A lesson
 * alternative maps only to its demonstrated relationship; a capture judgment
 * maps to safety discrimination rather than independent move discovery.
 */
export function competencyIdsForAttempt(attempt: LearningAttempt, state: Pick<SaveState, "blunders">): string[] {
  if (attempt.lesson) {
    const response = attempt.lesson.response;
    if (response.resolution === "alternative") return [...response.alternativeCompetencies];
    if (response.taskSatisfied) return [...response.targetCompetencies];
    // An unsuccessful response remains relevant to the authored target, but it
    // never satisfies the independent-demonstration predicate below.
    return lessonContent(attempt)?.competencies || [];
  }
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

function requiredPattern(definitionId: string): TacticPattern | undefined {
  return {
    "tactics.mate-one": "mate-one",
    "tactics.loose-material": "hanging-piece",
    "tactics.fork": "fork",
    "tactics.pin": "pin",
  }[definitionId] as TacticPattern | undefined;
}

function demonstratesCompetency(attempt: LearningAttempt, definitionId: string, state: Pick<SaveState, "blunders">) {
  if (!independentSuccess(attempt) || !competencyIdsForAttempt(attempt, state).includes(definitionId)) return false;
  if (attempt.lesson) {
    const response = attempt.lesson.response;
    const context = attempt.lesson.context;
    return response.taskSatisfied && response.independentEligible && context.assessmentEligible
      && context.cueType !== "guided" && context.cueType !== "open-exploration"
      && (response.resolution === "target" || response.resolution === "alternative");
  }
  const pattern = requiredPattern(definitionId);
  return !pattern || demonstratesPattern(attempt.demonstratedPattern, pattern);
}

function positionKey(attempt: LearningAttempt) {
  return attempt.positionId || baseAttemptKey(attempt.key);
}

function reviewItemKey(attempt: LearningAttempt) {
  return attempt.exerciseId || baseAttemptKey(attempt.key);
}

export type AssessmentAvailability = {
  authoredPositions: number;
  authoredFamilies: number;
  eligiblePositions: number;
  eligibleFamilies: number;
  /** Eligible positions reachable through the real Phase 1E mixed controller. */
  deliverablePositions: number;
  deliverableFamilies: number;
  /** New-family positions that can genuinely qualify for transfer evidence. */
  qualifyingTransferPositions: number;
  qualifyingTransferFamilies: number;
  historyEstablished: boolean;
  status: "available" | "exhausted" | "not-playable";
};

export function assessmentAvailability(
  state: Pick<SaveState, "exposures" | "exposureTrackingStartedAt">,
  competencyId: string,
): AssessmentAvailability {
  const authored = curriculumPositions.filter((item) => item.pool === "held-out" && assessedResponseCompetencies(item).some((id) => id === competencyId));
  const eligible = authored.filter((item) => {
    if (state.exposures[item.exactPositionIdentity]) return false;
    return !curriculumPositions.some((other) => other.positionFamilyId === item.positionFamilyId && state.exposures[other.exactPositionIdentity]);
  });
  // Every held-out position now has a real CourseController delivery path.
  const deliverable = eligible;
  const qualifyingTransfer = state.exposureTrackingStartedAt === null ? [] : eligible;
  const historyEstablished = state.exposureTrackingStartedAt !== null;
  return {
    authoredPositions: authored.length,
    authoredFamilies: new Set(authored.map((item) => item.positionFamilyId)).size,
    eligiblePositions: eligible.length,
    eligibleFamilies: new Set(eligible.map((item) => item.positionFamilyId)).size,
    deliverablePositions: deliverable.length,
    deliverableFamilies: new Set(deliverable.map((item) => item.positionFamilyId)).size,
    qualifyingTransferPositions: qualifyingTransfer.length,
    qualifyingTransferFamilies: new Set(qualifyingTransfer.map((item) => item.positionFamilyId)).size,
    historyEstablished,
    status: eligible.length === 0 ? "exhausted" : deliverable.length === 0 ? "not-playable" : "available",
  };
}

export type CompetencyEvidenceSignals = {
  sparseEvidence: boolean;
  establishedIndependent: boolean;
  weakDelayedRetention: boolean;
  limitedObservedTransfer: boolean;
  highAssistanceDependence: boolean;
  recurringRelevantMistakes: boolean;
  assessmentContentUnavailable: boolean;
};

export type NextPracticeDirection = "guided-practice" | "independent-application" | "delayed-review" | "neutral-assessment" | "actual-play" | "maintain" | "assessment-unavailable";

export type CompetencyProgress = {
  definition: CompetencyDefinition;
  interpretationVersion: 2;
  peakInterpretationVersion: 1 | 2;
  state: CompetencyState;
  peakState: CompetencyState;
  evidenceStrength: "sparse" | "growing" | "multi-context";
  /** Instructional exposure, including presentations without assessed evidence. */
  exposed: boolean;
  evidence: number;
  /** Assisted/revealed responses in assessment-eligible contexts, not ordinary guidance. */
  assessmentAssisted: number;
  /** Observed-new neutral responses that needed correction or remained unsuccessful. */
  transferUnsuccessful: number;
  /** Qualifying independent successes, deduplicated by exact position. */
  independent: number;
  /** Substantive delayed responses, excluding invalid/unverified/skipped input. */
  delayed: number;
  /** Historical delayed independent successes, deduplicated by review item. */
  retained: number;
  /** Currently unweakened delayed review items. */
  currentRetained: number;
  /** Qualifying neutral-mixed observed-new successes, deduplicated by authored family. */
  transferred: number;
  integrated: number;
  assisted: number;
  corrected: number;
  unsuccessful: number;
  regressed: boolean;
  due: boolean;
  lastPracticed: number | null;
  assessment: AssessmentAvailability;
  signals: CompetencyEvidenceSignals;
  nextPractice: NextPracticeDirection;
};

function elevatedState(current: CompetencyState, candidate: CompetencyState) {
  return stateRank[candidate] > stateRank[current] ? candidate : current;
}

export function buildCompetencyProfile(
  state: Pick<SaveState, "learning" | "blunders" | "srs" | "exposures" | "exposureTrackingStartedAt">,
  now = Date.now(),
): CompetencyProgress[] {
  const personal = new Map(state.blunders.filter((item) => !item.starter && item.timestamp !== undefined).map((item) => [item.id, item.timestamp!]));
  const isDelayed = (attempt: LearningAttempt) => {
    if (attempt.reviewKind === "delayed") return true;
    if (attempt.reviewKind === "relearning") {
      // Legacy non-lesson records retain their explicit meaning. New lesson
      // relearning must prove both due arrival and a meaningful real delay.
      if (!attempt.lesson) return true;
      return attempt.reviewDueTimestamp !== undefined && attempt.previousReviewedAt !== undefined
        && attempt.timestamp >= attempt.reviewDueTimestamp
        && attempt.timestamp >= attempt.previousReviewedAt + DAY;
    }
    return attempt.reviewKind === undefined && attempt.area === "tactics" && personal.has(baseAttemptKey(attempt.key))
      && attempt.timestamp >= personal.get(baseAttemptKey(attempt.key))! + DAY;
  };

  return competencies.map((definition) => {
    const relevant = state.learning
      .filter((attempt) => !attempt.mergeConflictOf && competencyIdsForAttempt(attempt, state).includes(definition.id))
      .sort((a, b) => a.timestamp - b.timestamp);
    const attempts = relevant.filter((attempt) => understandingEvidence(attempt)
      || (attempt.lesson?.context.cueType === "open-exploration" && attempt.lesson.response.taskSatisfied));
    const exposed = relevant.length > 0 || curriculumPositions.some((content) => {
      if (!state.exposures[content.exactPositionIdentity]) return false;
      const ids = content.pool === "held-out" ? assessedResponseCompetencies(content) : content.competencies;
      return (ids as readonly string[]).includes(definition.id);
    });
    const independentAttempts = attempts.filter((attempt) => demonstratesCompetency(attempt, definition.id, state));
    const independentPositions = new Set(independentAttempts.map(positionKey));
    const delayedIndependent = independentAttempts.filter(isDelayed);
    const retainedItems = new Set(delayedIndependent.map(reviewItemKey));
    const currentRetainedItems = new Set<string>();
    const currentDelayedDifficulty = new Set<string>();
    for (const attempt of relevant.filter(isDelayed)) {
      const outcome = outcomeOf(attempt);
      const item = reviewItemKey(attempt);
      if (demonstratesCompetency(attempt, definition.id, state)) {
        currentRetainedItems.add(item);
        currentDelayedDifficulty.delete(item);
      } else if (["unsuccessful", "corrected", "assisted", "revealed"].includes(outcome)) {
        currentRetainedItems.delete(item);
        currentDelayedDifficulty.add(item);
      }
    }

    // Only an independently demonstrated target in a neutral, observed-new,
    // different-family lesson qualifies. Alternative motifs deliberately do not
    // borrow the target position's family identity for stronger transfer credit.
    const transferFamilies = new Set(independentAttempts.filter((attempt) => {
      if (!attempt.lesson || attempt.lesson.response.resolution !== "target") return false;
      const context = attempt.lesson.context;
      return context.assessmentEligible && context.cueType === "neutral-mixed"
        && context.novelty === "new" && context.familyNovelty === "new";
    }).map((attempt) => attempt.lesson!.context.positionFamilyId));
    const integratedAttempts = independentAttempts.filter((attempt) => !attempt.lesson
      && attempt.transferType === "gameplay" && attempt.reviewKind === "gameplay");

    // Guided successful application can support assisted recognition. Mere
    // exploration or exposure remains Introduced and never manufactures ability.
    const recognized = attempts.filter((attempt) => ["independent", "corrected", "assisted"].includes(outcomeOf(attempt)));
    let current: CompetencyState = attempts.length || exposed ? "Introduced" : "Unexplored";
    if (recognized.length) current = "Recognized";
    if (independentPositions.size >= 2) current = "Independent";
    if (currentRetainedItems.size >= 2) current = "Retained";
    if (transferFamilies.size >= 2) current = "Transferred";
    if (integratedAttempts.length) current = "Integrated";

    let versionTwoPeak: CompetencyState = attempts.length || exposed ? "Introduced" : "Unexplored";
    if (recognized.length) versionTwoPeak = "Recognized";
    if (independentPositions.size >= 2) versionTwoPeak = "Independent";
    if (retainedItems.size >= 2) versionTwoPeak = "Retained";
    if (transferFamilies.size >= 2) versionTwoPeak = "Transferred";
    if (integratedAttempts.length) versionTwoPeak = "Integrated";

    // Version 1 historical peaks remain visible for pre-lesson records. They are
    // labels about old evidence, not a way to satisfy the stricter v2 thresholds.
    let legacyPeak: CompetencyState = "Unexplored";
    const legacyIndependent = relevant.filter((attempt) => !attempt.lesson && independentSuccess(attempt));
    if (legacyIndependent.length) legacyPeak = "Independent";
    if (legacyIndependent.some(isDelayed)) legacyPeak = "Retained";
    if (legacyIndependent.some((attempt) => attempt.novelty === "new"
      && (attempt.transferType === "cued-transfer" || attempt.transferType === "uncued-transfer"))) legacyPeak = "Transferred";
    if (integratedAttempts.length) legacyPeak = "Integrated";
    const peakInterpretationVersion = stateRank[legacyPeak] > stateRank[versionTwoPeak] ? 1 : 2;
    const peakState = peakInterpretationVersion === 1 ? legacyPeak : versionTwoPeak;

    const latest = attempts.at(-1);
    const regressed = currentRetainedItems.size < retainedItems.size;
    const assisted = attempts.filter((attempt) => outcomeOf(attempt) === "assisted").length;
    const corrected = attempts.filter((attempt) => outcomeOf(attempt) === "corrected").length;
    const unsuccessful = attempts.filter((attempt) => outcomeOf(attempt) === "unsuccessful").length;
    const assessmentAssisted = relevant.filter((attempt) => {
      if (attempt.lesson && (!attempt.lesson.context.assessmentEligible
        || ["guided", "open-exploration"].includes(attempt.lesson.context.cueType))) return false;
      return ["assisted", "revealed"].includes(outcomeOf(attempt))
        || (outcomeOf(attempt) === "corrected" && ((attempt.hintLevel || 0) > 0 || attempt.answerRevealed === true));
    }).length;
    const transferUnsuccessful = relevant.filter((attempt) => attempt.lesson
      && attempt.lesson.context.cueType === "neutral-mixed" && attempt.lesson.context.novelty === "new"
      && attempt.lesson.context.familyNovelty === "new" && ["unsuccessful", "corrected"].includes(outcomeOf(attempt))).length;
    const recurrenceSources = new Set<string>();
    const pattern = requiredPattern(definition.id);
    if (pattern) {
      for (const blunder of state.blunders) {
        if (blunder.starter || blunder.pattern !== pattern || !blunder.evaluation?.complete) continue;
        const occurrences = blunder.occurrences?.length ? blunder.occurrences : blunder.timestamp !== undefined ? [{ timestamp: blunder.timestamp, bad: blunder.bad, gameId: blunder.sourceGameId }] : [];
        for (const occurrence of occurrences) recurrenceSources.add(occurrence.gameId || `${blunder.id}:${occurrence.timestamp}`);
      }
    }
    const assessment = assessmentAvailability(state, definition.id);
    const dueOpening = definition.id === "opening.repertoire" && openingSrsEntries(state.srs).some(([, item]) => due(item, now));
    const dueLesson = Object.entries(state.srs).some(([key, item]) => {
      if (!key.startsWith("lesson:") || !due(item, now)) return false;
      const content = curriculumPositions.find((position) => position.exerciseId === key.slice("lesson:".length));
      return !!content && (content.competencies as readonly string[]).includes(definition.id);
    });
    const dueTactic = definition.domain === "tactics" && state.blunders.some((item) => !item.archived
      && competencyIdsForAttempt({ id: "due", area: "tactics", correct: false, key: item.id, timestamp: 0 }, state).includes(definition.id)
      && item.nextDueTimestamp !== undefined && item.nextDueTimestamp <= now
      && (item.deferredUntil === undefined || item.deferredUntil <= now));

    let nextPractice: NextPracticeDirection = "maintain";
    if (regressed || currentDelayedDifficulty.size) nextPractice = "delayed-review";
    else if (independentPositions.size < 2) nextPractice = assessment.deliverablePositions ? "independent-application" : "guided-practice";
    else if (currentRetainedItems.size < 2) nextPractice = "delayed-review";
    else if (transferFamilies.size < 2) nextPractice = assessment.qualifyingTransferPositions ? "neutral-assessment" : "assessment-unavailable";
    else if (!integratedAttempts.length) nextPractice = "actual-play";

    return {
      definition,
      interpretationVersion: 2,
      peakInterpretationVersion,
      state: current,
      peakState,
      evidenceStrength: independentPositions.size < 2 ? "sparse" : transferFamilies.size >= 2 || retainedItems.size >= 2 ? "multi-context" : "growing",
      exposed,
      evidence: attempts.length,
      assessmentAssisted,
      transferUnsuccessful,
      independent: independentPositions.size,
      delayed: relevant.filter((attempt) => isDelayed(attempt) && !["invalid", "unverified", "skipped"].includes(outcomeOf(attempt))).length,
      retained: retainedItems.size,
      currentRetained: currentRetainedItems.size,
      transferred: transferFamilies.size,
      integrated: integratedAttempts.length,
      assisted,
      corrected,
      unsuccessful,
      regressed,
      due: dueOpening || dueLesson || dueTactic,
      lastPracticed: latest?.timestamp || null,
      assessment,
      signals: {
        sparseEvidence: independentPositions.size < 2,
        establishedIndependent: independentPositions.size >= 2,
        weakDelayedRetention: regressed || currentDelayedDifficulty.size > 0,
        limitedObservedTransfer: transferFamilies.size < 2,
        highAssistanceDependence: assessmentAssisted >= 2 && assessmentAssisted > independentAttempts.length,
        recurringRelevantMistakes: recurrenceSources.size >= 2,
        assessmentContentUnavailable: definition.domain === "tactics" && assessment.eligiblePositions === 0,
      },
      nextPractice,
    };
  });
}
