import { expect, test } from "@playwright/test";

test.use({ hasTouch: true, viewport: { width: 375, height: 812 } });

test("touch selection, reselection and cancellation keep the board and artwork mounted", async ({ page }) => {
  await page.goto("/");
  await page.locator("[data-portal=play]").tap();
  const board = page.locator("#board-mount");
  const at = (square: string) => board.locator(`[data-square="${square}"]`);
  await expect(board.locator(".piece-image")).toHaveCount(32);
  const original = await board.evaluateHandle(root =>
    Array.from(root.querySelectorAll(".board-grid, .square, .piece-image")));
  expect(await original.evaluate(nodes => nodes.length)).toBe(97);

  await at("e2").tap();
  await expect(at("e4")).toHaveAccessibleDescription("Legal destination");
  await at("g1").tap();
  await expect(at("e2")).toHaveAttribute("aria-pressed", "false");
  await expect(at("e4")).not.toHaveAttribute("aria-description");
  await expect(at("g1")).toHaveAttribute("aria-pressed", "true");
  await expect(at("f3")).toHaveAccessibleDescription("Legal destination");
  await expect(board.locator(".legal-target")).toHaveCount(2);
  await at("g1").tap();
  await expect(board.locator(".selected, .legal-target")).toHaveCount(0);

  await at("d2").tap();
  await at("d4").press("Escape");
  await expect(at("d2")).toBeFocused();
  await expect(board.locator('[aria-pressed="true"], .legal-target')).toHaveCount(0);
  expect(await original.evaluate(nodes => nodes.every(node => node.isConnected))).toBe(true);
  await original.dispose();

  await at("e2").tap();
  await at("e4").tap();
  await expect(at("e4")).toHaveAccessibleName("e4, White pawn");
});
