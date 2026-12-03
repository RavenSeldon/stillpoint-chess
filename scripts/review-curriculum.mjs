import { createRequire } from "node:module";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { Chess } from "../dist/assets/core/chess/Chess.js";
import { curriculumPositions } from "../dist/assets/data/curriculum.js";

const require = createRequire(import.meta.url);
const stockfish = require("stockfish");
const packageJson = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
const depth = Math.max(1, Math.min(20, Number(process.argv[2] || 12)));
const multiPv = 3;
const targetIds = ["transfer-fork-2", "fork-royal-apply", "assess-fork-new", "assess-fork-new-2"];
const targets = targetIds.map((id) => {
  const item = curriculumPositions.find((position) => position.id === id);
  if (!item || item.response.kind !== "move") throw Error("Missing move-review target: " + id);
  return item;
});

let engineName = "unknown";
const waiters = new Set();
let active = null;

function textOf(message) {
  if (typeof message === "string") return message;
  if (message && typeof message.data === "string") return message.data;
  return String(message);
}

function numberAfter(tokens, name) {
  const index = tokens.indexOf(name);
  return index >= 0 ? Number(tokens[index + 1]) : undefined;
}

function parseInfo(line) {
  if (!line.startsWith("info ") || !line.includes(" score ") || !line.includes(" pv ")) return null;
  const tokens = line.split(/\s+/);
  const scoreIndex = tokens.indexOf("score");
  const pvIndex = tokens.indexOf("pv");
  if (scoreIndex < 0 || pvIndex < 0) return null;
  const kind = tokens[scoreIndex + 1];
  if (!["cp", "mate"].includes(kind)) return null;
  return {
    depth: numberAfter(tokens, "depth"),
    selectiveDepth: numberAfter(tokens, "seldepth"),
    multiPv: numberAfter(tokens, "multipv") || 1,
    score: { kind, value: Number(tokens[scoreIndex + 2]) },
    nodes: numberAfter(tokens, "nodes"),
    nps: numberAfter(tokens, "nps"),
    timeMs: numberAfter(tokens, "time"),
    pvUci: tokens.slice(pvIndex + 1),
  };
}

function onMessage(message) {
  const line = textOf(message).trim();
  if (line.startsWith("id name ")) engineName = line.slice("id name ".length);
  for (const waiter of [...waiters]) {
    if (waiter.matches(line)) {
      waiters.delete(waiter);
      clearTimeout(waiter.timeout);
      waiter.resolve(line);
    }
  }
  if (!active) return;
  const info = parseInfo(line);
  if (info) active.infos.push(info);
  if (line.startsWith("bestmove ")) {
    const bestMove = line.split(/\s+/)[1];
    clearTimeout(active.timeout);
    active.resolve(bestMove);
  }
}

const engine = stockfish("lite-single", onMessage);

function waitFor(matches, description, timeoutMs = 30_000) {
  return new Promise((resolve, reject) => {
    const waiter = { matches, resolve };
    waiter.timeout = setTimeout(() => {
      waiters.delete(waiter);
      reject(Error("Timed out waiting for " + description));
    }, timeoutMs);
    waiters.add(waiter);
  });
}

async function ready() {
  const ready = waitFor((line) => line === "readyok", "readyok");
  engine.processCommand("isready");
  await ready;
}

function sanPv(fen, pv) {
  const game = new Chess(fen);
  const san = [];
  try {
    for (const uci of pv) san.push(game.move(uci).san);
    return san;
  } catch {
    return san.length ? [...san, "<unreplayable continuation>"] : ["<unreplayable continuation>"];
  }
}

async function search(item, searchMoveUci) {
  active = { infos: [], resolve: null, timeout: null };
  engine.processCommand("ucinewgame");
  await ready();
  engine.processCommand(`position fen ${item.fen}`);
  const best = new Promise((resolve, reject) => {
    active.resolve = resolve;
    active.timeout = setTimeout(() => {
      engine.processCommand("stop");
      reject(Error(`Timed out analysing ${item.id} at depth ${depth}`));
    }, 120_000);
  });
  engine.processCommand(`go depth ${depth}${searchMoveUci ? ` searchmoves ${searchMoveUci}` : ""}`);
  const bestMoveUci = await best;
  const infos = active.infos;
  active = null;
  const finalByRank = new Map();
  for (const info of infos) {
    const previous = finalByRank.get(info.multiPv);
    if (!previous || (info.depth || 0) >= (previous.depth || 0)) finalByRank.set(info.multiPv, info);
  }
  const lines = [...finalByRank.values()].sort((a, b) => a.multiPv - b.multiPv).map((info) => ({
    ...info,
    pvSan: sanPv(item.fen, info.pvUci),
  }));
  const top = lines.find((line) => line.multiPv === 1) || null;
  let bestMoveSan = null;
  try { bestMoveSan = new Chess(item.fen).move(bestMoveUci).san; } catch { /* Preserve UCI if conversion fails. */ }
  return {
    requestedDepth: depth,
    requestedMultiPv: multiPv,
    depthReached: Math.max(0, ...lines.map((line) => line.depth || 0)),
    bestMove: { uci: bestMoveUci, san: bestMoveSan },
    scoreSideToMove: top?.score || null,
    nodes: top?.nodes ?? null,
    lines,
  };
}

async function review(item) {
  const root = await search(item);
  const authoredGame = new Chess(item.fen);
  const authoredUci = authoredGame.move(item.response.acceptedMoves[0]).uci;
  const authoredEngineReview = await search(item, authoredUci);
  return {
    id: item.id,
    fen: item.fen,
    authoredMove: item.response.acceptedMoves[0],
    authoredReflection: item.response.continuation || [],
    ...root,
    authoredEngineReview,
    interpretation: "Bounded author-time analysis only. A forcing reply or an engine preference does not by itself prove the authored move globally sound or unsound; the curriculum retains its narrow geometry objective.",
  };
}

try {
  const uci = waitFor((line) => line === "uciok", "uciok");
  engine.processCommand("uci");
  await uci;
  engine.processCommand(`setoption name MultiPV value ${multiPv}`);
  await ready();
  const reviews = [];
  for (const item of targets) {
    const result = await review(item);
    reviews.push(result);
    console.log(`${item.id}: depth ${result.depthReached}, nodes ${result.nodes}, best ${result.bestMove.san || result.bestMove.uci}, score ${result.scoreSideToMove ? `${result.scoreSideToMove.kind} ${result.scoreSideToMove.value}` : "unavailable"}`);
  }
  const artifact = {
    schemaVersion: 1,
    reviewedAt: new Date().toISOString(),
    engine: {
      reportedName: engineName,
      npmPackage: "stockfish",
      packageVersion: packageJson.dependencies.stockfish,
      variant: "lite-single",
      multiPv,
      depth,
      runtimeSearchRequired: false,
    },
    reviews,
  };
  const output = new URL("../artifacts/phase1a-stockfish-review.json", import.meta.url);
  await mkdir(new URL("../artifacts/", import.meta.url), { recursive: true });
  await writeFile(output, JSON.stringify(artifact, null, 2) + "\n");
  console.log(`Saved ${fileURLToPath(output)}`);
  engine.processCommand("quit");
} catch (error) {
  engine.processCommand("quit");
  throw error;
}
