import { Chess } from "../core/chess/Chess.js";
import { curriculumPositions, type CueType, type CurriculumPosition } from "../data/curriculum.js";
import { presentLesson, resumeLesson, transitionLesson, type LessonEvent, type LessonTransition, type PresentationSelection } from "../core/learning/lessons.js";
import { legalRecaptures } from "../core/learning/content-validation.js";
import type { ActiveAttempt } from "../core/learning/attempts.js";
import type { SaveState } from "../core/storage/db.js";
import { buildActivityCandidates, candidateByRef, guidedCourseUnits, rankActivityCandidates } from "../core/learning/policy.js";
import { activatePracticeActivity, completePracticeActivity, currentPracticeActivity, skipPracticeActivity } from "../core/learning/session.js";
import { emblem } from "./redlight.js";
import { BoardView } from "./board.js";
import { courseCopy, courseText, type CourseUnitId } from "./course-copy.js";

const esc = (value: unknown) => String(value).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
const activeKey = (exerciseId: string) => `lesson:${exerciseId}`;
const units: Record<CourseUnitId, readonly string[]> = { ...guidedCourseUnits, mixed: [] };

type CourseHost = {
  getState: () => SaveState;
  run: (operation: (state: SaveState) => LessonTransition) => Promise<LessonTransition>;
  render: () => void;
  announce: (message: string) => void;
  exit: () => void;
  completed: () => void;
  skipped: () => void;
};

function contentFor(exerciseId: string) {
  const content = curriculumPositions.find((item) => item.exerciseId === exerciseId);
  if (!content) throw Error("Unknown course exercise");
  return content;
}

function unitForContent(content: CurriculumPosition): Exclude<CourseUnitId, "mixed"> {
  if (content.competencies.includes("tactics.fork")) return "fork";
  if (content.competencies.includes("tactics.pin")) return "pin";
  return "safety";
}

function exerciseForRef(ref: string) {
  if (ref.startsWith("repair-lesson:")) return ref.slice(ref.lastIndexOf(":") + 1);
  const separator = ref.indexOf(":");
  return separator > 0 ? ref.slice(separator + 1) : "";
}

export class CourseController {
  private unit: CourseUnitId = "safety";
  private currentExerciseId: string | null = null;
  private requestedRef: string | null = null;
  private experimentGame: Chess | null = null;
  private experimentNote = "";
  private busy = false;
  private saveError = "";
  private ended = false;

  constructor(private host: CourseHost) {}

  async startActivity(ref: string) {
    const content = contentFor(exerciseForRef(ref));
    this.requestedRef = ref;
    this.unit = ref.startsWith("mixed:") || ref.startsWith("familiar:") ? "mixed" : unitForContent(content);
    this.currentExerciseId = null;
    this.experimentGame = null;
    this.experimentNote = "";
    this.ended = false;
    this.saveError = "";
    await this.start();
  }

  private sequence() {
    const requested = this.requestedRef ? exerciseForRef(this.requestedRef) : null;
    if (requested) return [requested];
    if (this.unit === "mixed") return this.currentExerciseId ? [this.currentExerciseId] : [];
    return units[this.unit];
  }

  private copy() { return courseCopy[this.host.getState().settings.language]; }
  private content() { return this.currentExerciseId ? contentFor(this.currentExerciseId) : null; }
  private attempt() {
    if (!this.currentExerciseId) return null;
    return this.host.getState().activeAttempts[activeKey(this.currentExerciseId)] || null;
  }
  private restoreAttempt() {
    if (this.ended) return;
    const current = this.attempt();
    if (current && !(current.status === "completed" && current.lesson?.phase === "interrupted")) return;
    const ids = !this.requestedRef && this.unit === "mixed"
      ? curriculumPositions.filter((item) => item.pool === "held-out").map((item) => item.exerciseId)
      : this.sequence();
    const candidates = ids
      .map((exerciseId) => this.host.getState().activeAttempts[activeKey(exerciseId)])
      .filter((attempt): attempt is ActiveAttempt => !!attempt?.lesson
        && (attempt.status === "active" || attempt.lesson.phase === "reflection"))
      .sort((a, b) => b.startedAt - a.startedAt);
    this.currentExerciseId = candidates[0]?.exerciseId || null;
  }

  private phaseLabel(attempt: ActiveAttempt | null) {
    const copy = this.copy();
    if (!attempt?.lesson) return copy.observation;
    return {
      observation: copy.observation, explanation: copy.instruction, experiment: copy.experiment,
      contrast: copy.reflection, application: copy.application, assessment: copy.assessment,
      reflection: copy.reflection, completed: copy.reflection, interrupted: copy.resume,
    }[attempt.lesson.phase];
  }

  private retrievalPresentation(content: CurriculumPosition) {
    const cue = this.attempt()?.lesson?.context.cueType;
    return this.unit === "mixed" || content.pool === "held-out" || this.requestedRef?.startsWith("review:") || cue === "familiar-mixed";
  }

  private title(content: CurriculumPosition, index: number) {
    const copy = this.copy();
    if (this.retrievalPresentation(content)) return copy.phaseTitles.neutral;
    if (index === 0) return copy.units[this.unit].name;
    if (index === 1) return copy.phaseTitles.contrast;
    return copy.phaseTitles.apply;
  }

  private task(content: CurriculumPosition) {
    const copy = this.copy();
    if (content.response.kind === "capture-choice") return courseText(copy.captureTask, { move: content.response.candidateMove });
    if (this.retrievalPresentation(content)) return copy.neutralTask;
    return copy.moveTask;
  }

  private explanation(content: CurriculumPosition) {
    return this.copy().explanations[unitForContent(content)];
  }

  private captureConsequence(content: CurriculumPosition) {
    if (content.response.kind !== "capture-choice") return "";
    const copy = this.copy();
    const response = content.response;
    const delta = content.verification.expectedMaterialDelta ?? 0;
    if (response.declaredReply && delta < 0) return courseText(copy.captureLoss, { move: response.candidateMove, reply: response.declaredReply, points: Math.abs(delta) });
    if (response.declaredReply && delta === 0) return courseText(copy.captureBalanced, { move: response.candidateMove, reply: response.declaredReply });
    return courseText(copy.captureGain, { move: response.candidateMove, points: Math.abs(delta) });
  }

  private feedback(content: CurriculumPosition, attempt: ActiveAttempt) {
    const response = attempt.lesson?.latestResponse;
    if (!response) return null;
    const copy = this.copy();
    let title = response.taskSatisfied ? copy.correct : copy.incorrect;
    let detail = copy.noBestMoveClaim;
    if (response.resolution === "unverified") {
      title = copy.unverified;
      detail = copy.unverified;
    } else if (response.resolution === "alternative") {
      title = copy.alternative;
      detail = `${response.input} · ${copy.alternativeDetail}`;
    } else if (content.response.kind === "capture-choice") {
      detail = this.captureConsequence(content);
    } else if (response.taskSatisfied) {
      detail = courseText(copy.targetFeedback[unitForContent(content)], { move: response.input });
    }
    return { title, detail, response };
  }

  private responseHtml(content: CurriculumPosition, attempt: ActiveAttempt) {
    const copy = this.copy();
    const feedback = this.feedback(content, attempt);
    if (!feedback) return "";
    const finalized = attempt.lesson!.finalizedAt !== undefined;
    const key = `lesson:${content.reviewItemId}`;
    const scheduled = this.host.getState().srs[key]?.lastAttemptId === attempt.id;
    const continuation = content.response.kind === "move" ? content.response.continuation : content.response.declaredReply ? [content.response.declaredReply] : undefined;
    return `<section id="course-feedback" class="course-feedback ${feedback.response.taskSatisfied ? "success" : "needs-work"}" aria-labelledby="course-feedback-title" aria-live="polite" aria-atomic="true">
      <span class="course-feedback-symbol" aria-hidden="true">${feedback.response.taskSatisfied ? "✓" : feedback.response.resolution === "unverified" ? "?" : "↺"}</span>
      <div><h3 id="course-feedback-title" tabindex="-1">${esc(feedback.title)}</h3><p><code translate="no">${esc(feedback.response.input)}</code> · ${esc(feedback.detail)}</p></div>
      ${finalized && continuation?.length ? `<p class="course-continuation"><b>${esc(copy.continuation)}:</b> <span translate="no">${esc(continuation.join(" "))}</span></p>` : ""}
      ${finalized ? `<p class="helper">${esc(scheduled ? copy.reviewEligible : copy.noBestMoveClaim)}</p>` : ""}
    </section>`;
  }

  private answerHtml(content: CurriculumPosition, attempt: ActiveAttempt) {
    if (!attempt.answerRevealed || attempt.lesson?.latestResponse) return "";
    const copy = this.copy();
    const answer = content.response.kind === "move" ? content.response.acceptedMoves.join(" / ") : content.response.acceptedChoice === "immediate-gain" ? copy.immediateGain : copy.noImmediateGain;
    const continuation = content.response.kind === "move" ? content.response.continuation : content.response.declaredReply ? [content.response.declaredReply] : undefined;
    return `<section class="course-answer" aria-label="${esc(copy.answer)}"><b>${esc(copy.answer)}: <span translate="no">${esc(answer)}</span></b>${continuation?.length ? `<p>${esc(copy.continuation)}: <span translate="no">${esc(continuation.join(" "))}</span></p>` : ""}</section>`;
  }

  private controlsHtml(content: CurriculumPosition, attempt: ActiveAttempt) {
    const copy = this.copy();
    const lesson = attempt.lesson!;
    const disabled = this.busy ? "disabled" : "";
    const buttons: string[] = [];
    let input = "";
    const respondable = attempt.status === "active" && ["application", "assessment"].includes(lesson.phase) && !lesson.latestResponse;
    const experimenting = attempt.status === "active" && lesson.phase === "experiment";
    if (lesson.phase === "observation") {
      buttons.push(`<button id="course-experiment" class="btn" type="button" ${disabled}>${esc(copy.experiment)}</button>`);
      buttons.push(`<button id="course-explain" class="btn primary" type="button" ${disabled}>${emblem("course")}${esc(copy.readExplanation)}</button>`);
    } else if (lesson.phase === "explanation") {
      buttons.push(`<button id="course-experiment" class="btn" type="button" ${disabled}>${esc(copy.experiment)}</button>`);
      buttons.push(`<button id="course-apply" class="btn primary" type="button" ${disabled}>${esc(copy.tryYourself)}</button>`);
    } else if (experimenting) {
      buttons.push(`<button id="course-reset" class="btn" type="button" ${disabled}>${emblem("restart")}${esc(copy.reset)}</button>`);
      buttons.push(`<button id="course-contrast" class="btn primary" type="button" ${disabled}>${esc(copy.compare)}</button>`);
    } else if (lesson.phase === "contrast") {
      buttons.push(`<button id="course-apply" class="btn primary" type="button" ${disabled}>${esc(copy.tryYourself)}</button>`);
    }
    if (respondable) {
      if (content.response.kind === "capture-choice") {
        buttons.push(`<button id="course-choice-gain" class="btn course-choice" type="button" ${disabled}>${esc(copy.immediateGain)}</button>`);
        buttons.push(`<button id="course-choice-no-gain" class="btn course-choice" type="button" ${disabled}>${esc(copy.noImmediateGain)}</button>`);
      } else {
        input = this.moveForm(copy.sanLabel, copy.sanPlaceholder, copy.submitMove, disabled);
      }
    }
    if (experimenting) input = this.moveForm(copy.sanLabel, copy.sanPlaceholder, copy.submitMove, disabled);
    if (lesson.latestResponse && lesson.finalizedAt === undefined) {
      if (!lesson.latestResponse.taskSatisfied) buttons.push(`<button id="course-retry" class="btn" type="button" ${disabled}>${emblem("restart")}${esc(copy.retry)}</button>`);
      buttons.push(`<button id="course-finalize" class="btn primary" type="button" ${disabled}>${esc(copy.seeReflection)}</button>`);
    }
    if (lesson.phase === "reflection") buttons.push(`<button id="course-complete" class="btn primary" type="button" ${disabled}>${esc(copy.continue)}</button>`);
    if (attempt.status === "active" && !lesson.latestResponse && ["application", "assessment"].includes(lesson.phase)) {
      buttons.push(`<button id="course-hint" class="btn" type="button" ${disabled}>${emblem("spark")}${esc(copy.hint)}</button>`);
      buttons.push(`<button id="course-reveal" class="btn" type="button" ${disabled}>${emblem("visualize")}${esc(copy.reveal)}</button>`);
    }
    return `${input}<div class="button-row course-actions">${buttons.join("")}</div>`;
  }

  private moveForm(label: string, placeholder: string, submit: string, disabled: string) {
    return `<form id="course-move-form" class="course-move-form"><label for="course-move-input">${esc(label)}</label><div><input id="course-move-input" name="move" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${esc(placeholder)}" aria-label="${esc(label)}" ${disabled}><button class="btn primary" type="submit" ${disabled}>${esc(submit)}</button></div></form>`;
  }

  private lessonHtml(content: CurriculumPosition, attempt: ActiveAttempt, index: number) {
    const copy = this.copy();
    const lesson = attempt.lesson!;
    const phase = lesson.phase;
    const experiment = phase === "experiment";
    const neutral = this.retrievalPresentation(content);
    const explanationVisible = ["explanation", "contrast", "application"].includes(phase) && !neutral;
    const hintVisible = attempt.hintLevel > 0 && !lesson.firstResponse;
    const hint = copy.hints[unitForContent(content)];
    const scheduled = this.host.getState().srs[`lesson:${content.reviewItemId}`]?.lastAttemptId === attempt.id;
    return `<section class="course-lesson-panel" aria-labelledby="course-task-title">
      <div class="course-panel-topline"><span class="overline">${esc(this.phaseLabel(attempt))}</span><span class="course-step">${esc(copy.step)} ${index + 1} ${esc(copy.of)} ${this.sequence().length}</span></div>
      <h2 id="course-task-title" tabindex="-1">${esc(this.task(content))}</h2>
      ${experiment ? `<p class="course-mode-note">${esc(copy.experimentHelp)}</p><p id="course-experiment-note" class="course-experiment-note" aria-live="polite">${esc(this.experimentNote)}</p>` : neutral && !lesson.firstResponse ? `<p class="course-mode-note">${esc(copy.assessmentBadge)}</p>` : ""}
      ${explanationVisible ? `<p class="course-explanation">${esc(this.explanation(content))}</p>` : ""}
      ${hintVisible ? `<p class="course-hint"><b>${esc(copy.hint)}:</b> ${esc(hint)}</p>` : ""}
      ${this.answerHtml(content, attempt)}
      ${this.responseHtml(content, attempt)}
      ${phase === "completed" ? `<section class="course-complete" aria-labelledby="course-complete-title"><h3 id="course-complete-title" tabindex="-1">${esc(copy.unitComplete)}</h3><p>${esc(copy.courseComplete)}</p>${scheduled ? `<p class="helper">${esc(copy.reviewEligible)}</p>` : ""}</section>` : ""}
      ${this.controlsHtml(content, attempt)}
      ${attempt.status === "active" && phase === "interrupted" ? `<p class="course-mode-note">${esc(copy.resumeTitle)}</p><button id="course-resume" class="btn primary" type="button" ${this.busy ? "disabled" : ""}>${emblem("path")}${esc(copy.resume)}</button>` : ""}
      <div class="course-exit-row"><button id="course-exit" class="btn" type="button" ${this.busy ? "disabled" : ""}>${emblem("exit")}${esc(copy.exit)}</button><button id="course-abandon" class="btn danger" type="button" ${this.busy || phase === "completed" ? "disabled" : ""}>${esc(copy.endAttempt)}</button></div>
    </section>`;
  }

  private overviewHtml() {
    const copy = this.copy();
    const existing = this.sequence()
      .map((exerciseId) => this.host.getState().activeAttempts[activeKey(exerciseId)])
      .filter((attempt) => attempt?.lesson && (attempt.status === "active" || attempt.lesson.phase === "reflection"))
      .sort((a, b) => b!.startedAt - a!.startedAt)[0];
    return `<section class="course-overview" aria-labelledby="course-overview-title"><span class="overline">${esc(copy.choose)}</span><h2 id="course-overview-title">${esc(copy.units[this.unit].name)}</h2><p>${esc(copy.units[this.unit].description)}</p><p class="helper">${esc(copy.noIndependentCredit)}</p><button id="course-start" class="btn primary" type="button" ${this.busy ? "disabled" : ""}>${emblem("course")}${esc(existing ? copy.resume : copy.begin)}</button>${this.ended ? `<p class="course-ended">${esc(copy.ended)}</p>` : ""}</section>`;
  }

  html() {
    this.restoreAttempt();
    const copy = this.copy();
    const content = this.content();
    const attempt = this.attempt();
    const sequence = this.sequence();
    const index = content ? Math.max(0, sequence.indexOf(content.exerciseId)) : 0;
    const options = (Object.keys(units) as CourseUnitId[]).map((id) => `<option value="${id}" ${id === this.unit ? "selected" : ""}>${esc(copy.units[id].name)}</option>`).join("");
    const progress = (sequence.length ? sequence : ["pending"]).map((_, step) => `<span class="${step === index && attempt ? "current" : ""}" ${step === index && attempt ? 'aria-current="step"' : ""}>${step + 1}</span>`).join("");
    return `<div class="workspace-heading course-heading"><div><span class="overline">${esc(copy.eyebrow)}</span><h1>${esc(content ? this.title(content, index) : copy.title)}</h1><p>${esc(copy.subtitle)}</p></div><div class="field-row course-unit-field"><label for="course-unit">${esc(copy.choose)}</label><select id="course-unit" ${this.busy ? "disabled" : ""}>${options}</select></div></div>
      ${this.saveError ? `<div id="course-save-error" class="course-save-error" role="alert" tabindex="-1">${esc(this.saveError)}</div>` : ""}
      <div class="course-progress" aria-label="${esc(copy.step)}">${progress}</div>
      <div class="workspace-grid course-workspace"><section class="board-column course-board-column"><div class="board-topline"><span>${esc(content ? this.phaseLabel(attempt) : copy.units[this.unit].name)}</span><span>${this.busy ? esc(copy.saving) : "LOCAL · STILLPOINT"}</span></div><div id="board-mount" class="board-mount" aria-label="${esc(copy.observation)}"></div><div class="board-note">${esc(content && attempt?.lesson?.phase === "experiment" ? copy.experimentBadge : content && this.retrievalPresentation(content) && !attempt?.lesson?.firstResponse ? copy.assessmentBadge : copy.noBestMoveClaim)}</div></section>
      ${content && attempt ? this.lessonHtml(content, attempt, index) : this.overviewHtml()}</div>`;
  }

  mount() {
    const copy = this.copy();
    const content = this.content();
    const attempt = this.attempt();
    const fallback = this.unit === "mixed" ? curriculumPositions.find((item) => item.pool === "held-out")! : contentFor(units[this.unit][0]);
    const initial = content ? new Chess(content.fen) : new Chess(fallback.fen);
    let displayed = initial;
    let interactive = false;
    let onMove: ((uci: string) => void) | undefined;
    let arrow: { uci: string; color: "green" | "red" } | null = null;
    if (content && attempt?.lesson) {
      const lesson = attempt.lesson;
      if (lesson.phase === "experiment") {
        if (!this.experimentGame) this.experimentGame = new Chess(content.fen);
        displayed = this.experimentGame;
        interactive = !this.busy && displayed.history.length < 4;
        onMove = (move) => this.experimentMove(move);
      } else {
        const response = lesson.latestResponse;
        const mayShowAnswer = !!response || attempt.answerRevealed;
        if (mayShowAnswer) {
          displayed = new Chess(content.fen);
          try {
            const move = response?.input || (content.response.kind === "move" ? content.response.acceptedMoves[0] : content.response.candidateMove);
            const played = displayed.move(move);
            arrow = { uci: played.uci, color: "green" };
            if (content.response.kind === "capture-choice" && content.response.declaredReply) displayed.move(content.response.declaredReply);
          } catch { /* Validated authored content; retain the starting position if legacy data differs. */ }
        }
        interactive = attempt.status === "active" && ["application", "assessment"].includes(lesson.phase) && !lesson.latestResponse && content.response.kind === "move" && !this.busy;
        if (interactive) onMove = (move) => this.submitMove(move);
      }
    }
    const mount = document.getElementById("board-mount");
    if (mount) new BoardView(mount).render(displayed, { orientation: "w", interactive, coords: this.host.getState().settings.coords, onMove, arrow, lastMove: displayed.history.at(-1)?.uci });

    const unit = document.getElementById("course-unit") as HTMLSelectElement | null;
    unit?.addEventListener("change", () => {
      this.unit = unit.value as CourseUnitId;
      this.requestedRef = null;
      this.currentExerciseId = null;
      this.experimentGame = null;
      this.experimentNote = "";
      this.ended = false;
      this.saveError = "";
      this.host.render();
    });
    this.bind("course-start", () => this.start());
    this.bind("course-resume", () => this.resume());
    this.bind("course-explain", () => this.event("explain", "course-task-title"));
    this.bind("course-experiment", () => this.event("experiment", "course-task-title", () => { this.experimentGame = new Chess(content!.fen); this.experimentNote = ""; }));
    this.bind("course-contrast", () => this.event("contrast", "course-task-title"));
    this.bind("course-apply", () => this.event("apply", "course-task-title", () => { this.experimentGame = null; }));
    this.bind("course-reset", () => { if (content) this.experimentGame = new Chess(content.fen); this.experimentNote = ""; this.host.announce(copy.reset); this.host.render(); });
    this.bind("course-retry", () => this.event("retry", "course-task-title"));
    this.bind("course-finalize", () => this.event("finalize", "course-feedback-title"));
    this.bind("course-reflect", () => this.event("reflect", "course-task-title"));
    this.bind("course-complete", () => this.complete());
    this.bind("course-hint", () => this.event("hint", "course-task-title"));
    this.bind("course-reveal", () => this.event("reveal", "course-task-title"));
    this.bind("course-choice-gain", () => this.capture("immediate-gain"));
    this.bind("course-choice-no-gain", () => this.capture("no-immediate-gain"));
    this.bind("course-exit", () => this.exit());
    this.bind("course-abandon", () => this.abandon());
    const form = document.getElementById("course-move-form") as HTMLFormElement | null;
    form?.addEventListener("submit", (event) => {
      event.preventDefault();
      const input = form.elements.namedItem("move");
      if (input instanceof HTMLInputElement) this.submitMove(input.value);
    });
    const note = document.getElementById("course-experiment-note");
    if (note) note.textContent = this.experimentNote;
  }

  private bind(id: string, action: () => void) { document.getElementById(id)?.addEventListener("click", action); }

  private async dispatch(operation: (state: SaveState) => LessonTransition, focusId = "course-task-title", announcement = "") {
    if (this.busy) return;
    this.busy = true;
    this.saveError = "";
    this.host.render();
    try {
      const result = await this.host.run(operation);
      this.host.announce(announcement || this.phaseLabel(result.attempt));
    } catch {
      this.saveError = this.copy().storageError;
      this.host.announce(this.copy().storageError);
      focusId = "course-save-error";
    } finally {
      this.busy = false;
      this.host.render();
      // Rendering is synchronous. Delaying this focus until the next frame
      // can steal the first keystroke from a newly focused move field.
      document.getElementById(focusId)?.focus();
    }
  }

  private mixedSelection(state: SaveState) {
    const candidates = buildActivityCandidates(state, { goal: "tactics" }).filter((item) => item.kind === "mixed-assessment");
    const neutral = candidates.filter((item) => item.exposure.neutral);
    return rankActivityCandidates(neutral.length ? neutral : candidates)[0]
      || rankActivityCandidates(buildActivityCandidates(state, { goal: "tactics" }).filter((item) => item.kind === "familiar-practice"))[0];
  }

  private presentation(state: SaveState, content: CurriculumPosition): { cueType: CueType; selection: PresentationSelection; sourceExerciseId?: string } {
    const ref = this.requestedRef;
    if (ref?.startsWith("review:")) return { cueType: "familiar-mixed", selection: { kind: "lesson-review" } };
    if (ref?.startsWith("familiar:")) return { cueType: "familiar-mixed", selection: { kind: "mixed" } };
    if (ref?.startsWith("mixed:") || (!ref && this.unit === "mixed")) {
      const candidate = ref ? candidateByRef(state, ref, { goal: "tactics" }) : this.mixedSelection(state);
      if (!candidate) throw Error("No eligible mixed activity remains");
      const previous = [...state.learning].filter((item) => item.lesson).sort((a, b) => b.timestamp - a.timestamp)[0];
      const previousContent = previous?.exerciseId ? contentFor(previous.exerciseId) : undefined;
      return {
        cueType: candidate.exposure.neutral ? "neutral-mixed" : "contextually-cued",
        selection: { kind: "mixed", ...(previousContent ? { precedingCompetencies: [...previousContent.competencies] } : {}) },
      };
    }
    if (ref?.startsWith("repair-lesson:")) {
      const sourceExerciseId = ref.slice("repair-lesson:".length, ref.lastIndexOf(":"));
      return { cueType: content.pool === "teaching" ? "guided" : "contextually-cued", selection: { kind: "personal-repair" }, sourceExerciseId };
    }
    return { cueType: content.pool === "teaching" ? "guided" : "motif-cued", selection: { kind: content.pool === "cued" ? "motif-practice" : "guided-course" } };
  }

  private async start(advance = false) {
    const copy = this.copy();
    const existing = advance ? undefined : this.sequence()
      .map((exerciseId) => this.host.getState().activeAttempts[activeKey(exerciseId)])
      .filter((attempt): attempt is ActiveAttempt => !!attempt?.lesson
        && (attempt.status === "active" || attempt.lesson.phase === "reflection"))
      .sort((a, b) => b.startedAt - a.startedAt)[0];
    if (existing) {
      this.currentExerciseId = existing.exerciseId;
      this.host.announce(copy.resume);
      await this.resume();
      return;
    }
    const state = this.host.getState();
    const sequence = this.sequence();
    const exerciseId = this.requestedRef ? sequence[0] : this.unit === "mixed" ? this.mixedSelection(state)?.ref.split(":")[1]
      : sequence.find((id) => !Object.values(state.lessonCompletions).some((completion) => completion.exerciseId === id)) || sequence[0];
    if (!exerciseId) { this.ended = true; this.host.render(); return; }
    this.currentExerciseId = exerciseId;
    this.ended = false;
    const attemptId = `course:${this.unit}:${exerciseId}:${crypto.randomUUID()}`;
    await this.dispatch((latest) => {
      const content = contentFor(exerciseId);
      const at = Date.now();
      const presented = presentLesson(latest, { exerciseId, attemptId, at, ...this.presentation(latest, content) });
      const current = currentPracticeActivity(presented.state);
      const nextState = this.requestedRef && current?.ref === this.requestedRef
        ? activatePracticeActivity(presented.state, this.requestedRef, attemptId, at)
        : presented.state;
      return { ...presented, state: nextState };
    });
  }

  private async resume() {
    const exerciseId = this.currentExerciseId;
    if (!exerciseId) return;
    await this.dispatch((state) => {
      const at = Date.now();
      const resumed = resumeLesson(state, exerciseId, at);
      const current = currentPracticeActivity(resumed.state);
      const nextState = this.requestedRef && current?.ref === this.requestedRef
        ? activatePracticeActivity(resumed.state, this.requestedRef, resumed.attempt.id, at)
        : resumed.state;
      return { ...resumed, state: nextState };
    }, "course-task-title", this.copy().resume);
  }

  private async event(type: LessonEvent["type"], focusId: string, before?: () => void) {
    const attempt = this.attempt();
    if (!attempt) return;
    const copy = this.copy();
    const announcements: Partial<Record<LessonEvent["type"], string>> = {
      hint: copy.hint, reveal: copy.reveal, retry: copy.retry, finalize: copy.seeReflection,
      suspend: copy.exit, abandon: copy.ended,
    };
    before?.();
    await this.dispatch((state) => transitionLesson(state, attempt.id, { type, at: Date.now() } as LessonEvent), focusId, announcements[type]);
  }

  private async submitMove(move: string) {
    const content = this.content();
    const attempt = this.attempt();
    if (!content || !attempt) return;
    if (attempt.lesson?.phase === "experiment") { this.experimentMove(move); return; }
    if (!move.trim()) return;
    await this.dispatch((state) => transitionLesson(state, attempt.id, { type: "move", move: move.trim(), at: Date.now() }), "course-feedback-title", this.copy().responseRecorded);
  }

  private experimentMove(move: string) {
    if (this.busy || !this.experimentGame) return;
    const copy = this.copy();
    if (this.experimentGame.history.length >= 4) { this.experimentNote = copy.moveLimit; this.host.render(); return; }
    const before = this.experimentGame.fen();
    try {
      const played = this.experimentGame.move(move);
      const previous = this.experimentGame.history.at(-2);
      const recaptures = legalRecaptures(before, played.uci);
      this.experimentNote = previous && previous.uci.slice(2, 4) === played.uci.slice(2, 4)
        ? courseText(copy.recaptureFound, { move: played.san })
        : recaptures.length ? copy.recaptureAvailable : courseText(copy.legalExperiment, { move: played.san });
      this.host.announce(this.experimentNote);
    } catch {
      this.experimentNote = copy.invalidMove;
      this.host.announce(copy.invalidMove);
    }
    this.host.render();
  }

  private async capture(choice: "immediate-gain" | "no-immediate-gain") {
    const attempt = this.attempt();
    if (!attempt) return;
    await this.dispatch((state) => transitionLesson(state, attempt.id, { type: "capture", choice, at: Date.now() }), "course-feedback-title", this.copy().responseRecorded);
  }

  private async complete() {
    const attempt = this.attempt();
    const content = this.content();
    if (!attempt || !content) return;
    const sessionRef = currentPracticeActivity(this.host.getState())?.ref;
    const inSession = !!sessionRef && sessionRef === this.requestedRef;
    await this.dispatch((state) => {
      const at = Date.now();
      const reflected = transitionLesson(state, attempt.id, { type: "reflect", at });
      const completed = transitionLesson(reflected.state, attempt.id, { type: "complete", at });
      const nextState = inSession ? completePracticeActivity(completed.state, sessionRef, at, attempt.id) : completed.state;
      return { ...completed, state: nextState };
    }, "course-complete-title");
    if (this.saveError) return;
    if (inSession) { this.host.completed(); return; }
    const sequence = this.sequence();
    const index = sequence.indexOf(content.exerciseId);
    const next = sequence[index + 1];
    if (next) {
      this.currentExerciseId = null;
      this.experimentGame = null;
      await this.start(true);
    }
  }

  private async exit() {
    const attempt = this.attempt();
    if (attempt?.status === "active" && attempt.lesson?.phase !== "interrupted") {
      await this.dispatch((state) => transitionLesson(state, attempt.id, { type: "suspend", at: Date.now() }));
      if (this.saveError) return;
    }
    this.host.exit();
  }

  private async abandon() {
    const attempt = this.attempt();
    if (!attempt) return;
    const sessionRef = currentPracticeActivity(this.host.getState())?.ref;
    const inSession = !!sessionRef && sessionRef === this.requestedRef;
    await this.dispatch((state) => {
      const at = Date.now();
      const abandoned = transitionLesson(state, attempt.id, { type: "abandon", at });
      const nextState = inSession ? skipPracticeActivity(abandoned.state, sessionRef, at) : abandoned.state;
      return { ...abandoned, state: nextState };
    });
    if (this.saveError) return;
    this.ended = true;
    this.currentExerciseId = null;
    this.experimentGame = null;
    if (inSession) this.host.skipped();
    else this.host.render();
  }
}
