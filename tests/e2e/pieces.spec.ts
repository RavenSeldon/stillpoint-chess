import { expect, test, type Locator } from "@playwright/test";

async function sources(images: Locator) {
  return images.evaluateAll(nodes => Promise.all(nodes.map(async node => {
    const image = node as HTMLImageElement;
    await image.decode();
    if (!image.naturalWidth || image.alt !== "" || image.draggable) throw Error("Broken or interactive piece image");
    return image.src;
  })));
}

test("all six Pixy finishes and the Classic set work offline without clearing a selection", async ({ page, context }) => {
  await page.goto("/");
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await page.locator("[data-portal=play]").click();
  const board = page.locator("#board-mount");
  const pieces = board.locator("img[data-piece]");
  await expect(pieces).toHaveCount(32);
  const pawn = board.locator("[data-square=e2]");
  await pawn.click();
  const mounted = await board.evaluateHandle(root => Array.from(root.querySelectorAll("img")));
  const designs = new Set<string>();
  for (const theme of ["redlight", "forest", "cosmos", "paper", "ember", "indigo"]) {
    await page.locator("#themes").click();
    await page.locator(`[data-world=${theme}]`).click();
    await expect(page.locator("#themes")).toBeFocused();
    const src = await sources(pieces);
    expect(new Set(src).size).toBe(12);
    for (const value of src) designs.add(value);
    await expect(pawn).toHaveAttribute("aria-pressed", "true");
  }
  expect(designs.size).toBe(72);
  await page.locator("#themes").click();
  await page.getByRole("radio", { name: "Classic" }).check();
  await page.keyboard.press("Escape");
  expect((await sources(pieces)).every(src => src.includes("/pieces/"))).toBe(true);
  expect(await mounted.evaluate(nodes => nodes.every(node => node.isConnected))).toBe(true);
  await mounted.dispose();
  await expect(pawn).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  // Reload may already have recovered the practice board.
  await page.locator('.nav-link[data-view="play"]').click();
  await expect(board.locator("[data-square=e2] img")).toHaveAttribute("src", /pieces\/wP\.svg$/);
  await page.locator("#themes").click();
  await page.getByRole("radio", { name: "Pixy" }).check();
  await page.keyboard.press("Escape");
  await expect(board.locator("[data-square=e2] img")).toHaveAttribute("src", /^data:image\/svg/);
  for (const tier of ["discs", "blindfold"]) {
    await page.locator("#blind-choice").selectOption(tier);
    await expect(board.locator("[data-piece], img")).toHaveCount(0);
  }
});

test("a piece change preserves the promotion choice and plays the requested knight", async ({ page }) => {
  await page.goto("/");
  await page.locator("[data-portal=play]").click();
  await page.locator(".setup-details summary").click();
  await page.locator("#setup-text").fill("8/2P5/8/8/8/4k3/8/4K3 w - - 0 1");
  await page.locator("#load-setup").click();
  await page.locator("[data-square=c7]").click();
  await page.locator("[data-square=c8]").click();
  const choices = page.locator(".promotion-choice img");
  await expect(choices).toHaveCount(4);
  expect(new Set(await sources(choices)).size).toBe(4);
  await page.locator("#themes").click();
  await page.getByRole("radio", { name: "Classic" }).check();
  await page.keyboard.press("Escape");
  expect((await sources(choices)).every(src => src.includes("/pieces/w"))).toBe(true);
  await page.getByRole("button", { name: "Promote to knight" }).click();
  await expect(page.locator("[data-square=c8]")).toHaveAccessibleName("c8, White knight");
  await expect(page.locator("[data-square=c8] img")).toHaveAttribute("src", /pieces\/wN\.svg$/);
});
