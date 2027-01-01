import { test, expect, type Page } from "@playwright/test";

async function openPlay(page: Page) {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Play", exact: true }).click();
}

test("desktop play uses real Stockfish and produces a review", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openPlay(page);
  await expect(page.locator(".square")).toHaveCount(64);
  await expect(page.getByRole("heading", { name: "The Practice Board" })).toBeVisible();
  await expect(page.getByText(/Stockfish 19 Lite runs locally/)).toBeVisible();
  await page.getByRole("textbox", { name: "Enter move in algebraic notation" }).fill("e4");
  await page.locator("#move-form button").click();
  await expect(page.getByText(/Engine played/).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".move-chip")).toHaveCount(2);
  await expect(page.getByRole("heading", { name: "Your review" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("bundled worker completes UCI handshake and returns a legal bestmove", async ({ page }) => {
  await openPlay(page);
  const bestmove = await page.evaluate(async () => {
    const worker = new Worker("./engine/stockfish-19-lite-single.js");
    worker.postMessage("uci");
    const result = await new Promise<string>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("UCI timeout")), 20_000);
      worker.onmessage = (event) => {
        const line = String(event.data);
        if (line === "uciok") {
          worker.postMessage("position startpos");
          worker.postMessage("go depth 2");
        }
        const match = /^bestmove\s+(\S+)/.exec(line);
        if (match) { clearTimeout(timeout); resolve(match[1]); }
      };
      worker.onerror = (event) => { clearTimeout(timeout); reject(new Error(event.message)); };
    });
    worker.terminate();
    return result;
  });
  expect(bestmove).toMatch(/^[a-h][1-8][a-h][1-8][qrbn]?$/);
});

test("mobile training navigation and board remain within the viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPlay(page);
  await page.getByRole("button", { name: "Opening Dojo" }).click();
  await expect(page.getByRole("heading", { name: "Opening Dojo" })).toBeVisible();
  await page.locator("#drill-mode").click();
  await page.locator("#opening-move").fill("e4");
  await page.locator("#opening-move-form button").click();
  await page.getByRole("button", { name: "Visualization" }).click();
  await page.getByRole("button", { name: "Square Color" }).click();
  await page.getByRole("button", { name: "Dark square" }).click();
  await expect(page.locator(".mental-result")).toContainText("a1 is dark");
  const overflow = await page.locator("main").evaluate((element) => element.scrollWidth > element.clientWidth);
  expect(overflow).toBe(false);
});

test("piece artwork and visibility modes preserve the playable board", async ({ page }) => {
  await openPlay(page);
  await expect(page.locator(".square")).toHaveCount(64);
  await expect(page.locator(".piece-image")).toHaveCount(32);
  await expect.poll(() => page.locator(".piece-image").evaluateAll((images) => images.every((image) => {
    const piece = image as HTMLImageElement;
    return piece.complete && piece.naturalWidth > 0;
  }))).toBe(true);

  await page.locator("#blind-choice").selectOption("ghost");
  await expect(page.locator(".piece-image.ghost")).toHaveCount(32);
  await expect(page.locator(".piece-image.ghost").first()).toHaveCSS("opacity", "0.25");
  await page.locator("#blind-choice").selectOption("discs");
  await expect(page.locator(".piece.disc")).toHaveCount(32);
  await expect(page.locator(".piece-image")).toHaveCount(0);
  for (const square of ["e2", "e7"]) {
    const disc = page.locator(`[data-square="${square}"]`);
    await expect(disc).toHaveAccessibleName(`${square}, occupied`);
    await disc.click();
    await expect(disc).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".legal-target, .capture-target")).toHaveCount(0);
    await disc.press("Escape");
  }
  await page.locator("#blind-choice").selectOption("blindfold");
  await expect(page.locator(".piece")).toHaveCount(0);
  for (const square of ["e2", "e4"]) {
    const button = page.locator(`[data-square="${square}"]`);
    await expect(button).toHaveAccessibleName(square);
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".legal-target, .capture-target, .recent")).toHaveCount(0);
    await button.press("Escape");
  }
  await page.locator("#blind-choice").selectOption("standard");
  await expect(page.locator(".piece-image")).toHaveCount(32);
  await expect(page.getByRole("button", { name: "e2, White pawn", exact: true })).toBeVisible();
});

test("production app, engine, and training reload while offline", async ({ page, context }) => {
  await openPlay(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect(page.locator(".square")).toHaveCount(64);
  const engineCached = await page.evaluate(async () => Boolean(await caches.match("./engine/stockfish-19-lite-single.wasm")));
  expect(engineCached).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator(".square")).toHaveCount(64);
  await expect(page.locator(".piece-image")).toHaveCount(32);
  await expect.poll(() => page.locator(".piece-image").evaluateAll((images) => images.every((image) => {
    const piece = image as HTMLImageElement;
    const bounds = piece.getBoundingClientRect();
    return piece.complete && piece.naturalWidth > 0 && bounds.width > 0 && bounds.height > 0 && getComputedStyle(piece).visibility === "visible";
  }))).toBe(true);
  await page.locator("#coach-toggle").uncheck();
  await page.getByRole("textbox", { name: "Enter move in algebraic notation" }).fill("e4");
  await page.locator("#move-form button").click();
  await expect(page.getByText(/Engine played/).first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Visualization" }).click();
  await expect(page.getByRole("heading", { name: "Visualization Gym" })).toBeVisible();
  await context.setOffline(false);
});

test("learning path records distinct practice attempts and opens a recommendation", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openPlay(page);
  await page.getByRole("button", { name: "Visualization" }).click();
  await page.getByRole("button", { name: "Square Color" }).click();
  await page.getByRole("button", { name: "Dark square" }).click();
  await expect(page.locator(".mental-result")).toContainText("a1 is dark");
  await expect(page.getByRole("button", { name: "Dark square" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Light square" })).toBeDisabled();
  await page.getByRole("button", { name: "Next coordinate" }).click();
  const target = (await page.locator(".mental-surface h2").textContent())!.trim();
  const isLight = (target.charCodeAt(0) - 97 + Number(target[1])) % 2 === 0;
  await page.getByRole("button", { name: isLight ? "Light square" : "Dark square" }).click();
  await expect(page.locator(".mental-result")).toContainText(`Correct. ${target}`);

  await page.getByRole("button", { name: "Learning Path" }).click();
  await expect(page.getByRole("heading", { name: "Practice what matters next" })).toBeVisible();
  await expect(page.locator(".path-intro .metrics > div").first()).toContainText("2");
  await expect(page.locator(".activity-row")).toHaveCount(2);
  await expect(page.locator(".activity-row").last()).toContainText("Square Color · a1");
  await expect(page.locator(".skill-row").filter({ hasText: "Visualization" })).toContainText("Strength");
  await page.locator(".recommendation-card button").first().click();
  await expect(page.getByRole("heading", { name: "Visualization Gym" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("all six colour themes are distinct and a saved selection survives reload", async ({ page }) => {
  await openPlay(page);
  await expect(page.locator(".brand-symbol")).toHaveText("道");
  await expect(page.locator(".practice-line")).toHaveText("如實 · 道 · 愛 · 不二");
  expect(await page.evaluate(() => document.fonts.check('16px "Space Mono"'))).toBe(true);
  await page.getByRole("button", { name: "Data & Privacy" }).click();
  const select = page.locator("#theme-select");
  await expect(select.locator("option")).toHaveCount(6);
  await expect(select).toHaveValue("redlight");
  await expect(select.locator("option:checked")).toHaveText("Red Light");
  const backgrounds = new Set<string>();
  const expected = {
    redlight: "rgb(16, 9, 15)",
    indigo: "rgb(0, 0, 0)",
    paper: "rgb(241, 240, 237)",
    forest: "rgb(16, 27, 24)",
    ember: "rgb(246, 234, 217)",
    cosmos: "rgb(8, 21, 34)",
  };
  for (const [theme, colour] of Object.entries(expected)) {
    await select.selectOption(theme);
    await expect(page.locator("body")).toHaveAttribute("data-theme", theme);
    await expect(select).toHaveValue(theme);
    await expect(page.locator("body")).toHaveCSS("background-color", colour);
    backgrounds.add(colour);
  }
  expect(backgrounds.size).toBe(6);
  await page.reload();
  await page.getByRole("button", { name: "Data & Privacy" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-theme", "cosmos");
  await expect(page.locator("#theme-select")).toHaveValue("cosmos");
  await page.locator("#theme-select").selectOption("indigo");
  await expect(page.locator("#typography-select")).toHaveValue("fraunces");
  await expect(page.locator(".type-preview")).toHaveCSS("font-family", /Fraunces/);
  await page.locator("#typography-select").selectOption("mono");
  await expect(page.locator(".type-preview")).toHaveCSS("font-family", /Space Mono/);
  await page.reload();
  await page.getByRole("button", { name: "Data & Privacy" }).click();
  await expect(page.locator("#typography-select")).toHaveValue("mono");
  await expect(page.locator("body")).toHaveAttribute("data-typography", "mono");
  await page.locator("#typography-select").selectOption("fraunces");
  await expect(page.locator(".type-preview")).toHaveCSS("font-family", /Fraunces/);
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.fonts.check('16px "Fraunces"'))).toBe(true);
});

test("view motion, mobile tab centering, and reduced motion remain unobtrusive", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPlay(page);
  await page.getByRole("button", { name: "Visualization" }).click();
  await expect(page.locator("main")).toHaveClass(/view-enter/);
  const motion = await page.locator("main > *").first().evaluate((element) => getComputedStyle(element).animationName);
  expect(motion).toBe("view-in");

  await page.getByRole("button", { name: "Data & Privacy" }).click();
  await expect.poll(() => page.locator(".nav-link.active").evaluate((tab) => {
    const bounds = tab.getBoundingClientRect();
    const navigation = tab.closest("nav")!.getBoundingClientRect();
    return bounds.left >= navigation.left - 1 && bounds.right <= navigation.right + 1;
  })).toBe(true);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  expect(overflow).toBe(false);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "Learning Path" }).click();
  const reducedMotion = await page.locator("main > *").first().evaluate((element) => getComputedStyle(element).animationName);
  expect(reducedMotion).toBe("none");
});

test("recent practice survives navigation and reload with its settings", async ({ page }) => {
  const recoveryKey = "stillpoint.practice-recovery.v1";
  await openPlay(page);
  await page.locator("#coach-toggle").uncheck();
  await page.locator("#strength-choice").selectOption("2");
  await page.getByRole("textbox", { name: "Enter move in algebraic notation" }).fill("e4");
  await page.locator("#move-form button").click();
  await expect(page.getByText(/Engine played/).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".move-chip")).toHaveCount(2);
  await page.locator("#flip-board").click();
  await page.getByRole("button", { name: "Learning Path" }).click();
  await expect(page.getByRole("heading", { name: "Practice what matters next" })).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), recoveryKey)).not.toBeNull();

  await page.reload();
  await expect(page.locator(".board-note")).toContainText("Recovered recent practice");
  await expect(page.locator(".move-chip")).toHaveCount(2);
  await expect(page.locator("#side-choice")).toHaveValue("w");
  await expect(page.locator("#strength-choice")).toHaveValue("2");
  await expect(page.locator("#coach-toggle")).not.toBeChecked();
  await expect(page.locator(".square").first()).toHaveAttribute("aria-label", /h1/);
  await expect(page.getByText(/Recent practice is recoverable for 10 minutes/)).toBeVisible();

  await page.reload();
  await expect(page.locator(".move-chip")).toHaveCount(2);
  await expect(page.locator(".board-note")).not.toContainText("Recovered recent practice · Recovered recent practice");
});

test("an expired practice snapshot is removed instead of restored", async ({ page }) => {
  const recoveryKey = "stillpoint.practice-recovery.v1";
  await page.addInitScript(({ key }) => {
    localStorage.setItem(key, JSON.stringify({
      version: 1,
      savedAt: Date.now() - 10 * 60 * 1000 - 1,
      pgn: "1. e4 e5",
      fen: "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2",
      player: "w",
      orientation: "w",
      gameResult: null,
      gameSaved: false,
      selectedTime: "zen",
      clocks: [0, 0],
      increment: 0,
      coach: false,
      status: "Engine played e5",
      depth: 2,
    }));
  }, { key: recoveryKey });
  await openPlay(page);
  await expect(page.locator(".square")).toHaveCount(64);
  await expect(page.locator(".move-chip")).toHaveCount(0);
  await expect(page.locator(".board-note")).toContainText("Ready for a new game");
  await expect(page.locator(".board-note")).not.toContainText("Recovered recent practice");
  expect(await page.evaluate((key) => localStorage.getItem(key), recoveryKey)).toBeNull();
});

test("first-game guidance plays a real move and preserves both sides' explanations", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openPlay(page);
  await expect(page.getByRole("heading", { name: "Your first move is enough" })).toBeVisible();
  await page.getByRole("button", { name: "Try 1. e4", exact: true }).click();
  await expect(page.getByText(/Engine played/).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".move-chip")).toHaveCount(2);
  await expect(page.locator(".move-lesson").filter({ hasText: "e4: pawn from e2 to e4" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your last move" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Opponent’s last move" })).toBeVisible();
  await expect(page.locator(".coach-preferred")).toContainText("Stockfish preferred it at this search depth");
  await expect(page.getByRole("heading", { name: "Your first move is enough" })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("guidance dismissal persists without disabling play and can be reversed", async ({ page }) => {
  await openPlay(page);
  await page.getByRole("button", { name: "Hide guidance", exact: true }).click();
  await expect(page.locator(".beginner-guide")).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Enter move in algebraic notation" })).toBeEnabled();
  await page.getByRole("textbox", { name: "Enter move in algebraic notation" }).fill("e4");
  await page.locator("#move-form button").click();
  await expect(page.getByText(/Engine played/).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".move-lesson")).toHaveCount(0);
  await expect(page.locator(".coach-preferred")).toHaveCount(0);
  await expect(page.locator(".coach-box").filter({ hasText: "Preferred" })).toBeVisible();

  await page.getByRole("button", { name: "Data & Privacy" }).click();
  await expect(page.locator("#setting-guidance")).not.toBeChecked();
  await page.reload();
  await page.getByRole("button", { name: "Data & Privacy" }).click();
  await expect(page.locator("#setting-guidance")).not.toBeChecked();
  await page.locator("#setting-guidance").check();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "New game", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your first move is enough" })).toBeVisible();
});

test("opening recall explains correct moves and revealed repertoire answers", async ({ page }) => {
  await openPlay(page);
  await page.getByRole("button", { name: "Opening Dojo" }).click();
  await page.locator("#drill-mode").click();
  await page.locator("#opening-move").fill("e4");
  await page.locator("#opening-move-form button").click();
  await expect(page.locator(".coach-box")).toContainText("Correct: e4");
  await expect(page.locator(".move-purpose")).toContainText("opens diagonals for the queen and the f1 bishop");
  await expect(page.locator(".coach-box")).toContainText("Opponent played e5");
  await page.getByRole("button", { name: "Reveal & explain" }).click();
  await expect(page.locator(".coach-box")).toContainText("Try Nf3");
  await expect(page.locator(".coach-box")).toContainText("attacks e5");
});

test("starter Blunder Bank is nonjudgmental and reveals a concrete mate lesson", async ({ page }) => {
  await openPlay(page);
  await page.getByRole("button", { name: "Blunder Bank" }).click();
  await expect(page.getByText("This is a practice pattern, not one of your mistakes. Find checkmate in one move.")).toBeVisible();
  for (let level = 0; level < 5; level++) await page.locator("#blunder-hint").click();
  await expect(page.locator(".move-reading")).toContainText("Qh4#: queen from d8 to h4");
  await expect(page.locator(".move-purpose")).toContainText("White’s f- and g-pawn advances have exposed the king");
  await expect(page.locator(".move-lesson ul")).toContainText("Checkmate:");
});

test("an independent blunder repair offers a verified transfer test", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openPlay(page);
  await page.getByRole("button", { name: "Blunder Bank" }).click();
  await page.getByRole("textbox", { name: "Answer the blunder puzzle" }).fill("Qh4#");
  await page.locator("#blunder-move-form button").click();
  await expect(page.getByRole("button", { name: "Start transfer test" })).toBeVisible();
  await page.getByRole("button", { name: "Start transfer test" }).click();
  await expect(page.getByRole("heading", { name: "Transfer Test", exact: true })).toBeVisible();
  await page.getByRole("textbox", { name: "Answer the transfer puzzle" }).fill("Qxf7#");
  await page.locator("#transfer-move-form button").click();
  await expect(page.locator(".panel")).toContainText("Independent transfer is confirmed in this observed-new position.");
  await page.getByRole("button", { name: "Back to Blunder Bank" }).click();
  await expect(page.getByRole("heading", { name: "Blunder Bank" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("mobile onboarding and move lessons avoid horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPlay(page);
  await expect(page.locator(".beginner-guide")).toBeVisible();
  await page.getByRole("button", { name: "Try 1. e4", exact: true }).click();
  await expect(page.getByText(/Engine played/).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".move-lesson").filter({ hasText: "e4: pawn from e2 to e4" })).toBeVisible();
  const overflow = await page.evaluate(() => ({
    document: document.documentElement.scrollWidth > innerWidth,
    main: document.querySelector("main")!.scrollWidth > document.querySelector("main")!.clientWidth,
  }));
  expect(overflow).toEqual({ document: false, main: false });
});

test("Chinese lessons, larger text, reduced motion, and skip link persist accessibly", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPlay(page);
  await page.locator(".skip-link").focus();
  await expect(page.locator(".skip-link")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main-content")).toBeFocused();

  await page.locator("#guide-language").selectOption("zh");
  await expect(page.getByRole("heading", { name: "走出第一步，就已经开始了" })).toBeVisible();
  await expect(page.locator(".beginner-guide")).toHaveAttribute("lang", "zh-CN");
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
  await page.locator('[data-view="settings"]').click();
  await expect(page.locator("#language-select")).toHaveValue("zh");
  await page.locator("#setting-large-text").check();
  await page.locator("#setting-reduce-motion").check();
  await expect(page.locator("body")).toHaveAttribute("data-text-size", "large");
  await expect(page.locator("body")).toHaveAttribute("data-motion", "reduce");
  await expect.poll(() => page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("zen-chess-lab", 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const state = await new Promise<{ settings?: { language: string; largeText: boolean; reduceMotion: boolean } }>((resolve, reject) => {
      const request = db.transaction("state", "readonly").objectStore("state").get("current");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return state.settings?.language === "zh" && state.settings.largeText && state.settings.reduceMotion;
  })).toBe(true);
  await page.reload();
  await page.locator('[data-view="settings"]').click();
  await expect(page.locator("#language-select")).toHaveValue("zh");
  await expect(page.locator("#setting-large-text")).toBeChecked();
  await expect(page.locator("#setting-reduce-motion")).toBeChecked();

  await page.locator('[data-view="play"]').click();
  await expect(page.getByRole("heading", { name: "走出第一步，就已经开始了" })).toBeVisible();
  const motion = await page.locator("main > *").first().evaluate((element) => getComputedStyle(element).animationName);
  expect(motion).toBe("none");
  await page.getByRole("button", { name: "试试 1. e4", exact: true }).click();
  await expect(page.getByText(/引擎走出了/).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".move-lesson").filter({ hasText: "e4：兵从 e2 到 e4" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  expect(overflow).toBe(false);
});

test("French and Dutch teaching persist and fit a mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPlay(page);
  await expect(page.locator("#guide-language")).toHaveValue("en");
  await expect(page.locator("#guide-language option")).toHaveCount(4);
  expect(await page.locator("#guide-language").evaluate((select: HTMLSelectElement) => Array.from(select.options, (option) => option.value))).toEqual(["en", "zh", "fr", "nl"]);

  await page.locator("#guide-language").selectOption("fr");
  await expect(page.getByRole("heading", { name: "Votre premier coup suffit" })).toBeVisible();
  await expect(page.locator(".beginner-guide")).toHaveAttribute("lang", "fr");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);

  await page.locator('[data-view="blunders"]').click();
  for (let level = 0; level < 5; level++) await page.locator("#blunder-hint").click();
  await expect(page.locator(".move-purpose")).toContainText("La dame rejoint h4 par la diagonale");

  await page.locator('[data-view="settings"]').click();
  await page.locator("#language-select").selectOption("nl");
  await expect(page.locator("html")).toHaveAttribute("lang", "nl");
  await page.locator('[data-view="blunders"]').click();
  await expect(page.locator(".move-purpose")).toContainText("De dame gaat via de diagonaal naar h4");

  await page.locator('[data-view="settings"]').click();
  await expect(page.locator("#language-select")).toHaveValue("nl");
  await expect.poll(() => page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("zen-chess-lab", 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const state = await new Promise<{ settings?: { language: string } }>((resolve, reject) => {
      const request = db.transaction("state", "readonly").objectStore("state").get("current");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return state.settings?.language === "nl";
  })).toBe(true);
  await page.reload();
  await page.locator('[data-view="settings"]').click();
  await expect(page.locator("#language-select")).toHaveValue("nl");
  await page.locator('[data-view="play"]').click();
  await expect(page.getByRole("heading", { name: "Je eerste zet is genoeg" })).toBeVisible();
  await expect(page.locator(".beginner-guide")).toHaveAttribute("lang", "nl");
  await expect(page.locator("html")).toHaveAttribute("lang", "nl");
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
});

test("Today opens a real recommendation and resumes an unfinished practice", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "One useful move is enough." })).toBeVisible();
  await expect(page.locator(".today-focus .btn.primary")).toHaveCount(1);
  await expect(page.locator("#today-start")).toHaveText("Begin this practice");
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);

  await page.locator("#today-goal").selectOption("play");
  await page.locator("#today-duration").selectOption("5");
  await page.locator("#today-start").click();
  await expect(page.getByRole("heading", { name: "The Practice Board" })).toBeVisible();
  await page.getByRole("button", { name: "Try 1. e4", exact: true }).click();
  await expect(page.getByText(/Engine played/).first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Today", exact: true }).click();
  await expect(page.locator("#today-focus-title")).toHaveText("A focused free game");
  await page.locator("#today-start").click();
  await expect(page.locator(".move-chip")).toHaveCount(2);
  await expect(page.getByText(/Engine played/).first()).toBeVisible();
});

test("simulated Android installation reports prompts and confirmation honestly", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (Linux; Android 16) Chrome/156.0.0.0 Mobile Safari/537.36" });
  });
  await openPlay(page);
  await page.getByRole("button", { name: "Data & Privacy" }).click();
  await expect(page.locator(".install-check")).toHaveCount(4);
  await expect(page.locator(".install-check").filter({ hasText: "Secure context" })).toContainText("Ready");
  await expect(page.locator(".install-check").filter({ hasText: "Manifest link" })).toContainText("Found");
  await expect(page.locator(".install-check").filter({ hasText: "Offline assets" })).toContainText("Ready");
  await expect(page.locator(".install-check").filter({ hasText: "Browser install prompt" })).toContainText("Not offered");
  await expect(page.locator(".install-panel")).toContainText("On Android Chrome");
  await expect(page.locator("#install-app")).toHaveCount(0);

  await page.evaluate(() => {
    const event = new Event("beforeinstallprompt", { cancelable: true });
    Object.assign(event, {
      prompt: async () => undefined,
      userChoice: Promise.resolve({ outcome: "accepted" }),
    });
    window.dispatchEvent(event);
  });
  await expect(page.locator("#install-app")).toBeVisible();
  await expect(page.locator(".install-check").filter({ hasText: "Browser install prompt" })).toContainText("Available");
  await page.locator("#install-app").click();
  await expect(page.locator(".install-result")).toContainText("Installation accepted");
  await expect(page.locator(".install-result")).toContainText("Waiting for the browser");
  await expect(page.locator(".install-state")).toHaveText("Browser tab");

  await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  await expect(page.locator(".install-result")).toContainText("Installed. Stillpoint can now open from your app launcher.");
  await expect(page.locator(".install-state")).toHaveText("Installed app");
  await expect(page.locator(".install-check").filter({ hasText: "Browser install prompt" })).toContainText("Not needed");
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  expect(errors).toEqual([]);
});

test("Learning Path measures independent recall, retention, and transfer honestly", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Learning Path", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Is it sticking?" })).toBeVisible();
  // A fresh profile shows honest empty states, not fabricated numbers.
  await expect(page.locator(".evidence-metrics")).toContainText("Independent recall");
  await expect(page.locator(".evidence-metrics")).toContainText("Delayed retention");
  await expect(page.locator(".evidence-metrics")).toContainText("Transfer");
  await expect(page.getByText("Recall evidence appears after opening rehearsal or pattern repair.")).toBeVisible();
  await expect(page.getByText("Transfer tests appear after an independent repair with a verified pattern.")).toBeVisible();

  // Seed recorded evidence: one independent opening recall, one assisted,
  // one delayed independent repair of a personal mistake, one transfer success.
  await page.evaluate(() => {
    const DAY = 86_400_000;
    const now = Date.now();
    return new Promise<void>((resolve, reject) => {
      const open = indexedDB.open("zen-chess-lab", 1);
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const read = db.transaction("state", "readonly").objectStore("state").get("current");
        read.onerror = () => reject(read.error);
        read.onsuccess = () => {
          const state = read.result;
          state.blunders.push({ id: "own", fen: "6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1", bad: "Re2", best: "Re8#", solved: 1, starter: false, title: "Back-rank lesson", timestamp: now - 5 * DAY, intervalDays: 3, nextDueTimestamp: now - DAY });
          state.learning.push(
            { id: "e1", area: "openings", correct: true, key: "italian", timestamp: now - DAY, outcome: "independent" },
            { id: "e2", area: "openings", correct: true, key: "french#assisted", timestamp: now - DAY, outcome: "assisted" },
            { id: "e3", area: "tactics", correct: true, key: "own", timestamp: now - 2 * DAY, outcome: "independent" },
            { id: "e4", area: "tactics", correct: true, key: "transfer:fork", timestamp: now - DAY, outcome: "independent", novelty: "new", transferType: "cued-transfer", demonstratedPattern: "fork" },
          );
          const tx = db.transaction("state", "readwrite");
          tx.objectStore("state").put(state, "current");
          tx.oncomplete = () => { db.close(); resolve(); };
          tx.onerror = () => reject(tx.error);
        };
      };
    });
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Learning Path", exact: true }).click();
  const metrics = page.locator(".evidence-metrics");
  await expect(metrics).toContainText("2/3"); // independent recall: italian + own repair; french assisted
  await expect(metrics).toContainText("1/1"); // delayed retention and transfer
  await expect(page.getByText(/used a hint and is counted separately/)).toBeVisible();
});

test("language switching translates the full interface and training content", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.locator('[data-view="settings"]').click();

  const preview = page.locator(".language-preview");
  await expect(preview).toHaveAttribute("lang", "en");
  await expect(preview).toContainText("Your first move is enough");
  await page.locator("#language-select").selectOption("zh");
  await expect(preview).toHaveAttribute("lang", "zh-CN");
  await expect(preview).toContainText("走出第一步，就已经开始了");
  await expect(page.locator("main")).toContainText("语言选择覆盖完整界面、训练内容、反馈与无障碍标签");
  await expect(page.locator("#live")).toContainText("简体中文");
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");

  await page.locator('[data-view="play"]').click();
  await expect(page.getByRole("heading", { name: "走出第一步，就已经开始了" })).toBeVisible();
  await expect(page.locator(".board-topline")).toContainText("你 · 白方");
  await expect(page.locator(".board-topline")).toContainText("禅 / 无时钟");
});
