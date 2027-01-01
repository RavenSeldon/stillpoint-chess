import { expect, test } from "@playwright/test";

test("all six worlds have four distinct, decodable scenes offline", async ({ page, context }) => {
  await page.goto("/");
  await page.locator(".red-hero").waitFor();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await context.setOffline(true);
  await page.reload();
  const scenes = new Set<string>();
  const names = { redlight: "Red Light", indigo: "Neon Dao", paper: "Lavender Paper",
    forest: "Forest Quiet", ember: "Ember Study", cosmos: "Cosmic Aletheia" };
  for (const [id, name] of Object.entries(names)) {
    await page.locator("#themes").click();
    await page.locator(`[data-world=${id}]`).click();
    await expect(page.locator(".world-dialog")).toHaveCount(0);
    await expect(page.locator(".red-title")).toHaveText(name);
    await expect(page.locator(".red-hero [role=img]")).toHaveAccessibleName(/.+/);
    const urls = await page.locator(".red-hero, .red-portal").evaluateAll(elements =>
      Promise.all(elements.map(async el => {
        const image = new Image();
        const source = getComputedStyle(el, "::before").backgroundImage.match(/url\(["']?([^"')]+)["']?\)/)?.[1];
        if (!source || !await caches.match(source)) throw new Error("Missing offline scene: " + source);
        image.src = source;
        await image.decode();
        if (image.naturalWidth < 1000) throw new Error("Unexpected panorama width: " + source);
        return image.src;
      })));
    expect(urls).toHaveLength(4);
    urls.forEach(url => scenes.add(url));
  }
  expect(scenes.size).toBe(24);
});

test("a selected pawn and the live board survive a theme change", async ({ page }) => {
  await page.goto("/");
  await page.locator("[data-portal=play]").click();
  const pawn = page.locator('#board-mount [data-square="e2"]');
  await pawn.click();
  await expect(pawn).toHaveAttribute("aria-pressed", "true");
  const original = await pawn.elementHandle();
  await page.locator("#themes").click();
  await page.locator("[data-world=cosmos]").click();
  await expect(page.locator("#themes")).toBeFocused();
  await expect(page.locator("body")).toHaveAttribute("data-theme", "cosmos");
  expect(await original.evaluate(el => el.isConnected)).toBe(true);
  await expect(pawn).toHaveAttribute("aria-pressed", "true");
  await page.locator('#board-mount [data-square="e4"]').click();
  await expect(page.locator("#board-mount [data-square=e4]")).toHaveAccessibleName("e4, White pawn");
});

test("comfort controls persist and quiet mode also hides chooser images", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 600 });
  await page.goto("/");
  await page.locator("#themes").click();
  const panel = page.locator(".world-dialog");
  await expect(panel).toHaveAccessibleName("Choose a theme");
  const forest = panel.locator("[data-world=forest]");
  await expect(forest).toHaveAccessibleDescription(/white stag/);
  for (const key of ["quiet", "largeText", "reduceMotion"]) await panel.locator(`[name=${key}]`).check();
  await panel.locator("summary").click();
  await expect(panel.locator("details p")).toContainText("Tab");
  await panel.locator("[data-world=forest]").click();
  await expect(page.locator(".red-title")).toHaveText("Forest Quiet");
  await page.reload();
  const body = page.locator("body");
  await expect(body).toHaveAttribute("data-theme", "forest");
  await expect(body).toHaveAttribute("data-motion", "reduce");
  await expect(body).toHaveAttribute("data-text-size", "large");
  await expect(body).toHaveAttribute("data-art", "quiet");
  await expect(page.locator(".red-hero [role=img]")).toHaveCount(0);
  expect(await page.locator(".red-hero, .red-portal").evaluateAll(elements =>
    elements.every(el => getComputedStyle(el, "::before").display === "none"))).toBe(true);
  await page.locator("#themes").click();
  await expect(panel.locator(".world-picture:visible")).toHaveCount(0);
  await expect(forest).toHaveAccessibleDescription("");
  await expect(panel.locator("button[aria-pressed=true]")).toHaveText("Forest Quiet");
  await page.keyboard.press("Escape");
  await expect(page.locator("#themes")).toBeFocused();
});

test("translated theme chooser fits a small screen with larger text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 600 });
  await page.goto("/");
  await page.locator("nav [data-view=settings]").click();
  await page.locator("#setting-large-text").check();
  for (const [lang, caption] of [["en", "Themes"], ["fr", "Thèmes"], ["nl", "Thema’s"], ["zh", "主题"]]) {
    await page.locator("#language-select").selectOption(lang);
    await expect(page.locator("#themes")).toHaveAccessibleName(caption);
    await page.locator("#themes").click();
    const panel = page.locator(".world-dialog");
    await panel.locator("summary").click();
    await expect(panel.locator("[data-world]")).toHaveCount(6);
    expect(await panel.evaluate(el => [el, ...el.querySelectorAll("button, label, p")].every(
      node => node.scrollWidth <= node.clientWidth + 1)), lang).toBe(true);
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
  }
});

test("browsing moves respects the player's visibility exercise", async ({ page }) => {
  await page.goto("/");
  await page.locator("[data-portal=play]").click();
  await page.locator("#move-input").fill("e4");
  await page.locator("#move-form button").click();
  await expect(page.locator("[data-replay]")).toHaveCount(2);
  for (const mode of ["discs", "blindfold"]) {
    await page.locator("#blind-choice").selectOption(mode);
    await page.locator("[data-replay='1']").click();
    const board = page.locator("#board-mount");
    await expect(board.locator(".piece-image")).toHaveCount(0);
    await expect(board.locator(".disc")).toHaveCount(mode === "discs" ? 32 : 0);
    await expect(board.locator("[data-square=e4]")).toHaveAccessibleName(mode === "discs" ? "e4, occupied" : "e4");
  }
});
