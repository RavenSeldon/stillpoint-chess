import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, rm, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const oldDist = path.resolve(root, process.argv[2] || ".release-upgrade/old/dist");
const newDist = path.resolve(root, process.argv[3] || "dist");
const work = path.join(root, ".release-upgrade");
const profile = path.join(work, "browser-profile");
await rm(profile, { recursive: true, force: true });
await mkdir(work, { recursive: true });

const { freshState, validateSave: validateOld } = await import(pathToFileURL(path.join(oldDist, "assets/core/storage/db.js")));
const { addExposure } = await import(pathToFileURL(path.join(oldDist, "assets/core/learning/exposure.js")));
const { validateSave: validateNew } = await import(pathToFileURL(path.join(newDist, "assets/core/storage/db.js")));
const oldRevision = /const CACHE='stillpoint-([^']+)'/.exec(await readFile(path.join(oldDist, "sw.js"), "utf8"))?.[1];
const newRevision = /const CACHE='stillpoint-([^']+)'/.exec(await readFile(path.join(newDist, "sw.js"), "utf8"))?.[1];
assert.ok(oldRevision && newRevision && oldRevision !== newRevision, "Old and new cache revisions must differ");

const at = Date.UTC(2026, 10, 1, 12);
const fixture = freshState();
fixture.seededStarter = true;
fixture.games = [{ id: "upgrade-game", date: at, pgn: "1. e4 e5 2. Nf3 Nc6", result: "*", playerSide: "w", mode: "play", strength: 4 }];
fixture.blunders = [{
  id: "upgrade-blunder", fen: "6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1", bad: "Re2", best: "Re8#",
  solved: 1, starter: false, title: "Upgrade repair", lesson: "A representative saved personal mistake.",
  timestamp: at, intervalDays: 3, nextDueTimestamp: at + 259_200_000, lastReviewedAt: at,
  sourceGameId: "upgrade-game", moveNumber: 1, phase: "endgame", occurrences: [{ timestamp: at, bad: "Re2", gameId: "upgrade-game", moveNumber: 1, ply: 1 }],
  evaluation: { depth: 12, alternativeDepth: 12, complete: true },
}];
fixture.srs.italian = {
  attempts: 4, correctCount: 3, lapseCount: 1, intervalDays: 6, easeFactor: 2.5,
  nextDueTimestamp: at + 518_400_000, masteryPercent: 60, lastReviewedAt: at,
};
fixture.learning = [
  { id: "upgrade-independent", area: "tactics", correct: true, timestamp: at - 2000, key: "legacy-independent", outcome: "independent", exerciseId: "legacy-fork", positionId: "legacy-fork-position", startedAt: at - 5000, responseTimeMs: 3000, hintLevel: 0, answerRevealed: false, incorrectAttempts: 0, engineVerification: "verified", reviewKind: "delayed", novelty: "new" },
  { id: "upgrade-unsuccessful", area: "openings", correct: false, timestamp: at - 1000, key: "italian", outcome: "unsuccessful", exerciseId: "italian", startedAt: at - 4000, responseTimeMs: 3000, hintLevel: 0, answerRevealed: false, incorrectAttempts: 1 },
];
addExposure(fixture.exposures, "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", "legacy-start", "game", at - 10_000);
fixture.activeAttempts = { italian: { id: "upgrade-opening-attempt", exerciseId: "italian", startedAt: at - 8000, hintLevel: 0, answerRevealed: false, incorrectAttempts: 1, invalidAttempts: 0, status: "completed", priorOutcome: "unsuccessful" } };
fixture.stats = { coordinateBest: 17, colorCorrect: 9, colorAttempts: 11, knightSolved: 4, calcSolved: 3, masterSolved: 2 };
fixture.settings = { theme: "forest", coords: false, sound: true, guidance: false, language: "en", largeText: true, reduceMotion: true };
const oldState = validateOld(fixture);
const expected = validateNew(oldState);

const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };
let servedDist = oldDist;
const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url || "/", "http://127.0.0.1");
    if (url.pathname === "/stillpoint-chess") { response.writeHead(308, { location: "/stillpoint-chess/" }); response.end(); return; }
    if (!url.pathname.startsWith("/stillpoint-chess/")) { response.writeHead(404); response.end("Not found"); return; }
    const relative = decodeURIComponent(url.pathname.slice("/stillpoint-chess/".length)) || "index.html";
    const filename = path.resolve(servedDist, relative);
    if (!filename.startsWith(servedDist + path.sep)) { response.writeHead(403); response.end("Forbidden"); return; }
    const body = await readFile(filename);
    response.writeHead(200, { "content-type": mime[path.extname(filename)] || "application/octet-stream", "cache-control": "no-store" });
    response.end(body);
  } catch {
    console.error("HTTP 404", request.url, "from", servedDist);
    response.writeHead(404); response.end("Not found");
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const address = server.address();
assert.ok(address && typeof address === "object");
const url = `http://127.0.0.1:${address.port}/stillpoint-chess/`;

async function readState(page) {
  return page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("zen-chess-lab", 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const state = await new Promise((resolve, reject) => {
      const request = db.transaction("state", "readonly").objectStore("state").get("current");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return state;
  });
}

async function writeState(page, state) {
  await page.evaluate(async (value) => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("zen-chess-lab", 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction("state", "readwrite");
    tx.objectStore("state").put(value, "current");
    await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); });
    db.close();
  }, state);
}

function assertPreserved(state, label, expectedState = expected) {
  for (const key of ["settings", "srs", "exposures", "activeAttempts", "stats"]) {
    assert.deepEqual(state[key], expectedState[key], `${label}: ${key} changed`);
  }
  const byId = (items) => [...items].sort((a, b) => a.id.localeCompare(b.id));
  for (const key of ["games", "blunders", "learning"]) {
    assert.deepEqual(byId(state[key]), byId(expectedState[key]), `${label}: ${key} changed`);
  }
  assert.equal(new Set(state.learning.map((item) => item.id)).size, state.learning.length, `${label}: duplicate learning IDs`);
  assert.equal(state.exposureTrackingStartedAt, expectedState.exposureTrackingStartedAt, `${label}: exposure tracking start changed`);
}

const problems = [];
let context;
try {
  context = await chromium.launchPersistentContext(profile, { headless: true, serviceWorkers: "allow" });
  const page = context.pages()[0] || await context.newPage();
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  page.on("console", (message) => { if (message.type() === "error") problems.push(`console: ${message.text()}`); });
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => navigator.serviceWorker.ready);
  const [oldCache] = await page.evaluate(() => caches.keys());
  assert.ok(oldCache === `stillpoint-${oldRevision}` || oldCache === `stillpoint-${oldRevision}@${url}`,
    "Unexpected cache name for the starting build");
  await writeState(page, oldState);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator('.navigation [data-view="settings"]').click();
  await page.locator("#export-backup").waitFor();
  assertPreserved(await readState(page), "old build", oldState);
  assert.ok([undefined, "fraunces"].includes(oldState.settings.typography), "Unexpected initial typography");
  assert.equal(expected.settings.typography, "fraunces", "Migration must add the documented default typography");
  const oldDownload = page.waitForEvent("download");
  await page.locator("#export-backup").click();
  const oldBackup = path.join(work, "old-backup.json");
  await (await oldDownload).saveAs(oldBackup);
  assert.deepEqual(validateOld(JSON.parse(await readFile(oldBackup, "utf8"))), oldState, "Old UI export must validate with old code");

  servedDist = newDist;
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration) throw Error("Missing service-worker registration");
    const terminal = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(Error("Service-worker update timed out")), 20_000);
      const observe = (worker) => {
        if (!worker) return;
        worker.addEventListener("statechange", () => {
          if (worker.state === "activated") { clearTimeout(timeout); resolve(); }
          if (worker.state === "redundant") { clearTimeout(timeout); reject(Error("Updated service worker became redundant")); }
        });
      };
      registration.addEventListener("updatefound", () => observe(registration.installing));
      observe(registration.installing);
    });
    await registration.update();
    await terminal;
  });
  const newName = `stillpoint-${newRevision}@${url}`;
  await page.waitForFunction(async (current) => {
    const names = await caches.keys();
    return names.length === 1 && names[0] === current;
  }, newName, { timeout: 30_000 });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator('[data-view="course"]').waitFor({ timeout: 30_000 });
  const cacheNames = await page.evaluate(() => caches.keys());
  assert.deepEqual(cacheNames, [newName], "Only the new production cache should remain");
  assertPreserved(validateNew(await readState(page)), "upgraded build");

  await page.locator('.navigation [data-view="settings"]').click();
  assert.equal(await page.locator("#typography-select").inputValue(), "fraunces", "Upgraded UI must show the migrated typography default");
  page.once("dialog", (dialog) => dialog.accept());
  await page.locator("#import-backup").setInputFiles(oldBackup);
  await page.waitForFunction(() => document.querySelector("#live")?.textContent?.includes("Backup imported successfully"));
  assertPreserved(await readState(page), "old backup merge");

  const newDownload = page.waitForEvent("download");
  await page.locator("#export-backup").click();
  const newBackup = path.join(work, "new-backup.json");
  await (await newDownload).saveAs(newBackup);
  assertPreserved(validateNew(JSON.parse(await readFile(newBackup, "utf8"))), "new UI export");
  page.on("dialog", (dialog) => dialog.accept());
  await page.locator("#import-backup").setInputFiles(newBackup);
  await page.waitForFunction(() => document.querySelector("#live")?.textContent?.includes("Backup imported successfully"));
  assertPreserved(await readState(page), "new backup overwrite");

  await context.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("#today-start").waitFor({ timeout: 30_000 });
  assertPreserved(await readState(page), "offline reload");
  assert.equal(await page.evaluate(async () => Boolean(await caches.match("./engine/stockfish-19-lite-single.wasm"))), true, "Stockfish WASM must be cached");
  await context.setOffline(false);
  assert.deepEqual(problems, [], "Upgrade must produce no browser errors");
  const result = {
    status: "passed", oldCheckpoint: process.argv[4] || (process.argv[2] ? "custom build" : "829f6538ee2bd9aed2e37b25c90b5b15850502c8"),
    oldCache, newCache: newName, repositoryPath: "/stillpoint-chess/",
    preserved: ["games", "settings", "blunders", "srs", "learning outcomes", "exposures", "active attempts", "stats"],
    backupChecks: ["old UI export", "old backup merge into new", "new UI export", "new backup overwrite"],
    offlineReload: true, stockfishWasmCached: true, browserErrors: problems,
  };
  await writeFile(path.join(work, "result.json"), JSON.stringify(result, null, 2) + "\n");
  console.log(JSON.stringify(result, null, 2));
} finally {
  if (context) await context.close();
  await new Promise((resolve) => server.close(resolve));
}
