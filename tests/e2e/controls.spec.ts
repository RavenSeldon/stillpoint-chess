import { expect, test } from "@playwright/test";

test("study controls retain keyboard focus and distinguish current, pressed and disabled", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.locator("[data-portal=masters]").click();
  await expect(page.locator("#study-mode")).toHaveAttribute("aria-pressed", "true");
  const previous = page.locator("#master-prev");
  await expect(previous).toBeDisabled();
  await previous.hover({ force: true });
  await expect(previous).toHaveCSS("border-top-style", "dashed");
  await expect(previous).toHaveCSS("transform", "none");

  const move = page.locator('[data-master-ply="4"]');
  await move.focus();
  await page.keyboard.press("Enter");
  await expect(move).toBeFocused();
  await expect(move).toHaveAttribute("aria-current", "step");
  await expect(move).toHaveCSS("outline-style", "solid");
  await expect(previous).toBeEnabled();
  await previous.click();
  await expect(page.locator("[data-master-ply][aria-current=step]")).toHaveAttribute("data-master-ply", "3");
  await page.locator("#guess-mode").click();
  await expect(page.locator("#guess-mode")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#study-mode")).toHaveAttribute("aria-pressed", "false");

  await page.locator("nav [data-view=blunders]").click();
  const all = page.locator("[data-bank-filter=all]");
  await all.focus();
  await page.keyboard.press("Space");
  await expect(all).toBeFocused();
  await expect(all).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".bank-item[aria-pressed=true]")).toHaveCount(1);
});

test("the six palettes keep primary labels legible, with and without art", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const play = page.getByRole("button", { name: "Free practice", exact: true });
  await expect(play).toBeVisible();
  await expect(page.locator("#today-start svg")).toHaveAttribute("aria-hidden", "true");
  for (const theme of ["redlight", "indigo", "paper", "forest", "ember", "cosmos"]) {
    for (const art of ["full", "quiet"]) {
      const result = await play.evaluate((button, [theme, art]) => {
        document.body.dataset.theme = theme;
        document.body.dataset.art = art;
        const style = getComputedStyle(button);
        // Read the two computed endpoints of the linear fill under the label.
        // The radial ornament sits to its right, around the arrow.
        const stops = style.backgroundImage === "none" ? [style.backgroundColor]
          : style.backgroundImage.split("linear-gradient(").pop()!.match(/rgb\([^)]+\)/g) || [];
        function luminance(rgb: string) {
          const [r, g, b] = rgb.match(/\d+/g)!.slice(0, 3).map(channel => {
            const v = Number(channel) / 255;
            return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
          });
          return .2126 * r + .7152 * g + .0722 * b;
        }
        const ink = luminance(style.color);
        return stops.map(stop => {
          const value = luminance(stop);
          return (Math.max(ink, value) + .05) / (Math.min(ink, value) + .05);
        });
      }, [theme, art]);
      expect(result, theme + " " + art).toHaveLength(art === "full" ? 2 : 1);
      expect(Math.min(...result), theme + " " + art).toBeGreaterThanOrEqual(4.5);
    }
  }
});

test("keyboard focus on the hidden file input is visible on its import button", async ({ page, browserName }) => {
  if (browserName === "chromium") await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/");
  await page.locator("nav [data-view=settings]").click();
  await page.locator("#export-backup").focus();
  await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
  await expect(page.locator("#import-backup")).toBeFocused();
  await expect(page.locator("label[for=import-backup]")).toHaveCSS("outline-style", "solid");
});

test.describe("phone controls", () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 812 } });

  test("the music key, the shortest filter and notation have full tap targets", async ({ page }) => {
    await page.goto("/");
    for (const selector of ["ben-music button", "#all-rooms", "#themes", "#quiet-art",
      "[data-bank-filter=all]", '[data-master-ply="2"]']) {
      if (selector.startsWith("[data-")) {
        await page.locator("#all-rooms").tap();
        await page.locator(selector.includes("filter") ? "nav [data-view=blunders]" : "nav [data-view=masters]").tap();
      }
      const key = page.locator(selector);
      await expect(key).toBeVisible();
      const bounds = await key.boundingBox();
      expect(Math.min(bounds!.width, bounds!.height), selector).toBeGreaterThanOrEqual(44);
    }
  });
});

test("completing an offline status update cannot swallow a Play click in Settings", async ({ page }) => {
  await page.goto("/");
  await page.locator("nav [data-view=settings]").click();
  await page.locator("#language-select").selectOption("zh");
  const play = page.locator("nav [data-view=play]");
  // Deliver the same status refresh as a connection change between down and up.
  await play.evaluate(button => button.addEventListener("pointerdown", () => {
    window.dispatchEvent(new Event("online"));
  }, { once: true }));
  await play.click();
  await expect(page.locator("main")).toHaveAttribute("data-room", "play", { timeout: 3000 });
  await expect(page.getByRole("heading", { name: "走出第一步，就已经开始了" })).toBeVisible();
});

test("picker icons pass clicks through and the native value stays in sync", async ({ page, browserName }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto("/");
  for (const [id, name] of [["today-goal", "Practice goal"], ["today-duration", "Practice length"]]) {
    const field = page.getByRole("combobox", { name, exact: true });
    await expect(field).toHaveId(id);
    await field.scrollIntoViewIfNeeded();
    expect(await field.evaluate(select => {
      const box = select.getBoundingClientRect();
      return [box.left + 24, box.left + box.width / 2, box.right - 24]
        .every(x => document.elementFromPoint(x, box.top + box.height / 2) === select);
    })).toBe(true);
    await expect(page.locator("#" + id + " + .picker-value")).toHaveAttribute("aria-hidden", "true");
  }
  await page.locator("#today-goal").selectOption("tactics");
  await page.locator("#today-duration").selectOption("open");
  await expect(page.locator("#today-goal + .picker-value")).toHaveText("Tactical seeing");
  await expect(page.locator("#today-duration + .picker-value")).toHaveText("Open-ended");

  // Strength changes in place, without a render of the whole room.
  await page.locator("[data-portal=play]").click();
  await page.locator("#strength-choice").selectOption("1");
  await expect(page.locator("#strength-choice + .picker-value")).toHaveText("Novice · depth 1");
  if (browserName === "chromium") {
    await page.emulateMedia({ forcedColors: "active" });
    await expect(page.locator("#strength-choice + .picker-value")).toBeHidden();
    await expect(page.locator("#strength-choice")).not.toHaveCSS("appearance", "none");
  }
});
