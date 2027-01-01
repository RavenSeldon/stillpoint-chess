import { expect, test } from "@playwright/test";

// Browser-computed values include every layer of the theme cascade.
function luminance(rgb: string) {
  const [r, g, b] = rgb.match(/\d+/g)!.map(channel => {
    const v = Number(channel) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

test("board cues stay distinct across six themes and forced colors", async ({ page, browserName }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.locator("nav [data-view=masters]").click();
  await page.locator("#master-select").selectOption("carlsen-nakamura");
  await page.locator("#guess-mode").click();
  await page.locator("[data-square=c4]").click();
  const board = page.locator(".board-grid");
  await expect(board.locator(".capture-target")).toHaveCount(2);

  const palettes = ["redlight", "indigo", "paper", "forest", "ember", "cosmos"];
  if (browserName === "chromium") palettes.push("forced");
  for (const palette of palettes) {
    if (palette === "forced") await page.emulateMedia({ forcedColors: "active" });
    else await page.evaluate(theme => { document.body.dataset.theme = theme; }, palette);
    const colors = await board.evaluate(grid => {
      const style = (selector: string, pseudo?: string) => getComputedStyle(grid.querySelector(selector)!, pseudo);
      const rank = style(".rank-label");
      const dot = style(".legal-target:not(.capture-target)", "::after");
      const ring = style(".capture-target", "::after");
      return {
        light: style(".light").backgroundColor, dark: style(".dark-square").backgroundColor,
        label: rank.color, backing: rank.backgroundColor,
        dot: dot.backgroundColor, animation: dot.animationName,
        ring: ring.borderColor, ringWidth: parseFloat(ring.borderWidth),
        corner: style(".recent", "::before").clipPath,
      };
    });
    expect(contrast(colors.light, colors.dark), palette).toBeGreaterThanOrEqual(3);
    expect(contrast(colors.label, colors.backing), palette).toBeGreaterThanOrEqual(4.5);
    for (const marker of [colors.dot, colors.ring]) {
      expect(contrast(marker, colors.dark), palette).toBeGreaterThanOrEqual(3);
      expect(contrast(marker, colors.light), palette).toBeGreaterThanOrEqual(3);
    }
    expect(colors.ringWidth).toBeGreaterThan(0);
    expect(colors.animation).toBe("none");
    expect(colors.corner).not.toBe("none");
  }
});
