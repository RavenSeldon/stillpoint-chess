import { test, expect, type Page, type TestInfo } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { curriculumPositions, type CurriculumPosition } from "../../src/data/curriculum";

const DAY = 86_400_000;
const BASE = Date.UTC(2026, 0, 1);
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

const content = (exerciseId: string): CurriculumPosition => {
  const item = curriculumPositions.find((position) => position.exerciseId === exerciseId);
  if (!item) throw new Error(`Unknown curriculum position: ${exerciseId}`);
  return item;
};

type LessonOptions = {
  timestamp?: number;
  outcome?: string;
  reviewKind?: string;
  cueType?: string;
  taskSatisfied?: boolean;
  resolution?: string;
  input?: string;
  objectiveCompleted?: boolean;
  demonstratedPattern?: string | null;
  targetCompetencies?: string[];
  alternativeCompetencies?: string[];
};

function lessonRecord(exerciseId: string, options: LessonOptions = {}) {
  const item = content(exerciseId);
  const contract = item.response;
  const resolution = options.resolution || "target";
  const taskSatisfied = options.taskSatisfied ?? true;
  const timestamp = options.timestamp ?? BASE;
  const cueType = options.cueType || (item.pool === "teaching" ? "guided" : item.pool === "held-out" ? "neutral-mixed" : "motif-cued");
  const response = {
    kind: contract.kind,
    input: options.input || (contract.kind === "move" ? contract.acceptedMoves[0] : contract.acceptedChoice),
    timestamp,
    taskSatisfied,
    objectiveCompleted: options.objectiveCompleted ?? resolution === "target",
    resolution,
    ...(options.demonstratedPattern || contract.targetPattern ? { demonstratedPattern: options.demonstratedPattern || contract.targetPattern } : {}),
    targetCompetencies: options.targetCompetencies || (resolution === "target" && taskSatisfied
      ? contract.kind === "capture-choice" ? ["tactics.safety-counting"] : contract.targetPattern ? [...item.competencies] : []
      : []),
    alternativeCompetencies: options.alternativeCompetencies || [],
    independentEligible: true,
    answerRevealedBefore: false,
  };
  return {
    id: crypto.randomUUID(), area: "tactics", correct: taskSatisfied, timestamp,
    key: `lesson:${item.reviewItemId}`, outcome: options.outcome || "independent",
    sessionId: crypto.randomUUID(), exerciseId, positionId: item.exactPositionIdentity,
    startedAt: timestamp - 1000, hintLevel: 0, answerRevealed: false,
    incorrectAttempts: taskSatisfied ? 0 : 1, invalidAttempts: 0, engineVerification: "rules",
    reviewKind: options.reviewKind || (cueType === "neutral-mixed" ? "transfer" : "acquisition"),
    novelty: cueType === "neutral-mixed" ? "new" : "familiar",
    transferType: cueType === "neutral-mixed" ? "uncued-transfer" : "none",
    lesson: {
      context: {
        contentVersion: item.contentVersion, objectiveId: item.objectiveId, pool: item.pool,
        cueType, assessmentEligible: !["guided", "open-exploration"].includes(cueType),
        positionFamilyId: item.positionFamilyId,
        novelty: cueType === "neutral-mixed" ? "new" : "familiar",
        familyNovelty: cueType === "neutral-mixed" ? "new" : "familiar",
      },
      response,
      firstResponse: response,
    },
  };
}

type EvidenceFixture = {
  learning?: unknown[];
  blunders?: unknown[];
  exposures?: Record<string, unknown>;
};

async function installEvidence(page: Page, fixture: EvidenceFixture) {
  await expect(page.locator("main h1")).toBeVisible();
  await page.evaluate(async (evidence) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("zen-chess-lab", 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction("state", "readwrite");
    const store = tx.objectStore("state");
    const state = await new Promise<Record<string, unknown>>((resolve, reject) => {
      const request = store.get("current");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    state.learning = evidence.learning || [];
    state.blunders = evidence.blunders || [];
    state.exposures = evidence.exposures || {};
    state.exposureTrackingStartedAt = Date.UTC(2025, 11, 22);
    state.activeAttempts = {};
    state.lessonCompletions = {};
    state.srs = {};
    store.put(state, "current");
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    db.close();
  }, fixture);
  await page.reload({ waitUntil: "domcontentloaded" });
}

async function openPath(page: Page) {
  await page.locator('.navigation [data-view="path"]').click();
  await expect(page.getByRole("heading", { name: "What your practice demonstrates", exact: true })).toBeVisible();
}

function card(page: Page, id: string) {
  return page.locator(`[data-competency="${id}"]`);
}

async function saveLearningPathScreenshots(page: Page, testInfo: TestInfo) {
  if (testInfo.project.name !== "chromium") return;
  const artifacts = path.resolve("artifacts");
  await mkdir(artifacts, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 1000 });
  await card(page, "tactics.safety-counting").evaluate((element) => element.scrollIntoView({ block: "start" }));
  await page.screenshot({ path: path.join(artifacts, "phase1d-learning-path-desktop.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await card(page, "tactics.safety-counting").evaluate((element) => element.scrollIntoView({ block: "start" }));
  await page.evaluate(() => window.scrollBy(0, -128));
  await page.screenshot({ path: path.join(artifacts, "phase1d-learning-path-mobile.png") });
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
}

test("real mixed responses explain capture, alternative and target evidence without inflated claims", async ({ page }, testInfo) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const eligible = new Set(["assess-defended-new", "assess-fork-new", "assess-pin-new"]);
  const eligibleFamilies = new Set(curriculumPositions.filter((item) => eligible.has(item.exerciseId)).map((item) => item.positionFamilyId));
  const exposures = Object.fromEntries(curriculumPositions.filter((item) => item.pool === "held-out" && !eligible.has(item.exerciseId) && !eligibleFamilies.has(item.positionFamilyId)).map((item) => [item.exactPositionIdentity, {
    positionId: item.exactPositionIdentity, exerciseIds: [item.exerciseId], sources: ["lesson"], firstSeenAt: BASE, lastSeenAt: BASE,
  }]));
  await installEvidence(page, { exposures });
  await page.locator('[data-view="course"]').click();
  await page.locator("#course-unit").selectOption("mixed");
  await page.locator("#course-start").click();
  await page.locator("#course-choice-no-gain").click();
  await page.locator("#course-finalize").click();
  await page.locator("#course-complete").click();
  await page.locator("#course-unit").selectOption("mixed");
  await page.locator("#course-start").click();
  await page.locator("#course-move-input").fill("Nf5");
  await page.locator("#course-move-form button").click();
  await page.locator("#course-finalize").click();
  await page.locator("#course-complete").click();
  await page.locator("#course-unit").selectOption("mixed");
  await page.locator("#course-start").click();
  await page.locator("#course-move-input").fill("Bxb7");
  await page.locator("#course-move-form button").click();
  await page.locator("#course-finalize").click();
  await openPath(page);

  const safety = card(page, "tactics.safety-counting");
  await expect(safety).toContainText("One independent observation so far.");
  await expect(safety).toContainText("This does not measure independent move generation.");
  await expect(card(page, "tactics.fork")).toContainText("One independent observation so far.");
  const loose = card(page, "tactics.loose-material");
  await expect(loose).toContainText("One independent observation so far.");
  await expect(loose).toContainText("Transfer evidence remains limited.");
  await expect(card(page, "tactics.pin")).toContainText("No assessed observation yet.");
  await expect(page.locator(".evidence-panel")).toContainText("not added again to these opening and Blunder Bank totals");
  const panelText = await page.locator(".competency-panel").textContent();
  expect(panelText).not.toContain("confidence");
  expect(panelText).not.toMatch(/\d+%/);
  expect(panelText).not.toMatch(/tactics\.|assess-|fork-nf5|mergeConflictOf/);
  await saveLearningPathScreenshots(page, testInfo);
});

test("transfer without retention and chronological delayed regression remain distinct", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const learning = [
    lessonRecord("assess-fork-new", { timestamp: BASE }),
    lessonRecord("assess-fork-new-2", { timestamp: BASE + 1000 }),
  ];
  await installEvidence(page, { learning });
  await openPath(page);
  const fork = card(page, "tactics.fork");
  await expect(fork.locator(".competency-state")).toHaveText("Transferred");
  await expect(fork).toContainText("Delayed retention has not yet been assessed.");
  await expect(fork).toContainText("Neutral observed-new success in 2 distinct authored families.");
  await expect(fork).toContainText("Return after a meaningful delay");

  learning.push(
    lessonRecord("fork-demo", { cueType: "motif-cued", reviewKind: "delayed", timestamp: BASE + 3 * DAY }),
    lessonRecord("fork-royal-contrast", { cueType: "motif-cued", reviewKind: "delayed", timestamp: BASE + 4 * DAY }),
    lessonRecord("fork-demo", {
      cueType: "motif-cued", reviewKind: "delayed", timestamp: BASE + 5 * DAY,
      input: "Kg2", outcome: "unsuccessful", taskSatisfied: false,
      resolution: "narrow-miss", objectiveCompleted: false, targetCompetencies: [], demonstratedPattern: null,
    }),
  );
  await installEvidence(page, { learning });
  await openPath(page);
  await expect(fork).toContainText("Current delayed evidence: 1 review items; historical successes: 2.");
  await expect(fork).toContainText("A later delayed response weakened current retention; earlier independent and transfer evidence remain.");
  await expect(fork).toContainText("Independent application observed in 4 distinct positions.");
  await expect(fork).toContainText("Neutral observed-new success in 2 distinct authored families.");
  await expect(fork.locator(".competency-state")).toHaveText("Transferred");
});

test("assessment supply exhaustion and delivery limits are not presented as weakness", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const used = content("assess-fork-new");
  await installEvidence(page, {
    exposures: {
      [used.exactPositionIdentity]: {
        positionId: used.exactPositionIdentity, exerciseIds: [used.exerciseId], sources: ["transfer"],
        firstSeenAt: BASE, lastSeenAt: BASE,
      },
    },
  });
  await openPath(page);
  await expect(card(page, "tactics.fork")).toContainText("3 authored · 2 eligible · 2 currently playable.");
  await expect(card(page, "tactics.fork")).not.toContainText("no current delivery path");

  const exposures = Object.fromEntries(curriculumPositions.map((item) => [item.exactPositionIdentity, {
    positionId: item.exactPositionIdentity, exerciseIds: [item.exerciseId], sources: ["lesson"],
    firstSeenAt: BASE, lastSeenAt: BASE,
  }]));
  await installEvidence(page, { exposures });
  await openPath(page);
  const safety = card(page, "tactics.safety-counting");
  await expect(safety).toContainText("No unused assessment families are currently available; this is not evidence of weakness.");
  await expect(safety).toContainText("No assessed observation yet.");
  // Exposure without an assessed response is introduced, not assessed ability.
  await expect(safety.locator(".competency-state")).toHaveText("Introduced");
});

test("an older explicit accomplishment is labelled as a v1 historical peak", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const pin = content("pin-demo");
  await installEvidence(page, {
    blunders: [{
      id: "old-pin", fen: pin.fen, bad: "Bd3", best: "Bb5", solved: 1,
      starter: false, title: "Old pin", pattern: "pin", timestamp: BASE - 10 * DAY,
    }],
    learning: [{
      id: "old-independent", area: "tactics", correct: true, key: "old-pin", outcome: "independent",
      timestamp: BASE, reviewKind: "delayed",
    }],
  });
  await openPath(page);
  const pinCard = card(page, "tactics.pin");
  await expect(pinCard.locator(".competency-state")).toHaveText("Recognized");
  await expect(pinCard).toContainText("Historical peak: Retained under the earlier evidence definition.");
  await expect(pinCard).not.toContainText("Independent application observed");
});
