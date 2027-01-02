import { expect, test, type Page } from "@playwright/test";

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

async function traceOpponent(page: Page) {
  await page.addInitScript(() => {
    const searches: string[] = [];
    Object.assign(window, { searches });
    window.Worker = class extends Worker {
      postMessage(message: string) {
        if (message.startsWith("go ")) searches.push(message);
        super.postMessage(message);
      }
    };
  });
}

async function searches(page: Page) {
  return page.evaluate(() => (window as unknown as { searches: string[] }).searches);
}

test("returning to a drill preview leaves the paused practice game alone", async ({ page }) => {
  await page.goto("/");
  await page.locator("[data-portal=play]").tap();
  const starts = await page.evaluate(() => {
    let count = 0;
    window.Worker = class extends Worker {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        count++;
      }
    };
    const click = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();
    click("[data-square=e2]");
    click("[data-square=e4]");
    click(".nav-link[data-view=endgames]");
    for (const value of [true, false]) {
      Object.defineProperty(document, "hidden", { configurable: true, value });
      document.dispatchEvent(new Event("visibilitychange"));
    }
    return count;
  });
  expect(starts).toBe(1);
  await expect(page.locator("#start-endgame")).toBeVisible();
  await page.locator(".nav-link[data-view=play]").evaluate((el: HTMLElement) => el.click());
  await expect(page.locator(".move-chip")).toHaveCount(2);
  await expect(page.locator(".board-note")).toContainText("Engine played");
});

test("touch play keeps its shell and opponent, with analysis on demand", async ({ page }) => {
  await traceOpponent(page);
  await page.goto("/");
  await page.locator("[data-portal=play]").tap();
  const coach = page.locator("#coach-toggle");
  await expect(coach).not.toBeChecked();
  await expect(page.locator("#play-feedback")).toContainText("save power");
  const controls = await page.evaluateHandle(() =>
    Array.from(document.querySelectorAll(".app-shell, ben-music, #move-input, #strength-choice")));
  await page.locator("[data-square=e2]").tap();
  await page.locator("[data-square=e4]").tap();
  await expect(page.locator(".move-chip")).toHaveCount(2);
  await expect(page.locator(".move-lesson").first()).toBeVisible();
  await expect(page.locator("#analysis-progress")).toHaveCount(0);
  expect(await controls.evaluate(nodes => nodes.length === 4 && nodes.every(node => node.isConnected))).toBe(true);
  expect(await searches(page)).toEqual(["go depth 12 movetime 250"]);
  await controls.dispose();
  await coach.check();
  // An explicit device choice also survives beyond the recovery window.
  await page.locator('.nav-link[data-view="today"]').evaluate((el: HTMLElement) => el.click());
  await page.evaluate(() => localStorage.removeItem("stillpoint.practice-recovery.v1"));
  await page.reload();
  await page.locator("[data-portal=play]").tap();
  await expect(coach).toBeChecked();
});

test("hidden recovery waits for visibility and starts a single reply", async ({ page }) => {
  await traceOpponent(page);
  await page.addInitScript(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    localStorage.setItem("stillpoint.practice-recovery.v1", JSON.stringify({
      version: 1, savedAt: Date.now(), pgn: "1. e4 *",
      fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
      player: "w", orientation: "w", gameResult: null, gameSaved: false,
      selectedTime: "3+2", clocks: [182, 180], increment: 2, coach: false,
      status: "You played e4", depth: 3,
    }));
  });
  await page.goto("/");
  await expect(page.locator(".board-note")).toContainText("Recovered recent practice");
  await expect(page.locator(".move-chip")).toHaveCount(1);
  expect(await searches(page)).toEqual([]);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.locator(".move-chip")).toHaveCount(2);
  expect(await searches(page)).toEqual(["go depth 12 movetime 250"]);
});
