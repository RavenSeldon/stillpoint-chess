// Compare built solo releases on one machine. These are renderer measurements,
// not touch-to-photon latency, phone energy readings or a thermal model.
import { resolve } from "node:path";
import { chromium } from "@playwright/test";
import { preview } from "vite";
import { masters } from "../dist/assets/data/content.js";
import { freshState } from "../dist/assets/core/storage/db.js";

const median = numbers => numbers.toSorted((a, b) => a - b)[Math.floor(numbers.length / 2)];
const state = freshState();
state.games = masters.map(({ id, score, result }) => ({
  id, pgn: score, date: 1, playerSide: "w", result, mode: "play", strength: 3,
}));

async function sample(browser, url, library) {
  const context = await browser.newContext({
    isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2, serviceWorkers: "block",
  });
  try {
    await context.route("https://**", route => route.abort());
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await cdp.send("Performance.enable");
    const taskTime = async () => (await cdp.send("Performance.getMetrics")).metrics
      .find(item => item.name === "TaskDuration").value * 1000;
    if (library) {
      await page.goto(url + "manifest.webmanifest");
      await page.evaluate(data => new Promise((done, fail) => {
        const req = indexedDB.open("zen-chess-lab", 1);
        req.onupgradeneeded = () => req.result.createObjectStore("state");
        req.onerror = () => fail(req.error);
        req.onsuccess = () => {
          const tx = req.result.transaction("state", "readwrite");
          tx.objectStore("state").put(data, "current");
          tx.oncomplete = () => { req.result.close(); done(); };
          tx.onabort = () => fail(tx.error);
        };
      }), state);
    }
    await page.addInitScript(() => {
      const stats = window.work = { shell: 0, grids: 0, searches: 0, writes: 0 };
      const post = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function (msg, ...args) {
        if (String(msg).startsWith("go ")) stats.searches++;
        return post.call(this, msg, ...args);
      };
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        stats.writes++;
        return put.apply(this, args);
      };
      new MutationObserver(records => {
        if (!stats.homeMs && document.querySelector("#main-content")) stats.homeMs = performance.now();
        for (const record of records) for (const node of record.addedNodes) {
          if (node.nodeType !== Node.ELEMENT_NODE) continue;
          if (node.matches(".board-grid")) stats.grids++;
          if (node.matches(".app-shell")) stats.shell++;
        }
      }).observe(document, { subtree: true, childList: true });
    });
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.locator("[data-portal=play]").tap();
    await page.locator("[data-square=e2]").waitFor();
    await page.waitForTimeout(400); // Let the navigation transition settle.
    const selection = await page.evaluate(async () => {
      window.work.grids = window.work.shell = window.work.writes = 0;
      const times = [];
      for (let i = 0; i < 15; i++) {
        await new Promise(requestAnimationFrame);
        const square = document.querySelector(i % 2 ? "[data-square=d2]" : "[data-square=e2]");
        const t = performance.now();
        square.click();
        times.push(performance.now() - t);
      }
      return times;
    });
    const start = await taskTime();
    const { grids, moveMs } = await page.evaluate(() => {
      const grids = window.work.grids;
      const target = document.querySelector("[data-square=e4]");
      const t = performance.now();
      target.click();
      return { grids, moveMs: performance.now() - t };
    });
    await page.waitForFunction(() => document.querySelector(".board-note")?.textContent.includes("Engine played")
      && !document.querySelector("#analysis-progress"));
    await page.waitForTimeout(100);
    const mainMs = await taskTime() - start;
    const counters = await page.evaluate(() => window.work);
    return { ...counters, grids, selectMs: median(selection), moveMs, mainMs };
  } finally {
    await context.close();
  }
}

const browser = await chromium.launch();
try {
  const paths = process.argv.slice(2);
  const builds = [];
  try {
    for (const dir of paths.length ? paths : ["dist"]) {
      const server = await preview({
        configFile: false, appType: "mpa", build: { outDir: resolve(dir) },
        preview: { host: "127.0.0.1", port: 0, open: false },
      });
      builds.push({ dir, server, url: "http://127.0.0.1:" + server.httpServer.address().port + "/" });
    }
    for (const library of [false, true]) {
      const runs = builds.map(() => []);
      for (let i = 0; i < 5; i++) {
        for (const [j, build] of builds.entries()) runs[j].push(await sample(browser, build.url, library));
      }
      console.log("Medians of five fresh profiles, 4x CPU slowdown,", library ? "12 saved games" : "new player");
      console.table(runs.map((samples, j) => ({
        build: builds[j].dir,
        ...Object.fromEntries(Object.keys(samples[0]).map(key =>
          [key, Number(median(samples.map(row => row[key])).toFixed(1))])),
      })));
    }
  } finally {
    for (const { server } of builds) await server.close();
  }
} finally {
  await browser.close();
}
