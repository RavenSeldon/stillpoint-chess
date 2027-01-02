import { expect, test, type Page } from "@playwright/test";

// Observe the actual animation requests. Sampling a screenshot mid-slide is
// unreliable when a busy browser can finish the move between test actions.
async function recordSlides(page: Page) {
  const slides = await page.evaluateHandle(() => {
    const log: { square: string; dx: number; dy: number; ms: number }[] = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      const animation = animate.call(this, frames, options);
      if (this.matches(".board-grid .piece")) {
        const effect = animation.effect as KeyframeEffect;
        const start = new DOMMatrix(String(effect.getKeyframes()[0].transform));
        const target = this.parentElement!;
        const { width, height } = target.getBoundingClientRect();
        log.push({
          square: target.dataset.square!,
          dx: Math.round(start.m41 / width) || 0, dy: Math.round(start.m42 / height) || 0,
          ms: Number(effect.getTiming().duration),
        });
      }
      return animation;
    };
    return log;
  });
  return () => slides.evaluate(log => new Promise<typeof log>(resolve => requestAnimationFrame(() => resolve(log))));
}

test.use({ reducedMotion: "no-preference", viewport: { width: 390, height: 844 } });

test("slides follow board orientation and distance, with both castling pieces in sync", async ({ page }) => {
  await page.goto("/");
  await page.locator("[data-portal=pixy]").click();
  const read = await recordSlides(page);
  const at = (square: string) => page.locator(`#pixy-board [data-square="${square}"]`);
  await at("g4").click();
  await at("g5").click();
  await page.locator("#pixy-next").click();
  await at("h6").click();
  await at("h1").click();
  await page.locator("#pixy-next").click();
  await page.locator("#pixy-next").click();
  await at("e8").click();
  await at("g8").click();
  const slides = await read();
  expect(slides.map(({ square, dx, dy }) => [square, dx, dy])).toEqual([
    ["g5", 0, 1], ["h1", 0, 5], ["g8", 2, 0], ["f8", -2, 0],
  ]);
  const [short, long, king, rook] = slides;
  expect(short.ms).toBeGreaterThan(0);
  expect(long.ms).toBeGreaterThan(short.ms);
  expect(long.ms).toBeLessThan(170);
  expect(king.ms).toBe(rook.ms);
});

test("selection and a full board flip never replay the last move", async ({ page }) => {
  await page.goto("/");
  await page.locator("[data-portal=play]").click();
  const read = await recordSlides(page);
  await page.locator(".setup-details summary").click();
  await page.locator("#setup-text").fill("1. e4 e5 *");
  await page.locator("#load-setup").click();
  expect(await read()).toHaveLength(1);
  await page.locator("#board-mount [data-square=b1]").click();
  await page.locator("#flip-board").click();
  expect(await read()).toHaveLength(1);
});

test("system and app reduced motion both suppress slides", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.locator("[data-portal=pixy]").click();
  const read = await recordSlides(page);
  for (const system of [true, false]) {
    if (!system) {
      await page.locator("#pixy-reset").click();
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.evaluate(() => { document.body.dataset.motion = "reduce"; });
    }
    await page.locator("#pixy-board [data-square=g4]").click();
    await page.locator("#pixy-board [data-square=g7]").click();
    await expect(page.locator("#pixy-message")).toContainText("Qg7#");
    expect(await read()).toEqual([]);
  }
});
