// Run after building the solo trainer. Use a real project subpath with no SPA fallback.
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
    // Seed a different app's cache before the trainer installs. A global
    // caches.match() would now return the wrong shell, even when offline.
    await page.goto(solo + "engine/STOCKFISH-LICENSE.txt");
    await page.evaluate(async root => {
      const other = await caches.open("stillpoint-0123456789ab");
      await other.put("/another-app/index.html", new Response("Other app"));
      await other.put(root, new Response("Stale directory"));
      for (const sheet of ["board-access.css", "controls.css"]) {
        await other.put(new URL(sheet, root), new Response("Stale stylesheet"));
      }
    }, solo);
    await page.goto(solo);
    await expect(home).toBeVisible();
    await expect(preferred).toHaveAttribute("href", canonical);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 20000 });
    await page.context().setOffline(true);
    await page.reload();
    await expect(home).toBeVisible();
    await expect(page.locator("#themes")).toBeVisible();
    await expect(page.locator("[data-portal=play] svg")).toHaveCSS("border-radius", "50%");
    expect(await page.evaluate(async () => (await (await fetch("board-access.css")).text()).includes(".board-grid"))).toBe(true);
    expect(await page.evaluate(async () => (await caches.keys()).includes("stillpoint-0123456789ab"))).toBe(true);
    await page.goto(solo + "?from=bookmark");
    await expect(home).toBeVisible();
    await page.context().setOffline(false);

    // A visitor who opened the previous rehearsal may have cached its HTML.
    await page.evaluate(async url => {
      const name = (await caches.keys()).find(key => key.endsWith("@" + new URL("./", location.href).href));
      if (!name) throw Error("First Light cache missing");
      const cache = await caches.open(name);
      if (await cache.match(url)) throw Error("Arena in the solo precache");
      await cache.put(url, new Response("Old rehearsal"));
    }, arena);
    await expect(page.locator('a[href*="/arena/"]')).toHaveCount(0);
    for (const path of ["arena", "arena/", "arena/#thread", "arena/index.html", "arena/practice/",
      "arena/hundred/", "arena/source.zip"]) {
      // Start from the controlled trainer so a fragment-only navigation
      // also exercises the network rather than the previous document.
      await page.goto(solo);
      const response = await page.goto(solo + path);
      expect(response?.status(), path).toBe(404);
      await expect(page.locator("body")).not.toContainText("Old rehearsal");
    }
    await page.goto(solo);
    await expect(home).toBeVisible();
    expect(errors).toEqual([]);
    console.log(engine.name(), "PASS First Light offline and retired Arena URLs return 404");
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
