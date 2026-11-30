import { test, expect, type Page } from "@playwright/test";

async function openPlay(page: Page) {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Play", exact: true }).click();
}

async function boardLabels(page: Page) {
  return page.locator(".square").evaluateAll((squares) => squares.map((square) => square.getAttribute("aria-label")));
}

test("real MultiPV alternatives switch and step legally without losing the game", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openPlay(page);
  await page.getByRole("textbox", { name: "Enter move in algebraic notation" }).fill("e4");
  await page.locator("#move-form button").click();
  await expect(page.getByText(/Engine played/).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".review-card")).toBeVisible();
  const gameLabels = await boardLabels(page);

  await page.locator(".review-card [data-decision]").first().click();
  await expect(page.locator(".line-explorer")).toBeVisible();
  await expect(page.locator(".alternative-tab")).toHaveCount(3);
  await expect(page.locator(".line-move").first()).toBeVisible();
  await expect(page.locator(".line-explorer")).toContainText("not a forced prediction or an explanation of human intent");
  const sourceLabels = await boardLabels(page);
  expect(sourceLabels).not.toEqual(gameLabels);

  await page.locator("#line-next").click();
  await expect(page.locator(".line-explorer")).toContainText("Step 1 of");
  const steppedLabels = await boardLabels(page);
  expect(steppedLabels).not.toEqual(sourceLabels);
  await page.locator("#line-prev").click();
  expect(await boardLabels(page)).toEqual(sourceLabels);

  await page.locator("#alternative-2").click();
  await expect(page.locator("#alternative-2")).toHaveAttribute("aria-pressed", "true");
  expect(await boardLabels(page)).toEqual(sourceLabels);
  await page.locator(".line-move").nth(1).click();
  await expect(page.locator(".line-explorer")).toContainText("Step 2 of");
  expect(await boardLabels(page)).not.toEqual(sourceLabels);

  await page.locator("#decision-back").click();
  await expect(page.locator(".line-explorer")).toHaveCount(0);
  expect(await boardLabels(page)).toEqual(gameLabels);
  expect(errors).toEqual([]);
});

test("a custom game review persists and reopens from Match memory without reanalysis", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    const NativeWorker = window.Worker;
    (window as unknown as { workerStarts: number }).workerStarts = 0;
    window.Worker = class extends NativeWorker {
      constructor(scriptURL: string | URL, options?: WorkerOptions) {
        super(scriptURL, options);
        (window as unknown as { workerStarts: number }).workerStarts++;
      }
    };
  });
  await openPlay(page);
  await page.locator(".setup-details summary").click();
  await page.locator("#setup-text").fill('[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1');
  await page.locator("#load-setup").click();
  await expect(page.locator(".result-line")).toContainText("0-1");
  await page.locator("#analyze-game").click();
  await expect(page.locator(".coach-box").first()).toContainText("Post-game review complete", { timeout: 35_000 });
  await expect(page.locator(".review-card")).toBeVisible();
  await expect(page.locator(".critical-row")).toHaveCount(2);
  await page.locator(".match-memory summary").click();
  await expect(page.locator(".memory-row")).toHaveCount(1);
  await expect(page.locator(".memory-row")).toContainText("2/2 moves reviewed · Complete");

  const persisted = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("zen-chess-lab", 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const state = await new Promise<{ matchMemories?: Array<{ reviews: Array<{ ply: number }>; complete: boolean }>; blunders: Array<{ sourceGameId?: string; occurrences?: Array<{ gameId?: string }> }> }>((resolve, reject) => {
      const request = db.transaction("state", "readonly").objectStore("state").get("current");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return state;
  });
  expect(persisted.matchMemories).toHaveLength(1);
  expect(persisted.matchMemories![0].complete).toBe(true);
  expect(persisted.matchMemories![0].reviews.map((review) => review.ply)).toEqual([1, 3]);
  expect(persisted.blunders.filter((blunder) => blunder.sourceGameId).every((blunder) => blunder.occurrences?.every((occurrence) => occurrence.gameId === blunder.sourceGameId))).toBe(true);

  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator(".review-card")).toBeVisible();
  await page.locator("#new-game").click();
  await expect(page.locator(".review-card")).toHaveCount(0);
  await page.locator(".match-memory summary").click();
  await page.locator("[data-memory]").click();
  await expect(page.locator(".remembered-review")).toContainText("without a new search");
  await expect(page.locator(".critical-row")).toHaveCount(2);
  await expect(page.locator(".memory-row")).toHaveCount(1);
  expect(await page.evaluate(() => (window as unknown as { workerStarts: number }).workerStarts)).toBe(0);

  await page.locator(".review-card [data-decision]").first().click();
  await expect(page.locator(".line-explorer")).toBeVisible();
  await page.locator("#line-next").click();
  expect(await page.evaluate(() => (window as unknown as { workerStarts: number }).workerStarts)).toBe(0);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator(".match-memory summary").click();
  await expect(page.locator(".memory-row")).toHaveCount(1);
  expect(errors).toEqual([]);
});


test("stopping and resuming post-game analysis preserves partial coverage without duplicates", async ({ page }) => {
  await openPlay(page);
  await page.locator(".setup-details summary").click();
  await page.locator("#setup-text").fill('[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1');
  await page.locator("#load-setup").click();
  await page.locator("#analyze-game").click();
  await expect(page.locator("#analysis-progress")).toContainText("move 1 of 2", { timeout: 30_000 });
  await page.locator("#analyze-cancel").click();
  await expect(page.locator(".coach-box").first()).toContainText("partial review");
  await expect(page.locator(".critical-row")).toHaveCount(0);
  await page.locator(".match-memory summary").click();
  await expect(page.locator(".memory-row")).toContainText("0/2 moves reviewed · Partial");

  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator(".critical-row")).toHaveCount(0);
  await page.locator("#analyze-game").click();
  await expect(page.locator(".coach-box").first()).toContainText("Post-game review complete", { timeout: 35_000 });
  await expect(page.locator(".critical-row")).toHaveCount(2);
  await page.locator(".match-memory summary").click();
  await expect(page.locator(".memory-row")).toContainText("2/2 moves reviewed · Complete");
});
