import assert from "node:assert/strict";
import test from "node:test";
import { Chess, INITIAL_FEN } from "../../dist/assets/core/chess/Chess.js";
import { buildMatchMemory } from "../../dist/assets/core/coach/review.js";
import { freshState, LocalDatabase, validateSave } from "../../dist/assets/core/storage/db.js";

// Model the IDB boundaries that matter here, including cloning, commit and abort.
async function openDatabase(t) {
  let stored;
  const store = {
    get() {
      const req = { result: structuredClone(stored) };
      queueMicrotask(() => req.onsuccess());
      return req;
    },
    put(state) {
      const copy = structuredClone(state);
      queueMicrotask(() => {
        if (store.abort) {
          tx.error = Error("Write aborted");
          tx.onabort();
        } else {
          stored = copy;
          tx.oncomplete();
        }
      });
    },
  };
  const tx = { objectStore: () => store };
  const original = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "indexedDB", original);
    else delete globalThis.indexedDB;
  });
  globalThis.indexedDB = {
    open() {
      const req = { result: { transaction: () => tx, close() {} } };
      queueMicrotask(() => req.onsuccess());
      return req;
    },
  };
  const db = new LocalDatabase();
  await db.open();
  return { db, store };
}

function sample() {
  const state = freshState();
  const game = { id: "one", date: 1, pgn: "1. e4 e5 *", result: "*", playerSide: "w" };
  const review = {
    ply: 1, fenBefore: INITIAL_FEN, played: "e4", playedUci: "e2e4",
    best: "e4", bestUci: "e2e4", grade: "Best", loss: 0, whiteCp: 12,
    alternatives: [{
      rank: 1, uci: "e2e4", san: "e4", depth: 10, nodes: 1000,
      score: { kind: "cp", value: 12, perspective: "w" }, scoreCp: 12,
      pvUci: ["e2e4", "e7e5"], pvSan: ["e4", "e5"],
    }],
  };
  state.games.push(game, { ...game, id: "two", pgn: "1. d4 *" });
  state.matchMemories.push(buildMatchMemory(game, [review], "test", 2));
  state.blunders.push({ id: "b", title: "Opening", fen: INITIAL_FEN, best: "d4", bad: "a3", solved: 0, starter: false });
  return state;
}

test("unchanged local saves avoid chess replays while reads and imports verify independently", async (t) => {
  const { db } = await openDatabase(t);
  const state = sample();
  const games = t.mock.method(Chess.prototype, "loadPgn").mock;
  const moves = t.mock.method(Chess.prototype, "move").mock;
  await db.write(state);
  assert.equal(games.callCount(), 2, "game and corresponding memory share a replay");
  const count = moves.callCount();
  assert.ok(count > 0);
  state.blunders[0].solved++;
  await db.write(structuredClone(state));
  assert.equal(games.callCount(), 2);
  assert.equal(moves.callCount(), count);
  const loaded = await db.read();
  assert.equal(loaded.blunders[0].solved, 1);
  assert.equal(games.callCount(), 4);
  validateSave(loaded);
  assert.equal(games.callCount(), 6);
  await db.write(loaded);
  assert.equal(games.callCount(), 6);
  assert.equal(moves.callCount(), 3 * count);
});

test("in-place edits cannot reuse stale legality checks or bypass metadata checks", async (t) => {
  const { db } = await openDatabase(t);
  await db.write(sample());
  const state = await db.read();
  const review = state.matchMemories[0].reviews[0];
  const line = review.alternatives[0];
  for (const [record, key, invalid] of [
    [state.games[0], "pgn", "1. e5 *"],
    [state.games[0], "strength", 7],
    [state.blunders[0], "fen", "invalid"],
    [state.blunders[0], "bad", "a5"],
    [state.blunders[0], "solved", -1],
    [state.matchMemories[0], "pgn", "1. d4 d5 *"],
    [state.matchMemories[0], "playerSide", "b"],
    [review, "bestUci", "e2e5"],
    [review, "grade", "unrecognized"],
    [line.pvUci, 1, "e2e4"],
    [line.pvSan, 1, "e6"],
    [line.score, "value", 20],
  ]) {
    const original = record[key];
    record[key] = invalid;
    await assert.rejects(db.write(state), Error, String(key));
    record[key] = original;
  }
});

test("only the last committed library is reused and close and reset release it", async (t) => {
  const { db, store } = await openDatabase(t);
  const state = sample();
  const games = t.mock.method(Chess.prototype, "loadPgn").mock;
  await db.write(state);
  state.games[1].pgn = "1. c4 *";
  store.abort = true;
  await assert.rejects(db.write(state), /aborted/);
  store.abort = false;
  await db.write(state);
  assert.equal(games.callCount(), 4, "failed write did not seed a cache entry");
  state.games[1].pgn = "1. d4 *";
  await db.write(state);
  assert.equal(games.callCount(), 5, "dropped game must be replayed again");
  await db.reset();
  await db.write(state);
  assert.equal(games.callCount(), 7);
  await db.close();
  await db.open();
  await db.write(state);
  assert.equal(games.callCount(), 9);
});
