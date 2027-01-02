import { test, expect, type Page } from "@playwright/test";

type SearchControl = {
  searches: string[];
  pending: boolean;
  release: () => void;
};

async function installDelayedSearch(page: Page, target: "opponent" | "coach", delayAt = 1) {
  await page.addInitScript(({ delayedTarget, delayedSearch }) => {
    const NativeWorker = window.Worker;
    const control: SearchControl = { searches: [], pending: false, release: () => undefined };
    (window as unknown as { searchControl: SearchControl }).searchControl = control;
    window.Worker = class extends NativeWorker {
      private delayBestmove = false;

      constructor(scriptURL: string | URL, options?: WorkerOptions) {
        super(scriptURL, options);
        this.addEventListener("message", (event) => {
          const line = String((event as MessageEvent<string>).data);
          if (!this.delayBestmove || !line.startsWith("bestmove ")) return;
          this.delayBestmove = false;
          event.stopImmediatePropagation();
          control.pending = true;
          control.release = () => {
            control.pending = false;
            this.dispatchEvent(new MessageEvent("message", { data: line }));
          };
        });
      }

      postMessage(message: string) {
        if (message.startsWith("go ")) control.searches.push(message);
        const isOpponent = message === "go depth 12 movetime 250";
        const isCoach = message === "go depth 14 movetime 400";
        const matchingSearchCount = control.searches.filter((search) => search === message).length;
        if (matchingSearchCount === delayedSearch && ((delayedTarget === "opponent" && isOpponent) || (delayedTarget === "coach" && isCoach)))
          this.delayBestmove = true;
        super.postMessage(message);
      }
    };
  }, { delayedTarget: target, delayedSearch: delayAt });
}

async function releaseDelayedSearch(page: Page) {
  await page.evaluate(async () => {
    const control = (window as unknown as { searchControl: SearchControl }).searchControl;
    control.release();
    await new Promise((resolve) => setTimeout(resolve, 100));
  });
}

async function beginDelayedCoaching(page: Page) {
  await installDelayedSearch(page, "coach");
  await openPlay(page);
  await page.getByRole("textbox", { name: "Enter move in algebraic notation" }).fill("e4");
  await page.locator("#move-form button").click();
  await expect(page.locator("#analysis-progress")).toContainText("You can make your next move", { timeout: 30_000 });
  await expect.poll(() => page.evaluate(() => (window as unknown as { searchControl: SearchControl }).searchControl.pending)).toBe(true);
}

async function openPlay(page: Page) {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.locator('.nav-link[data-view="play"]').click();
}

async function boardLabels(page: Page) {
  return page.locator(".square").evaluateAll((squares) => squares.map((square) => square.getAttribute("aria-label")));
}

test("disabling live coaching stops an active search and preserves selection", async ({ page }) => {
  await beginDelayedCoaching(page);
  await page.locator("[data-square=g1]").click();
  await page.locator("#coach-toggle").uncheck();
  await expect(page.locator("#analysis-progress")).toHaveCount(0);
  await expect(page.locator("[data-square=g1]")).toHaveAttribute("aria-pressed", "true");
  await releaseDelayedSearch(page);
  await expect(page.locator(".review-card")).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { searchControl: SearchControl }).searchControl.searches)).toHaveLength(2);
  await page.locator("[data-square=f3]").click();
  await expect(page.locator(".move-chip")).toHaveCount(4);
  await expect(page.locator("#analysis-progress")).toHaveCount(0);
});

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

test("opponent replies before coaching and a new move cancels obsolete analysis", async ({ page }) => {
  // Keep the first coaching reply pending while we check the live message.
  // A fast engine can otherwise complete both searches between assertions.
  await beginDelayedCoaching(page);
  await expect(page.getByText(/Engine played/).first()).toBeVisible();
  const searches = await page.evaluate(() => (window as unknown as { searchControl: SearchControl }).searchControl.searches);
  expect(searches[0]).toBe("go depth 12 movetime 250");
  await page.getByRole("textbox", { name: "Enter move in algebraic notation" }).fill("Nf3");
  await page.locator("#move-form button").click();
  await releaseDelayedSearch(page);
  await expect(page.locator(".move-chip")).toHaveCount(4, { timeout: 30_000 });
  await expect(page.getByText(/Engine played/).first()).toBeVisible();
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

test("invalidated opponent replies never coach a removed game", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await installDelayedSearch(page, "opponent");

  for (const action of ["takeback", "new-game", "custom"] as const) {
    await openPlay(page);
    await page.getByRole("textbox", { name: "Enter move in algebraic notation" }).fill("e4");
    await page.locator("#move-form button").click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { searchControl: SearchControl }).searchControl.pending), { timeout: 30_000 }).toBe(true);

    if (action === "custom") {
      await page.locator(".setup-details summary").click();
      await page.locator("#setup-text").fill("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");
      await page.locator("#load-setup").click();
      await expect(page.locator(".board-note")).toContainText("Custom position imported");
      await expect(page.locator('.square[data-square="e2"]')).toHaveAttribute("draggable", "true");
    } else {
      await page.locator(`#${action}`).click();
    }
    await releaseDelayedSearch(page);

    await expect(page.locator(".move-chip")).toHaveCount(0);
    await expect(page.locator(".review-card")).toHaveCount(0);
    await expect(page.locator("#analysis-progress")).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { searchControl: SearchControl }).searchControl.searches)).toEqual(["go depth 12 movetime 250"]);
  }

  const capturedBlunders = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("zen-chess-lab", 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const state = await new Promise<{ blunders: Array<{ starter: boolean }> }>((resolve, reject) => {
      const request = db.transaction("state", "readonly").objectStore("state").get("current");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return state.blunders.filter((blunder) => !blunder.starter).length;
  });
  expect(capturedBlunders).toBe(0);
  expect(errors).toEqual([]);
});

test("coaching updates preserve partial SAN, selection, drag source, and board DOM", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await beginDelayedCoaching(page);
  const input = page.getByRole("textbox", { name: "Enter move in algebraic notation" });
  await input.fill("Nf3");
  await page.locator('.square[data-square="g1"]').click();
  await expect(page.locator('.square[data-square="g1"]')).toHaveAttribute("aria-pressed", "true");
  await page.locator(".board-grid").evaluate((board) => {
    (board as HTMLElement).dataset.coachingProbe = "preserve";
  });
  await page.locator('.square[data-square="g2"]').evaluate((square) => {
    const dataTransfer = new DataTransfer();
    (window as unknown as { coachingDrag: DataTransfer }).coachingDrag = dataTransfer;
    square.dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer }));
  });

  await releaseDelayedSearch(page);
  await expect(page.locator("#analysis-progress")).toHaveCount(0, { timeout: 30_000 });
  await expect(page.locator(".review-card")).toBeVisible();
  await expect(input).toHaveValue("Nf3");
  await expect(page.locator('.square[data-square="g1"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".board-grid")).toHaveAttribute("data-coaching-probe", "preserve");
  await expect(page.locator('.square[data-square="g2"]')).toHaveAttribute("draggable", "true");

  await page.locator('.square[data-square="g4"]').evaluate((square) => {
    const dataTransfer = (window as unknown as { coachingDrag: DataTransfer }).coachingDrag;
    square.dispatchEvent(new DragEvent("drop", { bubbles: true, dataTransfer }));
  });
  await expect(page.locator(".move-chip")).toHaveCount(4, { timeout: 30_000 });
  await expect(page.locator(".move-history")).toContainText("g4");
  expect(errors).toEqual([]);
});

test("invalid SAN preserves coaching while a legal move still cancels it", async ({ page }) => {
  await beginDelayedCoaching(page);
  const input = page.getByRole("textbox", { name: "Enter move in algebraic notation" });
  await input.fill("not-a-move");
  await page.locator("#move-form button").click();
  await expect(page.locator("#live")).toContainText("Illegal move: not-a-move");
  await expect(page.locator("#analysis-progress")).toContainText("Coach is reviewing e4");
  await expect(page.locator(".move-chip")).toHaveCount(2);

  await input.fill("Nf3");
  await page.locator("#move-form button").click();
  await releaseDelayedSearch(page);
  await expect(page.locator(".move-chip")).toHaveCount(4, { timeout: 30_000 });
  await expect(page.getByText(/Engine played/).first()).toBeVisible();
});

test("background coaching preserves an active earlier decision exploration", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await installDelayedSearch(page, "coach", 3);
  await openPlay(page);
  const input = page.getByRole("textbox", { name: "Enter move in algebraic notation" });
  await input.fill("e4");
  await page.locator("#move-form button").click();
  await expect(page.locator(".review-card")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("#analysis-progress")).toHaveCount(0);

  await input.fill("a3");
  await page.locator("#move-form button").click();
  await expect(page.locator("#analysis-progress")).toContainText("Coach is reviewing a3", { timeout: 30_000 });
  await expect(page.locator(".move-chip")).toHaveCount(4);
  await expect.poll(() => page.evaluate(() => (window as unknown as { searchControl: SearchControl }).searchControl.pending)).toBe(true);
  const gameLabels = await boardLabels(page);

  await page.locator(".review-card [data-decision]").first().click();
  await expect(page.locator("#line-explorer-title")).toHaveText("Before e4");
  await page.locator("#alternative-2").click();
  await page.locator(".line-move").nth(1).click();
  await expect(page.locator(".line-explorer")).toContainText("Step 2 of");
  await expect(page.locator("#alternative-2")).toHaveAttribute("aria-pressed", "true");
  const historicalLabels = await boardLabels(page);
  expect(historicalLabels).not.toEqual(gameLabels);

  await releaseDelayedSearch(page);
  await expect(page.locator("#analysis-progress")).toHaveCount(0, { timeout: 30_000 });
  await expect(page.locator(".review-card")).toContainText("a3");
  await expect(page.locator("#line-explorer-title")).toHaveText("Before e4");
  await expect(page.locator("#alternative-2")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".line-explorer")).toContainText("Step 2 of");
  expect(await boardLabels(page)).toEqual(historicalLabels);

  await page.locator("#decision-back").click();
  await expect(page.locator(".line-explorer")).toHaveCount(0);
  expect(await boardLabels(page)).toEqual(gameLabels);
  expect(errors).toEqual([]);
});

test("document hiding removes obsolete coaching progress without completing analysis", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await beginDelayedCoaching(page);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.locator("#analysis-progress")).toHaveCount(0);
  await expect(page.locator(".move-chip")).toHaveCount(2);
  await releaseDelayedSearch(page);
  await expect(page.locator(".review-card")).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { searchControl: SearchControl }).searchControl.searches)).toEqual([
    "go depth 12 movetime 250",
    "go depth 14 movetime 400",
  ]);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect(errors).toEqual([]);
});
