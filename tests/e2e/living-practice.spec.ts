import { test, expect, type Page, type TestInfo } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { curriculumPositions, type CurriculumPosition } from "../../src/data/curriculum";
import { openings } from "../../src/data/content";
import { guidedCourseUnits } from "../../src/core/learning/policy";
import type { Blunder, PracticeSession } from "../../src/core/storage/db";
import { practiceCopy } from "../../src/ui/practice-copy";

const runtimeProblems = new WeakMap<Page, string[]>();

test("Black opening recommendations and line changes play White's first move", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const blackLines = openings.filter((opening) => opening.side === "b");
  const line = blackLines[0];
  await updateState(page, (state, openingId) => {
    state.srs[openingId] = {
      attempts: 1, correctCount: 1, lapseCount: 0, intervalDays: 1, easeFactor: 2.5, masteryPercent: 50,
      nextDueTimestamp: Date.now() - 1_000, lastReviewedAt: Date.now() - 2 * 86_400_000, relearning: false,
    };
  }, line.id);
  await page.reload({ waitUntil: "domcontentloaded" });
  await chooseToday(page, "openings", "15");
  await page.locator("#today-start").click();
  await expect(page.locator("#opening-select")).toHaveValue(line.id);
  await expect(page.locator(".board-topline")).toContainText(`1 / ${line.moves.length}`);
  await page.locator("#opening-move").fill(line.moves[1]);
  await page.locator("#opening-move-form button").click();
  await expect(page.locator(".board-topline")).toContainText(`3 / ${line.moves.length}`);
  await page.locator("#opening-select").selectOption(blackLines[1].id);
  await expect(page.locator(".board-topline")).toContainText(`1 / ${blackLines[1].moves.length}`);
  await expect(page.locator(".coach-box")).toContainText(`Opponent played ${blackLines[1].moves[0]}`);
});

test.beforeEach(async ({ page }) => {
  const problems: string[] = [];
  runtimeProblems.set(page, problems);
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  page.on("console", (message) => { if (message.type() === "error") problems.push(`console: ${message.text()}`); });
  page.on("response", (response) => { if (response.status() >= 400) problems.push(`${response.status()} ${response.url()}`); });
});
test.afterEach(async ({ page }) => {
  expect(runtimeProblems.get(page) || []).toEqual([]);
});

type StoredAttempt = {
  id: string;
  exerciseId: string;
  status: string;
  lesson?: {
    phase: string;
    finalizedAt?: number;
    finalOutcome?: string;
    context: { cueType: string; novelty: string; familyNovelty: string; sourceExerciseId?: string };
  };
};
type StoredLearning = {
  id: string;
  exerciseId?: string;
  outcome?: string;
  reviewKind?: string;
  transferType?: string;
  lesson?: { context: { cueType: string; sourceExerciseId?: string } };
};
type StoredState = {
  learning: StoredLearning[];
  exposures: Record<string, { positionId: string; exerciseIds: string[]; sources: string[]; firstSeenAt: number; lastSeenAt: number }>;
  activeAttempts: Record<string, StoredAttempt>;
  lessonCompletions: Record<string, { exerciseId: string }>;
  srs: Record<string, {
    attempts: number; nextDueTimestamp: number; correctCount?: number; lapseCount?: number; intervalDays?: number;
    easeFactor?: number; masteryPercent?: number; lastAttemptId?: string; lastReviewedAt?: number; relearning?: boolean;
  }>;
  blunders: Blunder[];
  practiceSession?: PracticeSession;
  practiceSkips: Array<{ id: string; ref: string; at: number }>;
};

async function readState(page: Page): Promise<StoredState> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("zen-chess-lab", 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const state = await new Promise<StoredState>((resolve, reject) => {
      const request = db.transaction("state", "readonly").objectStore("state").get("current");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return state;
  });
}

async function updateState<T>(page: Page, update: (state: StoredState, arg: T) => void, arg: T) {
  await expect(page.locator("main h1")).toBeVisible();
  await page.evaluate(async ({ source, argument }) => {
    const mutate = new Function("state", "arg", `(${source})(state, arg)`) as (state: StoredState, arg: T) => void;
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("zen-chess-lab", 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction("state", "readwrite");
    const store = tx.objectStore("state");
    const state = await new Promise<StoredState>((resolve, reject) => {
      const request = store.get("current");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    mutate(state, argument);
    store.put(state, "current");
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    db.close();
  }, { source: update.toString(), argument: arg });
}

async function openToday(page: Page) {
  if (!page.url().startsWith("http")) await page.goto("/", { waitUntil: "domcontentloaded" });
  else {
    await page.locator('.navigation [data-view="today"]').click();
  }
  await expect(page.locator("#today-start")).toBeVisible();
}

async function chooseToday(page: Page, goal: string, duration: "5" | "15" | "30" | "open") {
  await page.locator("#today-goal").selectOption(goal);
  await page.locator("#today-duration").selectOption(duration);
}

function currentLesson(state: StoredState) {
  const session = state.practiceSession;
  const current = session?.status === "active" ? session.activities[session.currentIndex] : undefined;
  if (current?.attemptId) return Object.values(state.activeAttempts).find((attempt) => attempt.id === current.attemptId);
  return Object.values(state.activeAttempts).filter((attempt) => attempt.status === "active" && attempt.lesson)
    .sort((a, b) => b.id.localeCompare(a.id))[0];
}

function contentFor(attempt: StoredAttempt | undefined): CurriculumPosition {
  const content = curriculumPositions.find((item) => item.exerciseId === attempt?.exerciseId);
  if (!content) throw new Error("No real curriculum position is active");
  return content;
}

async function awaitCurrentLesson(page: Page): Promise<StoredAttempt> {
  let attempt: StoredAttempt | undefined;
  await expect.poll(async () => {
    attempt = currentLesson(await readState(page));
    return attempt?.id;
  }).toBeTruthy();
  return attempt!;
}

async function answerCurrent(page: Page) {
  const content = contentFor(await awaitCurrentLesson(page));
  await expect.poll(async () => (await awaitCurrentLesson(page)).lesson?.phase).toMatch(/^(application|assessment)$/);
  await expect(page.locator("#course-task-title")).toBeFocused();
  if (content.response.kind === "capture-choice") {
    await page.locator(content.response.acceptedChoice === "immediate-gain" ? "#course-choice-gain" : "#course-choice-no-gain").click();
  } else {
    const input = page.locator("#course-move-input");
    const move = content.response.acceptedMoves[0];
    await input.fill(move);
    await expect(input).toHaveValue(move);
    await input.press("Enter");
  }
  await expect(page.locator("#course-feedback-title")).toBeVisible();
}

async function finalize(page: Page) {
  await page.locator("#course-finalize").click();
  await expect(page.locator("#course-complete")).toBeVisible();
}

async function prepareResponse(page: Page) {
  const attempt = await awaitCurrentLesson(page);
  const phase = attempt.lesson?.phase;
  if (phase === "observation") await page.locator("#course-explain").click();
  if (phase === "observation" || phase === "explanation" || phase === "contrast") await page.locator("#course-apply").click();
}

async function completeGuidedSession(page: Page) {
  await openToday(page);
  const completed: string[] = [];
  let unit: readonly string[] | undefined;
  for (let index = 0; index < 3; index += 1) {
    await chooseToday(page, "tactics", "5");
    await page.locator("#today-start").click();
    await expect(page.locator("#course-task-title")).toBeVisible();
    const attempt = await awaitCurrentLesson(page);
    if (index === 0) unit = Object.values(guidedCourseUnits).find((ids) => ids.includes(attempt.exerciseId));
    expect(unit).toBeDefined();
    expect(attempt.exerciseId).toBe(unit![index]);
    completed.push(attempt.exerciseId);
    await prepareResponse(page);
    await answerCurrent(page);
    await finalize(page);
    await page.locator("#course-complete").click();
    await expect(page.locator("main h1")).toHaveText(practiceCopy.en.heading);
  }
  const state = await readState(page);
  expect(Object.values(state.lessonCompletions).map((item) => item.exerciseId).sort()).toEqual([...completed].sort());
  const applicationId = completed[2];
  expect(state.learning.find((item) => item.exerciseId === applicationId && item.id.endsWith(":final"))?.outcome).toBe("independent");
  return applicationId;
}

test("Today connects guided instruction, independent application and a genuinely mixed position", async ({ page }) => {
  await completeGuidedSession(page);
  await page.locator('.navigation [data-view="course"]').click();
  await page.locator("#course-unit").selectOption("mixed");
  await page.locator("#course-start").click();
  await expect(page.locator("#course-task-title")).toBeVisible();
  const selected = contentFor(currentLesson(await readState(page)));
  expect(selected.pool).toBe("held-out");
  await expect(page.locator("main h1")).toHaveText("Position study");
  await expect(page.locator(".course-explanation")).toHaveCount(0);
  await answerCurrent(page);
  await finalize(page);

  const state = await readState(page);
  const attempt = state.activeAttempts[`lesson:${selected.exerciseId}`];
  const final = state.learning.find((item) => item.id === `attempt:${attempt.id}:final`);
  expect(final?.outcome).toBe("independent");
  expect(final?.reviewKind).toBe("acquisition");
  expect(final?.transferType).toBe("uncued-transfer");
  expect(attempt.lesson?.context.cueType).toBe("neutral-mixed");
  expect(attempt.lesson?.context.novelty).toBe("new");
  expect(attempt.lesson?.context.familyNovelty).toBe("new");
  await page.locator("#course-complete").click();
});

test("a due lesson review withholds instruction and advances its real SRS identity once", async ({ page }) => {
  const applicationId = await completeGuidedSession(page);
  const reviewKey = `lesson:${applicationId}`;
  const before = (await readState(page)).srs[reviewKey];
  expect(before.attempts).toBe(1);
  await updateState(page, (state, key) => {
    state.srs[key].nextDueTimestamp = Date.now() - 1_000;
    state.srs[key].lastReviewedAt = Date.now() - 2 * 86_400_000;
    state.srs[key].relearning = false;
  }, reviewKey);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("#today-focus-title")).toHaveText(practiceCopy.en.kindTitles["lesson-review"]);
  await expect(page.locator(".today-reason")).toHaveText(practiceCopy.en.reasons.DUE_DELAYED);
  await page.locator("#today-start").click();
  await expect(page.locator("#course-task-title")).toBeVisible();
  await expect(page.locator(".course-explanation")).toHaveCount(0);
  await expect(page.locator(".course-answer")).toHaveCount(0);
  await expect(page.locator(".board-arrow")).toHaveCount(0);
  expect(currentLesson(await readState(page))?.exerciseId).toBe(applicationId);

  await answerCurrent(page);
  await finalize(page);
  await page.locator("#course-complete").click();
  await expect(page.locator("main h1")).toHaveText(practiceCopy.en.heading);
  const state = await readState(page);
  expect(state.srs[reviewKey].attempts).toBe(2);
  const reviews = state.learning.filter((item) => item.exerciseId === applicationId && item.id.endsWith(":final"));
  expect(reviews).toHaveLength(2);
  expect(reviews.at(-1)?.outcome).toBe("independent");
  expect(reviews.at(-1)?.reviewKind).toBe("delayed");
});

test("a verified personal fork enters its related lesson without losing provenance", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const personal: Blunder = {
    id: "own-fork", fen: curriculumPositions.find((item) => item.exerciseId === "fork-royal-apply")!.fen, bad: "Nc3", best: "Nc7+", solved: 0,
    starter: false, title: "My royal-fork decision", timestamp: Date.now() - 86_400_000,
    nextDueTimestamp: Date.now() - 1_000, pattern: "fork", sourceGameId: "game-own-fork", moveNumber: 18,
    occurrences: [{ timestamp: Date.now() - 86_400_000, bad: "Nc3", gameId: "game-own-fork", moveNumber: 18, ply: 35 }],
    evaluation: { depth: 4, alternativeDepth: 4, complete: true },
  };
  await updateState(page, (state, item) => { state.blunders.push(item); }, personal);
  const original = JSON.stringify(personal);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator('.navigation [data-view="blunders"]').click();
  await page.locator('[data-blunder="own-fork"]').click();
  await page.locator("#blunder-related").click();
  await expect(page.locator("#course-task-title")).toBeVisible();
  expect(currentLesson(await readState(page))?.exerciseId).toBe("fork-royal-apply");
  await answerCurrent(page);
  await finalize(page);
  const state = await readState(page);
  const attempt = state.activeAttempts["lesson:fork-royal-apply"];
  const final = state.learning.find((item) => item.id === `attempt:${attempt.id}:final`);
  expect(final?.outcome).toBe("independent");
  expect(final?.lesson?.context.cueType).toBe("contextually-cued");
  expect(final?.lesson?.context.sourceExerciseId).toBe("own-fork");
  expect(JSON.stringify(state.blunders.find((item) => item.id === "own-fork"))).toBe(original);
  await page.locator("#course-complete").click();
});

test("all duration choices compose real sessions while reloads preserve the same attempt", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  let attemptId = "";
  let exposureCount = -1;
  for (const [duration, expected] of [["5", 1], ["15", 3], ["30", 5], ["open", 3]] as const) {
    await openToday(page);
    await chooseToday(page, "tactics", duration);
    await page.locator("#today-start").click();
    await expect(page.locator("#course-task-title")).toBeVisible();
    let state = await readState(page);
    expect(state.practiceSession?.duration).toBe(duration === "open" ? "open" : Number(duration));
    expect(state.practiceSession?.activities).toHaveLength(expected);
    const active = currentLesson(state);
    expect(active?.lesson).toBeDefined();
    if (!attemptId) attemptId = active!.id;
    expect(active?.id).toBe(attemptId);
    if (exposureCount < 0) exposureCount = Object.keys(state.exposures).length;
    expect(Object.keys(state.exposures)).toHaveLength(exposureCount);

    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("#today-start").click();
    await expect(page.locator("#course-task-title")).toBeVisible();
    state = await readState(page);
    expect(currentLesson(state)?.id).toBe(attemptId);
    expect(state.practiceSession?.activities).toHaveLength(expected);
    await page.locator("#practice-end").click();
    await expect.poll(async () => (await readState(page)).practiceSession?.status).toBe("ended");
  }
});

test("a complete 15-minute session reaches all three activities without premature exposure or duplicate advancement", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await chooseToday(page, "tactics", "5");
  await page.locator("#today-start").click();
  await awaitCurrentLesson(page);
  await page.locator("#practice-end").click();
  await expect.poll(async () => (await readState(page)).practiceSession?.status).toBe("ended");
  await openToday(page);
  await chooseToday(page, "tactics", "15");
  await page.locator("#today-start").click();
  await expect(page.locator("#course-task-title")).toBeVisible();
  const initial = await readState(page);
  expect(initial.practiceSession?.duration).toBe(15);
  expect(initial.practiceSession?.activities).toHaveLength(3);
  expect(initial.practiceSession?.activities.every((activity) => activity.ref.startsWith("lesson:"))).toBe(true);
  const attemptIds: string[] = [];

  for (let index = 0; index < 3; index += 1) {
    const attempt = await awaitCurrentLesson(page);
    attemptIds.push(attempt.id);
    let state = await readState(page);
    expect(state.practiceSession?.currentIndex).toBe(index);
    expect(state.practiceSession?.activities[index].status).toBe("active");
    expect(state.practiceSession?.activities[index].attemptId).toBe(attempt.id);
    expect(Object.keys(state.exposures)).toHaveLength(index + 1);
    for (const later of state.practiceSession!.activities.slice(index + 1)) {
      const content = contentFor({ id: "", exerciseId: later.ref.slice("lesson:".length), status: "active" });
      expect(state.exposures[content.exactPositionIdentity]).toBeUndefined();
    }

    await prepareResponse(page);
    await answerCurrent(page);
    await finalize(page);
    state = await readState(page);
    expect(state.learning.filter((item) => item.id === `attempt:${attempt.id}:final`)).toHaveLength(1);
    expect(state.srs[`lesson:${attempt.exerciseId}`].attempts).toBe(1);
    expect(state.practiceSession?.currentIndex).toBe(index);
    await page.locator("#course-complete").click();

    if (index < 2) {
      await expect.poll(async () => (await readState(page)).practiceSession?.currentIndex).toBe(index + 1);
      await expect(page.locator("#course-task-title")).toBeVisible();
      const nextAttempt = await awaitCurrentLesson(page);
      expect(Object.keys(await readState(page).then((current) => current.exposures))).toHaveLength(index + 2);
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.locator("#today-start").click();
      await expect(page.locator("#course-task-title")).toBeVisible();
      const restored = await awaitCurrentLesson(page);
      expect(restored.id).toBe(nextAttempt.id);
      expect(restored.id).not.toBe(attempt.id);
      expect((await readState(page)).practiceSession?.currentIndex).toBe(index + 1);
    }
  }

  await expect(page.locator("main h1")).toHaveText(practiceCopy.en.heading);
  const completed = await readState(page);
  expect(completed.practiceSession?.status).toBe("completed");
  expect(completed.practiceSession?.currentIndex).toBe(3);
  expect(completed.practiceSession?.activities.every((activity) => activity.status === "completed")).toBe(true);
  expect(new Set(attemptIds).size).toBe(3);
  expect(completed.learning.filter((item) => item.id.endsWith(":final"))).toHaveLength(3);
  expect(Object.values(completed.lessonCompletions)).toHaveLength(3);
  expect(Object.values(completed.activeAttempts).filter((attempt) => attempt.status === "active")).toHaveLength(0);
  for (const attemptId of attemptIds) {
    expect(completed.learning.filter((item) => item.id === `attempt:${attemptId}:final`)).toHaveLength(1);
  }
});

test("an opening and a lesson share one session without unrelated free practice advancing it", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const italian = openings.find((opening) => opening.id === "italian")!;
  await updateState(page, (state, openingId) => {
    state.srs[openingId] = {
      attempts: 1, correctCount: 1, lapseCount: 0, intervalDays: 1, easeFactor: 2.5, masteryPercent: 50,
      nextDueTimestamp: Date.now() - 1_000, lastReviewedAt: Date.now() - 2 * 86_400_000, relearning: false,
    };
  }, italian.id);
  await page.reload({ waitUntil: "domcontentloaded" });
  await chooseToday(page, "openings", "15");
  await page.locator("#today-start").click();
  await expect(page.locator("#opening-move")).toBeVisible();
  expect((await readState(page)).practiceSession?.activities[0].ref).toBe("opening:italian");

  await page.locator("#practice-return").click();
  await page.locator("#today-goal").selectOption("tactics");
  await expect.poll(async () => (await readState(page)).practiceSession?.goal).toBe("tactics");
  await page.locator("#today-start").click();
  await expect(page.locator("#opening-move")).toBeVisible();
  const planned = await readState(page);
  const activityCount = planned.practiceSession!.activities.length;
  expect(activityCount).toBeGreaterThanOrEqual(2);
  expect(planned.practiceSession?.activities[0].ref).toBe("opening:italian");
  expect(planned.practiceSession?.activities.slice(1).every((activity) => activity.ref.startsWith("lesson:"))).toBe(true);
  const sessionId = planned.practiceSession!.id;

  await page.locator('.navigation [data-view="play"]').click();
  await expect(page.locator("#practice-finish")).toBeVisible();
  const duringFreePractice = await readState(page);
  expect(duringFreePractice.practiceSession?.id).toBe(sessionId);
  expect(duringFreePractice.practiceSession?.currentIndex).toBe(0);
  expect(duringFreePractice.practiceSession?.activities[0].status).toBe("active");
  expect(duringFreePractice.learning.filter((item) => item.id.endsWith(":final"))).toHaveLength(0);
  await page.locator('.navigation [data-view="openings"]').click();

  const playerMoves = italian.moves.filter((_, index) => index % 2 === 0);
  for (let index = 0; index < playerMoves.length; index += 1) {
    await page.locator("#opening-move").fill(playerMoves[index]);
    await page.locator("#opening-move-form button").click();
    if (index < playerMoves.length - 1) {
      await expect(page.locator(".coach-box")).toContainText(`Opponent played ${italian.moves[index * 2 + 1]}`);
    }
  }
  await expect(page.locator(".coach-box")).toContainText("Correct: d3");
  await expect.poll(async () => (await readState(page)).learning.filter((item) => item.exerciseId === `opening:${italian.id}` && item.id.endsWith(":final")).length).toBe(1);
  let state = await readState(page);
  expect(state.srs[italian.id].attempts).toBe(2);
  expect(state.practiceSession?.currentIndex).toBe(0);
  expect(state.practiceSession?.activities[0].status).toBe("active");

  await page.locator("#practice-finish").click();
  const lessonAttemptIds: string[] = [];
  for (let index = 1; index < activityCount; index += 1) {
    await expect(page.locator("#course-task-title")).toBeVisible();
    const lesson = await awaitCurrentLesson(page);
    lessonAttemptIds.push(lesson.id);
    state = await readState(page);
    expect(state.practiceSession?.currentIndex).toBe(index);
    expect(state.practiceSession?.activities[0].status).toBe("completed");
    expect(state.practiceSession?.activities[index].status).toBe("active");
    expect(state.learning.filter((item) => item.exerciseId === `opening:${italian.id}` && item.id.endsWith(":final"))).toHaveLength(1);
    await prepareResponse(page);
    await answerCurrent(page);
    await finalize(page);
    await page.locator("#course-complete").click();
  }

  await expect(page.locator("main h1")).toHaveText(practiceCopy.en.heading);
  state = await readState(page);
  expect(state.practiceSession?.status).toBe("completed");
  expect(state.practiceSession?.currentIndex).toBe(activityCount);
  expect(state.practiceSession?.activities.every((activity) => activity.status === "completed")).toBe(true);
  expect(state.learning.filter((item) => item.exerciseId === `opening:${italian.id}` && item.id.endsWith(":final"))).toHaveLength(1);
  expect(new Set(lessonAttemptIds).size).toBe(activityCount - 1);
  for (const attemptId of lessonAttemptIds) {
    expect(state.learning.filter((item) => item.id === `attempt:${attemptId}:final`)).toHaveLength(1);
  }
  expect(Object.values(state.activeAttempts).filter((attempt) => attempt.status === "active")).toHaveLength(0);
});

test("standalone skip demotes rather than bans the next suitable lesson", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const scenes = await page.locator(".red-hero, .red-portal").evaluateAll(nodes => {
    nodes.forEach(node => node.setAttribute("data-mounted", ""));
    return nodes.length;
  });
  expect(scenes).toBe(4);
  await chooseToday(page, "tactics", "5");
  await page.locator("#today-skip").click();
  await expect(page.locator("#practice-notice")).toHaveText(practiceCopy.en.activitySkipped);
  await expect(page.locator("[data-mounted]")).toHaveCount(4);
  let state = await readState(page);
  expect(state.practiceSkips[0]?.ref).toBe("lesson:ad-demo");
  expect(state.practiceSession).toBeUndefined();
  expect(Object.keys(state.activeAttempts)).toHaveLength(0);
  await page.locator("#today-start").click();
  await expect(page.locator("#course-task-title")).toBeVisible();
  state = await readState(page);
  expect(currentLesson(state)?.exerciseId).not.toBe("ad-demo");
  expect(state.practiceSkips.filter((item) => item.ref === "lesson:ad-demo")).toHaveLength(1);
});

// Confirm that the restored home screen finished loading its artwork before
// leaving it. A button can be ready while Firefox is still decoding a WebP.
async function expectTodayScenes(page: Page) {
  const scenes = page.locator(".red-hero, .red-portal");
  await expect(scenes).toHaveCount(4);
  await scenes.evaluateAll(elements => Promise.all(elements.map(async el => {
    const source = getComputedStyle(el, "::before").backgroundImage.match(/url\(["']?([^"')]+)["']?\)/)?.[1];
    if (!source) throw new Error("Missing home scene");
    const image = new Image();
    image.src = source;
    await image.decode();
  })));
}

test("reload at reflection and duplicate completion advance a session only once", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  // Run the save and restore under the same worker. First installation can
  // otherwise take control just as the goal selector rebuilds the home page.
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await expectTodayScenes(page);
  await chooseToday(page, "tactics", "5");
  await page.locator("#today-start").click();
  await prepareResponse(page);
  await answerCurrent(page);
  await finalize(page);
  const before = await readState(page);
  const attempt = currentLesson(before)!;
  expect(attempt.lesson?.phase).toBe("reflection");

  await page.reload({ waitUntil: "domcontentloaded" });
  await expectTodayScenes(page);
  await page.locator("#today-start").click();
  await expect(page.locator("#course-complete")).toBeVisible();
  expect(await readState(page)).toEqual(before);
  await page.locator("#course-complete").evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
  });
  await expect(page.locator("main h1")).toHaveText(practiceCopy.en.heading);
  await expectTodayScenes(page);
  const after = await readState(page);
  expect(after.practiceSession?.status).toBe("completed");
  expect(after.practiceSession?.currentIndex).toBe(1);
  expect(after.learning.filter((item) => item.id === `attempt:${attempt.id}:final`)).toHaveLength(1);
  expect(after.srs[`lesson:${attempt.exerciseId}`].attempts).toBe(1);
  expect(Object.values(after.lessonCompletions).filter((item) => item.exerciseId === attempt.exerciseId)).toHaveLength(1);
});

test("an exposed planned position is replaced without fabricating learning evidence", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const target = curriculumPositions.find((item) => item.exerciseId === "assess-fork-new")!;
  await updateState(page, (state, content) => {
    const now = Date.now();
    state.exposures[content.exactPositionIdentity] = {
      positionId: content.exactPositionIdentity, exerciseIds: [content.exerciseId], sources: ["lesson"], firstSeenAt: now, lastSeenAt: now,
    };
    state.practiceSession = {
      schemaVersion: 1, id: "practice:replace", goal: "tactics", duration: 5, seed: "replace-seed",
      activities: [{ ref: `mixed:${content.exerciseId}`, status: "planned" }], currentIndex: 0, status: "active", createdAt: now, updatedAt: now,
    };
  }, target);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("#today-start")).toBeEnabled();
  await page.locator("#today-start").click();
  await expect(page.locator("#course-task-title")).toBeVisible();
  const state = await readState(page);
  expect(state.practiceSession?.activities[0].ref).not.toBe("mixed:assess-fork-new");
  expect(state.activeAttempts["lesson:assess-fork-new"]).toBeUndefined();
  expect(state.learning.filter((item) => item.id.endsWith(":final"))).toHaveLength(0);
});

test("an invalid plan with no unused alternative ends honestly", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await updateState(page, (state) => {
    const now = Date.now();
    state.practiceSession = {
      schemaVersion: 1, id: "practice:exhausted", goal: "visualization", duration: 5, seed: "exhausted-seed",
      activities: [{ ref: "visualization:coordinates", status: "completed" }, { ref: "repair:archived-own", status: "planned" }],
      currentIndex: 1, status: "active", createdAt: now, updatedAt: now,
    };
  }, undefined);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("#today-start")).toBeEnabled();
  await expect(page.locator("main h1")).toHaveText(practiceCopy.en.heading);
  await expect(page.locator("#today-duration")).toBeEnabled();
  const state = await readState(page);
  // Startup recovery ends the old session without starting a new one.
  expect(state.practiceSession?.status).toBe("completed");
  expect(state.practiceSession?.endingReason).toBe("no-eligible-activity");
  expect(state.learning).toHaveLength(0);
  expect(Object.keys(state.activeAttempts)).toHaveLength(0);
});

test("a failed session write neither presents nor consumes an activity and can be retried", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await chooseToday(page, "tactics", "5");
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    Object.assign(window, { __restorePracticePut: () => { IDBObjectStore.prototype.put = original; } });
    IDBObjectStore.prototype.put = function () {
      throw new DOMException("Injected practice write failure", "QuotaExceededError");
    };
  });
  await page.locator("#today-start").click();
  await expect(page.locator("#practice-notice")).toHaveText(practiceCopy.en.storageError);
  let state = await readState(page);
  expect(state.practiceSession).toBeUndefined();
  expect(Object.keys(state.activeAttempts)).toHaveLength(0);
  expect(Object.keys(state.exposures)).toHaveLength(0);
  expect(state.learning).toHaveLength(0);

  await page.evaluate(() => (window as unknown as { __restorePracticePut: () => void }).__restorePracticePut());
  await page.locator("#today-start").click();
  await expect(page.locator("#course-task-title")).toBeVisible();
  state = await readState(page);
  expect(state.practiceSession?.status).toBe("active");
  expect(currentLesson(state)?.lesson).toBeDefined();
  expect(Object.keys(state.exposures)).toHaveLength(1);
});

test("four locales, keyboard entry, large text, reduced motion and representative layouts stay usable", async ({ page }, testInfo: TestInfo) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await chooseToday(page, "tactics", "15");
  if (testInfo.project.name === "chromium") {
    const artifacts = path.resolve("artifacts");
    await mkdir(artifacts, { recursive: true });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.screenshot({ path: path.join(artifacts, "phase1e-living-practice-desktop.png"), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(artifacts, "phase1e-living-practice-mobile.png"), fullPage: true });
  } else {
    await page.setViewportSize({ width: 390, height: 844 });
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);

  for (const language of ["en", "zh", "fr", "nl"] as const) {
    const copy = practiceCopy[language];
    await page.locator('.navigation [data-view="settings"]').click();
    await page.locator("#language-select").selectOption(language);
    await page.locator('.navigation [data-view="today"]').click();
    await expect(page.locator("main h1")).toHaveText(copy.heading);
    await expect(page.locator(".current-mode")).toContainText(copy.privacy);
    await expect(page.locator('label[for="today-goal"]')).toHaveText(copy.goal);
    await expect(page.locator('label[for="today-duration"]')).toHaveText(copy.duration);
    await expect(page.locator("#today-start")).toHaveText(copy.begin);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), language).toBe(false);
  }

  await page.locator('.navigation [data-view="settings"]').click();
  await page.locator("#language-select").selectOption("en");
  await page.locator("#setting-large-text").check();
  await page.locator("#setting-reduce-motion").check();
  await page.locator('.navigation [data-view="today"]').click();
  await expect(page.locator("body")).toHaveAttribute("data-text-size", "large");
  await expect(page.locator("body")).toHaveAttribute("data-motion", "reduce");
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  const tabKey = testInfo.project.name === "webkit" ? "Alt+Tab" : "Tab";
  await page.locator("#today-goal").focus();
  await page.keyboard.press(tabKey);
  await expect(page.locator("#today-duration")).toBeFocused();
  await page.keyboard.press(tabKey);
  await expect(page.locator("#today-start")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#course-task-title")).toBeFocused();
});
