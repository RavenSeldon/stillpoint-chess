// Run after packaging Pages. Use a real project subpath with no SPA fallback.
import { chromium, expect, webkit } from "@playwright/test";
import { preview } from "vite";

const base = "/stillpoint-chess/";
const canonical = "https://ravenseldon.github.io/stillpoint-chess";
// Match Pages. Vite's default Vary: Origin gives module requests a different
// cache key from the same files fetched by the installing service worker.
const server = await preview({
  base, appType: "mpa",
  preview: { host: "127.0.0.1", port: 0, cors: false, headers: { Vary: "Accept-Encoding" } },
});
const solo = `http://127.0.0.1:${server.httpServer.address().port}${base}`;
const arena = solo + "arena/";

async function check(engine) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ locale: "en-US", reducedMotion: "reduce" });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.route(/^https:\/\//, route => route.abort()); // Keep the optional music catalogue offline.
    const home = page.getByRole("heading", { name: "One useful move is enough." });
    const preferred = page.locator('link[rel="canonical"]');
    const guide = page.getByRole("button", { name: /s[iī]dus|guide/i });
    await page.goto(solo);
    await expect(home).toBeVisible();
    await expect(preferred).toHaveAttribute("href", canonical);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 20000 });
    await page.context().setOffline(true);
    await page.reload();
    await expect(home).toBeVisible();
    await page.context().setOffline(false);

    // A visitor who opened the previous rehearsal may have cached its HTML.
    await page.evaluate(async url => {
      const name = (await caches.keys()).find(key => key.startsWith("stillpoint-"));
      if (!name) throw Error("First Light cache missing");
      const cache = await caches.open(name);
      if (await cache.match(url)) throw Error("Arena in the solo precache");
      await cache.put(url, new Response("Old rehearsal"));
    }, arena);
    await page.goto(arena);
    await expect(page).toHaveTitle(/The Thousand/);
    await expect(preferred).toHaveAttribute("href", canonical + "/arena/");
    await expect(page.locator("#enter")).toBeEnabled();
    await expect(page.locator("#specs")).toContainText("999 bots + you");
    await expect(guide).toHaveCount(0);
    await page.locator(".door.practice").click();
    await expect(page).toHaveURL(arena + "practice/");
    await expect(page.locator("#board .sq")).toHaveCount(64);
    await expect(guide).toHaveCount(0);
    await page.locator("#lobby").click();
    await expect(page).toHaveURL(arena);
    await page.getByRole("link", { name: /First Light/i }).first().click();
    await expect(page).toHaveURL(solo);
    await expect(home).toBeVisible();
    await page.goto(arena + "#thread");
    await expect(page.locator("#replay")).toContainText("750 players remain");
    await page.goto(arena + "hundred/");
    await expect(page).toHaveTitle(/The Hundred/);
    await expect(page.locator("#players .runner").first()).toBeVisible();
    expect(errors).toEqual([]);
    console.log(engine.name(), "PASS First Light offline, Arena cache bypass, Practice, Red Thread and The Hundred");
  } finally {
    await browser.close();
  }
}

try {
  await check(chromium);
  if (process.env.CHECK_WEBKIT) await check(webkit);
} finally {
  await server.close();
}
