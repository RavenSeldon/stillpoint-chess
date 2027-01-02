import { expect, test, type Page } from "@playwright/test";

// Observe the actual animation requests. Sampling a screenshot mid-slide is
// unreliable when a busy browser can finish the move between test actions.
async function recordSlides(page: Page) {
  const slides = await page.evaluateHandle(() => {
    const log: { square: string; dx: number; dy: number; ms: number; delay: number; easing: string }[] = [];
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
          delay: effect.getTiming().delay ?? 0,
          easing: effect.getTiming().easing ?? "",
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
  expect(short.ms).toBe(280);
  expect(long.ms).toBeGreaterThan(short.ms);
  expect(long.ms).toBeLessThanOrEqual(420);
  expect(king.ms).toBe(rook.ms);
});

test("opening drills give both pieces a full glide and Master Games keeps its quick pace", async ({ page }) => {
  await page.goto("/");
  await page.locator("nav [data-view=openings]").click();
  await page.locator("#drill-mode").click();
  const read = await recordSlides(page);
  await page.locator("#opening-move").fill("e4");
  await page.locator("#opening-move-form button").click();
  await expect(page.locator(".coach-box")).toContainText("Opponent played e5");
  const practice = await read();
  expect(practice.map(move => [move.square, move.ms])).toEqual([["e4", 310], ["e5", 310]]);

  await page.locator("nav [data-view=masters]").click();
  await page.locator("#master-next").click();
  const quick = (await read()).at(-1)!;
  expect(quick.ms).toBe(Math.min(158, Math.round(76 + 26 * Math.sqrt(Math.hypot(quick.dx, quick.dy)))));
  expect(quick.easing).not.toBe(practice[0].easing);
});

test("fast consecutive plies finish the previous slide without replaying it", async ({ page }) => {
  await page.goto("/");
  await page.locator("nav [data-view=openings]").click();
  const read = await recordSlides(page);
  // Advance twice in the same turn so the first grid is already gone on paint.
  await page.evaluate(() => {
    document.getElementById("opening-next")!.click();
    document.getElementById("opening-next")!.click();
  });
  const slides = await read();
  expect(slides.map(move => move.square)).toEqual(["e4", "e5"]);
  expect(slides[0].delay).toBeLessThanOrEqual(0);
  expect(slides[1].delay).toEqual(0);
});

test("a fast Stockfish reply leaves time to see the move in Zen", async ({ page }) => {
  await page.goto("/");
  await page.locator("[data-portal=play]").click();
  await page.locator("#coach-toggle").uncheck();
  await page.locator("#strength-choice").selectOption("1");
  const read = await recordSlides(page);
  await page.locator("[data-square=e2]").click();
  await page.locator("[data-square=e4]").click();
  await expect(page.locator(".move-chip")).toHaveCount(2);
  const slides = await read();
  expect(slides).toHaveLength(2);
  expect(slides[0]).toMatchObject({ square: "e4", ms: 310 });
  expect(slides[1].ms).toBeGreaterThanOrEqual(280);
  await page.locator("[data-replay='1']").click();
  expect((await read()).at(-1)).toMatchObject({ square: "e4", ms: 310 });
});

test("timed play applies an immediate reply during the glide and Zen can still be interrupted", async ({ page }) => {
  await page.goto("/");
  await page.locator("[data-portal=play]").click();
  await page.locator("#coach-toggle").uncheck();
  // An immediate legal answer lets the test check the state after microtasks
  // without depending on a CPU's engine speed or exact animation frame rate.
  await page.evaluate(() => {
    window.Worker = class extends EventTarget {
      onmessage?: (event: MessageEvent) => void;
      postMessage(command: string) {
        const data = command === "uci" ? "uciok" : command === "isready" ? "readyok"
          : command.startsWith("go ") ? "bestmove e7e5" : null;
        if (data) queueMicrotask(() => this.onmessage?.(new MessageEvent("message", { data })));
      }
      terminate() {}
    } as unknown as typeof Worker;
  });
  const playE4 = () => page.evaluate(async () => {
    document.querySelector<HTMLElement>("[data-square=e2]")!.click();
    document.querySelector<HTMLElement>("[data-square=e4]")!.click();
    await new Promise(resolve => setTimeout(resolve, 0));
    return document.querySelectorAll(".move-chip").length;
  });
  expect(await playE4()).toBe(1);
  await page.locator("#takeback").click();
  await page.locator("#time-choice").selectOption("3+2");
  expect(await playE4()).toBe(2);
  await expect(page.locator(".board-note")).toContainText("Engine played e5");
  await expect(page.locator(".board-topline")).toContainText("BLACK 3:02");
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
