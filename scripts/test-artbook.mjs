import { chromium, webkit, expect } from "@playwright/test";
import { pathToFileURL } from "node:url";
for (const engine of [chromium, webkit]) {
  const b = await engine.launch();
  try {
    const p = await b.newPage({ viewport: { width: 1366, height: 1000 } });
    await p.context().setOffline(true);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(pathToFileURL("artifacts/Stillpoint-Six-Worlds.html").href);
    await expect(p.locator("figure")).toHaveCount(24);
    await p.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(
        [...document.querySelectorAll("figure img")].map(async (img) => {
          img.loading = "eager";
          await img.decode();
        }),
      );
    });
    const pictures = await p.locator("figure img").evaluateAll((images) => ({
      unique: new Set(images.map((i) => i.src)).size,
      described: images.every(
        (i) =>
          i.alt &&
          i.naturalWidth >= 1000 &&
          i.src.startsWith("data:image/webp;base64,"),
      ),
    }));
    expect(pictures).toEqual({ unique: 24, described: true });
    await p.locator("figure button").first().click();
    await p.keyboard.press("ArrowLeft");
    await expect(p.locator("dialog p")).toContainText("24 / 24");
    await p.locator("#next").click();
    await expect(p.locator("dialog p")).toContainText("1 / 24");
    await p.keyboard.press("Escape");
    await expect(p.locator("dialog")).toBeHidden();
    await p.setViewportSize({ width: 320, height: 600 });
    await p.locator('a[href="#cosmos"]').click();
    expect(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBe(true);
    expect(errors).toEqual([]);
    console.log(engine.name(), "offline art book verified");
  } finally {
    await b.close();
  }
}
