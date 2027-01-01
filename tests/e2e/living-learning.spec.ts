import { test, expect, type Page } from "@playwright/test";

type StoredLearning = {
  id: string;
  key: string;
  outcome?: string;
  sessionId?: string;
  hintLevel?: number;
  novelty?: string;
  transferType?: string;
};

type StoredState = {
  learning: StoredLearning[];
  exposureTrackingStartedAt: number | null;
  exposures: Record<string, unknown>;
  activeAttempts: Record<string, { hintLevel: number; answerRevealed: boolean }>;
  blunders: Array<{ id: string; archived?: boolean; deferredUntil?: number }>;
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

async function updateState(page: Page, update: (state: StoredState) => void) {
  await expect(page.locator("main h1")).toBeVisible();
  await page.evaluate(async (source) => {
    const mutate = new Function("state", `(${source})(state)`) as (state: StoredState) => void;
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
    mutate(state);
    store.put(state, "current");
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    db.close();
  }, update.toString());
}

async function openBank(page: Page) {
  if (!page.url().startsWith("http")) await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.locator('.navigation [data-view="blunders"]').click();
  await expect(page.getByRole("heading", { name: "Blunder Bank", exact: true })).toBeVisible();
}

async function solveFoolsMate(page: Page) {
  await page.getByRole("textbox", { name: "Answer the blunder puzzle" }).fill("Qh4#");
  await page.locator("#blunder-move-form button").click();
}

test("graded hints survive navigation and reload with the same attempt", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await openBank(page);
  for (let level = 0; level < 3; level++) await page.locator("#blunder-hint").click();
  await expect(page.locator("#blunder-hint")).toHaveText("Hint 4 of 5");
  await expect(page.locator('[data-square="h4"]')).toHaveClass(/hint-highlight/);

  await page.locator('.navigation [data-view="path"]').click();
  await openBank(page);
  await expect(page.locator("#blunder-hint")).toHaveText("Hint 4 of 5");
  await page.reload({ waitUntil: "domcontentloaded" });
  await openBank(page);
  await expect(page.locator("#blunder-hint")).toHaveText("Hint 4 of 5");
  await expect(page.locator('[data-square="h4"]')).toHaveClass(/hint-highlight/);
  await expect.poll(async () => (await readState(page)).activeAttempts["blunder:example-0"]?.hintLevel).toBe(3);
});

test("duplicate answer submission records only one final learning event", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await openBank(page);
  await page.getByRole("textbox", { name: "Answer the blunder puzzle" }).fill("Qh4#");
  await page.locator("#blunder-move-form").evaluate((form) => {
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
  await expect(page.locator(".helper").first()).toContainText("Independent repair recorded");
  await expect(page.getByRole("textbox", { name: "Answer the blunder puzzle" })).toBeDisabled();
  await expect.poll(async () => (await readState(page)).learning.filter((event) => event.key === "example-0" && event.id.endsWith(":final")).length).toBe(1);
});

test("a wrong legal answer remains unsuccessful and a later solve is corrected", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await openBank(page);
  await page.getByRole("textbox", { name: "Answer the blunder puzzle" }).fill("Nc6");
  await page.locator("#blunder-move-form button").click();
  await expect(page.locator(".helper").first()).toContainText("misses the verified objective");
  await expect.poll(async () => (await readState(page)).learning.find((event) => event.key === "example-0")?.outcome).toBe("unsuccessful");

  await page.locator("#blunder-retry").click();
  await solveFoolsMate(page);
  await expect(page.locator(".helper").first()).toContainText("Corrected completion recorded");
  await expect.poll(async () => {
    const events = (await readState(page)).learning.filter((event) => event.key === "example-0" && event.id.endsWith(":final"));
    return events.map((event) => event.outcome).sort().join(",");
  }).toBe("corrected,unsuccessful");
  const events = (await readState(page)).learning.filter((event) => event.key === "example-0" && event.id.endsWith(":final"));
  expect(new Set(events.map((event) => event.sessionId)).size).toBe(2);
});

test("archive, restore, and three-day deferral preserve honest bank filters", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await openBank(page);
  await page.locator("#blunder-defer").click();
  await expect(page.locator('[data-bank-filter="due"]')).toHaveClass(/active/);
  await expect(page.locator('[data-blunder="example-0"]')).toHaveCount(0);

  await page.locator('[data-bank-filter="all"]').click();
  await page.locator('[data-blunder="example-0"]').click();
  await page.locator("#blunder-archive").click();
  await page.locator('[data-bank-filter="archived"]').click();
  await expect(page.locator('[data-blunder="example-0"]')).toBeVisible();
  await page.locator("#blunder-restore").click();
  await expect(page.getByRole("heading", { name: "No positions in this view" })).toBeVisible();
  await page.locator('[data-bank-filter="all"]').click();
  await expect(page.locator('[data-blunder="example-0"]')).toBeVisible();
  await expect.poll(async () => {
    const item = (await readState(page)).blunders.find((blunder) => blunder.id === "example-0");
    return Boolean(item && !item.archived && item.deferredUntil && item.deferredUntil > Date.now() + 2 * 86_400_000);
  }).toBe(true);
});

test("calculation position reveal survives reload and produces assisted evidence", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.locator('.navigation [data-view="visualize"]').click();
  await page.locator('[data-gym="calculation"]').click();
  await page.locator("#calculation-show").click();
  await expect(page.locator("#calculation-show")).toBeDisabled();
  await expect(page.locator('[data-square="c4"] .piece-image')).toHaveCount(1);
  await expect(page.locator('[data-square="f1"] .piece-image')).toHaveCount(0);
  await expect.poll(async () => (await readState(page)).activeAttempts["calculation:calc1"]?.hintLevel).toBe(1);

  await page.locator('.navigation [data-view="path"]').click();
  await page.locator('.navigation [data-view="visualize"]').click();
  await expect(page.locator("#calculation-show")).toBeDisabled();
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("main h1")).toBeVisible();
  await expect.poll(async () => (await readState(page)).activeAttempts["calculation:calc1"]?.hintLevel).toBe(1);
  await page.locator('.navigation [data-view="visualize"]').click();
  await page.locator('[data-gym="calculation"]').click();
  await expect(page.locator("#calculation-show")).toBeDisabled();
  await expect(page.locator('[data-square="c4"] .piece-image')).toHaveCount(1);
  await page.getByRole("textbox", { name: "Imagined continuation move" }).fill("Bc5");
  await page.locator("#calculation-form button").click();
  await expect(page.locator(".coach-box")).toContainText("Assisted completion recorded");
  await expect.poll(async () => {
    const event = (await readState(page)).learning.find((item) => item.key === "calc1" && item.id.endsWith(":final"));
    return event?.outcome === "assisted" && event.hintLevel === 1;
  }).toBe(true);
});

test("an exposed transfer candidate is labelled familiar, not observed-new", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await updateState(page, (state) => {
    const now = Date.now();
    for (const [index, fen] of [
      "r1bqk2r/pppp1ppp/2n5/2b1p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 1",
      "6k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1",
    ].entries()) {
      const id = fen.split(" ").slice(0, 4).join(" ");
      state.exposures[id] = { positionId: id, exerciseIds: [`seed-${index}`], sources: ["lesson"], firstSeenAt: now, lastSeenAt: now };
    }
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await openBank(page);
  await solveFoolsMate(page);
  await expect(page.getByText("Only familiar practice is available; it will not count as new-position transfer.")).toBeVisible();
  await page.getByRole("button", { name: "Practice the pattern" }).click();
  await expect(page.getByRole("heading", { name: "Pattern Practice", exact: true })).toBeVisible();
  await expect(page.getByText("No observed-new position is available. This is familiar practice, not a new-position transfer measurement.")).toBeVisible();
  await page.getByRole("textbox", { name: "Answer the transfer puzzle" }).fill("Qxf7#");
  await page.locator("#transfer-move-form button").click();
  await expect(page.locator(".panel")).toContainText("Independent familiar-position practice recorded; this is not a new-position transfer measurement.");
  await expect.poll(async () => {
    const event = (await readState(page)).learning.find((item) => item.key === "transfer:transfer-mate-1" && item.id.endsWith(":final"));
    return event?.novelty === "familiar" && event.transferType === "familiar-practice";
  }).toBe(true);
});

test("incomplete exposure history leaves transfer novelty unestablished", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await updateState(page, (state) => { state.exposureTrackingStartedAt = null; });
  await page.reload({ waitUntil: "domcontentloaded" });
  await openBank(page);
  await solveFoolsMate(page);
  await expect(page.getByText("A candidate is ready, but its novelty is unestablished.")).toBeVisible();
  await page.getByRole("button", { name: "Practice the pattern" }).click();
  await expect(page.getByRole("heading", { name: "Pattern Practice", exact: true })).toBeVisible();
  await expect(page.getByText(/Novelty is unestablished because earlier exposure history is incomplete/)).toBeVisible();
  await page.getByRole("textbox", { name: "Answer the transfer puzzle" }).fill("Qxf7#");
  await page.locator("#transfer-move-form button").click();
  await expect(page.locator(".panel")).toContainText("Solved independently; novelty remains unestablished, so this is not claimed as proven transfer.");
  await expect.poll(async () => {
    const event = (await readState(page)).learning.find((item) => item.key === "transfer:transfer-mate-1" && item.id.endsWith(":final"));
    return event?.novelty === "unestablished" && event.transferType === "cued-transfer";
  }).toBe(true);
});

test("master decisions hide spoilers and record board, typed and revealed moves distinctly", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.locator("[data-portal=masters]").click();
  await expect(page.locator("#master-select option")).toHaveCount(12);
  await page.locator("#master-select").selectOption("dubov-karjakin");
  await expect(page.locator("[data-master-ply]")).toHaveCount(75);
  await page.locator("#guess-mode").click();
  await expect(page.locator("[data-master-ply]")).toHaveCount(0);
  await expect(page.locator(".master-detail")).not.toContainText("exd6");
  await expect(page.locator("[data-moment]")).toHaveCount(4);
  await page.locator("[data-square=e5]").click();
  await page.locator("[data-square=d6]").click();
  await expect(page.locator(".coach-box")).toContainText("You found it. exd6");
  await expect(page.locator("[data-square=d5] img")).toHaveCount(0);
  await page.locator("#master-continue").click();
  await page.locator("#master-guess").fill("Qxg6");
  await page.locator("#master-guess").press("Enter");
  await expect(page.locator(".coach-box")).toContainText("You found it. Qxg6");
  await page.locator("#master-continue").click();
  await page.locator("#master-reveal").click();
  await expect(page.locator(".coach-box")).toContainText("Be5");
  await expect.poll(async () => {
    const { learning } = await readState(page);
    return learning.filter(a => a.key.startsWith("dubov-karjakin:")).map(a => a.outcome).sort();
  }).toEqual(["independent", "independent", "revealed"]);
  await page.locator("#master-continue").click();
  await page.locator("#master-reveal").click();
  await expect(page.locator("#master-continue")).toHaveText("Review the game");
  await page.locator("#master-continue").click();
  await page.locator("[data-master-ply='75']").click();
  await expect(page.locator(".selected-chip")).toContainText("Rd8");
  await expect(page.locator("#master-next")).toBeDisabled();
  await page.locator("#master-select").selectOption("carlsen-nakamura");
  await expect(page.locator("[data-master-ply]")).toHaveCount(103);
  await page.locator("#guess-mode").click();
  await page.locator("#master-select").selectOption("anand");
  await expect(page.locator(".master-detail")).toContainText("Black to move");
  await page.locator("#master-guess").fill("f5");
  await page.locator("#master-guess").press("Enter");
  await expect(page.locator(".coach-box")).toContainText("You found it. f5");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});
