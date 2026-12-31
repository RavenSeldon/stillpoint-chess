/**
 * Run from the source root: node scripts/load-hundred.js [100|128] [100]
 * This test always starts its own disposable loopback server. It never connects to Twitch.
 * The test proxy assigns each virtual browser its own address and cookie. All clients
 * share a Node process, so timings include JSON parsing, local queuing and SQLite.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import WebSocket from "ws";
import { BRACKETS } from "../core/bracket.js";
import { boot } from "../tests/server.helpers.js";
import { jar, post, until } from "./bots.js";

const size = Number(process.argv[2] ?? 100), viewers = Number(process.argv[3] ?? 100);
const speed = Number(process.env.LOAD_SPEED || 60);
assert([4, 8, 100, 128].includes(size) && BRACKETS[size], "Choose a supported field size");
assert(Number.isInteger(viewers) && viewers >= 1 && viewers <= 250, "Choose 1 to 250 viewers");
assert(Number.isInteger(speed) && speed >= 1 && speed <= 200);
const format = BRACKETS[size];
// A longer synchronized opening exercises full-history validation and castling on every board.
// The Opera Game, also replayed in demo/comeback.js. Later waves use short opening mates.
const opera = "e2e4 e7e5 g1f3 d7d6 d2d4 c8g4 d4e5 g4f3 d1f3 d6e5 f1c4 g8f6 f3b3 d8e7 b1c3 c7c6 c1g5 b7b5 c3b5 c6b5 c4b5 b8d7 e1c1 a8d8 d1d7 d8d7 h1d1 e7e6 b5d7 f6d7 b3b8 d7b8 d1d8".split(" ");
const whiteMate = "e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7".split(" ");
const blackMate = "f2f3 e7e5 g2g4 d8h4".split(" ");
const ms = () => performance.now();
const round = x => Math.round(x * 10) / 10;
const timings = [], waves = [], lines = new Map(), peers = [], players = new Map();
const started = ms();
const svc = await boot({
  ARENA_SPEED: String(speed), ARENA_SIZE: String(size), ARENA_ENTRY: "open",
  ARENA_SESSION_BREAK: "false", PUBLIC_ORIGIN: "", TWITCH_CLIENT_SECRET: "",
});
const { base } = svc;
let fault = null, closing = false, audienceBytes = 0, audienceViews = 0, stageFrames = 0;
const check = () => {
  if (fault) throw fault;
  assert.equal(svc.p.exitCode, null, "test server stopped");
};
const waitFor = (what, test) => until(() => { check(); return test(); }, 15_000 + 240_000 / speed, what);

function connect(kind, cookie, headers = {}) {
  const ws = new WebSocket(base.replace("http:", "ws:") + "/live?as=" + kind + (kind === "watch" ? "&stage=1" : ""),
    { headers: { origin: base, cookie, ...headers } });
  const waiting = new Map();
  const peer = { ws, view: null, async send(cmd) {
    check();
    const id = randomUUID(), t = ms();
    const ack = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("No acknowledgement for " + cmd.type)), 12_000);
      waiting.set(id, result => {
        clearTimeout(timer);
        if (cmd.type === "move") timings.push(ms() - t);
        resolve(result);
      });
    });
    ws.send(JSON.stringify({ id, cmd }));
    const result = await ack;
    assert(result.ok, JSON.stringify({ cmd, result }));
  }};
  peers.push(peer);
  ws.on("message", bytes => {
    const text = bytes.toString(), msg = JSON.parse(text);
    if (msg.t === "ack") {
      waiting.get(msg.id)?.(msg);
      waiting.delete(msg.id);
    } else if (msg.t === "view" || (kind === "watch" && ["stage", "progress", "thread"].includes(msg.t) && peer.view)) {
      if (msg.t === "stage") stageFrames++;
      peer.view = msg.t === "view" ? msg.view : { ...peer.view, [msg.t]: msg[msg.t] };
      if (kind === "watch") {
        audienceBytes += bytes.length;
        audienceViews++;
        if (/"(?:moves|clock|board|present|calls|hold|outcome|challenge|pollKeys|pgn)"\s*:/.test(text))
          fault ??= new Error("Private field in spectator projection");
      } else if (kind === "desk" && /"moves"\s*:/.test(text)) {
        fault ??= new Error("Live moves in host projection");
      }
    } else fault ??= new Error("Unexpected frame " + msg.t);
  });
  ws.on("error", e => { if (!closing) fault ??= e; });
  ws.on("close", code => { if (!closing) fault ??= new Error(kind + " disconnected " + code); });
  return peer;
}

async function joinBrowser(kind, i) {
  const player = kind === "player", alias = "Player " + String(i + 1).padStart(3, "0");
  const headers = { "x-forwarded-for": (player ? "192.0.2." : "198.51.100.") + (i + 1) };
  const r = player ? await post(base, "/api/join", { alias, adult: true, rules: true }, headers)
                   : await fetch(base + "/", { headers });
  const body = await r.text();
  assert(r.ok, body.slice(0, 180));
  const peer = connect(kind, jar(r), headers);
  if (player) players.set(alias, peer);
  return peer;
}

async function playWave(host, audience, wave) {
  const games = host.view.desk.map(m => {
    const { white, black, id } = m.game;
    const sides = [players.get(white), players.get(black)];
    assert(sides.every(Boolean));
    return { sides, id, final: m.node === format.final };
  });
  assert(games.length > 0);
  if (wave === 1) assert.equal(games.length, size / 2);
  const active = games.flatMap(g => g.sides);
  assert.equal(new Set(active).size, active.length, "two seats per board, no duplicates");
  const allSee = (status, ply) => games.every(g => g.sides.every((p, i) => {
    const b = p.view?.board;
    return b?.id === g.id && b.status === status && b.colour === (i ? "b" : "w") && b.moves.length === ply;
  }));
  await waitFor("assigned seats", () => allSee("checkin", 0));
  await Promise.all(active.map(p => p.send({ type: "ready", game: p.view.board.id })));
  await waitFor("simultaneous boards", () => allSee("running", 0));
  const begin = ms();
  // In the first final, beat the undefeated player to exercise both halves of the reset.
  const final = games.find(g => g.final);
  const line = wave === 1 ? opera : final?.sides[0].view.me.hearts === 2 ? blackMate : whiteMate;
  if (final) assert.deepEqual(final.sides.map(p => p.view.me.hearts).sort(), [1, 2]);
  for (const { id } of games) lines.set(id, line);
  for (const [turn, uci] of line.entries()) {
    if (turn) await waitFor("both seats see ply " + turn, () => allSee("running", turn));
    const burst = games.map(g => g.sides[turn % 2].send({ type: "move", game: g.id, turn, uci }));
    if (wave === 1 && turn === 0)
      burst.push(...audience.map((p, i) => p.send({ type: "vote", n: 1 + (i % 4) })));
    if (wave === 1 && turn === 1 && size > 8)
      burst.push(...audience.map((p,i)=>p.send({type:"thread",round:p.view.thread.round,slot:i%3 ? 42 : 3})));
    await Promise.all(burst);
  }
  waves.push({ wave, boards: games.length, pliesPerBoard: line.length, playMs: round(ms() - begin) });
  console.error("Wave", wave, "·", games.length, games.length === 1 ? "checkmate" : "checkmates");
}

function latency(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const at = q => round(sorted[Math.ceil(q * sorted.length) - 1]);
  return { n: sorted.length, p50: at(.5), p95: at(.95), p99: at(.99), max: at(1) };
}

async function run() {
  const login = await post(base, "/api/staff", { key: "host-key" });
  assert(login.ok);
  const host = connect("desk", jar(login));
  const audience = await Promise.all(Array.from({ length: viewers }, (_, i) => joinBrowser("watch", i)));
  // Stagger only the entry requests. Check-ins and move bursts are synchronized.
  for (let i = 0; i < size; i += 16) {
    const batch = await Promise.all(Array.from({ length: Math.min(16, size - i) }, (_, j) => joinBrowser("player", i + j)));
    await waitFor("lobby", () => batch.every(p => p.view?.me));
    await Promise.all(batch.map(p => p.send({ type: "ready" })));
  }
  await waitFor("all ready", () => host.view?.people.filter(p => p.ready).length === size);
  await waitFor("full lobby on every spectator", () => audience.every(p => p.view?.entries === size && p.view.readyCount === size));
  await host.send({ type: "stage", mode: "vote", options: ["study:a", "study:b", "study:c", "study:d"] });
  await waitFor("poll on every viewer", () => audience.every(p => p.view?.stage.mode === "vote"));
  assert(stageFrames >= viewers, "spectators received a stage-only poll frame");
  await host.send({ type: "draw", phrase: "hornbill" });
  const poll = [0, 0, 0, 0];
  audience.forEach((_, i) => poll[i % 4]++);
  for (let wave = 1; ; wave++) {
    await waitFor("wave " + wave, () => ["finished", "intermission"].includes(host.view.phase) || host.view.wave === wave);
    if (host.view.phase === "finished") break;
    if (host.view.phase === "intermission") {
      await host.send({ type: "session" });
      await waitFor("resume", () => host.view.wave === wave);
    }
    if (wave===1 && size>8)
      await waitFor("thread on every viewer",()=>audience.every(p=>p.view.thread?.open));
    await playWave(host, audience, wave);
    if (wave === 1) {
      await waitFor("consistent poll", () => [host, ...audience].every(p => String(p.view.stage.votes) === String(poll)));
      if (size>8) await waitFor("nominations on every screen",()=>[host,...audience].every(p=>p.view.thread?.total===viewers));
      await host.send({ type: "stage", mode: "bracket" });
    }
  }
  await waitFor("champion delivered", () => peers.every(p => p.view?.phase === "finished" && p.view.champion === host.view.champion));
  const db = new DatabaseSync(join(svc.dir, "arena.sqlite"), { readOnly: true });
  let state;
  try {
    state = JSON.parse(db.prepare("SELECT state FROM arena WHERE current = 1").get().state);
    const logged = db.prepare("SELECT COUNT(*) AS n FROM log WHERE type = 'game.move'").get().n;
    assert.equal(logged, timings.length);
  } finally { db.close(); }
  assert.equal(Object.values(state.seats).filter(p => p.status === "out" && p.hearts === 0).length, size - 1);
  assert.equal(state.seats[state.champion].alias, host.view.champion);
  assert.equal(state.seats[state.champion].hearts, 1);
  assert.equal(lines.size, 2 * size - 1);
  assert.equal(Object.keys(state.games).length, lines.size);
  for (const [id, line] of lines) {
    assert.deepEqual(state.games[id].moves, line);
    assert.equal(state.games[id].outcome.reason, "checkmate");
  }
  check();
  return {
    test: "Local synthetic clients, synchronized 33-ply Opera Game then short mates, first-wave web poll, forced final reset",
    environment: { platform: process.platform, arch: process.arch, node: process.version, speed },
    limits: "Loopback only. No browser rendering, real Twitch, long games, WAN delays or TLS proxy.",
    players: size, spectators: viewers, hosts: 1, peakSimultaneousBoards: waves[0].boards,
    elapsedSeconds: round((ms() - started) / 1000), matches: lines.size, champions: 1,
    poll, threadNominations:size>8?viewers:0, audienceFramesChecked: audienceViews, stageOnlyFrames: stageFrames, audienceViewBytes: audienceBytes,
    unexpectedDisconnects: 0, allMovesMatchedDatabase: true, spectatorPrivateFieldsDetected: false,
    firstWaveMoveAckMs: latency(timings.slice(0, size / 2 * opera.length)),
    allMoveAckMs: latency(timings), waves,
  };
}

try {
  const evidence = await run();
  console.log(JSON.stringify(evidence, null, 2));
} finally {
  closing = true;
  for (const p of peers) p.ws.terminate();
  if (svc.p.exitCode == null && svc.p.signalCode == null) await svc.stop();
  rmSync(svc.dir, { recursive: true, force: true }); // fresh temporary directory owned by boot()
}
