/**
 * What each audience is allowed to know. The public view never contains a live position, clock, move count,
 * individual readiness, absence reason, question or hold. It says "playing" until the whole wave clears.
 */
import { EMPTY, getBracket } from "./bracket.js";
import { availableMoments, colourOf, currentGame, matchOf, momentFor, released, survivors, turnOf } from "./arena.js";
import { replay, toPgn } from "./chess.js";

const PUBLIC_REASON = { draw_odds: "Drawn decider", pass: "No game needed", empty: "No game needed", stopped: "Event stopped" };

function bracket(s, own) {
  const fixtures = own ?? getBracket(s.config.size).matches;
  return fixtures.map(([node, wave, ...from]) => {
    const m = s.matches[node];
    const pending = !own && m && !released(s, wave);
    // Empty feeders are visible at the draw. Keep the rest label, and publish
    // the advancing seat together with the played results.
    const hidden = pending && m.legs.length;
    const sealed = m?.status === "sealed" && !hidden;
    const stopped = hidden && s.stopped;
    const advanced = sealed && m.winner !== EMPTY && currentGame(s, m)?.unplayed;
    return {
      node, wave, from,
      slots: m ? m.slots.map((id) => (id === EMPTY ? { empty: true } : { id, alias: s.seats[id].alias })) : [null, null],
      status: !m ? "waiting" : sealed || stopped ? "sealed" : "playing",
      winner: sealed && !pending && m.winner !== EMPTY ? m.winner : null,
      note: stopped ? PUBLIC_REASON.stopped : advanced ? "Advanced" : sealed ? PUBLIC_REASON[m.reason] || null : null,
    };
  });
}

function stage(s, crowd) {
  const show = s.show;
  const question = {
    id: show.id, openedAt: show.openedAt, ...(show.reopened && { reopened: true }), ...(show.encore && { encore: true }),
  };
  if (show.mode === "vote") {
    const options = show.options.map((k) => momentFor(s, k)).map((x, i) => x && ({ n: i + 1, title: x.study ? x.title : `Position ${i + 1}`, fen: x.fen }));
    if (options.some((x) => !x)) return { mode: "bracket" };
    return { mode: "vote", ...question, options, votes: crowd?.votes(show) || options.map(() => 0) };
  }
  if (show.mode === "moment") {
    const x = momentFor(s, show.key);
    if (!x) return { mode: "bracket" };
    const played = Math.max(0, show.step - 1);
    const choice = show.choice ?? x.duel?.answer;
    const line = x.duel?.lines[choice] ?? x.line;
    const board = replay(line.slice(0, played), x.fen);
    return {
      mode: "moment", ...question, title: x.title, startFen: x.fen, fen: board.fen(), step: show.step,
      sans: board.history(), last: line[played - 1] || null, more: show.step < 1 + line.length,
      ...(x.duel && {duel:{
        prompt:x.duel.prompt,labels:x.duel.labels,
        ...(show.step >= 1 && {choice,lines:x.duel.lines,answer:x.duel.answer,moves:x.duel.moves,trap:x.duel.trap,why:x.duel.why})
      }}),
      by: show.step >= 1 ? x.by : null, thought: show.step >= 1 ? x.thought : null,
      ideas: crowd?.ideas(show, show.step >= (x.duel?1:2)) || { count: 0, top: null },
    };
  }
  return { mode: "bracket" };
}

function eventInfo(s) {
  // The released result remains fixed. Whether a seat can be singled out on
  // air is evaluated on every read, including a replay or a restored session.
  const excluded = (slot) => s.seats[s.draw.order?.[slot - 1]]?.noSpotlight;
  const recap = s.recap?.comeback && excluded(s.recap.comeback.slot)
    ? { ...s.recap, comeback: null, story: `${s.recap.survivors.length} won on their last heart.` }
    : s.recap ?? null;
  return {
    id: s.id, name: s.name, rules: s.rules, phase: s.phase, stopped: !!s.stopped, wave: s.wave, session: s.session, note: s.note,
    waveOpenedAt: s.waveOpenedAt ?? null, recap, featuredSlot: excluded(s.featuredSlot) ? 0 : s.featuredSlot ?? 0, replayAt: s.replayAt ?? null,
    config: s.config, entries: s.phase === "lobby" ? Object.keys(s.seats).length : null,
    champion: s.champion ? s.seats[s.champion].alias : null,
  };
}

/**
 * How many games of a large wave have been played, for the room's progress bar. Never says which.
 * - Small waves get nothing: with a few boards, a count would point at people.
 * - A match nobody started doesn't count, so an absence or an early exit stays private.
 * - It stops one short of the total. A finished game that is being questioned therefore looks like the last board.
 */
const PULSE_BOARDS = 4;
function progress(s) {
  if (s.phase !== "running" || s.config.size <= 8) return null;
  const wave = Object.values(s.matches).filter((m) => m.wave === s.wave && m.legs.length);
  const started = (m) => s.games[m.legs[0]].startedAt != null;
  if (wave.length < PULSE_BOARDS || !wave.some(started)) return null;
  const done = wave.filter((m) => started(m) && (m.status !== "playing" || m.challenge?.resolved != null)).length;
  return { done: Math.min(wave.length - 1, done), total: wave.length };
}

export function publicView(s, crowd) {
  // Do not announce a single board's grace, rescheduled check-in or decider.
  const open = s.phase === "running" ? Object.values(s.matches).filter((m) => m.wave === s.wave && m.legs.length) : [];
  const games = open.map((m) => s.games[m.legs[0]]).filter(Boolean);
  const waiting = games.length && games.every((g) => !g.startedAt && g.graceUntil == null) ? games : [];
  const order = s.draw.order || [];
  const hidden = !released(s, s.wave);
  return {
    ...eventInfo(s),
    ...(s.phase === "lobby" ? { readyCount: Object.values(s.seats).filter(x => x.ready).length } : {}),
    startsAt: waiting.length ? Math.min(...waiting.map((g) => g.startsAt)) : null,
    boards: open.length,
    progress: progress(s),
    seats: order.map((id, i) => {
      const x = s.seats[id];
      const hearts = hidden ? s.waveHearts[i] : x.status === "in" ? x.hearts : 0;
      return { id, slot: i + 1, alias: x.alias, hearts, playing: hearts > 0, noSpotlight: x.noSpotlight === true };
    }),
    bracket: s.draw.order ? bracket(s) : [],
    draw: { commit: s.draw.commit, seed: s.draw.order ? s.draw.seed : null, phrase: s.draw.phrase, roster: s.draw.roster || null, order: s.draw.order },
    stage: stage(s, crowd),
  };
}

function boardFor(g, seat, s) {
  const colour = colourOf(g, seat);
  return {
    id: g.id, node: g.node, leg: g.leg, decider: g.decider, colour, opponent: s.seats[g[colour === "w" ? "b" : "w"]].alias,
    status: g.status, startsAt: g.startsAt, grace: g.graceUntil != null, graceUntil: g.graceUntil, moved: g.moved,
    present: g.present[colour], clock: g.clock, inc: g.inc, turnAt: g.turnAt, turn: turnOf(g), moves: g.moves, rev: g.rev,
    outcome: g.outcome, unplayed: !!g.unplayed, stopped: !!g.stopped,
    hold: g.hold && { reason: g.hold.reason, released: g.hold.released, ready: g.hold.ready[colour], resumeAt: g.hold.resumeAt, readyBy: g.hold.readyBy },
  };
}

function nextFor(s, seat, m) {
  const me = s.seats[seat];
  if (s.phase === "lobby") return { kind: "lobby" };
  if (me.status === "not_drawn") return { kind: "not_drawn" };
  if (s.phase === "finished") return { kind: "finished", champion: s.champion === seat };
  if (me.status === "left") return { kind: "left" };
  if (me.status === "out") return { kind: "out" };
  const live = m && m.status === "playing" ? currentGame(s, m) : null;
  if (live) return { kind: live.status, game: live.id };
  if (m && (m.status === "provisional" || m.status === "held")) return { kind: "review", node: m.node, held: m.status === "held" };
  // Between matches: find where the bracket sends this player next.
  // An odd field has one first-wave rest. That entrant has no match yet.
  const ref = m ? (m.winner === seat ? "W:" : "L:") + m.node : "S:" + (s.draw.order.indexOf(seat) + 1);
  const wave = getBracket(s.config.size).matches.find((x) => x[2] === ref || x[3] === ref)?.[1] ?? null;
  const starts = Object.values(s.games).filter((g) => g.startedAt != null && s.matches[g.node].wave === s.wave).map((g) => g.startsAt);
  // Every pair can withdraw before check-in, and empty waves can pass straight
  // through. Promise only one gap, measured from a start already reached.
  const notBefore = s.phase === "running" && starts.length ? Math.min(...starts) + s.config.gapMs : null;
  return { kind: s.phase === "intermission" ? "intermission" : "off", wave, notBefore };
}

// Wave membership is fixed at wave open. Save only fixture references,
// never a prior player's private view, moves, decisions, clocks or aliases.
export function indexWave(s) {
  const paths = new Map();
  if (s.draw.order) for (const row of getBracket(s.config.size).matches) {
    const match = s.matches[row[0]];
    if (!match) continue;
    for (const id of match.slots) if (id !== EMPTY) {
      if (!paths.has(id)) paths.set(id, []);
      paths.get(id).push(row);
    }
  }
  return {event:s.id,wave:s.wave,paths};
}
export function playerView(s, seat, crowd, { compact = false, index, localPgn = false } = {}) {
  const me = s.seats[seat];
  if (!me) return { ...(compact ? eventInfo(s) : publicView(s, crowd)), me: null };
  const rows = compact ? ((index?.event===s.id && index.wave===s.wave ? index : indexWave(s)).paths.get(seat) ?? [])
    .filter(([node])=>s.matches[node]?.slots.includes(seat)) : null;
  const mine = rows ? rows.map(([node])=>s.matches[node]) : Object.values(s.matches).filter((m) => m.slots.includes(seat));
  const next = nextFor(s, seat, rows ? mine.at(-1) : matchOf(s,seat));
  return {
    // The large-field seat socket carries its own draw path. The full field,
    // polls and draw proof stay in the public room, off the per-move hot path.
    ...(compact ? { ...eventInfo(s), bracket: bracket(s, rows) } : publicView(s, crowd)),
    me: { id: seat, alias: me.alias, hearts: ["in", "lobby"].includes(me.status) ? me.hearts : 0, status: me.status,
      ready: me.ready, breathers: me.breathers, noSpotlight: me.noSpotlight === true },
    next,
    board: next.game ? boardFor(s.games[next.game], seat, s) : null,
    matches: mine.map((m) => ({
      node: m.node, wave: m.wave, status: m.status, sealAt: m.sealAt,
      won: m.winner ? m.winner === seat : null, reason: m.reason,
      opponent: s.seats[m.slots.find((x) => x !== seat)]?.alias || null,
      questionedByMe: m.challenge?.by === seat, consent: m.consent[seat] ?? null, moment: m.moments[seat] || null,
      games: m.legs.map((id) => s.games[id]).filter((g) => g.status === "ended").map((g) => ({ ...boardFor(g, seat, s), ...(localPgn && !g.unplayed ? {pgnHeaders:exportHeaders(s,g)} : {pgn:pgnFor(s,g)}) })),
    })),
    calls: s.calls.filter((c) => c.seat === seat).map(({ id, kind, note, done }) => ({ id, kind, note, done })),
  };
}

// A 1000-seat field can reach 1999 matches, each with up to two games.
// Keep a whole event warm. Clearing all entries during the last waves
// otherwise forces both players' complete histories to be rebuilt on every update.
const PGN_LIMIT = 4096;
const pgnCache = new Map();
export function pgnFor(s, g) {
  if (g.unplayed) return null;
  const key = JSON.stringify([s.id, g.id, g.rev, s.name, s.seats[g.w].alias, s.seats[g.b].alias,
    g.endedAt ?? g.startsAt, g.outcome, g.moves, g.inc, s.config[g.decider ? "decider" : "opener"].w]);
  const hit = pgnCache.get(key);
  const pgn = hit ?? makePgn(s, g);
  if (hit !== undefined) pgnCache.delete(key);
  else if (pgnCache.size >= PGN_LIMIT) pgnCache.delete(pgnCache.keys().next().value);
  pgnCache.set(key, pgn);
  return pgn;
}
function makePgn(s, g) {
  return toPgn({...exportHeaders(s,g), moves:g.moves, outcome:g.outcome});
}
// A modern player already has the complete signed-in history and outcome.
// Send only the metadata needed to format PGN on demand, off the move path.
function exportHeaders(s,g) {
  return {
    white:s.seats[g.w].alias, black:s.seats[g.b].alias, event:s.name,
    round: `${s.matches[g.node].wave}.${g.leg}`, date: new Date(g.endedAt || g.startsAt).toISOString().slice(0, 10).replace(/-/g, "."),
    tc: `${s.config[g.decider ? "decider" : "opener"].w / 1000}+${g.inc / 1000}`,
  };
}

/** The desk sees who is missing and what needs a decision. It does not see live positions. */
export function deskView(s, role, crowd) {
  const name = (id) => s.seats[id]?.alias || null;
  const open = Object.values(s.matches).filter((m) => m.status !== "sealed");
  return {
    ...publicView(s, crowd), role, boards: open.length,
    pollKeys: s.show.mode === "vote" ? [...s.show.options] : [],
    people: Object.values(s.seats).map((x) => ({ id: x.id, alias: x.alias, status: x.status, ready: x.ready, hearts: x.hearts })),
    desk: open.map((m) => {
      const g = currentGame(s, m);
      return {
        node: m.node, status: m.status, sealAt: m.sealAt, players: m.slots.map(name),
        winner: name(m.winner), reason: m.reason, questioned: m.challenge && { by: name(m.challenge.by), note: m.challenge.note },
        game: { id: g.id, status: g.status, decider: g.decider, white: name(g.w), black: name(g.b), startsAt: g.startsAt, present: g.present, hold: g.hold },
      };
    }),
    calls: s.calls.filter((c) => !c.done).map((c) => ({ ...c, alias: name(c.seat) })),
    moments: availableMoments(s).map((key) => { const x = momentFor(s, key); return { key, title: x.title, by: x.by, thought: x.thought, fen: x.fen }; }),
    survivors: survivors(s).length,
  };
}

/** Arbiter only, and only for a stopped or questioned board. The server logs every look. */
export function inspect(s, node) {
  const m = s.matches[node];
  const g = m && currentGame(s, m);
  if (!g || !(m.status === "held" || g.status === "held")) return null;
  return { game: g.id, fen: replay(g.moves).fen(), moves: replay(g.moves).history(), clock: g.clock, white: s.seats[g.w].alias, black: s.seats[g.b].alias };
}
