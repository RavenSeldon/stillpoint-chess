import { test, expect, type Page, type TestInfo } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { courseCopy, type CourseUnitId } from "../../src/ui/course-copy";
import { curriculumPositions, type CurriculumPosition } from "../../src/data/curriculum";

// Touch is enabled so the same journeys can use real tap() input as well as
// click, drag, SAN forms and keyboard traversal.
test.use({ hasTouch: true });

const runtimeProblems = new WeakMap<Page, string[]>();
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

type StoredState = {
  learning: Array<{
    id: string;
    exerciseId?: string;
    outcome?: string;
    finalizedAt?: number;
    lesson?: { firstResponse?: { input: string } };
  }>;
  activeAttempts: Record<string, {
    id: string;
    exerciseId: string;
    status: string;
    hintLevel: number;
    answerRevealed: boolean;
    lesson?: {
      phase: string;
      finalizedAt?: number;
      firstResponse?: { input: string };
      latestResponse?: { input: string };
      context?: { cueType: string };
    };
  }>;
  lessonCompletions: Record<string, { exerciseId: string }>;
  srs: Record<string, { attempts: number; lastAttemptId?: string }>;
};

async function storedState(page: Page): Promise<StoredState> {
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

async function openCourse(page: Page) {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.locator('[data-view="course"]').click();
  await expect(page.locator("#course-start")).toBeVisible();
}

async function selectUnit(page: Page, unit: CourseUnitId) {
  await page.locator("#course-unit").selectOption(unit);
}

async function startMixed(page: Page, eligibleIds?: string[]): Promise<CurriculumPosition> {
  if (eligibleIds) {
    const supply = curriculumPositions.filter((item) => item.pool === "held-out").map((item) => ({
      exerciseId: item.exerciseId,
      positionId: item.exactPositionIdentity,
      positionFamilyId: item.positionFamilyId,
    }));
    const eligibleFamilies = curriculumPositions.filter((item) => eligibleIds.includes(item.exerciseId)).map((item) => item.positionFamilyId);
    await page.evaluate(async ({ supply, eligibleIds, eligibleFamilies }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open("zen-chess-lab", 1);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const tx = db.transaction("state", "readwrite");
      const store = tx.objectStore("state");
      const state = await new Promise<StoredState & { exposures: Record<string, unknown> }>((resolve, reject) => {
        const request = store.get("current");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const at = Date.now();
      for (const item of supply.filter((item) => !eligibleIds.includes(item.exerciseId) && !eligibleFamilies.includes(item.positionFamilyId))) {
        state.exposures[item.positionId] = {
          positionId: item.positionId, exerciseIds: [item.exerciseId], sources: ["lesson"], firstSeenAt: at, lastSeenAt: at,
        };
      }
      store.put(state, "current");
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
      db.close();
    }, { supply, eligibleIds, eligibleFamilies });
    await expectLessonFont(page);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator('[data-view="course"]').click();
  }
  await selectUnit(page, "mixed");
  await page.locator("#course-start").click();
  await expect(page.locator("#course-task-title")).toBeVisible();
  const state = await storedState(page);
  const attempt = Object.values(state.activeAttempts).find((item) => item.status === "active" && item.lesson);
  const selected = curriculumPositions.find((item) => item.exerciseId === attempt?.exerciseId);
  if (!selected) throw new Error("Mixed practice did not present a real curriculum position");
  if (eligibleIds) expect(eligibleIds).toContain(selected.exerciseId);
  return selected;
}

async function san(page: Page, move: string) {
  await page.locator("#course-move-input").fill(move);
  await page.locator("#course-move-form button").click();
}

async function finalizeAndContinue(page: Page) {
  await page.locator("#course-finalize").click();
  await expect(page.locator("#course-complete")).toBeVisible();
  await page.locator("#course-complete").click();
}

async function saveScreenshots(page: Page, testInfo: TestInfo) {
  if (testInfo.project.name !== "chromium") return;
  const artifacts = path.resolve("artifacts");
  await mkdir(artifacts, { recursive: true });
  await page.locator("#course-move-input").focus();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: path.join(artifacts, "phase1c-lesson-desktop.png"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: path.join(artifacts, "phase1c-lesson-mobile.png"), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
}

test("the complete safety unit includes recapture discovery and independent application", async ({ page }, testInfo) => {
  await openCourse(page);
  await page.locator("#course-start").click();

  await page.locator("#course-experiment").click();
  await san(page, "Nxd4");
  await expect(page.locator("#course-experiment-note")).toContainText("Legal move: Nxd4");
  await page.locator("#course-contrast").click();
  await page.locator("#course-apply").click();
  await san(page, "Nxd4");
  await expect(page.locator("#course-feedback-title")).toHaveText("Objective completed");
  await finalizeAndContinue(page);

  await expect(page.locator("main h1")).toHaveText("Compare the consequence");
  await page.locator("#course-experiment").click();
  await san(page, "Nxd4");
  await expect(page.locator("#course-experiment-note")).toHaveText(courseCopy.en.recaptureAvailable);
  // Capture-choice experiments expose the same SAN input as move experiments.
  await san(page, "exd4");
  await expect(page.locator("#course-experiment-note")).toContainText("Recapture found: exd4");
  await expect(page.locator('[data-square="d4"]')).toHaveAttribute("aria-label", "d4, Black pawn");
  await saveScreenshots(page, testInfo);

  await page.locator("#course-contrast").click();
  await page.locator("#course-apply").click();
  await page.locator("#course-choice-no-gain").tap();
  await expect(page.locator("#course-feedback-title")).toHaveText("Objective completed");
  await finalizeAndContinue(page);

  await expect(page.locator("main h1")).toHaveText("Apply what you noticed");
  await san(page, "Qxc4");
  await expect(page.locator("#course-feedback")).toContainText("Qxc4");
  await finalizeAndContinue(page);
  await expect(page.locator("#course-complete-title")).toHaveText("Unit complete");

  const state = await storedState(page);
  expect(Object.values(state.lessonCompletions).map((item) => item.exerciseId).sort()).toEqual([
    "ad-apply", "ad-defended-contrast", "ad-demo",
  ]);
  expect(state.learning.filter((item) => item.id.endsWith(":final"))).toHaveLength(3);
  expect(state.learning.find((item) => item.exerciseId === "ad-apply")?.outcome).toBe("independent");
  expect(state.srs["lesson:ad-apply"].attempts).toBe(1);
});

test("complete fork and absolute-pin units preserve guided, contrast and independent evidence", async ({ page }) => {
  await openCourse(page);
  await selectUnit(page, "fork");
  await page.locator("#course-start").click();
  await expect(page.locator("main h1")).toHaveText("Fork geometry");
  await page.locator("#course-experiment").click();
  await san(page, "e5");
  await expect(page.locator("#course-experiment-note")).toHaveText(courseCopy.en.recaptureAvailable);
  await page.locator("#course-contrast").click();
  await page.locator("#course-apply").click();
  await san(page, "e5");
  await expect(page.locator("#course-feedback-title")).toHaveText("Objective completed");
  await finalizeAndContinue(page);

  await expect(page.locator("main h1")).toHaveText("Compare the consequence");
  await page.locator("#course-experiment").click();
  await san(page, "Nc7+");
  await san(page, "Qxc7");
  await expect(page.locator("#course-experiment-note")).toContainText("Qxc7");
  await page.locator("#course-contrast").click();
  await page.locator("#course-apply").click();
  await san(page, "Nc7+");
  await expect(page.locator("#course-feedback-title")).toHaveText("Objective completed");
  await finalizeAndContinue(page);
  await san(page, "Nc7+");
  await expect(page.locator("#course-feedback-title")).toHaveText("Objective completed");
  await finalizeAndContinue(page);
  await expect(page.locator("#course-complete-title")).toHaveText("Unit complete");

  await selectUnit(page, "pin");
  await page.locator("#course-start").click();
  await expect(page.locator("main h1")).toHaveText("Absolute-pin geometry");
  await page.locator("#course-explain").click();
  await page.locator("#course-apply").click();
  await san(page, "Bb5");
  await expect(page.locator("#course-feedback-title")).toHaveText("Objective completed");
  await finalizeAndContinue(page);

  // This contrast is Black to move: the knight aligned with the queen can move.
  await page.locator("#course-explain").click();
  await page.locator("#course-apply").click();
  await san(page, "Nh5");
  await expect(page.locator("#course-feedback-title")).toHaveText("Objective completed");
  await finalizeAndContinue(page);
  // The independent absolute-pin application is also from Black's side.
  await san(page, "Bb4");
  await expect(page.locator("#course-feedback-title")).toHaveText("Objective completed");
  await finalizeAndContinue(page);
  await expect(page.locator("#course-complete-title")).toHaveText("Unit complete");

  const state = await storedState(page);
  expect(Object.values(state.lessonCompletions).map((item) => item.exerciseId).sort()).toEqual([
    "fork-demo", "fork-royal-apply", "fork-royal-contrast",
    "pin-apply", "pin-demo", "pin-relative-contrast",
  ]);
  for (const [exerciseId, outcome] of [
    ["fork-demo", "assisted"], ["fork-royal-contrast", "assisted"], ["fork-royal-apply", "independent"],
    ["pin-demo", "assisted"], ["pin-relative-contrast", "assisted"], ["pin-apply", "independent"],
  ] as const) {
    const active = state.activeAttempts[`lesson:${exerciseId}`];
    const final = state.learning.find((item) => item.id === `attempt:${active.id}:final`);
    expect(final?.outcome, exerciseId).toBe(outcome);
    expect(active.lesson?.phase, exerciseId).toBe("completed");
    expect(state.srs[`lesson:${exerciseId}`].attempts, exerciseId).toBe(1);
    expect(state.srs[`lesson:${exerciseId}`].lastAttemptId, exerciseId).toBe(active.id);
  }
});

test("an incorrect response can be retried without losing first-response evidence", async ({ page }) => {
  await openCourse(page);
  const selected = await startMixed(page);
  expect(selected.response.kind).toBe("capture-choice");
  if (selected.response.kind !== "capture-choice") return;
  const incorrect = selected.response.acceptedChoice === "immediate-gain" ? "no-immediate-gain" : "immediate-gain";
  await page.locator(incorrect === "immediate-gain" ? "#course-choice-gain" : "#course-choice-no-gain").click();
  await expect(page.locator("#course-feedback-title")).toContainText("does not complete");
  await page.locator("#course-retry").click();
  await expect(page.locator("#course-feedback")).toHaveCount(0);
  await page.locator(selected.response.acceptedChoice === "immediate-gain" ? "#course-choice-gain" : "#course-choice-no-gain").click();
  await page.locator("#course-finalize").click();
  await expect(page.locator("#course-complete")).toBeVisible();

  const state = await storedState(page);
  const active = state.activeAttempts[`lesson:${selected.exerciseId}`];
  expect(active.lesson?.firstResponse?.input).toBe(incorrect);
  expect(active.lesson?.latestResponse?.input).toBe(selected.response.acceptedChoice);
  const final = state.learning.find((item) => item.id === `attempt:${active.id}:final`);
  expect(final?.outcome).toBe("corrected");
  expect(final?.lesson?.firstResponse?.input).toBe(incorrect);
});

test("neutral assessment hides its target and Bxb7 receives only alternative observation credit", async ({ page }) => {
  await openCourse(page);
  const eligible = ["assess-defended-new", "assess-fork-new", "assess-pin-new"];
  expect((await startMixed(page, eligible)).exerciseId).toBe("assess-defended-new");
  await page.locator("#course-choice-no-gain").click();
  await finalizeAndContinue(page);

  expect((await startMixed(page)).exerciseId).toBe("assess-fork-new");
  await expect(page.locator("main h1")).toHaveText("Position study");
  await expect(page.locator("main")).not.toContainText("Nf5");
  await expect(page.locator("main")).not.toContainText("Qg5+");
  await expect(page.locator(".board-arrow")).toHaveCount(0);
  await expect(page.locator(".square.recent")).toHaveCount(0);
  expect(await page.locator(".square").evaluateAll((squares) => squares.some((square) => /Nf5|Qg5/.test(square.getAttribute("aria-label") || "")))).toBe(false);
  await san(page, "Nf5");
  await expect(page.locator("#course-feedback")).toContainText("Nf5");
  await expect(page.locator(".board-arrow")).toHaveCount(1);
  await page.locator("#course-finalize").click();
  await expect(page.locator(".course-continuation")).toContainText("Qg5+");
  await page.locator("#course-complete").click();

  expect((await startMixed(page)).exerciseId).toBe("assess-pin-new");
  await san(page, "Bxb7");
  await expect(page.locator("#course-feedback-title")).toHaveText("Verified alternative observation");
  await expect(page.locator("#course-feedback")).toContainText("does not complete the hidden target");
  await page.locator("#course-finalize").click();
  const state = await storedState(page);
  const active = state.activeAttempts["lesson:assess-pin-new"];
  const final = state.learning.find((item) => item.id === `attempt:${active.id}:final`);
  expect(final?.outcome).toBe("independent");
  expect(state.srs["lesson:assess-pin-new"]).toBeUndefined();
});

// A visible heading can still be using fallback type. Assert that the actual
// font is usable before a reload cancels its request, including while offline.
async function expectLessonFont(page: Page) {
  expect(await page.evaluate(async () => {
    const faces = await document.fonts.load("600 22px Fraunces");
    return faces.length > 0 && faces.every(face => face.status === "loaded");
  })).toBe(true);
}

test("hint, offline reload, save-and-exit, explicit resume and answered abandonment preserve evidence", async ({ page, context }) => {
  await openCourse(page);
  await startMixed(page, ["assess-defended-new"]);
  await page.locator("#course-hint").click();
  await expect(page.locator(".course-hint")).toBeVisible();
  await expectLessonFont(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  // The first load installs the worker; a controlled online reload proves the
  // subsequent offline reload is served by the actual production cache.
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await page.locator('[data-view="course"]').click();
  await selectUnit(page, "mixed");
  await expect(page.locator(".course-hint")).toBeVisible();
  await expectLessonFont(page);
  await context.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator('[data-view="course"]').click();
  await selectUnit(page, "mixed");
  await expect(page.locator(".course-hint")).toBeVisible();
  await expect(page.locator(".square")).toHaveCount(64);
  await expectLessonFont(page);
  await context.setOffline(false);

  await page.locator("#course-exit").click();
  await expect(page.locator("main h1")).toHaveText("One useful move is enough.");
  await page.locator('[data-view="course"]').click();
  await expect(page.locator("#course-resume")).toBeVisible();
  await page.locator("#course-resume").click();
  await page.locator("#course-choice-no-gain").click();
  await page.locator("#course-abandon").click();
  await expect(page.locator(".course-ended")).toBeVisible();
  await expect(page.locator("#course-feedback")).toHaveCount(0);

  const state = await storedState(page);
  const active = state.activeAttempts["lesson:assess-defended-new"];
  expect(active.status).toBe("completed");
  expect(active.hintLevel).toBeGreaterThan(0);
  expect(active.lesson?.phase).toBe("interrupted");
  // A pre-response hint intentionally downgrades neutral assessment to cued practice.
  expect(active.lesson?.context?.cueType).toBe("contextually-cued");
  expect(active.lesson?.firstResponse?.input).toBe("no-immediate-gain");
  const final = state.learning.find((item) => item.id === `attempt:${active.id}:final`);
  expect(final?.outcome).toBe("assisted");
  expect(final?.finalizedAt).toEqual(expect.any(Number));
  expect(state.learning.some((item) => item.id === `attempt:${active.id}:abandoned`)).toBe(false);
  expect(state.srs["lesson:assess-defended-new"].attempts).toBe(1);
});

test("rapid duplicate finalization writes one final event and advances SRS once", async ({ page }) => {
  await openCourse(page);
  const selected = await startMixed(page);
  expect(selected.response.kind).toBe("capture-choice");
  if (selected.response.kind !== "capture-choice") return;
  await page.locator(selected.response.acceptedChoice === "immediate-gain" ? "#course-choice-gain" : "#course-choice-no-gain").click();
  await page.locator("#course-finalize").evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
  });
  await expect(page.locator("#course-complete")).toBeVisible();
  const state = await storedState(page);
  const active = state.activeAttempts[`lesson:${selected.exerciseId}`];
  expect(state.learning.filter((item) => item.id === `attempt:${active.id}:final`)).toHaveLength(1);
  expect(state.srs[`lesson:${selected.exerciseId}`].attempts).toBe(1);
  expect(state.srs[`lesson:${selected.exerciseId}`].lastAttemptId).toBe(active.id);
});

test("four locales, narrow layout, larger text, reduced motion and six themes stay usable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openCourse(page);
  await page.locator("#course-start").click();
  for (const language of ["en", "zh", "fr", "nl"] as const) {
    const copy = courseCopy[language];
    await page.locator('[data-view="settings"]').click();
    await page.locator("#language-select").selectOption(language);
    await page.locator('[data-view="course"]').click();
    await expect(page.locator(".navigation [data-view=course]")).toContainText(copy.nav);
    await expect(page.locator("#course-task-title")).toHaveText(copy.moveTask);
    await expect(page.locator("#course-experiment")).toHaveText(copy.experiment);
    await expect(page.locator("#course-explain")).toHaveText(copy.readExplanation);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), language).toBe(false);
  }

  await page.locator('[data-view="settings"]').click();
  await page.locator("#language-select").selectOption("en");
  await page.locator("#setting-large-text").check();
  await page.locator("#setting-reduce-motion").check();
  for (const theme of ["redlight", "indigo", "paper", "forest", "ember", "cosmos"] as const) {
    await page.locator("#theme-select").selectOption(theme);
    await page.locator('[data-view="course"]').click();
    await expect(page.locator("body")).toHaveAttribute("data-theme", theme);
    await expect(page.locator("body")).toHaveAttribute("data-text-size", "large");
    await expect(page.locator("body")).toHaveAttribute("data-motion", "reduce");
    await expect(page.locator(".square")).toHaveCount(64);
    await expect(page.locator("main > *").first()).toHaveCSS("animation-name", "none");
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), theme).toBe(false);
    await page.locator('[data-view="settings"]').click();
  }
});

test("tap, drag and SAN experimentation distinguish illegal input from chess feedback", async ({ page }) => {
  await openCourse(page);
  await page.locator("#course-start").click();
  await page.locator("#course-experiment").tap();
  await page.locator('[data-square="f3"]').tap();
  await page.locator('[data-square="d4"]').tap();
  await expect(page.locator("#course-experiment-note")).toContainText("Legal move: Nxd4");

  await page.locator("#course-reset").click();
  await page.locator('[data-square="f3"]').dragTo(page.locator('[data-square="d4"]'));
  await expect(page.locator("#course-experiment-note")).toContainText("Legal move: Nxd4");

  await page.locator("#course-reset").click();
  await san(page, "Qzz9");
  await expect(page.locator("#course-experiment-note")).toHaveText(courseCopy.en.invalidMove);
  await expect(page.locator("#course-experiment-note")).not.toContainText(courseCopy.en.incorrect);
  const state = await storedState(page);
  const active = state.activeAttempts["lesson:ad-demo"];
  expect(active.lesson?.firstResponse).toBeUndefined();
  expect(state.learning.filter((item) => item.id.endsWith(":final"))).toHaveLength(0);
});

function tabKey(page: Page) {
  return page.context().browser()?.browserType().name() === "webkit" ? "Alt+Tab" : "Tab";
}

async function tabUntilFocused(page: Page, target: string, limit = 140) {
  for (let index = 0; index < limit; index++) {
    const hit = await page.evaluate((wanted) => {
      const element = document.activeElement;
      if (!element || element === document.body) return false;
      if (wanted.startsWith("#")) return element.id === wanted.slice(1);
      const label = (element.getAttribute("aria-label") || element.textContent || "").replace(/\s+/g, " ").trim();
      return label === wanted || label.endsWith(wanted);
    }, target);
    if (hit) return;
    await page.keyboard.press(tabKey(page));
  }
  throw new Error(`Never reached ${target} by keyboard within ${limit} stops`);
}

test("the first instructional position can be completed by keyboard alone with visible focus", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await tabUntilFocused(page, "Lessons", 20);
  await page.keyboard.press("Enter");
  await tabUntilFocused(page, "#course-start");
  await page.keyboard.press("Enter");
  await tabUntilFocused(page, "#course-experiment");
  await page.keyboard.press("Enter");
  await tabUntilFocused(page, "#course-move-input");
  await page.keyboard.type("Nxd4");
  await page.keyboard.press("Enter");
  await tabUntilFocused(page, "#course-contrast");
  await page.keyboard.press("Enter");
  await expect(page.locator("#course-task-title")).toBeFocused();
  await tabUntilFocused(page, "#course-apply");
  await page.keyboard.press("Enter");
  // Wait for the asynchronous durable transition and its intentional heading focus.
  await expect(page.locator("#course-task-title")).toBeFocused();
  await tabUntilFocused(page, "#course-move-input");
  await page.keyboard.type("Nxd4");
  await page.keyboard.press("Enter");
  await expect(page.locator("#course-feedback-title")).toBeFocused();
  await expect(page.locator(".course-feedback-symbol")).toHaveText("✓");
  await tabUntilFocused(page, "#course-finalize");
  await page.keyboard.press("Enter");
  await tabUntilFocused(page, "#course-complete");
  await page.keyboard.press("Enter");
  await expect(page.locator("main h1")).toHaveText("Compare the consequence");
  await expect(page.locator("#course-task-title")).toBeFocused();
  const outline = await page.locator("#course-task-title").evaluate((element) => getComputedStyle(element).outlineStyle);
  expect(outline).not.toBe("none");
  const state = await storedState(page);
  expect(Object.values(state.lessonCompletions).map((item) => item.exerciseId)).toEqual(["ad-demo"]);
});

test("a failed IndexedDB write is announced and never shown as a saved lesson", async ({ page }) => {
  await openCourse(page);
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    Object.assign(window, { __restoreCoursePut: () => { IDBObjectStore.prototype.put = original; } });
    IDBObjectStore.prototype.put = function () {
      throw new DOMException("Injected course write failure", "QuotaExceededError");
    };
  });
  await page.locator("#course-start").click();
  await expect(page.locator("#course-save-error")).toHaveText(courseCopy.en.storageError);
  await expect(page.locator("#course-save-error")).toBeFocused();
  await expect(page.locator("#course-start")).toBeVisible();
  await expect(page.locator("#course-task-title")).toHaveCount(0);
  let state = await storedState(page);
  expect(Object.keys(state.activeAttempts)).toHaveLength(0);
  expect(state.learning).toHaveLength(0);

  await page.evaluate(() => (window as unknown as { __restoreCoursePut: () => void }).__restoreCoursePut());
  await page.locator("#course-start").click();
  await expect(page.locator("#course-task-title")).toBeVisible();
  await expect(page.locator("#course-save-error")).toHaveCount(0);
  state = await storedState(page);
  expect(state.activeAttempts["lesson:ad-demo"].status).toBe("active");
});


async function failPutOnCall(page: Page, failingCall = 1) {
  await page.evaluate((target) => {
    const original = IDBObjectStore.prototype.put;
    let calls = 0;
    IDBObjectStore.prototype.put = function (value: unknown, key?: IDBValidKey) {
      const request = original.call(this, value, key);
      calls += 1;
      if (calls === target) {
        IDBObjectStore.prototype.put = original;
        // The request was accepted, but aborting its real transaction makes the
        // completion callback fail asynchronously and leaves no durable write.
        this.transaction.abort();
      }
      return request;
    };
  }, failingCall);
}

test("reload restores a finalized reflection without duplicating evidence or completion", async ({ page }) => {
  await openCourse(page);
  await page.locator("#course-start").click();
  await page.locator("#course-explain").click();
  await page.locator("#course-apply").click();
  await san(page, "Nxd4");
  await page.locator("#course-finalize").click();
  await expect(page.locator("#course-complete")).toBeVisible();

  const before = await storedState(page);
  const active = before.activeAttempts["lesson:ad-demo"];
  expect(active.lesson?.phase).toBe("reflection");
  expect(before.learning.filter((item) => item.id === `attempt:${active.id}:final`)).toHaveLength(1);
  expect(before.srs["lesson:ad-demo"].attempts).toBe(1);
  expect(Object.keys(before.lessonCompletions)).toHaveLength(0);

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator('[data-view="course"]').click();
  await expect(page.locator("#course-complete")).toBeVisible();
  await expect(page.locator("#course-finalize")).toHaveCount(0);
  await expect(page.locator("#course-feedback-title")).toHaveText("Objective completed");
  expect(await storedState(page)).toEqual(before);

  await page.locator("#course-complete").click();
  await expect(page.locator("main h1")).toHaveText("Compare the consequence");
  const after = await storedState(page);
  expect(Object.values(after.lessonCompletions).map((item) => item.exerciseId)).toEqual(["ad-demo"]);
  expect(after.learning.filter((item) => item.id === `attempt:${active.id}:final`)).toHaveLength(1);
  expect(after.srs["lesson:ad-demo"].attempts).toBe(1);
});

test("reload after completion but before the next presentation continues at the next position", async ({ page }) => {
  await openCourse(page);
  await page.locator("#course-start").click();
  await page.locator("#course-explain").click();
  await page.locator("#course-apply").click();
  await san(page, "Nxd4");
  await finalizeAndContinue(page);
  await expect(page.locator("main h1")).toHaveText("Compare the consequence");
  await page.locator("#course-explain").click();
  await page.locator("#course-apply").click();
  await page.locator("#course-choice-no-gain").click();

  await page.locator("#course-finalize").click();
  await expect(page.locator("#course-complete")).toBeVisible();
  // First write completes the current position; the automatic second write
  // would present the next one. Abort only that second transaction.
  await failPutOnCall(page, 2);
  await page.locator("#course-complete").click();
  await expect(page.locator("#course-save-error")).toHaveText(courseCopy.en.storageError);
  let state = await storedState(page);
  expect(Object.values(state.lessonCompletions).map((item) => item.exerciseId).sort()).toEqual(["ad-defended-contrast", "ad-demo"]);
  expect(state.activeAttempts["lesson:ad-apply"]).toBeUndefined();

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator('[data-view="course"]').click();
  await expect(page.locator("#course-start")).toBeVisible();
  await page.locator("#course-start").click();
  await expect(page.locator("main h1")).toHaveText("Apply what you noticed");
  await expect(page.locator("#course-save-error")).toHaveCount(0);
  state = await storedState(page);
  expect(state.activeAttempts["lesson:ad-apply"].status).toBe("active");
  expect(Object.values(state.lessonCompletions).map((item) => item.exerciseId).sort()).toEqual(["ad-defended-contrast", "ad-demo"]);
  expect(state.learning.filter((item) => item.id.endsWith(":final"))).toHaveLength(2);
});

test("asynchronous reveal and finalization failures never persist assistance or schedule early", async ({ page }) => {
  await openCourse(page);
  await startMixed(page, ["assess-defended-new"]);
  await failPutOnCall(page);
  await page.locator("#course-reveal").click();
  await expect(page.locator("#course-save-error")).toHaveText(courseCopy.en.storageError);
  await expect(page.locator(".course-answer")).toHaveCount(0);
  let state = await storedState(page);
  let active = state.activeAttempts["lesson:assess-defended-new"];
  expect(active.answerRevealed).toBe(false);
  expect(active.hintLevel).toBe(0);
  expect(active.lesson?.latestResponse).toBeUndefined();
  expect(state.learning).toHaveLength(0);

  await page.locator("#course-reveal").click();
  await expect(page.locator(".course-answer")).toBeVisible();
  await page.locator("#course-choice-no-gain").click();
  await failPutOnCall(page);
  await page.locator("#course-finalize").click();
  await expect(page.locator("#course-save-error")).toHaveText(courseCopy.en.storageError);
  await expect(page.locator("#course-finalize")).toBeVisible();
  state = await storedState(page);
  active = state.activeAttempts["lesson:assess-defended-new"];
  expect(active.answerRevealed).toBe(true);
  expect(active.lesson?.phase).toBe("assessment");
  expect(active.lesson?.latestResponse?.input).toBe("no-immediate-gain");
  expect(state.learning.filter((item) => item.id === `attempt:${active.id}:final`)).toHaveLength(0);
  expect(state.srs["lesson:assess-defended-new"]).toBeUndefined();
  expect(Object.keys(state.lessonCompletions)).toHaveLength(0);

  await page.locator("#course-finalize").click();
  await expect(page.locator("#course-complete")).toBeVisible();
  await page.locator("#course-complete").click();
  state = await storedState(page);
  active = state.activeAttempts["lesson:assess-defended-new"];
  expect(state.learning.filter((item) => item.id === `attempt:${active.id}:final`)).toHaveLength(1);
  expect(state.learning.find((item) => item.id === `attempt:${active.id}:final`)?.outcome).toBe("assisted");
  expect(state.srs["lesson:assess-defended-new"].attempts).toBe(1);
  expect(Object.values(state.lessonCompletions).filter((item) => item.exerciseId === "assess-defended-new")).toHaveLength(1);
});


for (const language of ["en", "zh", "fr", "nl"] as const) {
  test(`bounded ${language} audit covers dynamic responses, refutation and storage retry`, async ({ page }) => {
    test.setTimeout(60_000);
    const copy = courseCopy[language];
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.locator('[data-view="settings"]').click();
    await page.locator("#language-select").selectOption(language);
    await page.locator('[data-view="course"]').click();
    const eligible = ["assess-defended-new", "assess-fork-new", "assess-pin-new"];
    expect((await startMixed(page, eligible)).exerciseId).toBe("assess-defended-new");

    await page.locator("#course-hint").click();
    await expect(page.locator(".course-hint")).toContainText(copy.hints.safety);
    await page.locator("#course-choice-gain").click();
    await expect(page.locator("#course-feedback-title")).toHaveText(copy.incorrect);
    await page.locator("#course-retry").click();
    await page.locator("#course-choice-no-gain").click();
    await expect(page.locator("#course-feedback")).toContainText("cxb4");

    await failPutOnCall(page);
    await page.locator("#course-finalize").click();
    await expect(page.locator("#course-save-error")).toHaveText(copy.storageError);
    await expect(page.locator("#course-complete")).toHaveCount(0);
    let state = await storedState(page);
    expect(state.learning.filter((item) => item.exerciseId === "assess-defended-new" && item.id.endsWith(":final"))).toHaveLength(0);
    expect(state.srs["lesson:assess-defended-new"]).toBeUndefined();

    await page.locator("#course-finalize").click();
    await expect(page.locator(".course-continuation")).toContainText("cxb4");
    await page.locator("#course-complete").click();
    expect((await startMixed(page)).exerciseId).toBe("assess-fork-new");
    await expect(page.locator("main h1")).toHaveText(copy.phaseTitles.neutral);

    await san(page, "Kg2");
    await expect(page.locator("#course-feedback-title")).toHaveText(copy.unverified);
    await page.locator("#course-retry").click();
    await san(page, "Nf5");
    await expect(page.locator("#course-feedback-title")).toHaveText(copy.correct);
    await finalizeAndContinue(page);

    expect((await startMixed(page)).exerciseId).toBe("assess-pin-new");
    await san(page, "Bxb7");
    await expect(page.locator("#course-feedback-title")).toHaveText(copy.alternative);
    await expect(page.locator("#course-feedback")).toContainText(copy.alternativeDetail);
    await page.locator("#course-finalize").click();
    state = await storedState(page);
    expect(state.learning.find((item) => item.exerciseId === "assess-defended-new")?.outcome).toBe("corrected");
    expect(state.learning.find((item) => item.exerciseId === "assess-fork-new")?.outcome).toBe("corrected");
    expect(state.learning.find((item) => item.exerciseId === "assess-pin-new")?.outcome).toBe("independent");
    expect(state.srs["lesson:assess-pin-new"]).toBeUndefined();

    await page.locator('.navigation [data-view="path"]').click();
    const corrected = { en: "Corrected", zh: "已纠正", fr: "Corrigé", nl: "Gecorrigeerd" }[language];
    await expect(page.locator(".activity-row").nth(1)).toContainText(corrected);
  });
}

test("moving straight to the SAN field keeps focus through the next frame", async ({ page }) => {
  await openCourse(page);
  await page.locator("#course-start").click();
  await page.locator("#course-experiment").waitFor();
  // Simulate an input aid jumping straight to the next available field.
  const focus = await page.evaluate(() => new Promise<string>(resolve => {
    const observer = new MutationObserver(() => {
      const field = document.querySelector<HTMLInputElement>("#course-move-input:enabled");
      if (!field) return;
      observer.disconnect();
      field.focus();
      requestAnimationFrame(() => resolve(document.activeElement?.id ?? ""));
    });
    observer.observe(document.body, { childList: true, subtree: true });
    document.getElementById("course-experiment")!.click();
  }));
  expect(focus).toBe("course-move-input");
  await page.keyboard.type("Nxd4");
  await page.keyboard.press("Enter");
  await expect(page.locator("#course-experiment-note")).toContainText("Legal move: Nxd4");
});
