import { expect, test } from "@playwright/test";

test("Red Light respects an existing palette and remembers quiet art separately", async ({ page }) => {
  const body = page.locator("body");
  await page.goto("/");
  await expect(page.locator(".red-hero")).toBeVisible();
  await expect(body).toHaveAttribute("data-theme", "redlight");
  await page.locator('.navigation [data-view="settings"]').click();
  await page.locator("#theme-select").selectOption("indigo");
  await expect(body).toHaveAttribute("data-theme", "indigo");
  await page.reload();
  await expect(page.locator(".red-title")).toHaveText("Neon Dao");
  await page.locator("#themes").click();
  await expect(page.locator('[data-world="indigo"]')).toHaveAttribute("aria-pressed", "true");
  await expect(body).toHaveAttribute("data-theme", "indigo");
  await page.locator('[data-world="redlight"]').click();
  await expect(body).toHaveAttribute("data-theme", "redlight");
  await page.locator("#quiet-art").click();
  await expect(body).toHaveAttribute("data-art", "quiet");
  await page.reload();
  await expect(body).toHaveAttribute("data-art", "quiet");
  await expect(body).toHaveAttribute("data-theme", "redlight");
  await page.locator("#quiet-art").click();
  await expect(body).not.toHaveAttribute("data-art", "quiet");
});

test("the three Today shortcuts open playable boards on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/");
  for (const room of ["play", "openings", "pixy"]) {
    await page.locator(`[data-portal="${room}"]`).click();
    const board = page.locator(room === "pixy" ? "#pixy-study" : "#board-mount");
    await expect(board.locator(".square")).toHaveCount(64);
    await expect(board.locator(".square").first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), room).toBe(true);
    await page.locator('.navigation [data-view="today"]').click();
  }
});

test("Pixy Studies accepts every mate, including special moves, without a timer", async ({ page }) => {
  await page.goto("/");
  await page.locator(".navigation [data-view=pixy]").click();
  const current = page.locator("#pixy-message");
  await page.locator("#pixy-hint").click();
  await expect(page.locator("#pixy-note")).not.toBeEmpty();
  await page.locator("#pixy-hint").click();
  await expect(current).toContainText("Solution");
  await page.locator("#pixy-reset").click();
  for (const [from, to, san] of [["g4","g7","Qg7#"], ["h6","h1","Rh1#"], ["d5","e7","Ne7#"],
    ["e8","g8","O-O#"], ["e5","d6","exd6#"], ["f7","f8","f8=N#"]]) {
    await page.locator(`#pixy-board [data-square="${from}"]`).click();
    await page.locator(`#pixy-board [data-square="${to}"]`).click();
    if (from === "f7") await page.locator('.promotion-choice[aria-label="Promote to knight"]').click();
    await expect(current).toHaveText("Checkmate · " + san);
    await page.locator("#pixy-next").click();
  }
  await expect(page.locator("#pixy-name")).toHaveText("Crescent");
});

test("an explicit PGN copy stays on the device and offers an export fallback", async ({ page }) => {
  await page.goto("/");
  await page.locator('[data-portal=play]').click();
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: {
      writeText: async (text: string) => { document.body.dataset.copied = text; }
    }});
  });
  await page.locator("#move-input").fill("e4");
  await page.locator("#move-form button").click();
  await expect(page.locator(".move-chip")).toHaveCount(2);
  await page.locator("#copy-pgn").click();
  await expect(page.locator("body")).toHaveAttribute("data-copied", /1\.\s*e4/);
  await expect(page.locator("#copy-status")).toHaveText("Game copied as PGN.");
  await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
  await page.locator("#copy-pgn").click();
  await expect(page.locator("#copy-status")).toContainText("Export PGN");
});
