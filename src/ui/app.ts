import { Chess, INITIAL_FEN, type Color } from "../core/chess/Chess.js";
import { ENGINE_NAME, OfflineEngineAdapter } from "../core/engine/adapter.js";
import {
  cpToWinProbability,
  moveAccuracy,
  classify,
  perspectiveCp,
  whiteScore,
  type Grade,
  type Score,
} from "../core/eval/math.js";
import {
  knightNeighbors,
  shortestKnightPath,
  squareIsLight,
  validateKnightPath,
} from "../core/eval/knight.js";
import {
  LocalDatabase,
  freshState,
  themeIds,
  mergeSaveStates,
  validateSave,
  type SaveState,
  type Blunder,
  type LearningArea,
  type LearningAttempt,
  type Theme,
} from "../core/storage/db.js";
import { PRACTICE_RECOVERY_KEY, practiceScore, restorePractice } from "../core/storage/recovery.js";
import { freshSrs, due, scheduleReview, reviewKind as memoryReviewKind, DAY as SRS_DAY, type SRS } from "../core/srs/scheduler.js";
import { openingSrsEntries } from "../core/srs/keys.js";
import { buildLearningEvidence, buildLearningProfile } from "../core/learning/engine.js";
import { buildCompetencyProfile } from "../core/learning/competencies.js";
import { candidateByRef, personalLessonRef, recommendActivities, type ActivityCandidate, type PracticeDuration, type PracticeGoal } from "../core/learning/policy.js";
import { activatePracticeActivity, changePracticeGoal, completePracticeActivity, createPracticeSession, currentPracticeActivity, endPracticeSession, recoverPracticeSession, skipPracticeActivity } from "../core/learning/session.js";
import { baseAttemptKey, freshActiveAttempt, outcomeLabel, outcomeOf, successfulOutcome, type ActiveAttempt, type AttemptOutcome, type Novelty, type VerificationStatus } from "../core/learning/attempts.js";
import { addExposure, positionIdentity, selectTransferCandidate, transferEligibleCandidates, type ExposureSource } from "../core/learning/exposure.js";
import { comparableAnalysisSet } from "../core/engine/evidence.js";
import { alternativesFromAnalysis, buildMatchMemory, summarizeReviews, MAX_MATCH_MEMORIES, type ReviewEntry, type SavedGameLike } from "../core/coach/review.js";
import { explainMove } from "../core/learning/explanations.js";
import { guideCopy, languageNames, languageTags, lessonCopy, lessonLanguages, scopeNotes, starterLessons, type LessonLanguage } from "../core/learning/languages.js";
import {
  openings,
  masters,
  calculations,
  calculationStart,
  endgames,
  starterBlunders,
  transferPuzzles,
  type TransferPuzzle,
} from "../data/content.js";
import { classifyPattern, patternLabels } from "../core/learning/patterns.js";
import { redCopy, emblem, actionIcon, quietArt, setQuietArt, artSwitch, redHeading, portals } from "./redlight.js";
import { chooseWorld, worldCopy, worldNames } from "./worlds.js";
import { mountPixy } from "./pixy.js";
import { BoardView, type BlindTier } from "./board.js";
import { dressPieces, piecePreference, rememberPieces } from "./pieces.js";
import { SiteLocalizer, rememberLanguage, translateText } from "./localization.js";
import { CourseController } from "./course.js";
import { courseCopy } from "./course-copy.js";
import { competencyCopy, competencyText } from "./competency-copy.js";
import { practiceCopy, practiceExtraCopy, practiceText } from "./practice-copy.js";
import type { LessonTransition } from "../core/learning/lessons.js";
const esc = (s: unknown) =>
  String(s).replace(
    /[&<>"']/g,
    (m) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        m
      ]!,
  );
const $ = (id: string) => document.getElementById(id) as HTMLElement | null;
const LIVE_COACH_KEY = "stillpoint.live-coach.v1";
function liveCoachPreference() {
  try {
    const choice = localStorage.getItem(LIVE_COACH_KEY);
    if (choice === "on" || choice === "off") return choice === "on";
  } catch { /* Private browsing can block device preferences. */ }
  // Keep the same opponent on touch-first devices. Defer the extra
  // searches until requested. A recovered game keeps its own setting.
  return !window.matchMedia("(pointer: coarse)").matches;
}
function btn(id: string, label: string, variant = "", disabled = false) {
  return `<button id="${id}" type="button" class="btn ${variant}" ${disabled ? "disabled" : ""}>${actionIcon(id)}${label}</button>`;
}
function modeButton(id: string, label: string, active: boolean) {
  return `<button id="${id}" type="button" class="btn ${active ? "current" : ""}" aria-pressed="${active}">${actionIcon(id)}${label}</button>`;
}
function download(name: string, text: string, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type })),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function parseTime(value: string) {
  if (value === "zen") return null;
  const [minutes, inc] = value.split("+").map(Number);
  return { remaining: [minutes * 60, minutes * 60], inc };
}
const nav = [
  ["today", "Today"],
  ["path", "Learning Path"],
  ["course", "Lessons"],
  ["play", "Play"],
  ["pixy", "Pixy Studies"],
  ["openings", "Opening Dojo"],
  ["visualize", "Visualization"],
  ["endgames", "Endgames"],
  ["blunders", "Blunder Bank"],
  ["masters", "Master Games"],
  ["settings", "Data & Privacy"],
] as const;
const themeColors: Record<Theme, string> = {
  redlight: "#10090f",
  indigo: "#000000",
  paper: "#f1f0ed",
  forest: "#101b18",
  ember: "#f6ead9",
  cosmos: "#081522",
};

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
function scoreForSide(score: Score, side: Color) {
  return perspectiveCp(whiteScore(score), side);
}
function scoreText(score: Score, side: Color) {
  const own = score.perspective === side ? score : score.kind === "cp"
    ? { ...score, value: -score.value }
    : { ...score, moves: -score.moves };
  if (own.kind === "mate")
    return own.moves > 0 ? `mate in ${own.moves}` : own.moves < 0 ? `mate against in ${Math.abs(own.moves)}` : "checkmate";
  return `${own.value >= 0 ? "+" : ""}${(own.value / 100).toFixed(2)} pawns`;
}

export class App {
  private db = new LocalDatabase();
  private state: SaveState = freshState();
  private engine = new OfflineEngineAdapter();
  private localizer = new SiteLocalizer(() => this.state.settings.language);
  private view = "today";
  private game = new Chess();
  private board: BoardView | null = null;
  private player: Color = "w";
  private orientation: Color = "w";
  private playMode: "play" | "endgame" = "play";
  private playSnapshot: {
    game: Chess;
    player: Color;
    gameResult: string | null;
    gameSaved: boolean;
    currentGameId: string | null;
    reviews: ReviewEntry[];
    rememberedReview: boolean;
    selectedTime: string;
    clocks: number[];
    increment: number;
    coach: boolean;
    status: string;
    coachMessage: string;
    coachLesson: string;
  } | null = null;
  private boardBlind: BlindTier = "standard";
  private peekUntil = 0;
  private coach = liveCoachPreference();
  private depth = 3;
  private reviews: ReviewEntry[] = [];
  private currentGameId: string | null = null;
  private rememberedReview = false;
  private installPrompt: InstallPromptEvent | null = null;
  private installStatus = "";
  private installed = false;
  private offlineReady = false;
  private offlineFailed = false;
  private online = navigator.onLine;
  private lastArrow: { uci: string; color: "green" | "red" } | null = null;
  private coachMessage = "";
  private coachLesson = "";
  private status = "Ready for a new game";
  private gameResult: string | null = null;
  private selectedTime = "zen";
  private clocks: number[] = [600, 600];
  private increment = 0;
  private clockHandle: ReturnType<typeof setInterval> | null = null;
  private gameSaved = false;
  private thinking = false;
  private revision = 0;
  private openingId = openings[0].id;
  private openingMode: "walk" | "drill" = "walk";
  private openingIndex = 0;
  private openingCorrect = 0;
  private openingErrors = 0;
  private openingHints = 0;
  private openingRecorded = false;
  private openingFeedback = "";
  private openingLastSan = "";
  private decisionReview: { reviewPly: number; lineIndex: number; step: number } | null = null;
  private decisionView = false;
  private analyzing = false;
  private analysisProgress = "";
  private blunderBusy = false;
  private blunderFilter: "due" | "new" | "relearning" | "transfer" | "retained" | "all" | "archived" = "due";
  private blunderCompletion: { attemptId: string; outcome: AttemptOutcome } | null = null;
  private transfer: { puzzle: TransferPuzzle; hinted: boolean; feedback: string; showLesson: boolean; novelty: Novelty; originId: string; completed: boolean } | null = null;
  private transferOffer: { puzzle: TransferPuzzle; novelty: Novelty; originId: string } | null = null;
  private gym: "coordinates" | "color" | "knight" | "calculation" =
    "coordinates";
  private sprintRemaining = 60;
  private sprintCount = 0;
  private sprintCorrect = 0;
  private sprintTarget = "e4";
  private sprintOrientation: Color = "w";
  private sprintStarted = false;
  private targetStarted = 0;
  private elapsedTargetMs = 0;
  private gymInterval: ReturnType<typeof setInterval> | null = null;
  private colorTarget = "a1";
  private colorResult = "";
  private knightFrom = "b1";
  private knightTo = "f6";
  private knightResult = "";
  private knightPath: string[] = [];
  private calculationId = calculations[0].id;
  private calculationFeedback = "";
  private calculationRevealed = false;
  private calculationCompleted = false;
  private endgameId = endgames[0].id;
  private blunderId = "example-0";
  private blunderFeedback = "";
  private blunderShowLesson = false;
  private masterId = masters[0].id;
  private masterIndex = 0;
  private masterMode: "study" | "guess" = "study";
  private masterFeedback = "";
  private masterCompleted = false;
  private announcements = "";
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private courseQueue: Promise<void> = Promise.resolve();
  private pageClosing = false;
  private courseController: CourseController;
  private todayGoal: PracticeGoal = "adaptive";
  private todayDuration: PracticeDuration = 5;
  private practiceNotice = "";
  private practiceBusy = false;
  constructor(private root: HTMLElement) {
    this.courseController = new CourseController({
      getState: () => this.state,
      run: (operation) => this.runCourseTransition(operation),
      render: () => this.render(),
      announce: (message) => this.announce(message),
      exit: () => this.switchView("today"),
      completed: () => { void this.continuePracticeSession(); },
      skipped: () => { void this.continuePracticeSession(); },
    });
  }
  async init() {
    await this.db.open();
    this.state = await this.db.read();
    rememberLanguage(this.state.settings.language);
    this.localizer.start();
    if (!this.state.seededStarter) {
      this.state.blunders = starterBlunders();
      this.state.seededStarter = true;
      await this.db.write(this.state);
    }
    const recoveredSession = recoverPracticeSession(this.state, Date.now());
    if (recoveredSession !== this.state) {
      await this.db.write(recoveredSession);
      this.state = recoveredSession;
    }
    const recovered = this.restorePracticeRecovery();
    if (recovered) this.view = "play";
    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      this.installPrompt = event as InstallPromptEvent;
      this.installStatus = "";
      this.refreshInstallPanel();
    });
    window.addEventListener("appinstalled", () => {
      this.installPrompt = null;
      this.installed = true;
      this.installStatus = "Installed. Stillpoint can now open from your app launcher.";
      this.announce(this.installStatus);
      this.refreshInstallPanel();
    });
    window.matchMedia("(display-mode: standalone)").addEventListener("change", (event) => {
      if (event.matches) this.installed = true;
      this.refreshInstallPanel();
    });
    const updateNetwork = () => {
      this.online = navigator.onLine;
      this.refreshInstallPanel();
    };
    window.addEventListener("online", updateNetwork);
    window.addEventListener("offline", updateNetwork);
    if ("serviceWorker" in navigator)
      navigator.serviceWorker.ready.then(() => {
        this.offlineReady = true;
        this.offlineFailed = false;
        this.refreshInstallPanel();
      }).catch(() => {
        this.offlineReady = false;
        this.offlineFailed = true;
        this.refreshInstallPanel();
      });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        this.savePracticeRecovery();
        this.stopClock();
        this.stopGymInterval();
        this.engine.cancel();
        this.thinking = false;
        this.analyzing = false;
        this.analysisProgress = "";
        this.revision++;
        if (this.view === "play") this.updatePlayFeedback();
        // Some browsers dispatch visibilitychange after pagehide has closed
        // IndexedDB. That lifecycle ordering is not a learner storage failure.
        if (!this.pageClosing) this.save().catch(console.error);
      } else {
        if (this.view === "openings") this.autoplayOpening();
        if (this.view === "visualize" && this.sprintStarted)
          this.beginGymTick();
        if (
          this.view === "play" &&
          this.selectedTime !== "zen" &&
          !this.gameResult
        )
          this.startClock();
        if (
          (this.view === "play" || (this.view === "endgames" && this.playMode === "endgame")) &&
          this.game.turn !== this.player &&
          !this.gameResult
        )
          this.engineMove();
      }
    });
    window.addEventListener("pagehide", (event) => {
      // A frozen history entry resumes the same App, including its DB handle.
      // visibilitychange pauses its timers and engine until the tab returns.
      if (event.persisted) return;
      this.pageClosing = true;
      this.savePracticeRecovery();
      this.stopClock();
      this.stopGymInterval();
      this.localizer.stop();
      this.engine.destroy();
      this.db.close();
    });
    this.render();
    if (recovered) {
      if (this.selectedTime !== "zen" && !this.gameResult) this.startClock();
      if (this.game.turn !== this.player && !this.gameResult) this.engineMove();
    }
  }
  private announce(text: string) {
    this.announcements = text;
    const live = $("live");
    if (live) live.textContent = translateText(text, this.state.settings.language);
  }
  private confirm(text: string) {
    return globalThis.confirm(translateText(text, this.state.settings.language));
  }
  private save() {
    // Settings, navigation and lifecycle writes share the course queue and read
    // the latest state only when they run, so an older snapshot cannot win a race.
    const task = this.courseQueue.then(() => this.db.write(this.state));
    this.courseQueue = task.then(() => undefined, () => undefined);
    return task;
  }
  /** Course transitions are computed inside the write queue, never from a stale click-time snapshot. */
  private runCourseTransition(operation: (state: SaveState) => LessonTransition): Promise<LessonTransition> {
    const task = this.courseQueue.then(async () => {
      const result = operation(this.state);
      if (result.state !== this.state) await this.db.write(result.state);
      this.state = result.state;
      // Effects describe the changes already present in result.state; do not replay them.
      return result;
    });
    this.courseQueue = task.then(() => undefined, () => undefined);
    return task;
  }
  /** Session writes use the same serialized boundary as lessons and settings. */
  private runStateTransition(operation: (state: SaveState) => SaveState): Promise<void> {
    const task = this.courseQueue.then(async () => {
      const next = operation(this.state);
      if (next !== this.state) await this.db.write(next);
      this.state = next;
    });
    this.courseQueue = task.then(() => undefined, () => undefined);
    return task;
  }
  private queuedSave: Promise<void> | null = null;
  private saveSoon() {
    // Coalesce only adjacent pending writes. A lesson/session transition
    // changes the queue tail, and mutations during an active write need a new one.
    if (this.queuedSave === this.courseQueue) return;
    const task = this.courseQueue.then(() => {
      if (this.queuedSave === tail) this.queuedSave = null;
      return this.db.write(this.state);
    });
    const tail = task.catch((e) => this.announce("Storage error: " + e.message));
    this.queuedSave = this.courseQueue = tail;
  }
  private recordLearning(
    area: LearningArea,
    outcome: AttemptOutcome,
    key: string,
    details: Partial<Omit<LearningAttempt, "id" | "area" | "correct" | "key" | "timestamp" | "outcome">> & { id?: string } = {},
  ) {
    const timestamp = Date.now();
    const id = details.id || crypto.randomUUID();
    if (this.state.learning.some((attempt) => attempt.id === id)) return false;
    const { id: _ignored, ...evidence } = details;
    this.state.learning.unshift({
      id,
      area,
      correct: successfulOutcome(outcome),
      outcome,
      key,
      timestamp,
      sessionId: details.sessionId || crypto.randomUUID(),
      ...evidence,
    });
    this.saveSoon();
    return true;
  }
  private expose(fen: string, exerciseId: string, source: ExposureSource) {
    if (addExposure(this.state.exposures, fen, exerciseId, source, Date.now())) this.saveSoon();
  }
  private activeAttempt(exerciseId: string, fen?: string, forceNew = false, priorOutcome?: AttemptOutcome): ActiveAttempt {
    const existing = this.state.activeAttempts[exerciseId];
    if (!forceNew && existing?.status === "active") return existing;
    const attempt = freshActiveAttempt(crypto.randomUUID(), exerciseId, Date.now(), fen ? positionIdentity(fen) : undefined, priorOutcome);
    this.state.activeAttempts[exerciseId] = attempt;
    this.saveSoon();
    return attempt;
  }
  private completeAttempt(
    active: ActiveAttempt,
    area: LearningArea,
    outcome: AttemptOutcome,
    key: string,
    details: Partial<Omit<LearningAttempt, "id" | "area" | "correct" | "key" | "timestamp" | "outcome">> = {},
  ) {
    if (active.status === "completed") return false;
    active.status = "completed";
    const recorded = this.recordLearning(area, outcome, key, {
      ...details,
      id: `attempt:${active.id}:final`,
      sessionId: active.id,
      exerciseId: active.exerciseId,
      positionId: active.positionId,
      startedAt: active.startedAt,
      responseTimeMs: Math.max(0, Date.now() - active.startedAt),
      hintLevel: active.hintLevel,
      answerRevealed: active.answerRevealed,
      incorrectAttempts: active.incorrectAttempts,
    });
    if (this.state.activeAttempts[active.exerciseId]?.id === active.id) delete this.state.activeAttempts[active.exerciseId];
    this.saveSoon();
    return recorded;
  }
  private savePracticeRecovery() {
    if (this.playMode !== "play" || this.view !== "play") return;
    try {
      localStorage.setItem(PRACTICE_RECOVERY_KEY, JSON.stringify({
        version: 1,
        savedAt: Date.now(),
        pgn: this.gameResult || this.gameSaved ? this.game.pgn(this.gameResult || undefined) : practiceScore(this.game),
        fen: this.game.fen(),
        player: this.player,
        orientation: this.orientation,
        gameResult: this.gameResult,
        gameSaved: this.gameSaved,
        selectedTime: this.selectedTime,
        clocks: this.clocks,
        increment: this.increment,
        coach: this.coach,
        status: this.status,
        depth: this.depth,
      }));
    } catch {
      // Recovery is an enhancement; blocked or full storage must not interrupt chess.
    }
  }
  private restorePracticeRecovery() {
    try {
      const raw = localStorage.getItem(PRACTICE_RECOVERY_KEY);
      const restored = restorePractice(raw);
      if (!restored) {
        if (raw) localStorage.removeItem(PRACTICE_RECOVERY_KEY);
        return false;
      }
      this.playMode = "play";
      this.playSnapshot = null;
      const saved = restored.snapshot;
      this.game = restored.game;
      this.player = saved.player;
      this.orientation = saved.orientation;
      this.gameResult = saved.gameResult;
      this.gameSaved = saved.gameSaved;
      const recoveredMemory = saved.gameSaved ? this.state.matchMemories.find((memory) => memory.pgn === saved.pgn && memory.playerSide === this.player) : undefined;
      this.currentGameId = recoveredMemory?.id || null;
      this.reviews = recoveredMemory?.reviews || [];
      this.rememberedReview = Boolean(recoveredMemory?.reviews.length);
      this.selectedTime = saved.selectedTime;
      this.clocks = [...saved.clocks];
      this.increment = saved.increment;
      this.coach = saved.coach;
      this.depth = saved.depth;
      const previousStatus = saved.status.replace(/^(?:Recovered recent practice · )+/, "");
      this.status = `Recovered recent practice · ${previousStatus}`;
      this.announcements = "Recent practice game restored";
      return true;
    } catch {
      return false;
    }
  }
  private bind(id: string, fun: () => void) {
    const el = $(id);
    if (el) el.addEventListener("click", fun);
  }
  private onChange(id: string, fun: (value: string) => void) {
    const el = $(id) as HTMLSelectElement | HTMLInputElement | null;
    if (el) el.addEventListener("change", () => fun(el.value));
  }
  private switchView(view: string) {
    if (view === this.view) return;
    if (this.view === "play" && view !== "play") {
      this.playSnapshot = {
        game: this.game,
        player: this.player,
        gameResult: this.gameResult,
        gameSaved: this.gameSaved,
        currentGameId: this.currentGameId,
        reviews: this.reviews,
        rememberedReview: this.rememberedReview,
        selectedTime: this.selectedTime,
        clocks: [...this.clocks],
        increment: this.increment,
        coach: this.coach,
        status: this.status,
        coachMessage: this.coachMessage,
        coachLesson: this.coachLesson,
      };
      this.savePracticeRecovery();
    }
    this.revision++;
    this.engine.cancel();
    this.thinking = false;
    this.analyzing = false;
    this.analysisProgress = "";
    this.stopClock();
    this.stopGymInterval();
    if (view === "play" && this.playSnapshot) {
      const p = this.playSnapshot;
      this.game = p.game;
      this.player = p.player;
      this.gameResult = p.gameResult;
      this.gameSaved = p.gameSaved;
      this.currentGameId = p.currentGameId;
      this.reviews = p.reviews;
      this.rememberedReview = p.rememberedReview;
      this.selectedTime = p.selectedTime;
      this.clocks = p.clocks;
      this.increment = p.increment;
      this.coach = p.coach;
      this.status = p.status;
      this.coachMessage = p.coachMessage;
      this.coachLesson = p.coachLesson;
      this.playSnapshot = null;
      this.playMode = "play";
    }
    this.view = view;
    this.render();
    window.scrollTo({ top: 0, behavior: "instant" });
    if (view === "openings") this.autoplayOpening();
    $("main-content")?.classList.add("view-enter");
    const navigation = document.querySelector<HTMLElement>(".navigation nav");
    const activeTab = navigation?.querySelector<HTMLElement>(".nav-link.active");
    if (navigation && activeTab && navigation.scrollWidth > navigation.clientWidth) {
      navigation.scrollTo({
        left: activeTab.offsetLeft - (navigation.clientWidth - activeTab.offsetWidth) / 2,
        behavior: this.state.settings.reduceMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      });
    }
    if (view === "play") {
      if (this.selectedTime !== "zen" && !this.gameResult) this.startClock();
      if (this.game.turn !== this.player && !this.gameResult) this.engineMove();
    }
    if (
      view === "endgames" &&
      this.playMode === "endgame" &&
      this.game.turn !== this.player &&
      !this.gameResult
    )
      this.engineMove();
  }
  private layout(
    title: string,
    eyebrow: string,
    sub: string,
    boardMarkup: string,
    side: string,
    foot = "",
  ) {
    return `<div class="workspace-heading"><div><span class="overline">${eyebrow}</span><h1>${title}</h1><p>${sub}</p></div><span class="current-mode">LOCAL FIRST <span class="status-dot"></span></span></div>
   <div class="workspace-grid"><section class="board-column">${boardMarkup}<div class="board-footer">${foot}</div></section><section class="side-column">${side}</section></div>`;
  }
  private boardShell(top: string = "", bottom: string = "") {
    return `<div class="board-topline">${top}</div><div id="board-mount" class="board-mount" aria-label="Interactive chessboard"></div>${bottom}`;
  }
  private panel(title: string, inner: string, overline = "SESSION") {
    return `<div class="panel"><span class="overline">${overline}</span><h2>${title}</h2>${inner}</div>`;
  }
  private moveLesson(before: string, move: string, purpose = "") {
    if (!this.state.settings.guidance) return "";
    try {
      const copy = lessonCopy[this.state.settings.language];
      const lesson = explainMove(before, move, this.state.settings.language);
      return `<section class="move-lesson" lang="${esc(languageTags[this.state.settings.language])}" aria-label="${esc(copy.explanation)}"><span class="overline">${esc(copy.readMove)}</span><p class="move-reading">${esc(lesson.reading)}</p>${purpose ? `<p class="move-purpose"><b>${esc(copy.why)}</b> ${esc(purpose)}</p>` : ""}<ul>${lesson.reasons.map((reason) => `<li>${esc(reason)}</li>`).join("")}</ul></section>`;
    } catch {
      return "";
    }
  }
  private latestMoveLesson() {
    if (!this.state.settings.guidance) return "";
    const copy = lessonCopy[this.state.settings.language];
    const last = this.game.history.at(-1);
    const lastPlayer = [...this.game.history].reverse().find((move) => move.before.split(" ")[1] === this.player);
    const playerLesson = lastPlayer
      ? `<h3>${esc(copy.yourLast)}</h3>${this.moveLesson(lastPlayer.before, lastPlayer.uci)}`
      : "";
    const opponentLesson = last && last !== lastPlayer
      ? `<h3>${esc(copy.opponentLast)}</h3>${this.moveLesson(last.before, last.uci)}`
      : "";
    return playerLesson + opponentLesson;
  }
  private languageControl(id: string) {
    const options = lessonLanguages.map((language) => `<option value="${language}" ${this.state.settings.language === language ? "selected" : ""}>${languageNames[language]}</option>`).join("");
    return `<div class="field-row guide-language"><label for="${id}">Lesson language / 教学语言</label><select id="${id}">${options}</select></div>`;
  }

  /**
   * Proof, at the exact spot the setting changes, that the choice took
   * effect: a live sample of the chosen language's actual lesson copy.
   * Without this the switch altered nothing on this screen, which read as
   * "the setting does nothing".
   */
  private languagePreviewHtml() {
    const language = this.state.settings.language;
    const copy = guideCopy[language];
    return `<div class="language-preview" lang="${esc(languageTags[language])}"><span class="overline">LESSON PREVIEW</span><b>${esc(copy.title)}</b><p><b>${esc(copy.goalLead)}</b> ${esc(copy.goal)}</p></div>`;
  }

  private setLessonLanguage(value: string) {
    if (!lessonLanguages.includes(value as LessonLanguage)) return;
    this.state.settings.language = value as LessonLanguage;
    rememberLanguage(this.state.settings.language);
    this.saveSoon();
    this.announce(`${languageNames[this.state.settings.language]} · ${guideCopy[this.state.settings.language].title}`);
    this.render();
  }
  private beginnerGuide() {
    if (!this.state.settings.guidance || this.game.history.length || this.player !== "w") return "";
    const copy = guideCopy[this.state.settings.language];
    return `<section class="beginner-guide" lang="${esc(languageTags[this.state.settings.language])}" aria-labelledby="beginner-guide-title"><div class="guide-topline"><span class="overline">${esc(copy.overline)}</span><button type="button" class="guide-close" data-guidance-off aria-label="${esc(copy.hideAria)}">×</button></div>${this.languageControl("guide-language")}<h2 id="beginner-guide-title">${esc(copy.title)}</h2><p><b>${esc(copy.goalLead)}</b> ${esc(copy.goal)}</p><ol class="beginner-steps"><li><b>${esc(copy.whiteLead)}</b> ${esc(copy.white)}</li><li><b>${esc(copy.tapLead)}</b> ${esc(copy.tap)}</li><li><b>${esc(copy.tryLead)}</b> ${esc(copy.tryText)}</li></ol><div class="button-row">${btn("beginner-e4", esc(copy.tryButton), "primary")}<button type="button" class="btn" data-guidance-off>${esc(copy.hide)}</button></div><p class="helper">${esc(copy.helper)}</p></section>`;
  }
  private openingLesson(index: number, san = this.currentOpening().moves[index]) {
    const line = this.currentOpening();
    if (index < 0 || index >= line.moves.length) return "";
    const game = new Chess();
    for (let i = 0; i < index; i++) game.move(line.moves[i]);
    const purpose = san === line.moves[index]
      ? line.explanations[index]
      : `${line.idea} This accepted alternative uses the same opening’s broader plan.`;
    return this.moveLesson(game.fen(), san, purpose);
  }
  private blunderLesson(blunder: Blunder) {
    const language = this.state.settings.language;
    if (language !== "en" && blunder.starter) {
      const translated = starterLessons[language][blunder.id];
      if (translated) return translated;
    }
    if (language === "en" && blunder.lesson) return blunder.lesson;
    try {
      return explainMove(blunder.fen, blunder.best, language).reasons.join(" ");
    } catch {
      return lessonCopy[language].genericBlunder;
    }
  }
  private quietArtwork = quietArt();
  private pieceSet = piecePreference();
  private applyTheme() {
    const settings = this.state.settings;
    dressPieces(settings.theme, this.pieceSet);
    document.body.dataset.theme = settings.theme;
    document.body.dataset.art = this.quietArtwork ? "quiet" : "full";
    document.body.dataset.typography = settings.typography;
    document.body.dataset.textSize = settings.largeText ? "large" : "standard";
    document.body.dataset.motion = settings.reduceMotion ? "reduce" : "system";
    document.documentElement.lang = languageTags[settings.language];
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", themeColors[settings.theme]);
  }
  private render() {
    const activeElement = document.activeElement as HTMLElement | null;
    const restoreId = activeElement?.id || null;
    const restoreSquare = activeElement?.dataset?.square || null;
    this.applyTheme();
    const lang = this.state.settings.language;
    const copy = redCopy[lang];
    const buttons = nav.map(([id, label]) => {
      const title = id === "course" ? courseCopy[lang].nav : id === "pixy" ? copy.pixy : label;
      const active = id === this.view;
      return `<button class="nav-link ${active ? "active" : ""}" data-view="${id}" type="button" ${active ? 'aria-current="page"' : ""}>
        <span class="nav-glyph" aria-hidden="true">${emblem(id)}</span><span class="nav-label">${esc(title)}</span></button>`;
    });
    this.root.innerHTML = `<div class="app-shell">
      <aside class="navigation">
        <div class="brand">
          ${this.view === "today"
            ? '<div class="brand-symbol" lang="zh" aria-hidden="true">道</div>'
            : `<button type="button" id="themes" class="brand-symbol" aria-haspopup="dialog" translate="no"
                aria-label="${worldCopy[lang].themes}" title="${worldCopy[lang].themes}"><span lang="zh" aria-hidden="true">道</span></button>`}
          <div><div class="brand-title">Stillpoint<span aria-hidden="true">.</span></div><div class="brand-subtitle" translate="no">FIRST LIGHT 2</div></div>
          <ben-music compact></ben-music>
          <button id="all-rooms" aria-expanded="false" aria-controls="rooms" aria-label="${copy.menu}" type="button">${emblem("menu")}</button>
        </div>
        <div class="nav-caption">YOUR PRACTICE</div>
        <nav id="rooms" aria-label="Main navigation">${buttons.join("")}</nav>
        <div class="nav-bottom">
          <span class="canon-label" lang="sa-Latn">VĪRYA</span>
          <div class="practice-line" lang="zh">如實 · 道 · 愛 · 不二</div>
          <small><span lang="grc">ἀλήθεια</span> · Truth on the board.<br>Progress stays on this device.</small>
        </div>
      </aside>
      <main id="main-content" data-room="${this.view}" class="main-content" tabindex="-1">${this.practiceSessionHtml()}${this.renderMain()}</main>
      <div id="live" class="sr-only" aria-live="polite" aria-atomic="true">${esc(this.announcements)}</div>
    </div>`;
    const menu = $("all-rooms")!;
    const expandMenu = (open: boolean) => {
      $("rooms")!.classList.toggle("expanded", open);
      menu.setAttribute("aria-expanded", String(open));
    };
    menu.onclick = () => expandMenu(menu.getAttribute("aria-expanded") !== "true");
    menu.closest("aside")!.onkeydown = (event) => {
      if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
        expandMenu(false);
        menu.focus();
      }
    };
    this.root.querySelectorAll<HTMLButtonElement>("[data-view], [data-portal]").forEach((button) => {
      button.onclick = () => {
        expandMenu(false);
        this.switchView(button.dataset.view || button.dataset.portal!);
      };
    });
    this.bind("quiet-art", () => {
      this.quietArtwork = !this.quietArtwork;
      setQuietArt(this.quietArtwork);
      this.render();
    });
    this.bind("themes", () => {
      const { theme, largeText, reduceMotion } = this.state.settings;
      const initialQuiet = this.quietArtwork;
      chooseWorld(lang, { theme, largeText, reduceMotion, quiet: initialQuiet, pieces: this.pieceSet },
        this.view === "play" ? this.boardBlind : "standard", display => {
          if (this.pieceSet !== display.pieces) {
            this.pieceSet = display.pieces;
            rememberPieces(this.pieceSet);
            dressPieces(display.theme, this.pieceSet);
            return;
          }
          this.state.settings.theme = display.theme;
          this.state.settings.largeText = display.largeText;
          this.state.settings.reduceMotion = display.reduceMotion;
          if (this.quietArtwork !== display.quiet) {
            this.quietArtwork = display.quiet;
            setQuietArt(display.quiet);
          }
          this.applyTheme();
          this.saveSoon();
        }, () => {
          // Only these two pages have artwork labels and preference controls.
          if (this.view === "today" || this.view === "settings") this.render();
          $("themes")?.focus({ preventScroll: true });
        });
    });
    document.querySelectorAll<HTMLButtonElement>("[data-guidance-off]").forEach((button) => {
      button.addEventListener("click", () => {
        this.state.settings.guidance = false;
        this.saveSoon();
        this.announce("Beginner guidance hidden. Re-enable it in Data & Privacy.");
        this.render();
      });
    });
    this.wirePracticeSession();
    switch (this.view) {
      case "today":
        this.wireToday();
        break;
      case "pixy":
        mountPixy($("pixy-study")!, lang, this.state.settings.coords);
        break;
      case "path":
        this.wirePath();
        break;
      case "course":
        this.courseController.mount();
        break;
      case "play":
        this.wirePlay();
        break;
      case "openings":
        this.wireOpenings();
        break;
      case "visualize":
        this.wireVisualize();
        break;
      case "endgames":
        this.wireEndgames();
        break;
      case "blunders":
        this.wireBlunders();
        break;
      case "masters":
        this.wireMasters();
        break;
      case "settings":
        this.wireSettings();
        break;
    }
    // Re-rendering replaces the DOM; hand keyboard focus back to the control it was on.
    if (restoreId) $(restoreId)?.focus();
    else if (restoreSquare) this.root.querySelector<HTMLElement>(`[data-square="${restoreSquare}"]`)?.focus();
    this.localizer.apply();
    this.wirePickerLabels(this.root);
  }
  private wirePickerLabels(root: HTMLElement) {
    // A closed native picker clips long names. Let the localized value wrap
    // in the same grid cell. Only the select handles input, focus and speech.
    root.querySelectorAll<HTMLSelectElement>(".field-row > select").forEach(select => {
      const value = document.createElement("span");
      value.className = "picker-value";
      value.setAttribute("aria-hidden", "true");
      value.translate = false;
      const sync = () => { value.textContent = select.selectedOptions[0]?.label ?? ""; };
      sync();
      select.addEventListener("input", sync);
      select.addEventListener("change", sync);
      select.after(value);
    });
  }
  private renderMain() {
    switch (this.view) {
      case "today":
        return this.todayHtml();
      case "pixy": {
        const copy = redCopy[this.state.settings.language];
        return `<div class="workspace-heading"><div translate="no"><span class="overline">${copy.series}</span>
          <h1>${copy.pixy}</h1><p>${copy.intro}</p></div></div><div id="pixy-study"></div>`;
      }
      case "path":
        return this.pathHtml();
      case "course":
        return this.courseController.html();
      case "play":
        return this.playHtml();
      case "openings":
        return this.openingsHtml();
      case "visualize":
        return this.visualHtml();
      case "endgames":
        return this.endgamesHtml();
      case "blunders":
        return this.blundersHtml();
      case "masters":
        return this.mastersHtml();
      case "settings":
        return this.settingsHtml();
      default:
        return "";
    }
  }
  private practiceSessionHtml() {
    const session = this.state.practiceSession;
    const current = currentPracticeActivity(this.state);
    if (this.view === "today" || !session || !current) return "";
    const copy = practiceCopy[this.state.settings.language];
    const candidate = this.practiceCandidate(current.ref);
    const title = candidate ? this.activityTitle(candidate) : current.ref;
    const progress = practiceText(copy.progress, {
      current: session.currentIndex + 1,
      total: session.activities.length,
      duration: copy.durations[String(session.duration)],
    });
    const manualAdvance = candidate && candidate.destination !== "course";
    return `<section class="practice-session-strip" aria-label="${esc(copy.session)}"><div><span class="overline">${esc(copy.session)}</span><b>${esc(title)}</b><small>${esc(progress)}</small></div><div class="button-row">${btn("practice-return", esc(copy.leave))}${manualAdvance ? btn("practice-finish", esc(copy.finish), "primary", this.practiceBusy) + btn("practice-skip", esc(copy.skip), "", this.practiceBusy) : ""}${btn("practice-end", esc(copy.end), "", this.practiceBusy)}</div></section>`;
  }

  private wirePracticeSession() {
    this.bind("practice-return", () => this.switchView("today"));
    this.bind("practice-end", () => void this.updatePractice((state) => endPracticeSession(state, Date.now())));
    const advance = (kind: "finish" | "skip") => {
      const current = currentPracticeActivity(this.state);
      const candidate = current ? this.practiceCandidate(current.ref) : undefined;
      if (!current || !candidate || candidate.destination === "course") return;
      void (async () => {
        const copy = practiceCopy[this.state.settings.language];
        const saved = await this.updatePractice(
          (state) => kind === "finish"
            ? completePracticeActivity(state, current.ref, Date.now(), current.attemptId)
            : skipPracticeActivity(state, current.ref, Date.now()),
          kind === "finish" ? copy.activityFinished : copy.activitySkipped,
        );
        if (saved) await this.continuePracticeSession();
      })();
    };
    this.bind("practice-finish", () => advance("finish"));
    this.bind("practice-skip", () => advance("skip"));
  }

  private boardRender(
    game: Chess,
    interactive = true,
    options: Record<string, unknown> = {},
  ) {
    const el = $("board-mount");
    if (!el) return;
    this.board = new BoardView(el);
    this.board.render(game, {
      orientation: this.view === "play" ? this.orientation : this.player,
      interactive,
      coords: this.state.settings.coords,
      blind: this.boardBlind,
      lastMove: game.history.at(-1)?.uci,
      arrow: this.lastArrow,
      ...options,
    });
  }
  private hasActivePractice() {
    return this.playMode === "play" && this.game.history.length > 0 && !this.gameResult;
  }
  private practiceCandidate(ref: string) {
    const session = this.state.practiceSession;
    return candidateByRef(this.state, ref, session?.status === "active" ? { goal: session.goal, seed: session.seed } : { goal: this.todayGoal });
  }

  private activityTitle(candidate: ActivityCandidate) {
    const copy = practiceCopy[this.state.settings.language];
    const generic = copy.kindTitles[candidate.kind];
    const id = candidate.ref.slice(candidate.ref.lastIndexOf(":") + 1);
    if (candidate.kind === "personal-repair") {
      const title = this.state.blunders.find((item) => item.id === candidate.ref.slice("repair:".length))?.title;
      return title ? `${generic} · ${title}` : generic;
    }
    if (candidate.kind === "opening") return `${generic} · ${openings.find((item) => item.id === id)?.title || id}`;
    if (candidate.kind === "endgame") return `${generic} · ${endgames.find((item) => item.id === id)?.title || id}`;
    if (candidate.kind === "master") return `${generic} · ${masters.find((item) => item.id === id)?.title || id}`;
    return generic;
  }

  private todayFocusHtml() {
    const copy = practiceCopy[this.state.settings.language];
    const session = this.state.practiceSession?.status === "active" ? this.state.practiceSession : null;
    const current = currentPracticeActivity(this.state);
    const next = current ? this.practiceCandidate(current.ref) : recommendActivities(this.state, { goal: this.todayGoal, limit: 1 })[0];
    const resumableBoard = !session && this.hasActivePractice();
    const title = resumableBoard ? copy.returnBoard : next ? this.activityTitle(next) : copy.noActivity;
    const reason = resumableBoard ? copy.returnBoardReason : next ? copy.reasons[next.reasonCode] : copy.noActivityDetail;
    const action = resumableBoard || current?.status === "active" || next?.resume ? copy.resume : copy.begin;
    const goal = session?.goal || this.todayGoal;
    const duration = session?.duration || this.todayDuration;
    const goals = (["adaptive", "tactics", "openings", "visualization", "calculation", "endgames", "study", "play"] as PracticeGoal[])
      .map((id) => `<option value="${id}" ${id === goal ? "selected" : ""}>${esc(copy.goals[id])}</option>`).join("");
    const durations = ([5, 15, 30, "open"] as PracticeDuration[])
      .map((id) => `<option value="${id}" ${id === duration ? "selected" : ""}>${esc(copy.durations[String(id)])}</option>`).join("");
    const progress = session && current ? practiceText(copy.progress, { current: session.currentIndex + 1, total: session.activities.length, duration: copy.durations[String(duration)] }) : "";
    return `<span class="overline">${esc(session ? copy.welcomeBack : copy.recommended)}</span><h2 id="today-focus-title">${esc(title)}</h2><p class="today-reason">${esc(reason)}</p>${progress ? `<p class="helper">${esc(progress)}</p>` : ""}<div class="today-controls"><div class="field-row"><label for="today-goal">${esc(copy.goal)}</label>${emblem("compass")}<select id="today-goal" ${this.practiceBusy ? "disabled" : ""}>${goals}</select></div><div class="field-row"><label for="today-duration">${esc(copy.duration)}</label>${emblem("clock")}<select id="today-duration" ${this.practiceBusy || session ? "disabled" : ""}>${durations}</select></div></div><div class="button-row">${btn("today-start", esc(action), "primary", this.practiceBusy || (!next && !resumableBoard && !session))}${next && !resumableBoard && !(current?.status === "active" && next.destination === "course") ? btn("today-skip", esc(copy.skip), "", this.practiceBusy) : ""}${session ? btn("today-end", esc(copy.end), "", this.practiceBusy) : ""}</div><p class="helper">${esc(copy.guidance)}</p>${this.practiceNotice ? `<p id="practice-notice" class="practice-notice" role="status">${esc(this.practiceNotice)}</p>` : ""}`;
  }

  private refreshPracticeControls() {
    const panel = this.root.querySelector<HTMLElement>(".today-focus");
    if (this.view !== "today" || !panel) return this.render();
    const focusedId = panel.contains(document.activeElement) ? document.activeElement?.id : null;
    panel.innerHTML = this.todayFocusHtml();
    this.wireToday();
    this.localizer.apply(panel);
    this.wirePickerLabels(panel);
    if (focusedId) $(focusedId)?.focus({ preventScroll: true });
  }

  private todayHtml() {
    const profile = buildLearningProfile(this.state);
    const copy = practiceCopy[this.state.settings.language];
    const dueLines = openingSrsEntries(this.state.srs).filter(([, item]) => due(item)).length;
    const { language, theme } = this.state.settings;
    return `${redHeading(language, this.quietArtwork, theme, esc(copy.heading), esc(copy.free))}
      <div class="today-strip"><span class="overline">${esc(copy.eyebrow)}</span><i></i>
        <span class="current-mode"><span class="status-dot"></span>${esc(copy.privacy)}</span>${artSwitch(language, this.quietArtwork)}</div>
      <div class="today-layout"><section class="today-focus" aria-labelledby="today-focus-title">${this.todayFocusHtml()}</section>
      ${portals(language)}</div>
      <aside class="today-details" aria-labelledby="today-details-title">
        <div><h2 id="today-details-title">${esc(copy.glance)}</h2>
          <p>${esc(profile.recordedAttempts ? copy.evidenceDetail : copy.baselineDetail)}</p>
          <div class="today-links"><button class="btn" type="button" data-view="path">${emblem("path")}${esc(copy.path)}</button></div>
        </div>
        <div class="today-metrics"><div><b>${profile.recentAttempts}</b><span>${esc(copy.weeklyActivities)}</span></div>
          <div><b>${dueLines}</b><span>${esc(copy.dueOpeningLines)}</span></div></div>
        <p class="helper">${esc(copy.backupReminder)}</p>
      </aside>`;
  }

  private async updatePractice(operation: (state: SaveState) => SaveState, notice = "") {
    if (this.practiceBusy) return false;
    this.practiceBusy = true;
    this.refreshPracticeControls();
    let saved = false;
    try {
      await this.runStateTransition(operation);
      this.practiceNotice = notice;
      saved = true;
    } catch {
      this.practiceNotice = practiceCopy[this.state.settings.language].storageError;
      this.announce(this.practiceNotice);
    } finally {
      this.practiceBusy = false;
      this.refreshPracticeControls();
    }
    return saved;
  }

  private async continuePracticeSession() {
    const saved = await this.updatePractice((state) => recoverPracticeSession(state, Date.now()));
    if (!saved) return;
    const current = currentPracticeActivity(this.state);
    if (!current) { if (this.view !== "today") this.switchView("today"); return; }
    const candidate = this.practiceCandidate(current.ref);
    if (!candidate) { this.switchView("today"); return; }
    await this.openActivity(candidate);
  }

  private wireToday() {
    this.onChange("today-goal", (value) => {
      if (["adaptive", "tactics", "openings", "visualization", "calculation", "endgames", "study", "play"].includes(value)) {
        this.todayGoal = value as PracticeGoal;
        if (this.state.practiceSession?.status === "active") void this.updatePractice((state) => changePracticeGoal(state, this.todayGoal, Date.now()));
        else this.refreshPracticeControls();
      }
    });
    this.onChange("today-duration", (value) => {
      this.todayDuration = value === "open" ? "open" : Number(value) as PracticeDuration;
    });
    this.bind("today-start", () => {
      if (this.state.practiceSession?.status !== "active" && this.hasActivePractice()) { this.switchView("play"); return; }
      if (this.state.practiceSession?.status === "active") { void this.continuePracticeSession(); return; }
      void (async () => {
        const now = Date.now();
        const saved = await this.updatePractice((state) => createPracticeSession(state, {
          id: `practice:${crypto.randomUUID()}`, seed: crypto.randomUUID(), goal: this.todayGoal, duration: this.todayDuration, now,
        }));
        if (saved) await this.continuePracticeSession();
      })();
    });
    this.bind("today-skip", () => {
      const current = currentPracticeActivity(this.state);
      if (current) {
        void (async () => {
          const saved = await this.updatePractice((state) => skipPracticeActivity(state, current.ref, Date.now()), practiceCopy[this.state.settings.language].activitySkipped);
          if (saved) await this.continuePracticeSession();
        })();
      } else {
        const next = recommendActivities(this.state, { goal: this.todayGoal, limit: 1 })[0];
        if (!next) return;
        void this.updatePractice((state) => {
          const nextState = structuredClone(state);
          nextState.practiceSkips.unshift({ id: `standalone:${crypto.randomUUID()}`, ref: next.ref, at: Date.now() });
          nextState.practiceSkips = nextState.practiceSkips.slice(0, 100);
          return nextState;
        }, practiceCopy[this.state.settings.language].activitySkipped);
      }
    });
    this.bind("today-end", () => void this.updatePractice((state) => endPracticeSession(state, Date.now())));
  }
  private activityLabel(key: string) {
    const separator = key.indexOf(":");
    const namespace = separator < 0 ? "" : key.slice(0, separator);
    const detail = separator < 0 ? "" : key.slice(separator + 1);
    if (namespace === "coordinate") return `Coordinate Blitz · ${detail}`;
    if (namespace === "color") return `Square Color · ${detail}`;
    if (namespace === "knight") return `Knight Path · ${detail.replace("-", "–")}`;
    if (namespace === "transfer") {
      const exerciseId = detail.split(":")[0];
      const pattern = transferPuzzles.find((item) => item.id === exerciseId)?.pattern || this.state.blunders.find((item) => item.id === exerciseId)?.pattern;
      return `Transfer practice · ${pattern ? patternLabels[pattern] : exerciseId}`;
    }
    const opening = openings.find((item) => item.id === key);
    if (opening) return `Opening · ${opening.title}`;
    const calculation = calculations.find((item) => item.id === key);
    if (calculation) return `Calculation · ${calculation.intro}`;
    const endgame = endgames.find((item) => item.id === key);
    if (endgame) return `Endgames · ${endgame.title}`;
    const master = masters.find((item) => item.id === namespace);
    if (master) return `Master game · ${master.title}`;
    const blunder = this.state.blunders.find((item) => item.id === key);
    if (blunder) return `Blunder Bank · ${blunder.title}`;
    return key;
  }

  private pathHtml() {
    const profile = buildLearningProfile(this.state);
    const copy = practiceCopy[this.state.settings.language];
    const candidates = recommendActivities(this.state, { limit: 4 });
    const insight = profile.growthEdge
      ? `<b>Growth edge:</b> ${esc(profile.growthEdge.label)}. <b>Relative strength:</b> ${esc(profile.strongest?.label || "Still emerging")}. These are practice signals from your local history, not ratings or fixed traits.`
      : profile.strongest
        ? `<b>Emerging strength:</b> ${esc(profile.strongest.label)}. Practice other areas to build a broader, more useful baseline.`
        : "Complete a few activities to establish a baseline. Stillpoint will keep recommendations varied until enough evidence exists.";
    const recommendations = candidates.map((candidate, index) => `<article class="recommendation-card"><span class="recommendation-number">0${index + 1}</span><div><h3>${esc(this.activityTitle(candidate))}</h3><p>${esc(copy.reasons[candidate.reasonCode])}</p></div><button class="btn ${index === 0 ? "primary" : ""}" type="button" data-recommendation="${index}">${esc(copy.open)}</button></article>`).join("");
    const skills = profile.skills.map((skill) => `<div class="skill-row"><div class="skill-heading"><span>${esc(skill.label)}</span><b>${skill.score}</b></div><meter min="0" max="100" value="${skill.score}" aria-label="${esc(skill.label)} practice readiness">${skill.score}%</meter><small>${skill.status} · ${skill.evidence} evidence${skill.recentChange === null ? "" : ` · recent ${skill.recentChange > 0 ? "+" : ""}${skill.recentChange} pp`}</small></div>`).join("");
    const recent = [...this.state.learning].sort((a, b) => b.timestamp - a.timestamp).slice(0, 6);
    const activity = recent.length ? recent.map((attempt) => {
      const age = Math.max(0, Date.now() - attempt.timestamp);
      const when = age < 60_000 ? "just now" : age < 3_600_000 ? `${Math.floor(age / 60_000)} min ago` : age < 86_400_000 ? `${Math.floor(age / 3_600_000)} hr ago` : `${Math.floor(age / 86_400_000)} d ago`;
      const skill = profile.skills.find((item) => item.id === attempt.area)!;
      const outcome = outcomeOf(attempt);
      return `<div class="activity-row"><span><b>${esc(skill.label)}</b><small>${esc(this.activityLabel(baseAttemptKey(attempt.key)))}</small></span><span class="activity-result ${successfulOutcome(outcome) ? "positive" : ""}">${outcomeLabel(outcome)} · ${when}</span></div>`;
    }).join("") : `<p class="helper">Your completed exercises will appear here. Nothing leaves this device.</p>`;
    return `<div class="workspace-heading"><div><span class="overline">YOUR LEARNING PATH</span><h1>Practice what matters next</h1><p>A changing plan shaped by your games, recall, mistakes, and training history.</p></div><span class="current-mode">LOCAL & EXPLAINABLE <span class="status-dot"></span></span></div>
      <div class="path-overview"><section class="panel path-intro"><span class="overline">A LIVING PRACTICE</span><h2>${profile.recordedAttempts ? "Your path is adapting" : "Begin with a gentle baseline"}</h2><p>${insight}</p><div class="metrics wide"><div><b>${profile.recentAttempts}</b><small>Attempts · 7 days</small></div><div><b>${this.state.games.filter((game) => !game.mode || game.mode === "play").length}</b><small>Practice games</small></div><div><b>${openingSrsEntries(this.state.srs).filter(([, item]) => due(item)).length}</b><small>Lines due</small></div></div></section>
      <section class="panel"><span class="overline">HOW TO READ THIS</span><h2>Signals, not judgments</h2><p>Readiness combines observed outcomes, recency, and a small neutral prior. Confidence grows with evidence. It is not Elo, a diagnosis, or a prediction of your potential.</p><p class="helper">Recommendations always open the existing local exercises; no account or remote analysis is used.</p></section></div>
      <div class="learning-grid"><section class="panel"><span class="overline">RECOMMENDED NEXT</span><h2>Your next four steps</h2><div class="recommendation-list">${recommendations}</div></section><section class="panel"><span class="overline">PRACTICE PROFILE</span><h2>Strengths & growth edges</h2><p class="helper">${esc(practiceExtraCopy[this.state.settings.language].legacyScope)}</p><div class="skill-list">${skills}</div></section></div>
      ${this.competencyHtml()}
      ${this.evidenceHtml()}
      <section class="panel activity-panel"><span class="overline">RECENT LEARNING</span><h2>Your practice trail</h2>${activity}</section>`;
  }

  private competencyHtml() {
    const language = this.state.settings.language;
    const copy = competencyCopy[language];
    const translate = (source: string) => translateText(source, language);
    const cards = buildCompetencyProfile(this.state).map((item) => {
      const observation = item.independent >= 2
        ? competencyText(copy.independentPositions, { count: item.independent })
        : item.independent === 1 ? copy.oneIndependent
          : item.assisted + item.corrected > 0 ? copy.guidedEvidence
            : item.evidence > 0 ? copy.noIndependent : copy.noEvidence;
      const retention = item.delayed === 0 ? copy.retentionNotAssessed
        : competencyText(copy.retentionCurrent, { current: item.currentRetained, total: item.retained });
      const transfer = item.transferred === 0 ? copy.transferLimited
        : item.transferred === 1 ? copy.transferFamily
          : competencyText(copy.transferFamilies, { count: item.transferred });
      const supply = item.assessment.authoredPositions === 0 ? "" : `<div class="competency-supply"><b>${esc(copy.assessment)}</b><p>${esc(competencyText(copy.supply, {
        authored: item.assessment.authoredPositions,
        eligible: item.assessment.eligiblePositions,
        deliverable: item.assessment.deliverablePositions,
      }))}</p>${item.assessment.status === "exhausted" ? `<p>${esc(copy.supplyExhausted)}</p>` : item.assessment.status === "not-playable" ? `<p>${esc(copy.supplyNotPlayable)}</p>` : ""}</div>`;
      return `<article class="competency-card" data-competency="${esc(item.definition.id)}"><div class="competency-meta"><span class="competency-state">${esc(copy.states[item.state])}</span><span>${esc(copy.evidenceStrength)} · ${esc(copy.strengths[item.evidenceStrength])}</span></div><h3>${esc(translate(item.definition.name))}</h3><p>${esc(translate(item.definition.description))}</p><p>${esc(observation)}</p><p>${esc(retention)}</p><p>${esc(transfer)}</p>${item.regressed ? `<p class="competency-regression">${esc(copy.reviewWeakened)}</p>` : ""}${item.peakInterpretationVersion === 1 ? `<p class="competency-legacy-peak">${esc(competencyText(copy.historicalPeak, { state: copy.states[item.peakState] }))}</p>` : ""}${supply}<p class="competency-next"><b>${esc(copy.next)}:</b> ${esc(copy.directions[item.nextPractice])}</p><details><summary>${esc(copy.why)}</summary><p>${esc(competencyText(copy.counts, { independent: item.independent, retained: item.retained, transferred: item.transferred }))}</p><p><b>${esc(copy.success)}:</b> ${esc(translate(item.definition.successCriteria))}</p><p><b>${esc(copy.advancement)}:</b> ${esc(translate(item.definition.advancementEvidence))}</p><p><b>${esc(copy.reinforcement)}:</b> ${esc(translate(item.definition.reinforcement))}</p></details></article>`;
    }).join("");
    return `<section class="panel competency-panel"><span class="overline">${esc(copy.eyebrow)}</span><h2>${esc(copy.title)}</h2><p class="helper">${esc(copy.intro)}</p><div class="competency-grid">${cards}</div></section>`;
  }
  private evidenceHtml() {
    const evidence = buildLearningEvidence(this.state);
    const recall = evidence.recall;
    const recallTotal = recall.independent + recall.corrected + recall.assisted + recall.unsuccessful + recall.revealed;
    const metric = (done: number, total: number, label: string) => `<div><b>${total ? `${done}/${total}` : "—"}</b><small>${label}</small></div>`;
    const notes: string[] = [];
    if (this.state.learning.some((attempt) => attempt.lesson)) notes.push(competencyCopy[this.state.settings.language].legacySeparation);
    if (recall.assisted) notes.push(`${recall.assisted} completion${recall.assisted === 1 ? "" : "s"} used a hint and ${recall.assisted === 1 ? "is" : "are"} counted separately, not as independent recall.`);
    if (recall.corrected) notes.push(`${recall.corrected} corrected completion${recall.corrected === 1 ? " is" : "s are"} useful repair evidence, not first-attempt independence.`);
    if (recall.revealed) notes.push(`${recall.revealed} answer${recall.revealed === 1 ? " was" : "s were"} revealed for instruction and scheduled for reassessment.`);
    if (!recallTotal) notes.push("Recall evidence appears after opening rehearsal or pattern repair.");
    if (!evidence.retention.delayed) notes.push("Retention is measured when a repaired mistake from your own games is revisited a day or more later.");
    if (!evidence.transfer.attempts) notes.push("Transfer tests appear after an independent repair with a verified pattern.");
    if (evidence.transfer.unestablished) notes.push(`${evidence.transfer.unestablished} transfer attempt${evidence.transfer.unestablished === 1 ? " has" : "s have"} unestablished novelty and is excluded from the measured fraction.`);
    return `<section class="panel evidence-panel"><span class="overline">EVIDENCE OF LEARNING</span><h2>Is it sticking?</h2><p class="helper">Three measures, computed on this device only. They describe your recorded practice — not your potential.</p><div class="metrics wide evidence-metrics">${metric(recall.independent, recallTotal, "Independent recall · first-attempt openings and repairs without hints")}${metric(evidence.retention.retained, evidence.retention.delayed, "Delayed retention · own mistakes re-solved a day or more later")}${metric(evidence.transfer.transferred, evidence.transfer.attempts, "Transfer · verified ideas solved in observed-new positions")}</div>${notes.length ? `<p class="helper">${notes.map(esc).join(" ")}</p>` : ""}</section>`;
  }
  private wirePath() {
    const candidates = recommendActivities(this.state, { limit: 4 });
    document.querySelectorAll<HTMLButtonElement>("[data-recommendation]").forEach((button) => {
      button.addEventListener("click", () => {
        const candidate = candidates[Number(button.dataset.recommendation)];
        if (candidate) void this.openActivity(candidate);
      });
    });
  }

  private async openActivity(candidate: ActivityCandidate) {
    const { ref } = candidate;
    if (candidate.destination === "course") {
      if (this.view !== "course") this.switchView("course");
      await this.courseController.startActivity(ref);
      return;
    }
    const current = currentPracticeActivity(this.state);
    if (current?.ref === ref) {
      const saved = await this.updatePractice((state) => activatePracticeActivity(state, ref, undefined, Date.now()));
      if (!saved) return;
    }
    if (candidate.destination === "openings") {
      const id = ref.slice("opening:".length);
      if (openings.some((opening) => opening.id === id)) this.openingId = id;
      this.openingMode = "drill";
      this.openingIndex = 0;
      this.openingCorrect = 0;
      this.openingErrors = 0;
      this.openingHints = 0;
      this.openingRecorded = false;
      this.openingFeedback = "";
      this.openingLastSan = "";
    } else if (candidate.destination === "visualize") {
      this.gym = candidate.kind === "calculation" ? "calculation" : "coordinates";
      if (candidate.kind === "calculation") this.calculationId = ref.slice("calculation:".length);
      this.stopGymInterval();
      this.sprintStarted = false;
    } else if (candidate.destination === "blunders") {
      this.blunderId = ref.slice("repair:".length);
      this.blunderFilter = "all";
      this.blunderCompletion = null;
      this.blunderShowLesson = false;
      this.blunderFeedback = "";
      this.transfer = null;
      this.transferOffer = null;
    } else if (candidate.destination === "endgames") {
      this.endgameId = ref.slice("endgame:".length);
      this.playMode = "play";
    } else if (candidate.destination === "masters") {
      this.masterId = ref.slice("master:".length);
      this.masterMode = "guess";
      this.masterIndex = this.currentMaster().notes[0].ply;
      this.masterFeedback = "";
      this.masterCompleted = false;
    } else if (candidate.destination === "play") {
      this.playMode = "play";
    }
    this.switchView(candidate.destination);

  }
  private decisionEntry() {
    return this.decisionReview ? this.reviews.find((review) => review.ply === this.decisionReview!.reviewPly) || null : null;
  }
  private decisionLine() {
    const entry = this.decisionEntry();
    return entry && this.decisionReview ? entry.alternatives?.[this.decisionReview.lineIndex] || null : null;
  }
  private decisionPosition() {
    const entry = this.decisionEntry();
    if (!entry) return this.game;
    const game = new Chess(entry.fenBefore);
    const line = this.decisionLine();
    if (line && this.decisionReview) {
      for (const uci of line.pvUci.slice(0, this.decisionReview.step)) game.move(uci);
    }
    return game;
  }
  private decisionHtml() {
    const entry = this.decisionEntry();
    if (!entry || !this.decisionReview) return "";
    if (!this.decisionView) return `<div class="button-row">${btn("decision-show", `Explore alternatives · ${esc(entry.best || entry.played)}`)}</div>`;
    const lines = entry.alternatives || [];
    const line = this.decisionLine();
    const tabs = lines.map((candidate, index) => `<button id="alternative-${candidate.rank}" type="button" class="alternative-tab ${index === this.decisionReview!.lineIndex ? "active" : ""}" data-alternative="${index}" aria-pressed="${index === this.decisionReview!.lineIndex}">${candidate.rank === 1 ? "Preferred" : `Alternative ${candidate.rank}`} · ${esc(candidate.san)}</button>`).join("");
    const sequence = line ? line.pvSan.map((san, index) => `<button id="line-step-${index + 1}" type="button" class="line-move ${this.decisionReview!.step === index + 1 ? "current" : ""}" data-line-step="${index + 1}" ${this.decisionReview!.step === index + 1 ? 'aria-current="step"' : ""} aria-label="Show line through ${esc(san)}">${index % 2 === 0 ? `${Math.floor(index / 2) + 1}. ` : ""}${esc(san)}</button>`).join("") : "";
    return `<section class="line-explorer" aria-labelledby="line-explorer-title"><span class="overline">DECISION EXPLORER</span><h3 id="line-explorer-title">Before ${esc(entry.played)}</h3><p class="helper">Compare the candidate moves, then step through one legal engine continuation.</p>${tabs ? `<div class="alternative-tabs" role="group" aria-label="Candidate moves">${tabs}</div>` : ""}${line ? `<p class="line-evaluation">White: ${esc(scoreText(line.score, "w"))} · depth ${line.depth} · ${line.nodes.toLocaleString()} nodes</p><div class="line-sequence" aria-label="Engine continuation">${sequence}</div><div class="button-row">${btn("line-prev", "← Previous", "", this.decisionReview.step === 0)}${btn("line-next", "Next →", "", this.decisionReview.step >= line.pvUci.length)}</div><p class="helper">Step ${this.decisionReview.step} of ${line.pvUci.length}. This PV is one engine continuation, not a forced prediction or an explanation of human intent.</p>` : `<p class="helper">No sufficiently deep alternative PV was stored. The arrow still marks the preferred move; limited evidence is not presented as a verdict.</p>`}<div class="button-row">${btn("decision-back", "Back to the current position", "primary")}</div></section>`;
  }
  private reviewHtml() {
    if (!this.reviews.length) return "";
    const summary = summarizeReviews(this.reviews);
    const measurement = summary.measured
      ? `Estimated mean move accuracy ${summary.meanAccuracy!.toFixed(0)}% across ${summary.measured} measured move${summary.measured === 1 ? "" : "s"} · ${summary.blunders} measured blunder${summary.blunders === 1 ? "" : "s"}.`
      : "No measured accuracy yet; completed searches were too shallow for comparable verdicts.";
    const limited = summary.limited ? ` ${summary.limited} comparison${summary.limited === 1 ? " has" : "s have"} limited evidence and ${summary.limited === 1 ? "is" : "are"} excluded from those measured claims.` : "";
    const critical = [...this.reviews].sort((a, b) => Number(Boolean(a.unverified)) - Number(Boolean(b.unverified)) || b.loss - a.loss).slice(0, 3);
    const points = this.reviews.map((item, index) => {
      const x = this.reviews.length === 1 ? 120 : 8 + index * (224 / (this.reviews.length - 1));
      const y = 34 - Math.max(-1000, Math.min(1000, item.whiteCp)) / 1000 * 25;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(" ");
    return `<div class="section-rule"></div><div class="review-card">${this.rememberedReview ? '<p class="remembered-review">Remembered review · saved engine evidence reopened without a new search.</p>' : ""}<h3>Your review</h3><p class="helper">${esc(measurement + limited)} Played and preferred continuations were searched from the same position under identical limits. The graph shows reviewed positions from White’s perspective.</p><svg class="eval-chart" viewBox="0 0 240 68" role="img" aria-label="Evaluation trace for your reviewed moves"><line x1="0" y1="34" x2="240" y2="34" class="eval-zero"/><polyline points="${points}" class="eval-line"/></svg><h3>Decisions to revisit</h3>${critical.map(item => `<div class="critical-row"><span><b>${esc(item.played)}</b> · ${item.unverified ? "Limited evidence" : item.grade} · −${item.loss.toFixed(1)} pp${item.best ? ` · Preferred ${esc(item.best)}` : ""}</span><span class="critical-actions">${item.bestUci ? `<button class="btn" type="button" data-decision="${this.reviews.indexOf(item)}">Explore</button>` : ""}<button class="btn" type="button" data-practice="${esc(item.fenBefore)}">Practice</button></span></div>`).join("")}</div>`;
  }
  private matchMemoryHtml() {
    if (!this.state.matchMemories.length) return "";
    const memories = this.state.matchMemories.slice(0, 8).map((memory) => {
      const summary = summarizeReviews(memory.reviews);
      return `<div class="memory-row"><span><b>${esc(memory.result)} · ${new Date(memory.date).toLocaleDateString()}</b><small>${memory.reviews.length}/${memory.totalPlayerMoves} moves reviewed · ${memory.complete ? "Complete" : "Partial"} · ${summary.blunders} measured blunder${summary.blunders === 1 ? "" : "s"}</small></span><button type="button" class="btn" data-memory="${esc(memory.id)}">Open review</button></div>`;
    }).join("");
    return `<details class="match-memory"><summary>Match memory <span>${this.state.matchMemories.length}</span></summary><p class="helper">Reopen saved comparisons and alternatives locally. Opening a memory never reruns Stockfish.</p>${memories}</details>`;
  }

  private playFeedbackHtml() {
    const result = this.gameResult || this.game.result();
    const moveList = this.game.history
      .map((move, index) => `<button class="move-chip" data-replay="${index + 1}" aria-label="View position after move ${index + 1}">${index % 2 === 0 ? Math.floor(index / 2) + 1 + ". " : ""}${esc(move.san)}</button>`)
      .join("");
    return `<div class="section-rule"></div><h3>Coach’s observation</h3><p class="coach-box">${esc(this.coachMessage || (this.coach || this.gameResult ? "After your move, local Stockfish compares your move with its preferred continuation from the same position, under identical search limits. Evaluations are estimates, not explanations of human intent." : "Live coach is off to save power. You can still analyze the game after you finish."))}</p>${this.analyzing ? `<p class="coach-box"><span id="analysis-progress">${esc(this.analysisProgress)}</span></p><div class="button-row">${btn("analyze-cancel", "Stop analysis")}</div>` : ""}${this.decisionHtml()}${result && this.reviews.length < this.game.history.filter((move) => move.before.split(" ")[1] === this.player).length && !this.analyzing ? `<div class="button-row">${btn("analyze-game", this.reviews.length ? "Resume analysis" : "Analyze this game")}</div><p class="helper">Runs the same comparison the live coach uses, for every move you played. Completed moves are kept; nothing leaves this device.</p>` : ""}${this.state.settings.guidance && this.coachLesson ? `<p class="coach-preferred" lang="${esc(languageTags[this.state.settings.language])}"><b>Preferred move, in plain language:</b> ${esc(this.coachLesson)}</p>` : ""}${this.latestMoveLesson()}<div class="section-rule"></div><h3>Move record</h3><div class="move-history">${moveList || '<span class="muted">The first move is yours.</span>'}</div>${result ? `<p class="result-line">Game ended: ${result}</p>` : ""}${this.reviewHtml()}${this.matchMemoryHtml()}`;
  }

  /** Background coaching must never replace the board or pending move controls. */
  private updatePlayFeedback() {
    const region = $("play-feedback");
    if (!region) return;
    region.innerHTML = this.playFeedbackHtml();
    this.wirePlay(true);
    this.localizer.apply(region);
  }

  /** A ply changes the position, clocks and notes. Keep navigation, music,
   * settings, typed input and focus in place through the opponent's reply. */
  private refreshPlayPosition() {
    if (this.view !== "play" || this.decisionView) return this.render();
    if (this.game.history.length) this.root.querySelector(".beginner-guide")?.remove();
    const note = this.root.querySelector(".board-note");
    if (note) note.textContent = this.status + (this.thinking ? " · Thinking…" : "");
    this.updateClock();
    this.boardRender(this.game, !this.thinking && !this.gameResult && this.game.turn === this.player, {
      onMove: (uci: string) => this.makePlayMove(uci),
      arrow: null,
    });
    this.localizer.apply(this.root.querySelector(".board-column")!);
    this.displayedPly = this.game.history.length;
    this.updatePlayFeedback();
  }

  // Play against the local Stockfish worker.
  private playHtml() {
    const clock = this.clockLabel();
    const board = this.boardShell(
      `<span>${this.player === "w" ? "YOU · WHITE" : "YOU · BLACK"}</span><span>${clock}</span>`,
      `<div class="board-note">${esc(this.status)} ${this.thinking ? "· Thinking…" : ""}</div>`,
    );
    const tiers = [["1", "Novice · depth 1"], ["2", "Beginner · depth 2"], ["3", "Club · limited"], ["4", "Advanced · limited"], ["5", "Expert · limited"], ["6", "Maximum · 0.9s"]];
    const settings = `<div class="field-row"><label for="side-choice">Play as</label><select id="side-choice"><option value="w" ${this.player === "w" ? "selected" : ""}>White</option><option value="b" ${this.player === "b" ? "selected" : ""}>Black</option><option value="random">Random</option></select></div><div class="field-row"><label for="strength-choice">Opponent</label><select id="strength-choice">${tiers.map(([value, label]) => `<option value="${value}" ${this.depth === Number(value) ? "selected" : ""}>${label}</option>`).join("")}</select></div><p class="helper">Difficulty tiers are device-dependent, not calibrated Elo ratings.</p><div class="field-row"><label for="time-choice">Clock</label><select id="time-choice"><option value="zen">Zen / untimed</option><option value="10+0" ${this.selectedTime === "10+0" ? "selected" : ""}>Rapid 10+0</option><option value="15+10" ${this.selectedTime === "15+10" ? "selected" : ""}>Rapid 15+10</option><option value="3+2" ${this.selectedTime === "3+2" ? "selected" : ""}>Blitz 3+2</option><option value="5+0" ${this.selectedTime === "5+0" ? "selected" : ""}>Blitz 5+0</option></select></div>
   <div class="field-row"><label for="blind-choice">Piece visibility</label><select id="blind-choice">${[
     ["standard", "Standard"],
     ["ghost", "Ghost · 25%"],
     ["discs", "Neutral discs"],
     ["blindfold", "Full blindfold"],
   ]
     .map(
       ([id, label]) =>
         `<option ${id === this.boardBlind ? "selected" : ""} value="${id}">${label}</option>`,
     )
     .join("")}</select></div>
   <label class="check-line"><input id="coach-toggle" type="checkbox" ${this.coach ? "checked" : ""}> Live coach · experimental search evaluation</label>`;
    const side = this.beginnerGuide() + this.panel(
      "Your table",
      `${settings}<div class="button-row">${btn("new-game", "New game", "primary")}${btn("flip-board", "Flip board")}</div><div class="button-row">${this.selectedTime === "zen" ? btn("takeback", "Takeback") : ""}${btn("resign", "Resign", "danger")}${btn("claim-draw", "Claim draw")}</div><div class="button-row">${this.boardBlind === "blindfold" ? btn("peek", "Peek for 3s") : ""}${btn("export-pgn", "Export PGN")}${btn("copy-pgn", "Copy PGN")}</div><span id="copy-status" role="status" class="helper"></span><div class="section-rule"></div><label for="move-input" class="overline">MOVE INPUT</label><form id="move-form" class="inline-form"><input id="move-input" aria-label="Enter move in algebraic notation" placeholder="e4, Nf3, e2e4…" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="send"><button type="submit" class="btn primary">Play</button></form><p class="helper">Tap two squares, drag a piece, or enter SAN/UCI.</p><details class="setup-details"><summary>Load custom FEN or PGN</summary><textarea id="setup-text" rows="3" aria-label="Custom FEN or PGN" placeholder="Paste a valid FEN or PGN here"></textarea>${btn("load-setup", "Load position")}</details><div id="play-feedback">${this.playFeedbackHtml()}</div>`,
      "PRACTICE AGAINST THE ENGINE",
    );
    return this.layout(
      "The Practice Board",
      "01 / PLAY",
      "Settle your attention. See the position as it is.",
      board,
      side,
      "Stockfish 19 Lite runs locally in a single-threaded Web Worker. No position or game is sent to an analysis service. Recent practice is recoverable for 10 minutes on this device.",
    );
  }
  private formatClock(s: number) {
    return `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, "0")}`;
  }
  private clockLabel() {
    return this.selectedTime === "zen" ? "ZEN / NO CLOCK"
      : `WHITE ${this.formatClock(this.clocks[0])} · BLACK ${this.formatClock(this.clocks[1])}`;
  }
  private updateClock() {
    const node = this.root.querySelector(".board-topline span:last-child");
    if (node && this.selectedTime !== "zen") node.textContent = this.clockLabel();
  }
  private async startNewGame(focusBoard = false) {
    this.revision++;
    this.engine.cancel();
    this.thinking = false;
    this.game = new Chess();
    this.orientation = this.player;
    this.gameResult = null;
    this.gameSaved = false;
    this.currentGameId = null;
    this.rememberedReview = false;
    this.coachMessage = "";
    this.coachLesson = "";
    this.reviews = [];
    this.lastArrow = null;
    this.decisionReview = null;
    this.decisionView = false;
    this.analyzing = false;
    this.status = "New game. Your move.";
    const tc = parseTime(this.selectedTime);
    this.clocks = tc?.remaining || [0, 0];
    this.increment = tc?.inc || 0;
    this.startClock();
    this.render();
    // New game returns to play. Side and clock changes keep their own focus.
    if (focusBoard) $("board-mount")?.querySelector<HTMLElement>('.square[tabindex="0"]')?.focus();
    this.savePracticeRecovery();
    if (this.player === "b") await this.engineMove();
  }
  private stopClock() {
    if (this.clockHandle) clearInterval(this.clockHandle);
    this.clockHandle = null;
  }
  private startClock() {
    this.stopClock();
    if (document.hidden || this.selectedTime === "zen" || this.gameResult ||
        (!this.game.history.length && this.player === "w")) return;
    this.clockHandle = setInterval(() => {
      if (document.hidden || (!this.game.history.length && this.player === "w"))
        return;
      const i = this.game.turn === "w" ? 0 : 1;
      this.clocks[i] = Math.max(0, this.clocks[i] - 1);
      this.updateClock();
      if (this.clocks[i] <= 0) {
        this.gameResult = i === 0 ? "0-1" : "1-0";
        this.finishGame("Flag fall");
        this.render();
      }
    }, 1000);
  }
  private ensureCurrentGameId() {
    this.currentGameId ||= crypto.randomUUID();
    return this.currentGameId;
  }
  private persistMatchMemory() {
    if (!this.gameSaved || !this.currentGameId) return;
    const saved: SavedGameLike | undefined = this.state.games.find((game) => game.id === this.currentGameId);
    if (!saved) return;
    const memory = buildMatchMemory(saved, this.reviews, ENGINE_NAME);
    const index = this.state.matchMemories.findIndex((item) => item.id === memory.id);
    if (index >= 0) this.state.matchMemories[index] = memory;
    else this.state.matchMemories.unshift(memory);
    this.state.matchMemories.sort((a, b) => b.updatedAt - a.updatedAt);
    this.state.matchMemories = this.state.matchMemories.slice(0, MAX_MATCH_MEMORIES);
  }
  private finishGame(text: string) {
    this.stopClock();
    this.status = text;
    this.revision++;
    this.engine.cancel();
    this.thinking = false;
    this.analyzing = false;
    this.analysisProgress = "";
    this.rememberedReview = false;
    if (this.gameSaved) return;
    this.gameSaved = true;
    const result = this.gameResult || this.game.result() || "*";
    const id = this.ensureCurrentGameId();
    this.state.games.unshift({
      id,
      date: Date.now(),
      pgn: this.game.pgn(this.gameResult || undefined),
      result,
      playerSide: this.player,
      mode: this.playMode,
      strength: this.playMode === "play" ? this.depth : undefined,
    });
    this.state.games = this.state.games.slice(0, 200);
    this.persistMatchMemory();
    if (this.playMode === "endgame") {
      // Grade against the drill's stated objective, not just the bare game result.
      const drill = endgames.find((item) => item.id === this.endgameId);
      const won = (result === "1-0" && this.player === "w") || (result === "0-1" && this.player === "b");
      const mated = won && this.game.history.at(-1)?.san.includes("#") === true;
      const promoted = this.game.history.some(
        (move) => move.uci.length === 5 && move.before.split(" ")[1] === this.player,
      );
      const achieved = drill
        ? drill.success === "promote"
          ? promoted || mated
          : drill.success === "mate"
            ? mated
            : drill.success === "draw"
              ? result === "1/2-1/2"
              : won
        : won;
      this.recordLearning("endgames", achieved ? "independent" : "unsuccessful", this.endgameId, { exerciseId: this.endgameId, positionId: positionIdentity(drill?.fen || this.game.startingFen), reviewKind: "acquisition", transferType: "none", novelty: "familiar", engineVerification: "rules" });
      this.status = `${text} · Objective ${achieved ? "met" : "not met"}: ${drill?.goal || "win the position"}`;
    }
    this.saveSoon();
    this.savePracticeRecovery();
  }
  /**
   * Grade one of the player's moves honestly: the preferred continuation and the
   * played continuation are searched from the SAME position under identical
   * limits, so the comparison never mixes unequal evidence. Shallow searches are
   * flagged unverified instead of being dressed up as verdicts.
   */
  private async gradePlayerMove(before: string, rec: { uci: string; san: string }, afterFen: string, rev: number) {
    const side = before.split(" ")[1] as Color;
    const best = await this.engine.evaluatePosition(before, 2, 3);
    if (rev !== this.revision || !best.complete) return null;
    const played = await this.engine.evaluatePosition(afterFen, 2);
    if (rev !== this.revision || !played.complete) return null;
    let winBest = 0;
    let bestScore: Score = played.score;
    let alternative: Awaited<ReturnType<OfflineEngineAdapter["evaluatePosition"]>> | null = null;
    if (best.bestMove && best.bestMove !== rec.uci) {
      const bestGame = new Chess(before);
      bestGame.move(best.bestMove);
      alternative = await this.engine.evaluatePosition(bestGame.fen(), 2);
      if (rev !== this.revision || !alternative.complete) return null;
      winBest = cpToWinProbability(scoreForSide(alternative.score, side));
      bestScore = alternative.score;
    } else {
      winBest = cpToWinProbability(scoreForSide(played.score, side));
    }
    const winPlayed = cpToWinProbability(scoreForSide(played.score, side));
    const loss = Math.max(0, winBest - winPlayed);
    const unverified = !comparableAnalysisSet(alternative ? [best, played, alternative] : [best, played]);
    const entry: ReviewEntry = {
      ply: 0,
      fenBefore: before,
      played: rec.san,
      playedUci: rec.uci,
      best: best.san,
      bestUci: best.bestMove,
      loss,
      grade: classify(loss),
      whiteCp: played.scoreCp,
      unverified,
      bestDepth: best.depth,
      playedDepth: played.depth,
      alternativeDepth: alternative?.depth,
      alternatives: alternativesFromAnalysis(best),
    };
    return { entry, bestScore, playedScore: played.score };
  }
  private captureBlunder(before: string, playedSan: string, bestUci: string, evidence?: ReviewEntry) {
    const positionId = positionIdentity(before);
    const now = Date.now();
    const gameId = this.ensureCurrentGameId();
    const occurrence = { timestamp: now, bad: playedSan, gameId, moveNumber: Number(before.split(" ")[5]) || 1, ply: evidence?.ply };
    const existing = this.state.blunders.find((item) => !item.starter && positionIdentity(item.fen) === positionId);
    if (existing) {
      existing.occurrences ||= [];
      const duplicate = evidence?.ply
        ? existing.occurrences.some((item) => item.gameId === gameId && item.ply === evidence.ply)
        : existing.occurrences.some((item) => item.timestamp === now && item.bad === playedSan);
      if (!duplicate) existing.occurrences.push(occurrence);
      existing.sourceGameId ||= gameId;
      if (evidence) existing.evaluation = { depth: evidence.playedDepth || 0, alternativeDepth: evidence.alternativeDepth || evidence.bestDepth || 0, complete: !evidence.unverified };
      this.expose(before, existing.id, "game");
      this.saveSoon();
      return;
    }
    const bestMove = new Chess(before).move(bestUci);
    const pieceCount = new Chess(before).board.filter(Boolean).length;
    this.state.blunders.unshift({
      id: crypto.randomUUID(),
      fen: before,
      bad: playedSan,
      best: bestMove.san,
      solved: 0,
      starter: false,
      title: "Your game · " + new Date().toLocaleDateString(),
      lesson: explainMove(before, bestMove).reasons.join(" "),
      timestamp: now,
      intervalDays: 0,
      nextDueTimestamp: now,
      pattern: classifyPattern(before, bestUci) ?? undefined,
      sourceGameId: gameId,
      moveNumber: Number(before.split(" ")[5]) || 1,
      phase: pieceCount <= 12 ? "endgame" : Number(before.split(" ")[5]) <= 10 ? "opening" : "middlegame",
      occurrences: [occurrence],
      evaluation: evidence ? { depth: evidence.playedDepth || 0, alternativeDepth: evidence.alternativeDepth || evidence.bestDepth || 0, complete: !evidence.unverified } : undefined,
    });
    this.expose(before, this.state.blunders[0].id, "game");
    this.saveSoon();
  }
  private findTransfer(origin: Blunder): { puzzle: TransferPuzzle; novelty: Novelty; originId: string } | null {
    if (!origin.pattern) return null;
    const pattern = origin.pattern;
    const personal = this.state.blunders
      .filter((item) => !item.starter && !item.archived && item.pattern === pattern && item.id !== origin.id)
      .map((item) => ({ id: item.id, pattern, fen: item.fen, best: item.best, title: item.title, lesson: item.lesson || "" }));
    const selected = selectTransferCandidate(
      [...personal, ...transferEligibleCandidates(transferPuzzles, pattern)],
      origin.fen,
      this.state.exposures,
      this.state.exposureTrackingStartedAt,
    );
    return selected ? { puzzle: selected.candidate, novelty: selected.novelty, originId: origin.id } : null;
  }
  /** Post-game review for games played with the live coach off: analyze after play, retrieve before reveal. */
  private async analyzeFinishedGame() {
    if (document.hidden || this.analyzing || !this.gameResult && !this.game.result()) return;
    if (!this.gameSaved) this.finishGame("Game over");
    this.rememberedReview = false;
    const rev = ++this.revision;
    this.analyzing = true;
    this.render();
    const moves = this.game.history.filter((move) => move.before.split(" ")[1] === this.player);
    try {
      for (let i = 0; i < moves.length; i++) {
        if (rev !== this.revision) return;
        const ply = this.game.history.indexOf(moves[i]) + 1;
        if (this.reviews.some((review) => review.ply === ply)) continue;
        this.analysisProgress = `Analyzing your move ${i + 1} of ${moves.length}: ${moves[i].san}…`;
        const node = $("analysis-progress");
        if (node) node.textContent = this.analysisProgress;
        const graded = await this.gradePlayerMove(moves[i].before, moves[i], moves[i].after, rev);
        if (rev !== this.revision) return;
        if (graded) {
          graded.entry.ply = ply;
          this.reviews = [...this.reviews.filter((review) => review.ply !== ply), graded.entry].sort((a, b) => a.ply - b.ply);
          if (!graded.entry.unverified && graded.entry.grade === "Blunder" && graded.entry.bestUci && graded.entry.bestUci !== moves[i].uci)
            this.captureBlunder(moves[i].before, moves[i].san, graded.entry.bestUci, graded.entry);
          this.persistMatchMemory();
          this.saveSoon();
        }
      }
      this.coachMessage = this.reviews.length === moves.length
        ? `Post-game review complete: ${this.reviews.length} of your moves were compared against the preferred continuation under identical search limits.`
        : `Partial review saved: ${this.reviews.length} of ${moves.length} moves have comparisons.`;
      this.announce(this.coachMessage);
    } catch {
      if (rev === this.revision) this.coachMessage = "Analysis interrupted; any completed comparisons are kept below.";
    } finally {
      if (rev === this.revision) {
        this.persistMatchMemory();
        this.saveSoon();
        this.analyzing = false;
        this.analysisProgress = "";
        this.render();
      }
    }
  }
  private async makePlayMove(uciOrSan: string) {
    if (document.hidden || this.thinking || this.gameResult || this.game.result()) {
      this.announce("Game is not accepting moves");
      return;
    }
    if (this.game.turn !== this.player) {
      this.announce("Wait for the engine");
      return;
    }
    const before = this.game.fen(),
      side = this.player;
    let rec;
    try {
      // chess.js rejects invalid input without advancing the position.
      // Only cancel analysis after a move has actually been accepted.
      rec = this.game.move(uciOrSan);
    } catch (e) {
      this.announce((e as Error).message);
      return;
    }
    if (this.analyzing) {
      this.revision++;
      this.engine.cancel();
      this.analyzing = false;
      this.analysisProgress = "";
    }
    const moveInput = $("move-input") as HTMLInputElement | null;
    if (moveInput) moveInput.value = "";
    const afterFen = this.game.fen();
    const playedPly = this.game.history.length;
    const game = this.game;
    const exerciseId = this.playMode === "endgame" ? `endgame:${this.endgameId}` : "play:local";
    this.expose(before, exerciseId, "game");
    this.expose(afterFen, exerciseId, "game");
    this.lastArrow = null;
    this.coachLesson = "";
    this.decisionReview = null;
    this.decisionView = false;
    this.status = `You played ${rec.san}`;
    if (this.selectedTime !== "zen")
      this.clocks[side === "w" ? 0 : 1] += this.increment;
    const result = this.game.result();
    if (result) {
      this.gameResult = result;
      this.finishGame("Game over");
      this.render();
      return;
    }
    if (!this.clockHandle && this.selectedTime !== "zen") this.startClock();
    this.savePracticeRecovery();
    const reply = await this.engineMove();
    const originalMove = this.game.history[playedPly - 1];
    if (
      reply?.game === game &&
      reply.revision === this.revision &&
      this.coach && !document.hidden &&
      !this.gameResult &&
      this.game.turn === this.player &&
      this.game.history.length === playedPly + 1 &&
      originalMove?.uci === rec.uci &&
      originalMove.before === before
    )
      void this.coachPlayedMove(before, rec, afterFen, playedPly, side);
  }

  /** Optional coaching runs after the opponent and never holds the board hostage. */
  private async coachPlayedMove(before: string, rec: { uci: string; san: string }, afterFen: string, playedPly: number, side: Color) {
    const rev = ++this.revision;
    this.analyzing = true;
    this.analysisProgress = `Coach is reviewing ${rec.san}. You can make your next move when ready.`;
    this.updatePlayFeedback();
    try {
      const graded = await this.gradePlayerMove(before, rec, afterFen, rev);
      if (rev !== this.revision || !graded) return;
      const { entry, bestScore, playedScore } = graded;
      entry.ply = playedPly;
      this.reviews = [...this.reviews.filter((review) => review.ply !== entry.ply), entry].sort((a, b) => a.ply - b.ply);
      this.rememberedReview = false;
      this.coachMessage = entry.unverified
        ? `Limited evidence: the search stayed shallow, so no confident classification. Stockfish’s first choice was ${entry.best || "none"}; both continuations were compared from your position under identical limits.`
        : `${entry.grade} · estimated −${entry.loss.toFixed(1)} percentage points · ${moveAccuracy(entry.loss).toFixed(0)}% estimated move accuracy. Preferred ${entry.best || "none"} (${scoreText(bestScore, side)}); after ${rec.san}: ${scoreText(playedScore, side)}.`;
      if (entry.best) {
        const language = this.state.settings.language;
        const preferred = explainMove(before, entry.best, language);
        this.coachLesson = `${preferred.reading} ${preferred.reasons.join(" ")} ${lessonCopy[language].preferredSuffix}`;
      }
      if (entry.bestUci && entry.bestUci !== rec.uci) {
        const exploringDecision = this.decisionView && this.decisionEntry() !== null;
        if (!exploringDecision) {
          this.decisionReview = { reviewPly: entry.ply, lineIndex: 0, step: 0 };
          this.decisionView = false;
        }
        if (!entry.unverified && entry.grade === "Blunder") this.captureBlunder(before, rec.san, entry.bestUci, entry);
      }
      this.announce(this.coachMessage);
    } catch {
      if (rev === this.revision) this.coachMessage = "Coach analysis interrupted; game moves remain valid.";
    } finally {
      if (rev === this.revision) {
        this.analyzing = false;
        this.analysisProgress = "";
        this.updatePlayFeedback();
        this.savePracticeRecovery();
      }
    }
  }

  private async engineMove(): Promise<{ revision: number; game: Chess } | null> {
    if (
      document.hidden ||
      this.thinking ||
      this.gameResult ||
      this.game.result() ||
      this.game.turn === this.player
    )
      return null;
    const game = this.game,
      fen = game.fen(),
      rev = ++this.revision;
    this.thinking = true;
    this.refreshPlayPosition();
    const movingBoard = this.board;
    try {
      const move = await this.engine.getBestMove(fen, this.depth);
      // Search immediately. Only untimed practice waits for the player's
      // glide to finish, and only for the part the search did not cover.
      const delay = this.selectedTime === "zen" && movingBoard === this.board ? movingBoard?.replyDelay : 0;
      if (delay) await new Promise(resolve => setTimeout(resolve, delay));
      if (rev !== this.revision || !move || this.game !== game || game.fen() !== fen) return null;
      const rec = game.move(move);
      this.expose(game.fen(), this.playMode === "endgame" ? `endgame:${this.endgameId}` : "play:local", "game");
      this.lastArrow = null;
      this.status = `Engine played ${rec.san}`;
      this.announce(this.status);
      if (this.selectedTime !== "zen")
        this.clocks[this.player === "w" ? 1 : 0] += this.increment;
      const result = game.result();
      if (result) {
        this.gameResult = result;
        this.finishGame("Game over");
      }
      this.thinking = false;
      this.refreshPlayPosition();
      this.savePracticeRecovery();
      return !this.gameResult && rev === this.revision ? { revision: rev, game } : null;
    } catch (e) {
      if (rev === this.revision) {
        this.thinking = false;
        this.status = "Engine unavailable; retry by starting a new game";
        this.refreshPlayPosition();
      }
      return null;
    }
  }
  private openMatchMemory(id: string) {
    const memory = this.state.matchMemories.find((item) => item.id === id);
    if (!memory) return;
    this.revision++;
    this.engine.cancel();
    this.stopClock();
    this.playSnapshot = null;
    this.view = "play";
    this.playMode = memory.mode || "play";
    this.game = new Chess().loadPgn(memory.pgn);
    this.player = memory.playerSide;
    this.orientation = memory.playerSide;
    this.gameResult = memory.result === "*" ? this.game.result() : memory.result;
    this.gameSaved = true;
    this.currentGameId = memory.id;
    this.reviews = memory.reviews;
    this.rememberedReview = memory.reviews.length > 0;
    this.selectedTime = "zen";
    this.clocks = [0, 0];
    this.increment = 0;
    this.thinking = false;
    this.analyzing = false;
    this.analysisProgress = "";
    this.lastArrow = null;
    this.decisionReview = null;
    this.decisionView = false;
    this.coachLesson = "";
    this.status = "Remembered match · saved review loaded";
    this.coachMessage = `Remembered ${memory.complete ? "complete" : "partial"} review · ${memory.reviews.length} of ${memory.totalPlayerMoves} moves. Saved comparisons and alternatives reopened without rerunning Stockfish.`;
    this.announce(this.coachMessage);
    this.render();
    this.savePracticeRecovery();
  }
  // Coaching can refresh the move list while the board still shows a replay.
  private displayedPly = 0;
  private markDisplayedPly(ply: number) {
    this.displayedPly = ply;
    this.root.querySelector("[data-replay][aria-current]")?.removeAttribute("aria-current");
    this.root.querySelector(`[data-replay="${ply}"]`)?.setAttribute("aria-current", "step");
  }
  private wirePlay(feedbackOnly = false) {
    const reviewing = Boolean(this.decisionView && this.decisionReview && this.decisionEntry());
    const entry = this.decisionEntry();
    const line = this.decisionLine();
    if (!feedbackOnly) {
      const nextUci = reviewing && line && this.decisionReview ? line.pvUci[this.decisionReview.step] : undefined;
      const arrowUci = nextUci || (reviewing && !line ? entry?.bestUci : null);
      this.boardRender(
        reviewing ? this.decisionPosition() : this.game,
        !reviewing && !this.thinking && !this.gameResult && this.game.turn === this.player,
        {
          onMove: (uci: string) => this.makePlayMove(uci),
          arrow: arrowUci ? { uci: arrowUci, color: "green" as const } : null,
        },
      );
      this.bind("beginner-e4", () => this.makePlayMove("e4"));
    }
    this.markDisplayedPly(feedbackOnly ? this.displayedPly : reviewing ? 0 : this.game.history.length);
    this.bind("decision-show", () => {
      this.decisionView = true;
      if (this.decisionReview) this.decisionReview.step = 0;
      this.announce(`Showing alternatives before ${entry?.played || "the played move"}`);
      this.render();
    });
    this.bind("decision-back", () => {
      this.decisionView = false;
      this.announce("Back to the current position");
      this.render();
    });
    document.querySelectorAll<HTMLButtonElement>("[data-alternative]").forEach((button) => button.addEventListener("click", () => {
      if (!this.decisionReview) return;
      this.decisionReview.lineIndex = Number(button.dataset.alternative);
      this.decisionReview.step = 0;
      this.announce(`Candidate ${Number(button.dataset.alternative) + 1} selected`);
      this.render();
    }));
    document.querySelectorAll<HTMLButtonElement>("[data-line-step]").forEach((button) => button.addEventListener("click", () => {
      if (!this.decisionReview || !line) return;
      this.decisionReview.step = Math.max(0, Math.min(line.pvUci.length, Number(button.dataset.lineStep)));
      this.announce(`Line step ${this.decisionReview.step} of ${line.pvUci.length}`);
      this.render();
    }));
    this.bind("line-prev", () => {
      if (!this.decisionReview) return;
      this.decisionReview.step = Math.max(0, this.decisionReview.step - 1);
      this.announce(`Line step ${this.decisionReview.step}`);
      this.render();
    });
    this.bind("line-next", () => {
      if (!this.decisionReview || !line) return;
      this.decisionReview.step = Math.min(line.pvUci.length, this.decisionReview.step + 1);
      this.announce(`Line step ${this.decisionReview.step} of ${line.pvUci.length}`);
      this.render();
    });
    this.bind("analyze-game", () => this.analyzeFinishedGame());
    this.bind("analyze-cancel", () => {
      this.revision++;
      this.engine.cancel();
      this.analyzing = false;
      this.analysisProgress = "";
      this.persistMatchMemory();
      this.saveSoon();
      this.coachMessage = "Analysis stopped; completed comparisons are kept below as a partial review.";
      this.render();
    });
    document.querySelectorAll<HTMLElement>("[data-decision]").forEach((node) =>
      node.addEventListener("click", () => {
        const reviewIndex = Number(node.dataset.decision);
        const selected = this.reviews[reviewIndex];
        if (!selected?.bestUci) return;
        this.decisionReview = { reviewPly: selected.ply, lineIndex: 0, step: 0 };
        this.decisionView = true;
        this.announce(`Showing alternatives before ${selected.played}`);
        this.render();
      }),
    );
    document.querySelectorAll<HTMLButtonElement>("[data-memory]").forEach((button) => button.addEventListener("click", () => this.openMatchMemory(button.dataset.memory!)));
    if (!feedbackOnly) {
      this.onChange("guide-language", (value) => this.setLessonLanguage(value));
    this.onChange("side-choice", (s) => {
      this.player =
        s === "random" ? (Math.random() < 0.5 ? "w" : "b") : (s as Color);
      this.startNewGame();
    });
    this.onChange("strength-choice", (v) => {
      this.depth = Number(v);
      this.savePracticeRecovery();
    });
    this.onChange("time-choice", (v) => {
      this.selectedTime = v;
      this.startNewGame();
    });
    this.onChange("blind-choice", (v) => {
      this.boardBlind = v as BlindTier;
      this.render();
    });
    const coach = $("coach-toggle") as HTMLInputElement | null;
    if (coach)
      coach.onchange = () => {
        this.coach = coach.checked;
        try { localStorage.setItem(LIVE_COACH_KEY, this.coach ? "on" : "off"); }
        catch { /* The in-game switch still works without storage. */ }
        if (!this.coach && this.analyzing && !this.gameResult) {
          this.revision++;
          this.engine.cancel();
          this.analyzing = false;
          this.analysisProgress = "";
        }
        this.updatePlayFeedback();
        this.savePracticeRecovery();
      };
    this.bind("new-game", () => this.startNewGame(true));
    this.bind("flip-board", () => {
      this.orientation = this.orientation === "w" ? "b" : "w";
      this.render();
      this.savePracticeRecovery();
    });
    this.bind("takeback", () => {
      this.revision++;
      this.engine.cancel();
      this.thinking = false;
      this.analyzing = false;
      this.analysisProgress = "";
      if (this.game.history.length) {
        this.game.undo();
        if (this.game.turn !== this.player) this.game.undo();
      }
      this.gameResult = null;
      this.gameSaved = false;
      this.currentGameId = null;
      this.rememberedReview = false;
      this.reviews = this.reviews.filter((review) => review.ply <= this.game.history.length);
      this.lastArrow = null;
      this.decisionReview = null;
      this.decisionView = false;
      this.status = "Move taken back";
      this.render();
      this.savePracticeRecovery();
    });
    this.bind("resign", () => {
      if (this.gameResult || this.game.history.length === 0) return;
      if (this.confirm("Resign this game?")) {
        this.gameResult = this.player === "w" ? "0-1" : "1-0";
        this.finishGame("You resigned");
        this.render();
      }
    });
    this.bind("claim-draw", () => {
      if (!this.game.canClaimDraw()) {
        this.announce(
          "Draw not currently claimable: requires 50 moves or threefold repetition",
        );
        return;
      }
      this.gameResult = "1/2-1/2";
      this.finishGame("Draw claimed");
      this.render();
    });
    this.bind("copy-pgn", async () => {
      const status = $("copy-status")!;
      try {
        await navigator.clipboard.writeText(this.game.pgn(this.gameResult || undefined));
        status.textContent = "Game copied as PGN.";
      } catch {
        status.textContent = "Clipboard unavailable. Save the game with Export PGN.";
      }
    });
    this.bind("export-pgn", () =>
      download(
        "stillpoint-game.pgn",
        this.game.pgn(this.gameResult || undefined),
        "application/x-chess-pgn",
      ),
    );
    this.bind("load-setup", () => {
      const input = $("setup-text") as HTMLTextAreaElement | null;
      const data = input?.value.trim() || "";
      if (!data) {
        this.announce("Paste a FEN or PGN first");
        return;
      }
      try {
        const game = /^[^\s]+\/[^\s]+/.test(data)
          ? new Chess(data)
          : new Chess().loadPgn(data);
        this.revision++;
        this.engine.cancel();
        this.thinking = false;
        this.game = game;
        this.gameResult = game.result();
        this.gameSaved = false;
        this.currentGameId = null;
        this.rememberedReview = false;
        this.reviews = [];
        this.lastArrow = null;
        this.decisionReview = null;
        this.decisionView = false;
        this.analyzing = false;
        this.selectedTime = "zen";
        this.status = "Custom position imported";
        this.coachMessage = "";
        this.coachLesson = "";
        this.render();
        this.savePracticeRecovery();
        if (this.game.turn !== this.player && !this.gameResult)
          this.engineMove();
      } catch (e) {
        this.announce("Import rejected: " + (e as Error).message);
      }
    });
    this.bind("peek", () => {
      this.peekUntil = Date.now() + 3000;
      this.markDisplayedPly(this.game.history.length);
      this.boardRender(this.game, true, {
        blind: "standard",
        onMove: (u: string) => this.makePlayMove(u),
      });
      setTimeout(() => {
        if (Date.now() >= this.peekUntil && this.view === "play") this.render();
      }, 3100);
    });
    $("move-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const input = $("move-input") as HTMLInputElement | null;
      if (input) this.makePlayMove(input.value);
    });
    }
    document.querySelectorAll("[data-replay]").forEach((node) =>
      node.addEventListener("click", () => {
        const count = Number((node as HTMLElement).dataset.replay);
        const move = this.game.history[count - 1];
        this.boardRender(new Chess(move.after), false, { lastMove: move.uci });
        this.markDisplayedPly(count);
        this.announce(`Showing move ${count} from the game record`);
      }),
    );
    document.querySelectorAll<HTMLElement>("[data-practice]").forEach((node) =>
      node.addEventListener("click", () => {
        this.revision++;
        this.engine.cancel();
        this.game = new Chess(node.dataset.practice!);
        this.player = this.game.turn;
        this.orientation = this.player;
        this.gameResult = null;
        this.gameSaved = false;
        this.currentGameId = null;
        this.rememberedReview = false;
        this.selectedTime = "zen";
        this.reviews = [];
        this.lastArrow = null;
        this.decisionReview = null;
        this.decisionView = false;
        this.analyzing = false;
        this.coachMessage = "Practice from the critical position. The original game remains in your saved history.";
        this.coachLesson = "";
        this.status = "Find a stronger continuation";
        this.render();
        this.savePracticeRecovery();
      }),
    );
  }
  // Opening dojo. Repertoire follows authored legal branches, not pseudo-evaluations.
  private currentOpening() {
    return openings.find((x) => x.id === this.openingId) || openings[0];
  }
  private openingGame() {
    const g = new Chess();
    for (let i = 0; i < this.openingIndex; i++)
      g.move(this.currentOpening().moves[i]);
    return g;
  }
  private openingsHtml() {
    const line = this.currentOpening(),
      g = this.openingGame(),
      stat = this.state.srs[line.id] || freshSrs();
    const selector = `<div class="field-row"><label for="opening-select">Opening</label><select id="opening-select">${openings.map((o) => `<option value="${o.id}" ${o.id === line.id ? "selected" : ""}>${esc(o.title)} · ${o.side === "w" ? "White" : "Black"}</option>`).join("")}</select></div>`;
    const modes = `<div class="segment">${modeButton("walk-mode", "Walkthrough", this.openingMode === "walk")}${modeButton("drill-mode", "Recall drill", this.openingMode === "drill")}</div>`;
    const next = line.moves[this.openingIndex];
    const isPlayersTurn = g.turn === line.side;
    const lesson = this.openingIndex
      ? this.openingLesson(this.openingIndex - 1, this.openingLastSan || undefined)
      : "";
    const card =
      this.openingMode === "walk"
        ? `<div class="opening-note"><b>Strategic idea</b><p>${esc(line.idea)}</p><b>Common mistake</b><p>${esc(line.trap)}</p></div><div class="button-row">${btn("opening-prev", "← Previous")}${btn("opening-next", "Next →", "primary")}</div><p class="helper">${this.openingIndex}/${line.moves.length} plies · ${next ? `Next: ${esc(next)}` : "Line complete"}</p>${lesson}`
        : `<div class="coach-box">${esc(this.openingFeedback || (this.openingIndex >= line.moves.length ? "Drill complete. Review the reasons below, then return later to recall them." : isPlayersTurn ? "Find the repertoire move. A correct answer will show both the move and its purpose." : "Opponent reply incoming…"))}</div><div class="button-row">${btn("opening-restart", "Restart drill")}${btn("opening-hint", "Reveal & explain")}</div><form id="opening-move-form" class="inline-form"><input id="opening-move" aria-label="Enter opening move" placeholder="SAN or UCI" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="send"><button class="btn primary" type="submit">Play</button></form><p class="helper">Correct moves ${this.openingCorrect} · retries ${this.openingErrors} · hints ${this.openingHints}. Only independent recall—no errors, no hints—advances mastery. Legal alternatives are not automatically bad; they are simply outside this memory line.</p>${lesson}`;
    const side = this.panel(
      line.title,
      `${selector}${modes}${card}<div class="section-rule"></div><h3>Memory schedule</h3><div class="progress-track"><div style="width:${stat.masteryPercent}%"></div></div><p class="helper">Mastery ${stat.masteryPercent}% · ${stat.attempts} completed review${stat.attempts === 1 ? "" : "s"} · ${due(stat) ? "Due now" : "Next review " + new Date(stat.nextDueTimestamp).toLocaleDateString()}</p>${btn("reset-opening", "Reset this line")}`,
      "REPERTOIRE / SPACED REPETITION",
    );
    return this.layout(
      "Opening Dojo",
      "02 / OPENINGS",
      "Understand the plan, then retrieve the move from memory.",
      this.boardShell(
        `<span>${esc(line.side === "w" ? "YOU · WHITE" : "YOU · BLACK")}</span><span>${this.openingIndex} / ${line.moves.length}</span>`,
      ),
      side,
      "SRS remembers your completed drills locally. Recall is different from guessing what a shallow engine prefers.",
    );
  }
  private wireOpenings() {
    const g = this.openingGame(),
      line = this.currentOpening();
    this.player = line.side;
    this.lastArrow = null;
    this.expose(g.fen(), `opening:${line.id}`, this.openingMode === "walk" ? "lesson" : "puzzle");
    if (this.openingMode === "drill" && this.openingIndex < line.moves.length) {
      const active = this.activeAttempt(`opening:${line.id}`, g.fen());
      this.openingHints = active.hintLevel;
      this.openingErrors = active.incorrectAttempts;
    }
    this.boardRender(
      g,
      this.openingMode === "drill" && g.turn === line.side && this.openingIndex < line.moves.length,
      { blind: "standard", onMove: (uci: string) => this.openingTryMove(uci) },
    );
    this.onChange("opening-select", (v) => {
      this.openingId = v;
      this.openingIndex = 0;
      this.openingCorrect = 0;
      this.openingErrors = 0;
      this.openingHints = 0;
      this.openingRecorded = false;
      this.openingFeedback = "";
      this.openingLastSan = "";
      this.render();
      this.autoplayOpening();
    });
    this.bind("walk-mode", () => {
      this.openingMode = "walk";
      this.openingIndex = 0;
      this.openingRecorded = false;
      this.openingFeedback = "";
      this.openingLastSan = "";
      this.render();
    });
    this.bind("drill-mode", () => {
      this.openingMode = "drill";
      this.openingIndex = 0;
      this.openingCorrect = 0;
      this.openingRecorded = false;
      this.openingFeedback = "";
      this.openingLastSan = "";
      this.render();
      this.autoplayOpening();
    });
    this.bind("opening-next", () => {
      this.openingIndex = Math.min(line.moves.length, this.openingIndex + 1);
      this.openingFeedback = "";
      this.openingLastSan = "";
      this.render();
    });
    this.bind("opening-prev", () => {
      this.openingIndex = Math.max(0, this.openingIndex - 1);
      this.openingFeedback = "";
      this.openingLastSan = "";
      this.render();
    });
    this.bind("opening-restart", () => {
      const previous = this.state.activeAttempts[`opening:${line.id}`];
      const prior = this.openingHints ? "assisted" : this.openingErrors ? "unsuccessful" : undefined;
      this.activeAttempt(`opening:${line.id}`, new Chess().fen(), true, prior || previous?.priorOutcome);
      this.openingIndex = 0;
      this.openingCorrect = 0;
      this.openingErrors = 0;
      this.openingHints = 0;
      this.openingRecorded = false;
      this.openingFeedback = "";
      this.openingLastSan = "";
      this.render();
      this.autoplayOpening();
    });
    this.bind("opening-hint", () => {
      if (this.openingIndex < line.moves.length) {
        if (this.openingMode === "drill") {
          const active = this.activeAttempt(`opening:${line.id}`, g.fen());
          active.hintLevel = 5;
          active.answerRevealed = true;
          this.openingHints = active.hintLevel;
          this.expose(g.fen(), `opening:${line.id}`, "reveal");
          this.saveSoon();
        }
        const move = line.moves[this.openingIndex];
        this.openingFeedback = this.state.settings.guidance ? `Try ${move}. ${line.explanations[this.openingIndex]}` : `Repertoire move: ${move}`;
        this.announce(this.openingFeedback);
        this.render();
      }
    });
    $("opening-move-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const input = $("opening-move") as HTMLInputElement;
      if (input) this.openingTryMove(input.value);
    });
    this.bind("reset-opening", () => {
      if (!this.confirm("Reset mastery progress for this opening?")) return;
      delete this.state.srs[line.id];
      delete this.state.activeAttempts[`opening:${line.id}`];
      this.saveSoon();
      this.render();
    });
  }
  private autoplayOpening() {
    const line = this.currentOpening();
    if (
      document.hidden ||
      this.view !== "openings" ||
      this.openingMode !== "drill" ||
      this.openingIndex >= line.moves.length
    )
      return;
    const g = this.openingGame();
    if (g.turn === line.side) return;
    const rev = this.revision;
    const index = this.openingIndex;
    setTimeout(() => {
      if (
        rev !== this.revision ||
        this.openingId !== line.id ||
        this.openingIndex !== index ||
        this.view !== "openings" ||
        this.openingMode !== "drill"
      )
        return;
      const played = line.moves[this.openingIndex];
      this.openingIndex++;
      this.openingLastSan = played;
      this.openingFeedback = this.state.settings.guidance
        ? `Opponent played ${played}. ${line.explanations[this.openingIndex - 1]}`
        : `Opponent played ${played}.`;
      if (this.openingIndex >= line.moves.length) this.completeOpening();
      this.render();
      this.autoplayOpening();
    }, Math.max(250, this.board?.replyDelay ?? 0));
  }
  private completeOpening() {
    if (this.openingRecorded) return;
    this.openingRecorded = true;
    const line = this.currentOpening();
    const active = this.activeAttempt(`opening:${line.id}`);
    active.incorrectAttempts = this.openingErrors;
    active.hintLevel = this.openingHints > 0 ? Math.max(1, active.hintLevel) : 0;
    active.answerRevealed = this.openingHints > 0 || active.answerRevealed;
    const outcome: AttemptOutcome = this.openingHints > 0 || active.priorOutcome === "assisted" || active.priorOutcome === "revealed"
      ? "assisted"
      : this.openingErrors > 0 || active.priorOutcome === "unsuccessful"
        ? "corrected"
        : "independent";
    const stat = this.state.srs[line.id] || freshSrs();
    const kind = memoryReviewKind(stat, active.startedAt);
    this.state.srs[line.id] = scheduleReview(stat, outcome, active.startedAt);
    this.completeAttempt(active, "openings", outcome, line.id, {
      reviewKind: kind,
      novelty: "exact",
      transferType: "exact-recall",
      engineVerification: "stored",
    });
    const independentMessage = kind === "reinforcement"
      ? "Independent completion recorded as same-session reinforcement. The long-term review date is unchanged."
      : "Line recalled independently. The delayed review schedule advanced.";
    this.announce(outcome === "independent"
      ? independentMessage
      : outcome === "assisted"
        ? "Line completed with hints. Assisted recall does not advance mastery; an independent retry is due tomorrow."
        : "Line completed after correction. That is useful practice, but independent recall is still needed before mastery advances.");
  }
  private openingTryMove(uci: string) {
    const line = this.currentOpening(),
      g = this.openingGame();
    if (this.openingIndex >= line.moves.length) return;
    const active = this.activeAttempt(`opening:${line.id}`, g.fen());
    let san: string;
    try {
      san = g.move(uci).san;
    } catch {
      active.invalidAttempts++;
      this.recordLearning("openings", "invalid", line.id, {
        id: `attempt:${active.id}:invalid:${active.invalidAttempts}`,
        sessionId: active.id,
        exerciseId: active.exerciseId,
        positionId: active.positionId,
        startedAt: active.startedAt,
        engineVerification: "rules",
      });
      this.openingFeedback = "That move is not legal here. This is an input error, not evidence of misunderstanding. Select a piece to see its legal destinations.";
      this.announce(this.openingFeedback);
      this.render();
      return;
    }
    const playedIndex = this.openingIndex;
    const accepted = [line.moves[playedIndex], ...(line.alternatives?.[playedIndex] || [])]
      .some((s) => s.replace(/[+#]$/, "") === san.replace(/[+#]$/, ""));
    if (!accepted) {
      this.openingErrors++;
      active.incorrectAttempts = this.openingErrors;
      this.saveSoon();
      this.openingFeedback = `${san} is legal, but it is outside this authored memory line. That does not make it a bad move. Try again, or choose Reveal & explain.`;
      this.announce(this.openingFeedback);
      this.render();
      return;
    }
    const isMainMove = san.replace(/[+#]$/, "") === line.moves[playedIndex].replace(/[+#]$/, "");
    const purpose = isMainMove
      ? line.explanations[playedIndex]
      : `This accepted alternative follows the line’s broader plan: ${line.idea}`;
    this.openingCorrect++;
    this.openingLastSan = san;
    this.openingFeedback = this.state.settings.guidance
      ? `Correct: ${san}. ${purpose}`
      : `Correct: ${san}.`;
    this.openingIndex++;
    if (
      this.openingIndex === line.moves.length ||
      line.alternatives?.[playedIndex]?.includes(san)
    ) {
      this.completeOpening();
    } else this.announce(this.openingFeedback);
    this.render();
    this.autoplayOpening();
  }
  // Visualization and mental calculation
  private nextSquare() {
    const file = "abcdefgh"[Math.floor(Math.random() * 8)],
      rank = String(1 + Math.floor(Math.random() * 8));
    return file + rank;
  }
  private visualHtml() {
    const tabs = `<div class="subtabs">${[
      ["coordinates", "Coordinate Blitz"],
      ["color", "Square Color"],
      ["knight", "Knight Path"],
      ["calculation", "Visualize Sequence"],
    ]
      .map(
        ([id, name]) =>
          `<button type="button" id="gym-tab-${id}" data-gym="${id}" aria-pressed="${id === this.gym}" class="subtab ${id === this.gym ? "active" : ""}">${name}</button>`,
      )
      .join("")}</div>`;
    let board = "",
      side = "";
    if (this.gym === "coordinates") {
      board = this.boardShell(
        `<span>${this.sprintOrientation === "w" ? "WHITE VIEW" : "BLACK VIEW"}</span><span>${this.sprintRemaining}s REMAINING</span>`,
      );
      side = this.panel(
        "Coordinate Blitz",
        `<p>Find the square as quickly as possible. You have 60 seconds.</p><div class="target-panel"><span class="overline">LOCATE</span><strong>${this.sprintStarted ? this.sprintTarget : "—"}</strong></div><div class="metrics"><div><b>${this.sprintCount}</b><small>Attempts</small></div><div><b>${this.sprintCount ? Math.round((this.sprintCorrect / this.sprintCount) * 100) : 0}%</b><small>Accuracy</small></div><div><b>${this.sprintCount ? Math.round(this.elapsedTargetMs / this.sprintCount) : 0}ms</b><small>Avg. response</small></div></div><div class="button-row">${btn("sprint-start", this.sprintStarted ? "Restart 60s" : "Start 60s", "primary")}${btn("sprint-pause", this.sprintStarted ? "Pause" : "Resume")}</div><label class="check-line"><input type="checkbox" id="coords-toggle" ${this.state.settings.coords ? "checked" : ""}> Show board coordinates</label>`,
        "60-SECOND SPRINT",
      );
    } else if (this.gym === "color") {
      board = `<div class="mental-surface"><div class="mental-icon">◇</div><span class="overline">NO BOARD · MENTAL SPACE</span><h2>${this.colorTarget}</h2><p>Is this a light square or a dark square?</p><div class="button-row center">${btn("choose-light", "Light square", "primary", Boolean(this.colorResult))}${btn("choose-dark", "Dark square", "", Boolean(this.colorResult))}</div><p class="mental-result">${esc(this.colorResult || "Choose once, then move to the next coordinate.")}</p></div>`;
      side = this.panel(
        "Color sense",
        `<p>Use the parity of file and rank. a1 is dark; moving one file or one rank flips the color.</p><div class="metrics"><div><b>${this.state.stats.colorCorrect}</b><small>Correct</small></div><div><b>${this.state.stats.colorAttempts}</b><small>Attempts</small></div></div>${btn("color-next", "Next coordinate", "primary")}`,
        "BOARDLESS EXERCISE",
      );
    } else if (this.gym === "knight") {
      board = this.knightPath.length
        ? this.boardShell(
            `<span>PATH REVEALED</span><span>${this.knightPath.length - 1} MOVES</span>`,
          )
        : `<div class="mental-surface"><div class="mental-icon">♘</div><span class="overline">NO BOARD · MENTAL SPACE</span><h2>${this.knightFrom} → ${this.knightTo}</h2><p>Calculate the minimum number of knight jumps and a legal route without moving a piece.</p></div>`;
      side = this.panel(
        "Knight’s distance",
        `<div class="field-row"><label for="knight-count">Fewest jumps</label><input id="knight-count" type="number" min="0" max="12" inputmode="numeric" placeholder="e.g. 3"></div><div class="field-row"><label for="knight-route">Your path</label><input id="knight-route" placeholder="b1 c3 e4 f6"></div><p class="helper">Include the starting and ending squares, separated by spaces.</p><div class="button-row">${btn("knight-check", "Check path", "primary")}${btn("knight-next", "New problem")}</div><p class="coach-box">${esc(this.knightResult || "The route must be legal and use the minimum number of jumps.")}</p>`,
        "EXACT BFS VALIDATION",
      );
    } else {
      const c = calculations.find((p) => p.id === this.calculationId)!;
      board = this.boardShell(
        `<span>${esc(c.intro)}</span><span>MENTAL REPLAY</span>`,
      );
      side = this.panel(
        "Visualize the sequence",
        `<div class="field-row"><label for="calculation-select">Scenario</label><select id="calculation-select">${calculations.map((p, i) => `<option value="${p.id}" ${c.id === p.id ? "selected" : ""}>${i + 1}. ${esc(p.intro)}</option>`).join("")}</select></div><p>Keep the visible board unchanged while imagining these moves:</p><div class="sequence-pill">${esc(c.sequence.join(" · "))}</div><p>From the resulting <b>imagined</b> position, enter the continuation in SAN or UCI.</p><form id="calculation-form" class="inline-form"><input id="calculation-answer" aria-label="Imagined continuation move" placeholder="e.g. Bc5" autocomplete="off" ${this.calculationCompleted ? "disabled" : ""}><button type="submit" class="btn primary" ${this.calculationCompleted ? "disabled" : ""}>Check</button></form><p class="coach-box">${esc(this.calculationFeedback || "Do not move the displayed pieces until you have answered.")}</p><div class="button-row">${btn("calculation-show", "Reveal position", "", this.calculationCompleted || this.calculationRevealed || (this.state.activeAttempts[`calculation:${c.id}`]?.hintLevel || 0) > 0)}${btn("calculation-next", "Next sequence", this.calculationCompleted ? "primary" : "")}</div><p class="helper">Revealing the imagined position is assistance. It remains attached to this attempt after navigation or reload.</p>`,
        "3–5 PLY CALCULATION",
      );
    }
    return this.layout(
      "Visualization Gym",
      "03 / VISUALIZE",
      "Hold the board in your mind, then test what you saw.",
      tabs + board,
      side,
      "An active timed sprint pauses automatically when this tab becomes hidden.",
    );
  }
  private stopGymInterval() {
    if (this.gymInterval) clearInterval(this.gymInterval);
    this.gymInterval = null;
  }
  private beginGymTick() {
    this.stopGymInterval();
    if (document.hidden || !this.sprintStarted || this.sprintRemaining <= 0) return;
    this.gymInterval = setInterval(() => {
      if (document.hidden) return;
      this.sprintRemaining--;
      const span = document.querySelector(".board-topline span:last-child");
      if (span) span.textContent = `${this.sprintRemaining}s REMAINING`;
      if (this.sprintRemaining <= 0) {
        this.sprintStarted = false;
        this.stopGymInterval();
        this.state.stats.coordinateBest = Math.max(
          this.state.stats.coordinateBest,
          this.sprintCorrect,
        );
        this.saveSoon();
        this.announce("Sprint finished: " + this.sprintCorrect + " correct");
        this.render();
      }
    }, 1000);
  }
  private wireVisualize() {
    document.querySelectorAll("[data-gym]").forEach((b) =>
      b.addEventListener("click", () => {
        this.gym = (b as HTMLElement).dataset.gym as typeof this.gym;
        this.stopGymInterval();
        this.sprintStarted = false;
        this.colorResult = "";
        this.knightResult = "";
        this.knightPath = [];
        this.render();
      }),
    );
    if (this.gym === "coordinates") {
      const g = new Chess();
      const el = $("board-mount");
      if (el) {
        this.board = new BoardView(el);
        this.board.render(g, {
          orientation: this.sprintOrientation,
          interactive: false,
          blind: "blindfold",
          coords: this.state.settings.coords,
          onSquare: (square: string) => {
            if (!this.sprintStarted) return;
            const responseTime = Math.max(0, Math.round(performance.now() - this.targetStarted));
            this.elapsedTargetMs += responseTime;
            this.sprintCount++;
            if (square === this.sprintTarget) {
              this.sprintCorrect++;
              this.announce("Correct: " + square);
            } else
              this.announce(
                "You selected " + square + "; target was " + this.sprintTarget,
              );
            this.recordLearning("visualization", square === this.sprintTarget ? "independent" : "unsuccessful", `coordinate:${this.sprintTarget}`, { responseTimeMs: responseTime, exerciseId: `coordinate:${this.sprintOrientation}`, engineVerification: "rules" });
            this.sprintTarget = this.nextSquare();
            this.sprintOrientation = this.sprintCount % 2 === 0 ? "w" : "b";
            this.targetStarted = performance.now();
            this.render();
          },
        });
      }
      this.bind("sprint-start", () => {
        this.sprintRemaining = 60;
        this.sprintCount = 0;
        this.sprintCorrect = 0;
        this.elapsedTargetMs = 0;
        this.sprintStarted = true;
        this.sprintTarget = this.nextSquare();
        this.sprintOrientation = "w";
        this.targetStarted = performance.now();
        this.render();
        this.beginGymTick();
      });
      this.bind("sprint-pause", () => {
        this.sprintStarted = !this.sprintStarted;
        this.render();
        if (this.sprintStarted) this.beginGymTick();
        else this.stopGymInterval();
      });
      const cb = $("coords-toggle") as HTMLInputElement | null;
      if (cb)
        cb.onchange = () => {
          this.state.settings.coords = cb.checked;
          this.saveSoon();
          this.render();
        };
    } else if (this.gym === "color") {
      this.bind("choose-light", () => this.markColor(true));
      this.bind("choose-dark", () => this.markColor(false));
      this.bind("color-next", () => {
        this.colorTarget = this.nextSquare();
        this.colorResult = "";
        this.render();
      });
    } else if (this.gym === "knight") {
      if (this.knightPath.length) {
        const g = new Chess();
        const el = $("board-mount");
        if (el) {
          this.board = new BoardView(el);
          this.board.render(g, {
            blind: "blindfold",
            interactive: false,
            coords: true,
            path: this.knightPath,
          });
        }
      }
      this.bind("knight-check", () => {
        const count = Number(($("knight-count") as HTMLInputElement).value),
          path = ($("knight-route") as HTMLInputElement).value
            .trim()
            .toLowerCase()
            .split(/\s+/);
        const shortest = shortestKnightPath(this.knightFrom, this.knightTo);
        const correct =
          Number.isInteger(count) &&
          count === shortest.length - 1 &&
          validateKnightPath(path, this.knightFrom, this.knightTo) &&
          path.length === shortest.length;
        this.knightPath = shortest;
        this.knightResult = correct
          ? "Exact shortest route. Well calculated."
          : `Not the shortest valid route. One answer: ${shortest.join(" → ")} (${shortest.length - 1} moves).`;
        if (correct) this.state.stats.knightSolved++;
        this.recordLearning("visualization", correct ? "independent" : "unsuccessful", `knight:${this.knightFrom}-${this.knightTo}`);
        this.saveSoon();
        this.announce(this.knightResult);
        this.render();
      });
      this.bind("knight-next", () => {
        this.knightFrom = this.nextSquare();
        this.knightTo = this.nextSquare();
        while (this.knightTo === this.knightFrom)
          this.knightTo = this.nextSquare();
        this.knightResult = "";
        this.knightPath = [];
        this.render();
      });
    } else {
      const c = calculations.find((p) => p.id === this.calculationId)!;
      const start = calculationStart(c);
      const imagined = calculationStart(c);
      for (const move of c.sequence) imagined.move(move);
      const active = this.calculationCompleted ? null : this.activeAttempt(`calculation:${c.id}`, imagined.fen());
      this.calculationRevealed = this.calculationRevealed || (active?.hintLevel || 0) > 0;
      this.expose(start.fen(), `calculation:${c.id}`, "lesson");
      const game = this.calculationRevealed ? imagined : start;
      const el = $("board-mount");
      if (el) {
        this.board = new BoardView(el);
        this.board.render(game, {
          interactive: false,
          coords: true,
          blind: "standard",
        });
      }
      this.onChange("calculation-select", (v) => {
        this.calculationId = v;
        this.calculationFeedback = "";
        this.calculationRevealed = false;
        this.calculationCompleted = false;
        this.render();
      });
      $("calculation-form")?.addEventListener("submit", (e) => {
        e.preventDefault();
        if (!active || this.calculationCompleted) return;
        const answer = ($("calculation-answer") as HTMLInputElement).value.trim();
        const sim = new Chess(imagined.fen());
        try {
          const got = sim.move(answer).san;
          const expected = new Chess(imagined.fen()).move(c.answer).san;
          const correct = got.replace(/[+#]$/, "") === expected.replace(/[+#]$/, "");
          this.expose(imagined.fen(), `calculation:${c.id}`, "puzzle");
          let outcome: AttemptOutcome;
          if (correct) {
            outcome = active.hintLevel > 0 || active.priorOutcome === "assisted" || active.priorOutcome === "revealed"
              ? "assisted"
              : active.priorOutcome === "unsuccessful" ? "corrected" : "independent";
            if (outcome === "independent") this.state.stats.calcSolved++;
            this.calculationFeedback = `Correct continuation: ${expected}.${this.state.settings.guidance ? " " + c.explanation : ""}${outcome === "independent" ? "" : ` ${outcomeLabel(outcome)} completion recorded; independent evidence is kept separate.`}`;
          } else {
            active.incorrectAttempts++;
            outcome = "unsuccessful";
            this.calculationFeedback = `${got} is legal, but the authored continuation is ${expected}. This is opening recall, not a proved winning tactic.${this.state.settings.guidance ? " " + c.explanation : ""}`;
          }
          this.calculationCompleted = true;
          this.completeAttempt(active, "calculation", outcome, c.id, { reviewKind: "acquisition", novelty: "exact", transferType: "none", engineVerification: "stored" });
        } catch {
          active.invalidAttempts++;
          this.recordLearning("calculation", "invalid", c.id, { id: `attempt:${active.id}:invalid:${active.invalidAttempts}`, sessionId: active.id, exerciseId: active.exerciseId, positionId: active.positionId, startedAt: active.startedAt, engineVerification: "rules" });
          this.calculationFeedback = "That move is not legal in the imagined position. This input error is not evidence of misunderstanding; recalculate the sequence.";
        }
        this.announce(this.calculationFeedback);
        this.render();
      });
      this.bind("calculation-show", () => {
        if (!active || this.calculationCompleted) return;
        this.calculationRevealed = true;
        active.hintLevel = Math.max(1, active.hintLevel);
        this.expose(imagined.fen(), `calculation:${c.id}`, "reveal");
        this.saveSoon();
        this.announce("Imagined position revealed; this attempt will be recorded as assisted if solved.");
        this.render();
      });
      this.bind("calculation-next", () => {
        const index = calculations.findIndex(
          (p) => p.id === this.calculationId,
        );
        this.calculationId = calculations[(index + 1) % calculations.length].id;
        this.calculationFeedback = "";
        this.calculationRevealed = false;
        this.calculationCompleted = false;
        this.render();
      });
    }
  }
  private markColor(chosen: boolean) {
    const correct = squareIsLight(this.colorTarget) === chosen;
    this.state.stats.colorAttempts++;
    if (correct) this.state.stats.colorCorrect++;
    this.colorResult = `${correct ? "Correct." : "Not quite."} ${this.colorTarget} is ${squareIsLight(this.colorTarget) ? "light" : "dark"}. Each step along a rank or file flips parity.`;
    this.recordLearning("visualization", correct ? "independent" : "unsuccessful", `color:${this.colorTarget}`);
    this.announce(this.colorResult);
    this.saveSoon();
    this.render();
  }
  // Goal-oriented endgame sparring: never present heuristic scores as tablebase truth.
  private endgamesHtml() {
    const e = endgames.find((p) => p.id === this.endgameId)!;
    const inGame = this.playMode === "endgame";
    const shown = inGame ? this.game : new Chess(e.fen);
    const board = this.boardShell(
      `<span>${esc(e.title)}</span><span>${shown.turn === "w" ? "WHITE" : "BLACK"} TO MOVE</span>`,
      inGame ? `<div class="board-note">${esc(this.status)}</div>` : "",
    );
    const side = this.panel(
      e.title,
      `<div class="field-row"><label for="endgame-select">Training position</label><select id="endgame-select">${endgames.map((p) => `<option value="${p.id}" ${p.id === e.id ? "selected" : ""}>${esc(p.title)}</option>`).join("")}</select></div><h3>Objective</h3><p>${esc(e.goal)}</p><h3>Key idea</h3><p>${esc(e.lesson)}</p><div class="button-row">${btn("start-endgame", "Start drill", "primary")}${inGame ? btn("reset-endgame", "Reset") : ""}</div>${inGame ? `<div class="section-rule"></div><form id="endgame-move-form" class="inline-form"><input id="endgame-move" aria-label="Enter endgame move" placeholder="e.g. Rd1+"><button class="btn primary" type="submit">Play</button></form><p class="helper">${this.gameResult ? "Result " + this.gameResult : "Completion is judged against the stated objective above—" + { promote: "a promotion (or checkmate)", mate: "checkmate", draw: "holding the draw", win: "winning the position" }[e.success] + "—not by shallow centipawns."}</p>${this.latestMoveLesson()}` : ""}`,
      "ENDGAME FUNDAMENTALS",
    );
    return this.layout(
      "Essential Endgames",
      "04 / ENDGAMES",
      "Practice conversions and defensive technique against a local opponent.",
      board,
      side,
      "These are working sparring drills, not Syzygy-verified theoretical win/draw graders.",
    );
  }
  private wireEndgames() {
    const e = endgames.find((p) => p.id === this.endgameId)!;
    const game = this.playMode === "endgame" ? this.game : new Chess(e.fen);
    this.player = e.side;
    this.lastArrow = null;
    this.expose(game.fen(), `endgame:${e.id}`, this.playMode === "endgame" ? "game" : "lesson");
    this.boardRender(
      game,
      this.playMode === "endgame" &&
        !this.thinking &&
        !this.gameResult &&
        game.turn === this.player,
      { blind: "standard", onMove: (uci: string) => this.makePlayMove(uci) },
    );
    this.onChange("endgame-select", (v) => {
      this.revision++;
      this.engine.cancel();
      this.thinking = false;
      this.endgameId = v;
      this.playMode = "play";
      this.render();
    });
    this.bind("start-endgame", () => {
      this.revision++;
      this.engine.cancel();
      this.thinking = false;
      this.game = new Chess(e.fen);
      this.playMode = "endgame";
      this.gameResult = null;
      this.gameSaved = false;
      this.currentGameId = null;
      this.rememberedReview = false;
      this.reviews = [];
      this.decisionReview = null;
      this.decisionView = false;
      this.status = "Endgame practice started";
      this.selectedTime = "zen";
      this.coach = false;
      this.render();
    });
    this.bind("reset-endgame", () => {
      this.revision++;
      this.game = new Chess(e.fen);
      this.gameResult = null;
      this.gameSaved = false;
      this.currentGameId = null;
      this.rememberedReview = false;
      this.reviews = [];
      this.decisionReview = null;
      this.decisionView = false;
      this.engine.cancel();
      this.thinking = false;
      this.render();
    });
    $("endgame-move-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const s = ($("endgame-move") as HTMLInputElement).value;
      this.makePlayMove(s);
    });
  }
  /**
   * Shared honesty for tactical answers: accept the stored continuation, any
   * rule-verified checkmate, or an engine-verified equivalent under identical
   * search limits. Without the engine, say so instead of guessing.
   */
  private async verifyTacticalAnswer(
    fen: string,
    best: string,
    attempt: string,
  ): Promise<{ mode: "exact" | "mate" | "equivalent" | "wrong" | "unverified" | "illegal"; san?: string; demonstratedPattern?: NonNullable<ReturnType<typeof classifyPattern>>; verification?: "rules" | "stockfish" }> {
    const test = new Chess(fen);
    let got;
    try {
      got = test.move(attempt);
    } catch {
      return { mode: "illegal" };
    }
    const demonstratedPattern = classifyPattern(fen, got.uci) || undefined;
    if (got.san.replace(/[+#]$/, "") === best.replace(/[+#]$/, "")) return { mode: "exact", san: got.san, demonstratedPattern };
    const outcome = test.result();
    if (outcome && outcome !== "1/2-1/2") return { mode: "mate", san: got.san, demonstratedPattern };
    const bestGame = new Chess(fen);
    bestGame.move(best);
    const bestOutcome = bestGame.result();
    if (bestOutcome && bestOutcome !== "1/2-1/2") return { mode: "wrong", san: got.san, verification: "rules" };
    try {
      const mover = fen.split(" ")[1] as Color;
      const rev = this.revision;
      const afterBest = await this.engine.evaluatePosition(bestGame.fen(), 4);
      if (rev !== this.revision) return { mode: "unverified" };
      const afterGot = await this.engine.evaluatePosition(test.fen(), 4);
      if (rev !== this.revision || !comparableAnalysisSet([afterBest, afterGot])) return { mode: "unverified", san: got.san };
      const winBest = cpToWinProbability(scoreForSide(afterBest.score, mover));
      const winGot = cpToWinProbability(scoreForSide(afterGot.score, mover));
      return { mode: winGot >= winBest - 3 ? "equivalent" : "wrong", san: got.san, demonstratedPattern, verification: "stockfish" };
    } catch {
      return { mode: "unverified" };
    }
  }
  private scheduleBlunder(blunder: Blunder, outcome: "independent" | "corrected" | "assisted" | "unsuccessful", startedAt: number) {
    const previous: SRS = {
      ...freshSrs(),
      attempts: blunder.solved + (blunder.lastReviewedAt === undefined ? 0 : 1),
      correctCount: blunder.solved,
      intervalDays: blunder.intervalDays || 0,
      nextDueTimestamp: blunder.nextDueTimestamp ?? 0,
      lastReviewedAt: blunder.lastReviewedAt,
      relearning: blunder.relearning,
    };
    const kind = memoryReviewKind(previous, startedAt);
    const next = scheduleReview(previous, outcome, startedAt);
    blunder.intervalDays = next.intervalDays;
    blunder.nextDueTimestamp = next.nextDueTimestamp;
    blunder.lastReviewedAt = next.lastReviewedAt;
    blunder.relearning = next.relearning;
    this.blunderFilter = "all";
    if (outcome === "independent") blunder.solved++;
    return kind;
  }
  private visibleBlunders() {
    const now = Date.now();
    const available = (item: Blunder) => item.deferredUntil === undefined || item.deferredUntil <= now;
    return this.state.blunders.filter((item) => {
      if (this.blunderFilter === "archived") return item.archived === true;
      if (item.archived) return false;
      if (this.blunderFilter === "all") return true;
      if (this.blunderFilter === "due") return available(item) && (item.nextDueTimestamp === undefined || item.nextDueTimestamp <= now);
      if (this.blunderFilter === "new") return item.solved === 0 && !item.relearning;
      if (this.blunderFilter === "relearning") return item.relearning === true;
      if (this.blunderFilter === "transfer") return item.needsTransfer === true;
      return (item.intervalDays || 0) >= 7 && !item.relearning;
    });
  }
  private blunderHintText(blunder: Blunder, level: number) {
    const move = new Chess(blunder.fen).move(blunder.best);
    return [
      "Think before moving. The board also accepts a tap or drag.",
      "Observe first: what is threatened, what is loose, and which forcing candidates deserve attention?",
      `Ask a concrete question: can you verify a ${blunder.pattern ? patternLabels[blunder.pattern] : "check, capture, or immediate threat"} here?`,
      `A relevant destination is highlighted: ${move.uci.slice(2, 4)}. Which piece could use it?`,
      `The relevant piece begins on ${move.uci.slice(0, 2)}. Choose its destination.`,
      `The move is ${blunder.best}. Read the concrete lesson, then repair the position.`,
    ][Math.max(0, Math.min(5, level))];
  }
  private blundersHtml() {
    if (this.transfer) {
      const t = this.transfer;
      const noveltyText = t.novelty === "new"
        ? "No exposure to this position exists in your observed local history. An independent solve can count as transfer."
        : t.novelty === "unestablished"
          ? "Novelty is unestablished because earlier exposure history is incomplete. This attempt will not be presented as proven transfer."
          : "No observed-new position is available. This is familiar practice, not a new-position transfer measurement.";
      const side = this.panel(
        t.novelty === "new" ? "Transfer test" : "Pattern practice",
        `<p>${esc(noveltyText)}</p><form id="transfer-move-form" class="inline-form"><input id="transfer-move" aria-label="Answer the transfer puzzle" placeholder="Best move, SAN or UCI" autocomplete="off" autocapitalize="off" spellcheck="false" ${t.completed ? "disabled" : ""}><button class="btn primary" type="submit" ${t.completed ? "disabled" : ""}>Check</button></form><p class="helper">${esc(t.feedback || "The board also accepts a tap or drag.")}</p>${t.showLesson ? this.moveLesson(t.puzzle.fen, t.puzzle.best, t.puzzle.lesson) : ""}<div class="button-row">${t.completed ? btn("transfer-retry", "Try again", "primary") : btn("transfer-hint", "Reveal & explain")}${btn("transfer-exit", "Back to Blunder Bank")}</div>`,
        t.novelty === "new" ? "SAME IDEA · OBSERVED-NEW POSITION" : "SAME IDEA · FAMILIAR PRACTICE",
      );
      return this.layout(
        t.novelty === "new" ? "Transfer Test" : "Pattern Practice",
        "05 / BLUNDERS",
        "Recognition, retention, and transfer are different kinds of evidence.",
        this.boardShell(`<span>${esc(patternLabels[t.puzzle.pattern]).toUpperCase()}</span><span>${esc(t.puzzle.title)}</span>`),
        side,
        "Position identity retains side to move, castling, and en passant. A different exercise ID never proves novelty.",
      );
    }
    const visible = this.visibleBlunders();
    const b = visible.find((item) => item.id === this.blunderId) || visible[0];
    const filters = (["due", "new", "relearning", "transfer", "retained", "all", "archived"] as const)
      .map((id) => `<button type="button" id="bank-filter-${id}" data-bank-filter="${id}" aria-pressed="${id === this.blunderFilter}" class="subtab ${id === this.blunderFilter ? "active" : ""}">${{ due: "Due now", new: "New", relearning: "Relearning", transfer: "Needs transfer", retained: "Retained", all: "All", archived: "Archived" }[id]}</button>`).join("");
    if (!b) return this.layout("Blunder Bank", "05 / BLUNDERS", "A learning laboratory, not a mistake scoreboard.", "", this.panel("No positions in this view", `<div class="subtabs bank-filters">${filters}</div><p>Choose another view, or analyze a practice game to collect a teachable decision.</p>`));
    const active = this.state.activeAttempts[`blunder:${b.id}`];
    const hintLevel = active?.hintLevel || 0;
    const completed = this.blunderCompletion !== null;
    const showLesson = this.blunderShowLesson || hintLevel >= 5 || (completed && successfulOutcome(this.blunderCompletion!.outcome));
    const hintLabel = hintLevel >= 4 ? "Reveal & explain" : `Hint ${hintLevel + 1} of 5`;
    const list = visible.map((item) => `<button class="bank-item ${item.id === b.id ? "chosen" : ""}" id="bank-record-${esc(item.id)}" data-blunder="${esc(item.id)}" aria-pressed="${item.id === b.id}"><span>${esc(item.title)}${item.starter ? " · starter" : ""}${item.nextDueTimestamp !== undefined && item.nextDueTimestamp <= Date.now() ? '<span class="due-badge">Due</span>' : ""}</span><small>${item.relearning ? "Relearning" : item.solved ? `${item.solved} independent` : "New"}${item.occurrences?.length ? ` · ${item.occurrences.length} occurrence${item.occurrences.length === 1 ? "" : "s"}` : ""}</small></button>`).join("");
    const offer = this.transferOffer;
    const offerText = offer?.novelty === "new" ? "An observed-new position is ready." : offer?.novelty === "unestablished" ? "A candidate is ready, but its novelty is unestablished." : "Only familiar practice is available; it will not count as new-position transfer.";
    const side = this.panel(
      "Observe → repair → understand",
      `<div class="repair-steps" aria-label="Repair progress"><span class="current">Observe</span><span>Attempt</span><span>Understand</span><span>Transfer</span></div><p>${b.starter ? "This is a practice pattern, not one of your mistakes. Find checkmate in one move." : "This position came from your game. Look for a stronger continuation, without rushing."}</p><p class="coach-box">${b.starter ? "In the played example" : "In your game"}, the move was <b>${esc(b.bad)}</b>. Your first response is evidence; later comparison and retries do not rewrite it.</p><form id="blunder-move-form" class="inline-form"><input id="blunder-move" aria-label="Answer the blunder puzzle" placeholder="Best move, SAN or UCI" ${completed ? "disabled" : ""}><button class="btn primary" type="submit" ${completed ? "disabled" : ""}>Check</button></form><p class="helper">${esc(this.blunderFeedback || this.blunderHintText(b, hintLevel))}</p>${showLesson ? this.moveLesson(b.fen, b.best, this.blunderLesson(b)) : ""}${personalLessonRef(b) ? `<div class="related-lesson">${btn("blunder-related", esc(practiceExtraCopy[this.state.settings.language].relatedLesson))}<p>${esc(practiceExtraCopy[this.state.settings.language].relatedLessonDetail)}</p></div>` : ""}<div class="button-row">${completed ? btn("blunder-retry", "Retry from the original position", "primary") : btn("blunder-hint", hintLabel)}${b.archived ? btn("blunder-restore", "Restore") : btn("blunder-archive", "Archive")}${btn("blunder-defer", "Defer 3 days")}${btn("blunder-delete", "Delete record", "danger")}</div>${offer ? `<div class="section-rule"></div><p class="decision-note">${esc(offerText)}</p><div class="button-row">${btn("transfer-start", offer.novelty === "new" ? "Start transfer test" : "Practice the pattern", "primary")}</div>` : ""}<div class="section-rule"></div><div class="subtabs bank-filters">${filters}</div><div class="button-row">${btn("blunder-recommended", "Recommended review", "primary")}</div><h3>Positions · ${visible.length}</h3><div class="bank-list">${list}</div>`,
      "PATTERNS, NOT PUNISHMENT",
    );
    return this.layout("Blunder Bank", "05 / BLUNDERS", "Turn a verified decision into durable understanding.", this.boardShell(`<span>${b.starter ? "STARTER EXAMPLE" : "FROM YOUR GAMES"}</span><span>${esc(b.title)}</span>`), side, "Hints and answer exposure remain attached to the attempt, including after navigation or reload.");
  }
  private wireBlunders() {
    if (this.transfer) {
      const t = this.transfer;
      const game = new Chess(t.puzzle.fen);
      this.player = game.turn;
      this.lastArrow = null;
      const active = this.activeAttempt(`transfer:${t.puzzle.id}`, game.fen());
      t.hinted = t.hinted || active.answerRevealed;
      t.showLesson = t.showLesson || active.answerRevealed;
      const solveTransfer = async (answer: string) => {
        if (this.blunderBusy || t.completed) return;
        this.blunderBusy = true;
        try {
          const verdict = await this.verifyTacticalAnswer(t.puzzle.fen, t.puzzle.best, answer);
          if (this.transfer !== t || this.view !== "blunders") return;
          if (verdict.mode === "illegal") {
            active.invalidAttempts++;
            this.recordLearning("tactics", "invalid", `transfer:${t.puzzle.id}`, { id: `attempt:${active.id}:invalid:${active.invalidAttempts}`, sessionId: active.id, exerciseId: active.exerciseId, positionId: active.positionId, engineVerification: "rules" });
            t.feedback = "That move is illegal here. This input error is not counted as a chess misunderstanding.";
          } else {
            const success = verdict.mode === "exact" || verdict.mode === "mate" || verdict.mode === "equivalent";
            const motifDemonstrated = success && verdict.demonstratedPattern === t.puzzle.pattern;
            const outcome: AttemptOutcome = verdict.mode === "unverified" ? "unverified" : verdict.mode === "wrong" ? "unsuccessful" : active.answerRevealed || active.priorOutcome === "assisted" || active.priorOutcome === "revealed" ? "assisted" : active.incorrectAttempts || active.priorOutcome === "unsuccessful" ? "corrected" : "independent";
            t.completed = true;
            const verification: VerificationStatus = verdict.mode === "mate" ? "rules" : verdict.mode === "equivalent" ? "stockfish" : verdict.mode === "wrong" ? verdict.verification || "stockfish" : verdict.mode === "unverified" ? "unverified" : "stored";
            this.completeAttempt(active, "tactics", outcome, `transfer:${t.puzzle.id}`, {
              reviewKind: "transfer",
              novelty: t.novelty,
              transferType: t.novelty === "new" ? "cued-transfer" : t.novelty === "unestablished" ? "cued-transfer" : "familiar-practice",
              sourceExerciseId: t.originId,
              engineVerification: verification, demonstratedPattern: verdict.demonstratedPattern,
            });
            if (motifDemonstrated && outcome === "independent" && t.novelty === "new") {
              const origin = this.state.blunders.find((item) => item.id === t.originId);
              if (origin) origin.needsTransfer = false;
            }
            t.showLesson = success || t.showLesson;
            t.feedback = outcome === "unverified"
              ? `${verdict.san} is legal, but comparable engine evidence is unavailable. It has not been marked wrong.`
              : success && !motifDemonstrated
                ? `${verdict.san} is a successful engine-equivalent decision, but it does not demonstrate the target ${patternLabels[t.puzzle.pattern]}. No motif-specific transfer credit is claimed.`
                : success
                  ? `${verdict.mode === "mate" ? `Verified by the rules: ${verdict.san} also delivers checkmate.` : verdict.mode === "equivalent" ? `Verified equivalent: ${verdict.san} holds under comparable search limits.` : `Correct: ${t.puzzle.best}.`} ${outcome === "independent" && t.novelty === "new" ? "Independent transfer is confirmed in this observed-new position." : outcome === "independent" && t.novelty === "unestablished" ? "Solved independently; novelty remains unestablished, so this is not claimed as proven transfer." : outcome === "independent" ? "Independent familiar-position practice recorded; this is not a new-position transfer measurement." : `${outcomeLabel(outcome)} practice is recorded separately from independent transfer.`}`
                  : `${verdict.san} is legal, but the verified idea is still available. Your first response is recorded; retry without erasing it.`;
            this.saveSoon();
          }
          this.announce(t.feedback);
          this.render();
        } finally {
          this.blunderBusy = false;
        }
      };
      this.boardRender(game, !t.completed, { blind: "standard", onMove: (uci: string) => void solveTransfer(uci) });
      $("transfer-move-form")?.addEventListener("submit", (event) => {
        event.preventDefault();
        void solveTransfer(($("transfer-move") as HTMLInputElement).value);
      });
      this.bind("transfer-hint", () => {
        active.hintLevel = 5;
        active.answerRevealed = true;
        t.hinted = true;
        t.showLesson = true;
        t.feedback = `The move is ${t.puzzle.best}. This answer exposure remains attached to the attempt.`;
        this.expose(t.puzzle.fen, `transfer:${t.puzzle.id}`, "reveal");
        this.saveSoon();
        this.render();
      });
      this.bind("transfer-retry", () => {
        this.activeAttempt(`transfer:${t.puzzle.id}`, game.fen(), true, "unsuccessful");
        t.completed = false;
        t.novelty = "exact";
        t.feedback = "Same-position retry: useful repair, no longer a new-position transfer test.";
        t.showLesson = false;
        this.render();
      });
      this.bind("transfer-exit", () => {
        this.transfer = null;
        this.render();
      });
      return;
    }
    const visible = this.visibleBlunders();
    const b = visible.find((item) => item.id === this.blunderId) || visible[0];
    if (!b) {
      document.querySelectorAll<HTMLButtonElement>("[data-bank-filter]").forEach((button) => button.addEventListener("click", () => {
        this.blunderFilter = button.dataset.bankFilter as typeof this.blunderFilter;
        this.render();
      }));
      return;
    }
    const game = new Chess(b.fen);
    this.player = game.turn;
    this.lastArrow = null;
    const active = this.blunderCompletion ? this.state.activeAttempts[`blunder:${b.id}`] : this.activeAttempt(`blunder:${b.id}`, game.fen());
    this.expose(b.fen, `blunder:${b.id}`, "puzzle");
    const bestMove = new Chess(b.fen).move(b.best);
    const hintLevel = active?.hintLevel || 0;
    const highlights = hintLevel === 3 ? [bestMove.uci.slice(2, 4)] : hintLevel === 4 ? [bestMove.uci.slice(0, 2)] : [];
    const solve = async (answer: string) => {
      if (this.blunderBusy || this.blunderCompletion || !active) return;
      this.blunderBusy = true;
      try {
        const verdict = await this.verifyTacticalAnswer(b.fen, b.best, answer);
        if (this.view !== "blunders" || this.blunderId !== b.id && this.visibleBlunders()[0]?.id !== b.id) return;
        if (verdict.mode === "illegal") {
          active.invalidAttempts++;
          this.recordLearning("tactics", "invalid", b.id, { id: `attempt:${active.id}:invalid:${active.invalidAttempts}`, sessionId: active.id, exerciseId: active.exerciseId, positionId: active.positionId, engineVerification: "rules" });
          this.blunderFeedback = "That move is illegal here. This input error is not evidence of misunderstanding; try a legal destination.";
        } else {
          const success = verdict.mode === "exact" || verdict.mode === "mate" || verdict.mode === "equivalent";
          const motifDemonstrated = success && b.pattern !== undefined && verdict.demonstratedPattern === b.pattern;
          const outcome: AttemptOutcome = verdict.mode === "unverified" ? "unverified" : verdict.mode === "wrong" ? "unsuccessful" : active.answerRevealed || active.priorOutcome === "assisted" || active.priorOutcome === "revealed" ? "assisted" : active.incorrectAttempts || active.priorOutcome === "unsuccessful" ? "corrected" : "independent";
          if (verdict.mode === "wrong") active.incorrectAttempts++;
          let kind = memoryReviewKind(freshSrs(), active.startedAt);
          if (outcome === "independent" || outcome === "corrected" || outcome === "assisted" || outcome === "unsuccessful") kind = this.scheduleBlunder(b, outcome, active.startedAt);
          const verification: VerificationStatus = verdict.mode === "mate" ? "rules" : verdict.mode === "equivalent" ? "stockfish" : verdict.mode === "wrong" ? verdict.verification || "stockfish" : verdict.mode === "unverified" ? "unverified" : "stored";
          this.completeAttempt(active, "tactics", outcome, b.id, { reviewKind: kind, novelty: "exact", transferType: "exact-recall", engineVerification: verification, demonstratedPattern: verdict.demonstratedPattern });
          this.blunderCompletion = { attemptId: active.id, outcome };
          this.blunderShowLesson = success;
          if (motifDemonstrated && outcome === "independent" && b.pattern) {
            b.needsTransfer = true;
            this.transferOffer = this.findTransfer(b);
          }
          this.blunderFeedback = outcome === "unverified"
            ? `${verdict.san} is legal, but the search did not provide comparable evidence. No failure or mastery has been recorded.`
            : success && b.pattern && !motifDemonstrated
              ? `${verdict.san} is a successful engine-equivalent decision, but it does not demonstrate the target ${patternLabels[b.pattern]}. No motif-specific competency credit is claimed.`
              : success
                ? `${verdict.mode === "mate" ? `Verified by the rules: ${verdict.san} also delivers checkmate.` : verdict.mode === "equivalent" ? `Verified equivalent: ${verdict.san} holds under comparable search limits.` : `Correct: ${b.best}.`} ${outcome === "independent" ? kind === "reinforcement" ? "Same-session reinforcement recorded; the long-term interval is unchanged." : "Independent repair recorded. The lesson below explains the concrete resource." : `${outcomeLabel(outcome)} completion recorded; independent reassessment is still needed.`}`
                : `${verdict.san} is legal, but it misses the verified objective. Your first response is preserved. Retry from the original position when ready.`;
          this.saveSoon();
        }
        this.announce(this.blunderFeedback);
        this.render();
      } finally {
        this.blunderBusy = false;
      }
    };
    this.boardRender(game, !this.blunderCompletion, { blind: "standard", highlights, arrow: hintLevel >= 5 ? { uci: bestMove.uci, color: "green" as const } : null, onMove: (uci: string) => void solve(uci) });
    $("blunder-move-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      void solve(($("blunder-move") as HTMLInputElement).value);
    });
    this.bind("blunder-related", () => {
      const ref = personalLessonRef(b);
      if (!ref) return;
      this.switchView("course");
      void this.courseController.startActivity(ref);
    });
    this.bind("blunder-hint", () => {
      if (!active) return;
      active.hintLevel = Math.min(5, active.hintLevel + 1);
      if (active.hintLevel >= 5) {
        active.answerRevealed = true;
        this.expose(b.fen, `blunder:${b.id}`, "reveal");
        const kind = this.scheduleBlunder(b, "assisted", active.startedAt);
        this.completeAttempt(active, "tactics", "revealed", b.id, { reviewKind: kind, novelty: "exact", transferType: "exact-recall", engineVerification: "stored" });
        this.blunderCompletion = { attemptId: active.id, outcome: "revealed" };
        this.blunderShowLesson = true;
      }
      this.blunderFeedback = this.blunderHintText(b, active.hintLevel);
      this.saveSoon();
      this.announce(this.blunderFeedback);
      this.render();
    });
    this.bind("blunder-retry", () => {
      const prior = this.blunderCompletion?.outcome;
      this.activeAttempt(`blunder:${b.id}`, game.fen(), true, prior);
      this.blunderCompletion = null;
      this.blunderFeedback = "Original position restored. This retry remains connected to the earlier response.";
      this.blunderShowLesson = false;
      this.transferOffer = null;
      this.render();
    });
    this.bind("transfer-start", () => {
      if (!this.transferOffer) return;
      const offer = this.transferOffer;
      this.activeAttempt(`transfer:${offer.puzzle.id}`, offer.puzzle.fen, true);
      this.expose(offer.puzzle.fen, `transfer:${offer.puzzle.id}`, "transfer");
      this.transfer = { puzzle: offer.puzzle, novelty: offer.novelty, originId: offer.originId, hinted: false, feedback: "", showLesson: false, completed: false };
      this.transferOffer = null;
      this.announce(offer.novelty === "new" ? "Observed-new transfer position ready" : "Pattern practice ready; novelty is not claimed");
      this.render();
    });
    this.bind("blunder-archive", () => {
      b.archived = true;
      this.blunderCompletion = null;
      this.transferOffer = null;
      this.saveSoon();
      this.render();
    });
    this.bind("blunder-restore", () => {
      b.archived = false;
      this.saveSoon();
      this.render();
    });
    this.bind("blunder-defer", () => {
      b.deferredUntil = Date.now() + 3 * SRS_DAY;
      this.blunderFeedback = "Deferred for three days without changing the learning record.";
      this.saveSoon();
      this.render();
    });
    this.bind("blunder-delete", () => {
      if (!this.confirm("Delete this blunder record? Its recorded learning events will remain in history.")) return;
      this.state.blunders = this.state.blunders.filter((item) => item.id !== b.id);
      delete this.state.activeAttempts[`blunder:${b.id}`];
      this.blunderId = this.visibleBlunders()[0]?.id || "";
      this.blunderFeedback = "";
      this.blunderShowLesson = false;
      this.blunderCompletion = null;
      this.transfer = null;
      this.transferOffer = null;
      this.saveSoon();
      this.render();
    });
    this.bind("blunder-recommended", () => {
      const now = Date.now();
      const next = this.state.blunders.filter((item) => !item.archived && (item.deferredUntil === undefined || item.deferredUntil <= now)).sort((a, b) => (a.nextDueTimestamp ?? 0) - (b.nextDueTimestamp ?? 0) || a.solved - b.solved)[0];
      if (!next) return;
      this.blunderId = next.id;
      this.blunderFilter = "all";
      this.blunderCompletion = null;
      this.blunderFeedback = "";
      this.blunderShowLesson = false;
      this.transferOffer = null;
      this.render();
    });
    document.querySelectorAll<HTMLButtonElement>("[data-bank-filter]").forEach((button) => button.addEventListener("click", () => {
      this.blunderFilter = button.dataset.bankFilter as typeof this.blunderFilter;
      this.blunderCompletion = null;
      this.blunderFeedback = "";
      this.blunderShowLesson = false;
      this.transferOffer = null;
      this.render();
    }));
    document.querySelectorAll("[data-blunder]").forEach((node) => node.addEventListener("click", () => {
      this.blunderId = (node as HTMLElement).dataset.blunder!;
      this.blunderFeedback = "";
      this.blunderShowLesson = false;
      this.blunderCompletion = null;
      this.transfer = null;
      this.transferOffer = null;
      this.render();
    }));
  }
  // Historical games are sourced as scores and annotated here with freshly written lessons.
  private currentMaster() {
    return masters.find((m) => m.id === this.masterId) || masters[0];
  }
  // Parse once per game. Every display position comes from the verified score.
  private masterReplay?: { id: string; moves: Chess["history"] };
  private masterMoves() {
    const game = this.currentMaster();
    if (this.masterReplay?.id !== game.id)
      this.masterReplay = { id: game.id, moves: new Chess().loadPgn(game.score).history };
    return this.masterReplay.moves;
  }
  private mastersHtml() {
    const master = this.currentMaster();
    const moves = this.masterMoves();
    const guessing = this.masterMode === "guess";
    const index = this.masterIndex;
    const moment = master.notes.findIndex(n => n.ply === index);
    const last = moment === master.notes.length - 1;
    const turn = this.masterCompleted ? "Game move" : index % 2 === 0 ? "White to move" : "Black to move";
    const options = [...masters].sort((a, b) => a.year - b.year).map(m =>
      `<option value="${m.id}" ${m.id === master.id ? "selected" : ""}>${m.year} · ${esc(m.white)} — ${esc(m.black)}</option>`
    ).join("");
    const selector = `<div class="field-row master-choice"><label for="master-select">Master game</label>
      <select id="master-select" translate="no">${options}</select></div>
      <div class="segment">${modeButton("study-mode", "Study", !guessing)}${modeButton("guess-mode", "Guess the move", guessing)}</div>`;
    // In guess mode omit the full score, result and teaching text until revealed.
    let detail: string;
    if (guessing) {
      const pick = master.notes.map(({ply}, i) =>
        `<button type="button" id="moment-${ply}" data-moment="${ply}" class="btn ${moment === i ? "current" : ""}" aria-pressed="${moment === i}">${i+1}</button>`
      ).join("");
      const answer = this.masterCompleted
        ? `<div class="coach-box"><strong>${esc(this.masterFeedback)} <span translate="no">${esc(moves[index].san)}</span></strong>
            <p>${esc(master.notes[moment].text)}</p></div>
          ${btn("master-continue", last ? "Review the game" : "Next moment", "primary")}`
        : `<p class="helper">Play on the board or type a move.</p>
          <form id="master-guess-form" class="inline-form"><input id="master-guess" aria-label="Guess the master's move" placeholder="SAN or UCI" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="send" required><button class="btn primary" type="submit">Guess</button></form>
          ${this.masterFeedback ? `<p class="helper">${esc(this.masterFeedback)}</p>` : ""}
          ${btn("master-reveal", "Show the move")}`;
      detail = `<div class="master-moments" role="group" aria-label="Choose a moment">${pick}</div>
        <h3><span translate="no">${Math.floor(index / 2) + 1} · </span><span>${turn}</span></h3>${answer}`;
    } else {
      const chips = moves.map((m, i) =>
        `<button id="master-ply-${i + 1}" data-master-ply="${i + 1}" ${index === i + 1 ? 'aria-current="step"' : ""} class="move-chip ${index === i + 1 ? "selected-chip" : ""}">${i % 2 === 0 ? Math.floor(i / 2) + 1 + ". " : ""}${esc(m.san)}</button>`
      ).join("");
      detail = `<p class="helper" translate="no">${esc(master.white)} — ${esc(master.black)} · ${master.year} · ${master.result}</p>
        <div class="button-row">${btn("master-prev", "← Back", "", !index)}${btn("master-next", "Forward →", "primary", index === moves.length)}</div>
        <div class="coach-box">${esc(master.notes.find(n => n.ply === index - 1)?.text || "Watch the pieces coordinate; track threats before the next move.")}</div>
        <div class="section-rule"></div><h3>Move score · ${index}/${moves.length}</h3>
        <div class="move-history" translate="no">${chips}</div>
        <a class="source-link" target="_blank" rel="noopener noreferrer" href="${esc(master.source)}">Game score provenance ↗</a>`;
    }
    return this.layout(
      "Classical Masters",
      "06 / MASTERS",
      "Study what enduring games reveal about calculation, courage, and patience.",
      this.boardShell(`<span translate="no">${esc(master.white)}</span><span translate="no">${esc(master.black)}</span>`),
      this.panel(esc(master.title), selector + `<div class="master-detail">${detail}</div>`, "HONOR THOSE WHO CAME BEFORE"),
      "Original study notes. Every move is checked for legality before release.",
    );
  }
  private showMasterPosition(index: number, mode = this.masterMode) {
    this.masterMode = mode;
    this.masterIndex = index;
    this.masterFeedback = "";
    this.masterCompleted = false;
    this.render();
  }
  private wireMasters() {
    const master = this.currentMaster();
    const moves = this.masterMoves();
    const index = this.masterIndex;
    const guessing = this.masterMode === "guess";
    const exerciseId = `master:${master.id}:${index}`;
    const position = index + Number(this.masterCompleted);
    const previous = moves[position - 1];
    const displayed = previous ? new Chess(previous.after) : new Chess();
    const active = guessing && !this.masterCompleted ? this.activeAttempt(exerciseId, displayed.fen()) : null;
    this.player = "w";
    this.lastArrow = null;
    this.expose(displayed.fen(), exerciseId, active ? "puzzle" : "lesson");
    this.onChange("master-select", id => {
      this.masterId = id;
      this.showMasterPosition(guessing ? this.currentMaster().notes[0].ply : 0);
    });
    this.bind("study-mode", () => this.showMasterPosition(position, "study"));
    this.bind("guess-mode", () => {
      if (!guessing) this.showMasterPosition(master.notes[0].ply, "guess");
    });
    this.bind("master-prev", () => this.showMasterPosition(index - 1));
    this.bind("master-next", () => this.showMasterPosition(index + 1));
    this.bind("master-continue", () => {
      const next = master.notes.find(n => n.ply > index);
      if (next) {
        this.showMasterPosition(next.ply);
        $("moment-" + next.ply)?.focus({ preventScroll: true });
      } else {
        this.showMasterPosition(0, "study");
        $("study-mode")?.focus({ preventScroll: true });
      }
    });
    document.querySelectorAll<HTMLElement>("[data-master-ply], [data-moment]").forEach(el =>
      el.addEventListener("click", () => {
        const value = Number(el.dataset.masterPly ?? el.dataset.moment);
        if (index !== value) this.showMasterPosition(value);
      }),
    );
    const answer = (typed?: string) => {
      if (!active || this.masterCompleted) return;
      const expected = moves[index];
      let outcome: AttemptOutcome;
      if (typed === undefined) {
        active.answerRevealed = true;
        outcome = "revealed";
        this.masterFeedback = "";
      } else {
        let san: string;
        try {
          san = new Chess(expected.before).move(typed).san;
        } catch {
          active.invalidAttempts++;
          this.recordLearning("study", "invalid", `${master.id}:${index}`, {
            id: `attempt:${active.id}:invalid:${active.invalidAttempts}`, sessionId: active.id,
            exerciseId, positionId: active.positionId, startedAt: active.startedAt, engineVerification: "rules",
          });
          this.masterFeedback = "Try a legal move from this position.";
          this.announce(this.masterFeedback);
          this.render();
          return;
        }
        if (san === expected.san) {
          this.masterFeedback = "You found it.";
          this.state.stats.masterSolved++;
          outcome = "independent";
        } else {
          active.incorrectAttempts++;
          this.masterFeedback = "A different legal move.";
          outcome = "unsuccessful";
        }
      }
      this.masterCompleted = true;
      this.completeAttempt(active, "study", outcome, `${master.id}:${index}`, {
        reviewKind: "acquisition", novelty: "exact", transferType: "none", engineVerification: "stored",
      });
      const note = master.notes.find(n => n.ply === index)!;
      this.announce(`${this.masterFeedback || "Game move"} ${expected.san}. ${note.text}`);
      this.render();
      $("master-continue")?.focus({ preventScroll: true });
    };
    this.boardRender(displayed, !!active, {
      blind: "standard", lastMove: previous?.uci, onMove: answer, tempo: "master",
    });
    this.bind("master-reveal", () => answer());
    $("master-guess-form")?.addEventListener("submit", event => {
      event.preventDefault();
      answer(($("master-guess") as HTMLInputElement).value.trim());
    });
  }
  private installHtml() {
    const installed = this.installed || window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const android = /Android/i.test(navigator.userAgent);
    const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent);
    const offlineText = this.offlineReady ? "Ready" : this.offlineFailed ? "Unavailable" : "serviceWorker" in navigator ? "Preparing" : "Not supported";
    const instructions = installed
      ? "Installed app display is active. Your records still belong to this browser profile on this device."
      : android
        ? "On Android Chrome, use a normal browser tab and open ⋮ → Install app when offered. If you see Add to Home screen, continue once: compatible versions may still show an app-install dialog. If only a shortcut is created, this browser or device has not offered an installed-app session; the shortcut still opens the same practice."
        : ios
          ? "On iPhone or iPad, use Safari’s Share → Add to Home Screen. Installation and offline behavior vary by browser and operating system."
          : "In Chrome or Chromium, use the browser menu → Install app when offered. If no installation choice appears, this browser has not offered one; the app remains usable as a web page.";
    return `<section class="install-panel" aria-labelledby="install-title"><div class="install-heading"><h3 id="install-title">Install & offline</h3><span class="install-state">${installed ? "Installed app" : "Browser tab"}</span></div><p class="status-message"><span class="status-dot"></span> ${this.online ? "Online" : "Offline"} · ${this.offlineReady ? "Offline assets ready" : offlineText === "Unavailable" ? "Offline assets unavailable" : offlineText === "Not supported" ? "Offline worker not supported" : "Preparing offline assets"}</p>${this.installPrompt && !installed ? btn("install-app", "Install Stillpoint", "primary") : ""}${this.installStatus ? `<p class="install-result">${esc(this.installStatus)}</p>` : ""}<div class="install-checks" aria-label="Installation diagnostics"><div class="install-check"><span>Secure context</span><b>${window.isSecureContext ? "Ready" : "Required"}</b></div><div class="install-check"><span>Manifest link</span><b>${document.querySelector('link[rel="manifest"]') ? "Found" : "Missing"}</b></div><div class="install-check"><span>Offline assets</span><b>${offlineText}</b></div><div class="install-check"><span>Browser install prompt</span><b>${installed ? "Not needed" : this.installPrompt ? "Available" : "Not offered"}</b></div></div><p class="helper">${instructions}</p><p class="helper">The install button appears only after the browser supplies a real installation prompt. Accepting a prompt is not called “installed” until the browser confirms it. The app shell, training content, chess.js, and Stockfish are cached locally after the first successful online load.</p></section>`;
  }
  private settingsHtml() {
    const s = this.state;
    const summary = `<div class="metrics wide"><div><b>${s.games.length}</b><small>Saved games</small></div><div><b>${s.blunders.length}</b><small>Blunders</small></div><div><b>${openingSrsEntries(s.srs).length}</b><small>Trained lines</small></div></div>`;
    const themeOptions = themeIds.map(id =>
      `<option value="${id}" ${s.settings.theme === id ? "selected" : ""}>${worldNames[id]}</option>`
    ).join("");
    const appearance = `<section class="panel appearance-panel" aria-labelledby="appearance-title"><span class="overline">APPEARANCE</span><h2 id="appearance-title">Make room for focus</h2>${artSwitch(s.settings.language, this.quietArtwork)}<div class="world-preview" aria-hidden="true"></div><div class="palette-preview" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span></div><div class="field-row"><label for="theme-select">Colour theme</label><select id="theme-select" translate="no">${themeOptions}</select></div><div class="field-row"><label for="typography-select">Reading type</label><select id="typography-select"><option value="fraunces" ${s.settings.typography === "fraunces" ? "selected" : ""}>Fraunces · Gentle</option><option value="mono" ${s.settings.typography === "mono" ? "selected" : ""}>Space Mono · Precise</option></select></div><p class="type-preview">Attention, one move at a time.</p><p class="helper">Headings and lesson text follow your reading type. Chess notation stays monospace. Both fonts work offline.</p></section>`;
    const panel = this.panel(
      "Your data stays here",
      `${summary}<p>No game, position, or learning signal is sent to an analysis service. Current results are stored in this browser’s IndexedDB; a temporary practice snapshot is kept in local storage for 10 minutes. Clearing browser storage or uninstalling may remove them; export a backup first.</p>
   <div class="button-row">${btn("export-backup", "Export JSON backup", "primary")}<label for="import-backup" class="btn">${emblem("upload")}Import backup</label><input id="import-backup" class="sr-only" type="file" accept="application/json,.json"></div><p class="helper">Imports are validated before they replace or merge with current data.</p><div class="section-rule"></div>${this.languageControl("language-select")}${this.languagePreviewHtml()}<p class="helper" lang="${esc(languageTags[this.state.settings.language])}">${esc(scopeNotes[this.state.settings.language])}</p><label class="check-line"><input id="setting-coords" type="checkbox" ${s.settings.coords ? "checked" : ""}> Show board coordinates</label><label class="check-line"><input id="setting-guidance" type="checkbox" ${s.settings.guidance ? "checked" : ""}> Beginner guidance and plain-language move lessons</label><p class="helper">Turn guidance off to hide onboarding and extended explanations. Core controls, answers, engine reviews, and progress remain available.</p><label class="check-line"><input id="setting-large-text" type="checkbox" ${s.settings.largeText ? "checked" : ""}> Larger interface text</label><label class="check-line"><input id="setting-reduce-motion" type="checkbox" ${s.settings.reduceMotion ? "checked" : ""}> Reduce animations and smooth scrolling</label><div class="section-rule"></div>${btn("clear-data", "Clear all local progress", "danger")}<div class="section-rule"></div>${this.installHtml()}`,
      "PRIVACY BY DESIGN",
    );
    return `<div class="workspace-heading"><div><span class="overline">08 / DATA & PRIVACY</span><h1>Your Space</h1><p>Ownership includes the ability to leave with your records.</p></div></div><div class="settings-layout">${appearance}<div class="settings-data">${panel}</div><div class="panel settings-status"><span class="overline">IMPLEMENTATION STATUS</span><h2>Built to tell the truth</h2><p>This release uses mature chess rules and real local Stockfish analysis. Its learning path is explainable and evidence-bounded, not a claim of calibrated chess measurement.</p><div class="feature-status"><b>Included</b><p>Adaptive practice recommendations, timestamped learning history, six Stockfish tiers, live coaching, review turning points, opening SRS, four visual exercises, classical games, endgames, Blunder Bank, backup/restore, six colour themes, and a complete offline asset cache.</p><b>Still bounded</b><p>Opening coverage is a starter repertoire; calculation sequences train opening recall rather than certified tactics; endgames use objective-based practice without tablebase claims; reviews analyze your moves rather than every engine reply.</p></div></div></div>`;
  }
  // Worker readiness and connectivity can change during a click. Leave the
  // navigation, settings inputs and any open theme dialog attached.
  private refreshInstallPanel() {
    if (this.view !== "settings") return;
    const panel = this.root.querySelector(".install-panel");
    if (!panel) return;
    const template = document.createElement("template");
    template.innerHTML = this.installHtml();
    const next = template.content.firstElementChild!;
    if (panel.querySelector("#install-app") && next.querySelector("#install-app")) {
      // A network change need not replace a focused install button either.
      for (const selector of [".status-message", ".install-checks"]) {
        const update = next.querySelector(selector)!;
        panel.querySelector(selector)!.replaceWith(update);
        this.localizer.apply(update);
      }
      return;
    }
    panel.replaceWith(next);
    this.wireInstallButton();
    this.localizer.apply(next);
  }
  private wireInstallButton() {
    this.bind("install-app", async () => {
      const prompt = this.installPrompt;
      if (!prompt) return;
      try {
        await prompt.prompt();
        const choice = await prompt.userChoice;
        this.installPrompt = null;
        this.installStatus = choice.outcome === "accepted"
          ? "Installation accepted. Waiting for the browser to confirm installation."
          : "Installation dismissed. Nothing has changed.";
        this.announce(this.installStatus);
        this.refreshInstallPanel();
      } catch (error) {
        this.installPrompt = null;
        this.installStatus = "The browser could not open installation. Use the menu instructions below instead.";
        this.announce(this.installStatus);
        console.warn("Installation prompt failed", error);
        this.refreshInstallPanel();
      }
    });
  }
  private wireSettings() {
    this.wireInstallButton();
    this.bind("export-backup", () =>
      download(
        "stillpoint-backup-v1.json",
        JSON.stringify(this.state, null, 2),
        "application/json",
      ),
    );
    const picker = $("import-backup") as HTMLInputElement | null;
    if (picker)
      picker.onchange = async () => {
        const file = picker.files?.[0];
        if (!file) return;
        try {
          if (file.size > 5_000_000) throw Error("Backup exceeds 5 MB");
          const imported = validateSave(JSON.parse(await file.text()));
          const method = this.confirm(
            "Import as MERGE? Select Cancel to choose overwrite or abort.",
          );
          let next: SaveState;
          if (method) {
            next = mergeSaveStates(this.state, imported);
          } else {
            if (
              !this.confirm(
                "Overwrite all current progress with this backup? Cancel to abort.",
              )
            )
              return;
            next = imported;
          }
          this.state = validateSave(next);
          await this.save();
          this.announce("Backup imported successfully");
          this.render();
        } catch (e) {
          this.announce("Import rejected: " + (e as Error).message);
        }
      };
    this.onChange("theme-select", (v) => {
      if (!(themeIds as readonly string[]).includes(v)) return;
      this.state.settings.theme = v as Theme;
      this.saveSoon();
      this.applyTheme();
    });
    this.onChange("typography-select", (value) => {
      if (value !== "fraunces" && value !== "mono") return;
      this.state.settings.typography = value;
      this.saveSoon();
      this.applyTheme();
    });
    this.onChange("language-select", (value) => this.setLessonLanguage(value));
    for (const [id, key] of [["setting-large-text", "largeText"], ["setting-reduce-motion", "reduceMotion"]] as const) {
      const control = $(id) as HTMLInputElement | null;
      if (control) control.onchange = () => {
        this.state.settings[key] = control.checked;
        this.saveSoon();
        this.applyTheme();
      };
    }
    const cb = $("setting-coords") as HTMLInputElement | null;
    if (cb)
      cb.onchange = () => {
        this.state.settings.coords = cb.checked;
        this.saveSoon();
        this.render();
      };
    const guidance = $("setting-guidance") as HTMLInputElement | null;
    if (guidance)
      guidance.onchange = () => {
        this.state.settings.guidance = guidance.checked;
        this.saveSoon();
        this.announce(guidance.checked ? "Beginner guidance enabled" : "Beginner guidance hidden");
        this.render();
      };
    this.bind("clear-data", async () => {
      if (!this.confirm("First confirmation: clear ALL local chess progress?"))
        return;
      if (
        !this.confirm(
          "Final confirmation: this action cannot be undone without a backup. Continue?",
        )
      )
        return;
      this.state = freshState();
      this.state.seededStarter = true;
      this.blunderId = "";
      let recoveryCleared = true;
      try {
        localStorage.removeItem(PRACTICE_RECOVERY_KEY);
        localStorage.removeItem(LIVE_COACH_KEY);
        this.coach = liveCoachPreference();
      } catch {
        recoveryCleared = false;
      }
      await this.save();
      this.announce(recoveryCleared
        ? "Local progress cleared"
        : "Local progress cleared; browser blocked temporary snapshot cleanup");
      this.render();
    });
  }
}
