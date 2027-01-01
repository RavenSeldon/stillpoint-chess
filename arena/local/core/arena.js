/**
 * Arena rules engine. Pure: no clock, no network, no storage, no randomness.
 * dispatch(state, command, actor, now) returns a new state and the events it caused, or throws Refused
 * and leaves the old state untouched. The same file runs on the server, in tests and in the browser demo.
 */
import { BRACKETS, EMPTY, MIN_FIELD, getBracket, nodeInfo, nodesInWave, waveCount } from "./bracket.js";
import { checkedMove, flagOutcome, other, replay } from "./chess.js";
import { recordWave } from "./recap.js";
import { sha256 } from "./sha256.js";
import { STUDIES } from "./studies.js";

export const RULES_VERSION = "arena-house-1";
export class Refused extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const refuse = (code, message) => { throw new Refused(code, message); };
const MIN = 60_000;

export const DEFAULTS = {
  size: 8,
  opener: { w: 5 * MIN, b: 5 * MIN, inc: 3000 },
  decider: { w: 5 * MIN, b: 4 * MIN, inc: 2000 },
  deciderColours: "keep",          // "keep" (Baracus) or "reverse" (Rook)
  gapMs: 3 * MIN,                  // shortest time between two games
  reviewMs: 1 * MIN,               // private window to question a result, inside the gap
  graceMs: 1 * MIN,                // added automatically when somebody is missing
  breatherMs: 3 * MIN,             // one per player per event, no reason asked
  breathers: 1,
  leadMs: 10_000,                  // warning before a delayed start or a resumed clock
  resumeWaitMs: 3 * MIN,           // after a service fault, how long we wait for both players
  sessionLimitMs: 90 * MIN,        // no new wave starts after this
  sessionBreak: true,
  adultsOnly: true,
};

export function createArena({ id, name, seed, now, config = {} }) {
  const cfg = { ...structuredClone(DEFAULTS), ...config };
  if (!Number.isInteger(cfg.size) || !BRACKETS[cfg.size]) refuse("size", "Choose 4, 8, 100, 128, 256 or 1000 seats.");
  return {
    v: 1, id, name, rules: RULES_VERSION, createdAt: now, config: cfg,
    phase: "lobby", wave: 0, session: 0, sessionStartedAt: null, waveClosedAt: null,
    waveOpenedAt: null, waveHearts: [], recap: null, featuredSlot: 0, replayAt: null,
    draw: { commit: sha256(seed), seed, phrase: null, order: null },
    seats: {}, matches: {}, games: {}, calls: [], show: { mode: "bracket" },
    note: "", champion: null, finishedAt: null, nextCall: 1,
  };
}

// ---------- helpers ----------
const playing = (s, id) => id && id !== EMPTY && s.seats[id]?.status === "in" && s.seats[id].hearts > 0;
export const survivors = (s) => (s.draw.order || []).filter((id) => playing(s, id));
const heartCounts = (s) => s.draw.order.map((id) => playing(s, id) ? s.seats[id].hearts : 0);
// A private ruling can seal one board early. Only a whole wave can go on air.
export const released = (s, wave) => wave < s.wave || wave === s.recap?.wave ||
  (!s.stopped && s.phase !== "running" && wave === s.wave);
export const turnOf = (g) => (g.moves.length % 2 === 0 ? "w" : "b");
export const colourOf = (g, seat) => (g.w === seat ? "w" : g.b === seat ? "b" : null);
export const currentGame = (s, m) => s.games[m.legs.at(-1)];
export const matchOf = (s, seat) =>
  Object.values(s.matches).filter((m) => m.slots.includes(seat)).sort((a, b) => b.wave - a.wave)[0] || null;
const gamesWith = (s, status) => Object.values(s.games).filter((g) => g.status === status);

export function cleanAlias(text) {
  const alias = String(text ?? "").normalize("NFKC").replace(/[\p{C}\p{Zl}\p{Zp}]/gu, "").replace(/\s+/g, " ").trim();
  const length = [...alias].length;
  if (length < 2 || length > 24) refuse("alias", "Please choose an event name of 2 to 24 characters.");
  if (!/[\p{L}\p{N}]/u.test(alias)) refuse("alias", "An event name needs at least one letter or number.");
  return alias;
}
const cleanNote = (text, max = 240) =>
  String(text ?? "").normalize("NFC").replace(/[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu, " ").trim().slice(0, max);

// ---------- scheduling ----------
function dueAt(s) {
  let best = null;
  const consider = (at, kind, id) => { if (at != null && (!best || at < best.at)) best = { at, kind, id }; };
  // A new wave can only open after all earlier matches are sealed. Only
  // the latest leg of an unsealed match can have a live deadline.
  const wave = nodesInWave(s.config.size, s.wave);
  for (const node of wave) {
    const m = s.matches[node];
    if (m?.status !== "playing") continue;
    const g = currentGame(s, m);
    if (g.status === "checkin") consider(g.graceUntil ?? g.startsAt, g.graceUntil != null ? "grace" : "start", g.id);
    else if (g.status === "running") consider(g.turnAt + g.clock[turnOf(g)], "flag", g.id);
    else if (g.status === "held") {
      if (g.hold.resumeAt != null) consider(g.hold.resumeAt, "resume", g.id);
      else if (g.hold.readyBy != null) consider(g.hold.readyBy, "resume", g.id);
    }
  }
  for (const node of wave) {
    const m = s.matches[node];
    if (m?.status === "provisional" && m.sealAt != null) consider(m.sealAt, "seal", m.node);
  }
  return best;
}
export const nextDeadline = (s) => dueAt(s)?.at ?? null;

function advance(s, now, ev) {
  for (let guard = 0; guard < 10_000; guard++) {
    const due = dueAt(s);
    if (!due || due.at > now) return;
    if (due.kind === "seal") sealMatch(s, s.matches[due.id], now, ev);
    else {
      const g = s.games[due.id];
      if (due.kind === "flag") {
        const colour = turnOf(g);
        g.clock[colour] = 0;
        endGame(s, g, flagOutcome(replay(g.moves), colour), now, ev);
      } else if (due.kind === "resume") {
        g.status = "running"; g.turnAt = now; g.hold = null; g.rev++;
        ev("game.resumed", { game: g.id, clock: { ...g.clock } });
      } else {
        const here = [g.present.w, g.present.b];
        if (here[0] && here[1]) startGame(g, now, ev);
        else if (due.kind === "start") { g.graceUntil = g.startsAt + s.config.graceMs; ev("game.grace", { game: g.id }); }
        else noShow(s, g, now, ev);
      }
    }
  }
  throw new Error("Scheduler did not settle");
}

function startGame(g, now, ev) {
  g.status = "running"; g.startedAt = now; g.turnAt = now; g.graceUntil = null; g.rev++;
  ev("game.started", { game: g.id });
}

// ---------- games and matches ----------
function colourHistory(s) {
  const openers = Object.values(s.games).filter((g) => g.leg === 1 && g.startedAt != null).sort((a, b) => a.startedAt - b.startedAt);
  const balances = new Map(), latest = new Map();
  for (const { w, b } of openers) {
    balances.set(w, (balances.get(w) ?? 0) + 1);
    balances.set(b, (balances.get(b) ?? 0) - 1);
    latest.set(w, "w"); latest.set(b, "b");
  }
  return { balance: id => balances.get(id) ?? 0, last: id => latest.get(id) ?? null };
}
function pickColours(s, [x, y], node, { balance, last }) {
  const cost = (w, b) => [Math.abs(balance(w) + 1) + Math.abs(balance(b) - 1), (last(w) === "w") + (last(b) === "b")];
  const a = cost(x, y), b = cost(y, x);
  const diff = a[0] - b[0] || a[1] - b[1] || (parseInt(sha256(`${s.draw.seed}|colour|${node}`).slice(0, 2), 16) % 2 ? 1 : -1);
  return diff < 0 ? { w: x, b: y } : { w: y, b: x };
}

function addGame(s, m, colours, tc, startsAt, ev) {
  const leg = m.legs.length + 1;
  const g = {
    id: `${m.node}${leg}`, node: m.node, leg, ...colours, decider: tc === "decider", inc: s.config[tc].inc,
    status: "checkin", startsAt, graceUntil: null, moved: false, present: { w: false, b: false },
    clock: { w: s.config[tc].w, b: s.config[tc].b }, turnAt: null, startedAt: null,
    moves: [], rev: 0, hold: null, outcome: null, endedAt: null,
  };
  s.games[g.id] = g; m.legs.push(g.id); m.status = "playing";
  ev("game.scheduled", { game: g.id, w: g.w, b: g.b, startsAt });
}

function endGame(s, g, outcome, now, ev) {
  g.status = "ended"; g.outcome = outcome; g.endedAt = now; g.hold = null; g.rev++;
  ev("game.ended", { game: g.id, outcome });
  const m = s.matches[g.node];
  if (outcome.winner) return settle(s, m, g[outcome.winner], g[other(outcome.winner)], outcome.reason, now, ev);
  if (g.decider) return settle(s, m, g.b, g.w, "draw_odds", now, ev);
  const colours = s.config.deciderColours === "reverse" ? { w: g.b, b: g.w } : { w: g.w, b: g.b };
  addGame(s, m, colours, "decider", now + s.config.gapMs, ev);
}

function noShow(s, g, now, ev) {
  const m = s.matches[g.node];
  g.status = "ended"; g.endedAt = now; g.unplayed = true; g.rev++;
  const { w, b } = g.present;
  if (!w && !b) {
    for (const id of [g.w, g.b]) leave(s, id, now, ev, "absent");
    return settle(s, m, EMPTY, EMPTY, "both_absent", now, ev);
  }
  settle(s, m, w ? g.w : g.b, w ? g.b : g.w, "absent", now, ev);
}

function settle(s, m, winner, loser, reason, now, ev) {
  Object.assign(m, { status: "provisional", winner, loser, reason, decidedAt: now, sealAt: null });
  ev("match.provisional", { node: m.node, winner, loser, reason });
  closeWave(s, now, ev);
}

function closeWave(s, now, ev) {
  const matches = nodesInWave(s.config.size, s.wave).map((n) => s.matches[n]).filter(Boolean);
  if (matches.some((m) => m.status === "playing")) return;
  if (s.waveClosedAt == null) { s.waveClosedAt = now; ev("wave.closed", { wave: s.wave }); }
  for (const m of matches) if (m.status === "provisional" && m.sealAt == null) {
    // Older provisional matches may be shared with the previous state.
    s.matches[m.node] = { ...m, sealAt: now + s.config.reviewMs };
  }
  if (matches.every((m) => m.status === "sealed")) nextWave(s, now, ev);
}

function sealMatch(s, m, now, ev) {
  m.status = "sealed"; m.sealedAt = now;
  const loser = s.seats[m.loser];
  if (loser && loser.status === "in" && !m.debited) {
    m.debited = true; loser.hearts -= 1;
    if (loser.hearts === 0) { loser.status = "out"; loser.outAt = now; }
  }
  ev("match.sealed", { node: m.node, winner: m.winner, loser: m.loser, reason: m.reason });
  closeWave(s, now, ev);
}

function nextWave(s, now, ev) {
  if (survivors(s).length <= 1) finish(s, now, ev);
  s.recap = recordWave(s, heartCounts(s));
  s.replayAt = null;
  if (s.phase === "finished") return;
  const bracket = getBracket(s.config.size);
  const breakHere = s.config.sessionBreak && (bracket.breaks
    ? bracket.breaks.includes(s.wave) && survivors(s).length > 2
    : s.session === 1 && s.wave === bracket.sessionBreakAfter);
  const pilotBreak = s.config.pilot && s.wave === 2;
  if (pilotBreak) s.note = "That’s the end of the two-wave playtest. Save your games. The bracket is safe here.";
  if (pilotBreak || breakHere || now - s.sessionStartedAt > s.config.sessionLimitMs) {
    s.phase = "intermission"; ev("session.closed", { session: s.session, wave: s.wave });
    return;
  }
  const { gapMs, reviewMs } = s.config;
  openWave(s, s.wave + 1, Math.max(s.waveClosedAt + gapMs, now + gapMs - reviewMs), now, ev);
}

function openWave(s, wave, startsAt, now, ev) {
  const size = s.config.size;
  if (wave > waveCount(size)) return finish(s, now, ev);
  s.wave = wave; s.waveClosedAt = null; s.waveOpenedAt = now;
  s.waveHearts = heartCounts(s);
  const feed = (ref) => {
    const [kind, key] = ref.split(":");
    const id = kind === "S" ? s.draw.order[key - 1] : s.matches[key][kind === "W" ? "winner" : "loser"];
    return playing(s, id) ? id : EMPTY;
  };
  const history = colourHistory(s);
  ev("wave.opened", { wave, startsAt });
  for (const node of nodesInWave(size, wave)) {
    const { from } = nodeInfo(size, node);
    const slots = from.map(feed);
    const m = { node, wave, slots, legs: [], status: "playing", winner: null, loser: null, reason: null, sealAt: null, debited: false, challenge: null, consent: {}, moments: {} };
    s.matches[node] = m;
    if (slots.includes(EMPTY)) {
      // An empty seat passes its opponent through: no game, no colour, no lost heart.
      const only = slots.find((x) => x !== EMPTY) ?? EMPTY;
      Object.assign(m, { status: "sealed", winner: only, loser: EMPTY, reason: only === EMPTY ? "empty" : "pass", sealedAt: now });
    } else addGame(s, m, pickColours(s, slots, node, history), "opener", startsAt, ev);
  }
  if (nodesInWave(size, wave).every((n) => s.matches[n].status === "sealed")) {
    if (survivors(s).length <= 1) finish(s, now, ev);
    else openWave(s, wave + 1, startsAt, now, ev);
  }
}

function finish(s, now, ev) {
  const left = survivors(s);
  // If every opening board went empty, a first-wave rest is not a title.
  if (left.length === 1 && s.wave === 1 && !matchOf(s, left[0])) {
    leave(s, left.pop(), now, ev, "no_contest");
  }
  s.phase = "finished"; s.finishedAt = now; s.champion = left.length === 1 ? left[0] : null;
  ev("event.finished", { champion: s.champion });
}

function leave(s, id, now, ev, why = "left") {
  const seat = s.seats[id];
  seat.status = "left"; seat.leftAt = now;
  ev("seat.left", { seat: id, why });
}

function holdGame(s, g, reason, now, ev, { charge = true, released = false } = {}) {
  if (charge && g.turnAt != null) g.clock[turnOf(g)] = Math.max(1, g.clock[turnOf(g)] - (now - g.turnAt));
  g.status = "held"; g.turnAt = null; g.rev++;
  g.hold = { reason, at: now, released, ready: { w: false, b: false }, resumeAt: null, readyBy: released ? now + s.config.resumeWaitMs : null };
  ev("game.held", { game: g.id, reason, clock: { ...g.clock } });
}

function openStage(s, mode, now) {
  s.stageNumber = (s.stageNumber ?? 0) + 1;
  return { mode, id: `${mode[0]}${now}-${s.stageNumber}`, openedAt: now };
}

/** After a restart: never charge outage time, never flag from it. Boards wait for both players. */
export function recover(state, now) {
  const s = structuredClone(state); const events = [];
  const ev = (type, data) => events.push({ type, at: now, ...data });
  // Audience responses are deliberately ephemeral. Give a reopened question a
  // fresh identity so a delayed answer cannot be counted in a new poll.
  if (s.show.mode === "vote" || (s.show.mode === "moment" && s.show.step === 0)) {
    s.show = { ...s.show, ...openStage(s, s.show.mode, now), reopened: true };
    ev("stage", { show: { ...s.show } });
  }
  if (s.draw.order && !released(s, s.wave) && !s.waveHearts) {
    // Pre-release snapshots have no opening ledger. Undo any early debits.
    const matches = Object.values(s.matches).filter((m) => m.wave === s.wave);
    s.waveHearts = s.draw.order.map((id) => {
      const m = matches.find((x) => x.slots.includes(id));
      if (!m) return playing(s, id) ? s.seats[id].hearts : 0;
      return s.seats[id].hearts + (m.debited && m.loser === id ? 1 : 0);
    });
  }
  for (const g of gamesWith(s, "running")) holdGame(s, g, "service", now, ev, { charge: false, released: true });
  for (const g of gamesWith(s, "held")) if (g.hold.released) { g.hold.resumeAt = null; g.hold.ready = { w: false, b: false }; g.hold.readyBy = now + s.config.resumeWaitMs; }
  for (const g of gamesWith(s, "checkin")) if ((g.graceUntil ?? g.startsAt) < now + s.config.gapMs) { g.startsAt = now + s.config.gapMs; g.graceUntil = null; }
  for (const m of Object.values(s.matches)) if (m.status === "provisional" && m.sealAt != null) m.sealAt = Math.max(m.sealAt, now + s.config.reviewMs);
  if (events.length) ev("service.recovered", {});
  return { state: s, events };
}

// ---------- commands ----------
const seatIn = (s, actor) => s.seats[actor.seat] || refuse("seat", "You don't have a seat in this event.");
function myGame(s, cmd, actor) {
  const g = s.games[cmd.game] || refuse("game", "That game doesn't exist.");
  const colour = colourOf(g, actor.seat) || refuse("seat", "That isn't your board.");
  return { g, colour };
}
function myMatch(s, cmd, actor) {
  const m = s.matches[cmd.node];
  if (!m || !m.slots.includes(actor.seat)) refuse("seat", "That isn't your match.");
  return m;
}
function offStage(s, node) {
  const show = s.show;
  if (show.key?.startsWith(node + ":") || show.options?.some((k) => k.startsWith(node + ":"))) s.show = { mode: "bracket" };
}
const canShow = (s, m) => m.status === "sealed" && released(s, m.wave) &&
  m.slots.every((id) => !s.seats[id]?.noSpotlight && m.consent[id] === true);

function checkSharing(s, actor) {
  if (seatIn(s, actor).noSpotlight) refuse("privacy", "Turn the spotlight back on before sharing a game.");
}

/** Resolve "B:seat" or "study:a" to a position and its continuation. Returns null when it may not be shown. */
export function momentFor(s, key) {
  if (typeof key !== "string") return null;
  const [node, id, extra] = key.split(":");
  if (!id || extra !== undefined) return null;
  if (node === "study") {
    const study = Object.hasOwn(STUDIES, id) && STUDIES[id];
    return study ? { key, ...study, study: true } : null;
  }
  const m = s.matches[node];
  if (!m?.moments || !Object.hasOwn(m.moments, id) || !canShow(s, m)) return null;
  const pick = m.moments[id];
  const g = s.games[pick.game];
  const line = g.moves.slice(pick.ply, pick.ply + 4);
  const board = replay(g.moves.slice(0, pick.ply));
  return { key, fen: board.fen(), line, thought: pick.thought, by: pick.showName ? s.seats[id].alias : null, title: "One Useful Move" };
}
export const availableMoments = (s) => [
  ...Object.values(s.matches).flatMap((m) => Object.keys(m.moments).map((id) => `${m.node}:${id}`)),
  ...Object.keys(STUDIES).map((id) => `study:${id}`),
].filter((key) => momentFor(s, key));

const COMMANDS = {
  // ----- players -----
  move: ["player", (s, c, a, now, ev) => {
    const { g, colour } = myGame(s, c, a);
    if (g.status === "held") refuse("held", "The arbiter has stopped both clocks. Your move was not played.");
    if (g.status !== "running") refuse("over", "That game isn't running. Your move was not played.");
    if (turnOf(g) !== colour) refuse("turn", "It's your opponent's turn.");
    if (c.turn !== g.moves.length) refuse("stale", "The board had already changed. Your move was not played.");
    const outcome = checkedMove(g.moves, c.uci, `${s.id}:${g.id}`);
    if (outcome === false) refuse("illegal", "That move isn't legal here. Your clock is still running.");
    g.clock[colour] += g.inc - Math.max(0, now - g.turnAt);
    g.moves.push(c.uci); g.turnAt = now; g.rev++;
    ev("game.move", { game: g.id, uci: c.uci, clock: { ...g.clock } });
    if (outcome) {
      if (s.config.size >= MIN_FIELD) ownMatch(s, g);
      endGame(s, g, outcome, now, ev);
    }
  }],
  ready: ["player", (s, c, a, now, ev) => {
    if (s.phase === "lobby") { seatIn(s, a).ready = c.ready !== false; return; }
    const { g, colour } = myGame(s, c, a);
    if (g.status === "held") {
      if (!g.hold.released) refuse("held", "The arbiter hasn't reopened this board yet.");
      g.hold.ready[colour] = true;
      if (g.hold.ready.w && g.hold.ready.b && g.hold.resumeAt == null) g.hold.resumeAt = now + s.config.leadMs;
    } else if (g.status === "checkin") {
      g.present[colour] = true;
      if (g.graceUntil != null && g.present.w && g.present.b) { g.startsAt = now + s.config.leadMs; g.graceUntil = null; }
    } else refuse("over", "There's nothing to check in for right now.");
    g.rev++;
    ev("seat.ready", { game: g.id, seat: a.seat });
  }],
  breather: ["player", (s, c, a, now, ev) => {
    const seat = seatIn(s, a);
    const { g } = myGame(s, c, a);
    if (seat.breathers < 1) refuse("breather", "You've already used your breather for this event.");
    if (g.status !== "checkin" || now >= g.startsAt) refuse("breather", "A breather can be taken before the listed start time.");
    if (g.moved) refuse("breather", "This start has already been moved once. You still have your breather.");
    seat.breathers -= 1;
    for (const x of gamesWith(s, "checkin")) if (!x.moved && x.graceUntil == null) { x.startsAt += s.config.breatherMs; x.moved = true; x.rev++; }
    ev("start.moved", { by: a.seat });
  }],
  resign: ["player", (s, c, a, now, ev) => {
    const { g, colour } = myGame(s, c, a);
    if (g.status !== "running" && !(g.status === "held" && g.startedAt)) refuse("over", "That game isn't running.");
    if (s.config.size >= MIN_FIELD) ownMatch(s, g);
    endGame(s, g, { winner: other(colour), reason: "resignation" }, now, ev);
  }],
  withdraw: ["player", (s, c, a, now, ev) => {
    const seat = seatIn(s, a);
    if (s.phase === "lobby") { delete s.seats[a.seat]; ev("seat.left", { seat: a.seat, why: "lobby" }); return; }
    if (s.phase === "finished" || seat.status !== "in") refuse("over", "Your run has already ended.");
    leave(s, a.seat, now, ev);
    const m = matchOf(s, a.seat);
    if (m?.status === "playing") {
      const g = currentGame(s, m), colour = colourOf(g, a.seat);
      if (g.status === "checkin") { g.status = "ended"; g.unplayed = true; g.endedAt = now; g.rev++; settle(s, m, g[other(colour)], a.seat, "withdrawal", now, ev); }
      else endGame(s, g, { winner: other(colour), reason: "withdrawal" }, now, ev);
    } else if (s.phase === "intermission" && survivors(s).length <= 1) finish(s, now, ev);
  }],
  challenge: ["player", (s, c, a, now, ev) => {
    const m = myMatch(s, c, a);
    if (m.status !== "provisional") refuse("sealed", "The time to question this result has passed. You can still message the arbiter.");
    m.status = "held"; m.sealAt = null; m.challenge = { by: a.seat, note: cleanNote(c.note), at: now };
    ev("match.challenged", { node: m.node, by: a.seat });
  }],
  call: ["player", (s, c, a, now, ev) => {
    seatIn(s, a);
    if (s.calls.filter((x) => x.seat === a.seat && !x.done).length >= 3) refuse("calls", "The arbiter already has three open messages from you.");
    const kind = ["help", "dead", "fairplay", "safety"].includes(c.kind) ? c.kind : "help";
    s.calls.push({ id: s.nextCall++, seat: a.seat, kind, note: cleanNote(c.note), at: now, done: false });
    ev("arbiter.called", { seat: a.seat, kind });
  }],
  privacy: ["player", (s, c, a, now, ev) => {
    const seat = seatIn(s, a);
    if (s.config.size < MIN_FIELD || typeof c.noSpotlight !== "boolean") {
      refuse("privacy", "Choose a spotlight setting for this field.");
    }
    seat.noSpotlight = c.noSpotlight;
    if (seat.noSpotlight) {
      if (s.draw.order?.[s.featuredSlot - 1] === a.seat) s.featuredSlot = 0;
      // A later change of mind must never revive a previous offer or consent.
      for (const m of Object.values(s.matches)) {
        if (!m.slots.includes(a.seat)) continue;
        if (m.consent[a.seat]) m.consent[a.seat] = false;
        delete m.moments[a.seat];
        offStage(s, m.node);
      }
    }
    ev("seat.privacy", { seat: a.seat, noSpotlight: seat.noSpotlight });
  }],
  consent: ["player", (s, c, a, now, ev) => {
    const m = myMatch(s, c, a);
    if (c.yes === true) checkSharing(s, a);
    m.consent[a.seat] = c.yes === true;
    if (!m.consent[a.seat]) offStage(s, m.node);
    ev("moment.consent", { node: m.node, seat: a.seat, yes: m.consent[a.seat] });
  }],
  moment: ["player", (s, c, a, now, ev) => {
    const m = myMatch(s, c, a);
    if (c.game == null) { delete m.moments[a.seat]; offStage(s, m.node); return; }
    checkSharing(s, a);
    const g = s.games[c.game];
    if (!g || g.node !== m.node || g.status !== "ended") refuse("moment", "Choose a move from a finished game in this match.");
    if (!Number.isInteger(c.ply) || c.ply < 0 || c.ply >= g.moves.length) refuse("moment", "Choose a move from this game.");
    m.moments[a.seat] = { game: g.id, ply: c.ply, thought: cleanNote(c.thought), showName: c.showName === true };
    offStage(s, m.node);
    ev("moment.offered", { node: m.node, seat: a.seat });
  }],

  // ----- host -----
  rename: ["host", (s, c, a, now, ev) => {
    const seat = s.seats[c.seat] || refuse("seat", "No such seat.");
    seat.alias = uniqueAlias(s, c.alias, c.seat); ev("seat.renamed", { seat: c.seat });
  }],
  remove: ["host", (s, c, a, now, ev) => {
    if (!s.seats[c.seat]) refuse("seat", "No such seat.");
    if (s.phase === "lobby") { delete s.seats[c.seat]; ev("seat.removed", { seat: c.seat }); return; }
    COMMANDS.withdraw[1](s, {}, { seat: c.seat }, now, ev);
    ev("seat.removed", { seat: c.seat });
  }],
  draw: ["host", (s, c, a, now, ev) => {
    if (s.phase !== "lobby") refuse("phase", "The draw has already happened.");
    const ready = Object.values(s.seats).filter((x) => x.ready).map((x) => x.id);
    if (c.readyCount !== undefined) {
      // Never discard a ready player to reach a host-selected number. The
      // signed-in desk must explicitly confirm the whole current ready count.
      if (s.config.size < 100 || ready.length < MIN_FIELD || ready.length >= s.config.size || c.readyCount !== ready.length) {
        refuse("ready", `Check the field again. ${ready.length} players are ready for ${s.config.size} seats.`);
      }
      s.config.capacity = s.config.size;
      s.config.size = ready.length;
    } else if (ready.length < s.config.size) {
      refuse("ready", `This event needs ${s.config.size} ready players. ${ready.length} are ready.`);
    }
    const phrase = cleanNote(c.phrase, 80);
    if (!phrase) refuse("phrase", "Ask the room for a word to complete the draw.");
    s.draw.phrase = phrase;
    s.draw.roster = ready.slice().sort();
    const order = drawOrder(s.draw.seed, phrase, ready);
    s.draw.order = order.slice(0, s.config.size);
    const chosenSeats = new Set(s.draw.order);
    for (const seat of Object.values(s.seats)) {
      const chosen = chosenSeats.has(seat.id);
      Object.assign(seat, chosen ? { status: "in", hearts: 2, breathers: s.config.breathers } : { status: "not_drawn" });
    }
    ev("event.drawn", { phrase, seed: s.draw.seed, order: s.draw.order,
      ...(s.config.capacity ? { capacity: s.config.capacity, readyCount: s.config.size } : {}) });
    s.phase = "running"; s.session = 1; s.sessionStartedAt = now;
    openWave(s, 1, now + s.config.gapMs, now, ev);
  }],
  session: ["host", (s, c, a, now, ev) => {
    if (s.phase !== "intermission") refuse("phase", "The event isn't between sessions.");
    s.phase = "running"; s.session += 1; s.sessionStartedAt = now; s.note = "";
    ev("session.opened", { session: s.session });
    openWave(s, s.wave + 1, now + s.config.gapMs, now, ev);
  }],
  note: ["host", (s, c) => { s.note = cleanNote(c.text, 200); }],
  delay: ["host", (s, c, a, now, ev) => {
    const minutes = Number(c.minutes);
    if (!(minutes >= 1 && minutes <= 30)) refuse("delay", "Move the start by 1 to 30 minutes.");
    const list = gamesWith(s, "checkin");
    if (!list.length) refuse("delay", "No game is waiting to start.");
    for (const g of list) { g.startsAt = Math.max(now, g.startsAt) + minutes * MIN; g.graceUntil = null; g.rev++; }
    ev("start.moved", { by: a.role });
  }],
  hold: ["host", (s, c, a, now, ev) => {
    const list = c.game ? [s.games[c.game]].filter((g) => g?.status === "running") : gamesWith(s, "running");
    if (!list.length) refuse("hold", "No board is running.");
    for (const g of list) holdGame(s, g, "arbiter", now, ev);
  }],
  release: ["host", (s, c, a, now, ev) => {
    const list = gamesWith(s, "held").filter((g) => !c.game || g.id === c.game);
    if (!list.length) refuse("hold", "No board is on hold.");
    for (const g of list) if (!g.hold.released) { g.hold.released = true; g.hold.readyBy = now + s.config.resumeWaitMs; g.rev++; ev("game.released", { game: g.id }); }
  }],
  callDone: ["host", (s, c) => { const x = s.calls.find((y) => y.id === c.id); if (x) x.done = true; }],
  end: ["host", (s, c, a, now, ev) => {
    if (s.phase === "finished") refuse("phase", "The event has ended.");
    for (const g of Object.values(s.games)) if (g.status !== "ended") { g.status = "ended"; g.endedAt = now; g.stopped = true; g.hold = null; g.rev++; }
    for (const m of Object.values(s.matches)) if (m.status !== "sealed") Object.assign(m, { status: "sealed", reason: "stopped", winner: null, loser: null, sealAt: null });
    s.phase = "finished"; s.finishedAt = now; s.champion = null; s.stopped = true;
    ev("event.stopped", {});
  }],
  featureThread: ["host", (s, c, a, now, ev) => {
    if (!Number.isInteger(c.slot) || c.slot < 0 || (c.slot && !s.draw.order?.[c.slot - 1])) {
      refuse("slot", "Choose a seat in this draw, or use automatic selection.");
    }
    if (c.slot && s.seats[s.draw.order[c.slot - 1]].noSpotlight) {
      refuse("privacy", "This seat is unavailable for the spotlight.");
    }
    s.featuredSlot = c.slot;
    ev("thread.featured", { slot: c.slot });
  }],
  replayThread: ["host", (s, c, a, now, ev) => {
    if (!s.recap || s.recap.wave !== c.wave) refuse("wave", "Choose the most recently released wave.");
    s.show = { mode: "bracket" };
    s.replayAt = now;
    ev("thread.replay", { wave: c.wave });
  }],
  stage: ["host", (s, c, a, now, ev) => {
    if (c.mode === "bracket") { s.show = { mode: "bracket" }; return; }
    const encore = c.encore === true;
    if (c.mode === "vote") {
      const options = Array.isArray(c.options) ? [...new Set(c.options)] : [];
      if (options.length < 2 || options.length > 4 || options.some((k) => !momentFor(s, k) || (encore && k.startsWith("study:")))) {
        refuse("stage", "Choose 2 to 4 positions that can be shown.");
      }
      s.show = { ...openStage(s, "vote", now), ...(encore && { encore }), options };
    } else if (c.mode === "moment") {
      if (!momentFor(s, c.key)) refuse("stage", "That position can't be shown. Both players have to agree.");
      if (encore && !(s.show.mode === "vote" && s.show.encore && s.show.options.includes(c.key))) {
        refuse("stage", "Choose a position from the current encore vote.");
      }
      s.show = { ...openStage(s, "moment", now), ...(encore && { encore }), key: c.key, step: 0 };
    } else if (c.mode === "next" || c.mode === "compare") {
      const show = s.show;
      if (show.mode !== "moment") refuse("stage", "Put a position on screen first.");
      const x = momentFor(s, show.key);
      if (!x || (c.stageId != null && show.id !== c.stageId))
        refuse("stage", "The position has changed.");
      if (c.mode === "compare") {
        // Never accept chess moves from the director. The server owns both lines.
        if (!x.duel || show.step < 1 || show.id !== c.stageId ||
            ![0,1].includes(c.choice) || !Number.isInteger(c.ply) ||
            c.ply < 0 || c.ply > x.duel.lines[c.choice].length)
          refuse("stage","Reveal the answer before comparing these moves.");
        show.choice = c.choice;
        show.step = 1 + c.ply; // 1 is the revealed position, never reopen voting.
      } else {
        const line = x.duel?.lines[show.choice ?? x.duel.answer] ?? x.line;
        show.step = Math.min(show.step + 1, 1 + line.length);
      }
    } else refuse("stage", "Unknown screen.");
    ev("stage", { show: { ...s.show } });
  }],

  // ----- arbiter -----
  setClock: ["arbiter", (s, c, a, now, ev) => {
    const g = s.games[c.game];
    if (g?.status !== "held") refuse("hold", "Stop the board before changing its clocks.");
    for (const k of ["w", "b"]) if (!(Number.isFinite(c[k]) && c[k] >= 1000 && c[k] <= 60 * MIN)) refuse("clock", "Clocks must be between 1 second and 60 minutes.");
    const before = { ...g.clock };
    g.clock = { w: Math.round(c.w), b: Math.round(c.b) }; g.rev++;
    ev("ruling.clock", { game: g.id, before, after: { ...g.clock }, why: cleanNote(c.why) });
  }],
  ruleGame: ["arbiter", (s, c, a, now, ev) => {
    const g = s.games[c.game];
    if (g?.status !== "held") refuse("hold", "Stop the board before ruling on it.");
    if (!["w", "b", "draw"].includes(c.result)) refuse("ruling", "Choose White, Black or a draw.");
    if (!cleanNote(c.why)) refuse("why", "Write a short reason for the record.");
    ev("ruling.game", { game: g.id, result: c.result, why: cleanNote(c.why) });
    endGame(s, g, { winner: c.result === "draw" ? null : c.result, reason: "arbiter" }, now, ev);
  }],
  ruleMatch: ["arbiter", (s, c, a, now, ev) => {
    const m = s.matches[c.node];
    if (m?.status !== "held") refuse("ruling", "That result isn't being questioned.");
    if (!cleanNote(c.why)) refuse("why", "Write a short reason for the record.");
    ev("ruling.match", { node: m.node, decision: c.decision, before: { winner: m.winner, reason: m.reason }, why: cleanNote(c.why) });
    m.challenge = { ...m.challenge, resolved: now };
    if (c.decision === "replay") {
      if (!m.slots.every((id) => playing(s, id))) refuse("ruling", "A replay needs both players.");
      s.waveClosedAt = null; m.winner = m.loser = null;
      return addGame(s, m, { w: currentGame(s, m).w, b: currentGame(s, m).b }, currentGame(s, m).decider ? "decider" : "opener", now + s.config.gapMs, ev);
    }
    if (c.decision === "swap") {
      if (!m.slots.includes(m.loser) || s.seats[m.loser].status !== "in") refuse("ruling", "That player has left the event.");
      [m.winner, m.loser] = [m.loser, m.winner]; m.reason = "arbiter";
    } else if (c.decision !== "uphold") refuse("ruling", "Choose uphold, swap or replay.");
    sealMatch(s, m, now, ev);
  }],
};

export function drawOrder(seed, phrase, roster) {
  const rank = new Map(roster.map((id) => [id, sha256(`${seed}|${phrase}|${id}`)]));
  return roster.slice().sort((a, b) => (rank.get(a) < rank.get(b) ? -1 : 1));
}

const foldedAliases = new WeakMap();
function foldedAlias(seat) {
  const cached = foldedAliases.get(seat);
  if (cached?.alias === seat.alias) return cached.key;
  const key = seat.alias.toLocaleLowerCase("en");
  foldedAliases.set(seat, { alias: seat.alias, key });
  return key;
}

function uniqueAlias(s, text, self) {
  const alias = cleanAlias(text);
  const key = alias.toLocaleLowerCase("en");
  if (Object.values(s.seats).some((x) => x.id !== self && foldedAlias(x) === key)) refuse("alias", "Somebody already has that name. Please choose another.");
  return alias;
}

// A terminal move can add a decider or settle its match. Other matches
// remain shared until the last result opens a simultaneous review window.
function ownMatch(s, g) {
  const m = s.matches[g.node];
  s.matches = { ...s.matches, [g.node]: { ...m, legs: m.legs.slice() } };
}

const RANK = { player: 0, host: 1, arbiter: 2 };
export function dispatch(state, cmd, actor, now) {
  // Never patch over an outstanding deadline. Timers may affect the
  // entire field and must run on a private copy before the command.
  const large = state.config.size >= MIN_FIELD;
  const inLobby = large && state.phase === "lobby" &&
    (cmd.type === "ready" || (cmd.type === "join" && actor.role === "system"));
  const one = large && state.phase === "running" &&
    (cmd.type === "move" || cmd.type === "ready" || cmd.type === "resign") &&
    typeof cmd.game === "string" && Object.hasOwn(state.games, cmd.game) &&
    (nextDeadline(state) ?? Infinity) > now;
  let s;
  if (inLobby) {
    s = { ...state, seats: { ...state.seats } };
    if (cmd.type === "ready" && Object.hasOwn(state.seats, actor.seat))
      s.seats[actor.seat] = { ...state.seats[actor.seat] };
  } else if (one) {
    s = { ...state, games: { ...state.games, [cmd.game]: structuredClone(state.games[cmd.game]) } };
  } else s = structuredClone(state);
  const events = [];
  const ev = (type, data) => events.push({ type, at: now, ...data });
  if (cmd.type === "stall" && actor.role === "system") {
    // The service itself was late. Credit first, then let time pass: the other order would flag someone for our delay.
    for (const g of gamesWith(s, "running")) g.turnAt = Math.min(now, g.turnAt + cmd.ms);
    ev("service.stall", { ms: Math.round(cmd.ms) });
    return { state: s, events };
  }
  if (!one && !inLobby) advance(s, now, ev);
  if (cmd.type === "tick") return { state: s, events };
  if (cmd.type === "join" && actor.role === "system") {
    if (s.phase !== "lobby") refuse("phase", "Entry has closed for this event. You're welcome to watch.");
    if (Object.keys(s.seats).length >= (s.config.size >= 100 ? Math.max(256, s.config.size) : 64)) refuse("full", "The entry list is full. You're welcome to watch.");
    s.seats[cmd.seat] = {
      id: cmd.seat, alias: uniqueAlias(s, cmd.alias), status: "lobby", ready: false, hearts: 2, breathers: 0, joinedAt: now,
      noSpotlight: s.config.size >= MIN_FIELD && cmd.noSpotlight === true,
    };
    ev("seat.joined", { seat: cmd.seat });
    return { state: s, events };
  }
  const entry = Object.hasOwn(COMMANDS, cmd.type) ? COMMANDS[cmd.type] : null;
  if (!entry) refuse("unknown", "Arena doesn't know that action.");
  const [need, run] = entry;
  if (need === "player" ? actor.role !== "player" : !(RANK[actor.role] >= RANK[need])) refuse("role", "You can't do that from here.");
  run(s, cmd, actor, now, ev);
  return { state: s, events };
}
