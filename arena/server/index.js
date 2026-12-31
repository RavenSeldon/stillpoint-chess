import { DATA } from "./paths.js";
import { fieldReply } from "./field-chat.js";
import { createServer } from "node:http";
import { randomBytes, timingSafeEqual, createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";
import { BRACKETS } from "../core/bracket.js";
import { DEFAULTS, Refused } from "../core/arena.js";
import { Crowd } from "../core/crowd.js";
import { recap } from "../core/recap.js";
import { waveLine } from "../core/story.js";
import { ThreadBallot } from "./thread-ballot.js";
import { deskView, inspect, playerView, publicView } from "../core/views.js";
import { Authority, clockNow } from "./authority.js";
import { Store, digest } from "./store.js";
import { Twitch } from "./twitch.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const env = process.env;
const PORT = Number(env.PORT ?? 8787);

const ORIGIN = env.PUBLIC_ORIGIN?.replace(/\/$/, "") || null;
const SECURE = ORIGIN?.startsWith("https:") ?? false;
const SPEED = Number(env.ARENA_SPEED || 1); // rehearsals only: divides every waiting time and clock
if (ORIGIN && (!SECURE || new URL(ORIGIN).origin !== ORIGIN || SPEED !== 1))
  throw new Error("PUBLIC_ORIGIN requires a canonical HTTPS origin and real-time clocks.");
if (!Number.isFinite(SPEED) || SPEED <= 0) throw new Error("Invalid rehearsal speed.");
mkdirSync(DATA, { recursive: true, mode: 0o700 });

// ---------- keys, config ----------
const keyFile = join(DATA, "keys.json");
if (!existsSync(keyFile)) writeFileSync(keyFile, JSON.stringify({ host: randomBytes(18).toString("base64url"), arbiter: randomBytes(18).toString("base64url") }), { mode: 0o600 });
const saved = JSON.parse(readFileSync(keyFile, "utf8"));
const KEYS = { host: env.HOST_KEY || saved.host, arbiter: env.ARBITER_KEY || saved.arbiter };
if (KEYS.host === KEYS.arbiter || (ORIGIN && Object.values(KEYS).some(key => key.length < 20)))
  throw new Error("Use two distinct, private staff keys. Omit overrides to generate them automatically.");
let entry = env.ARENA_ENTRY === "invite" ? "invite" : "open";

function configFor(size = Number(env.ARENA_SIZE || 8)) {
  const c = { size, pilot: env.ARENA_PILOT === "1", initialEntry: entry, deciderColours: env.ARENA_DECIDER_COLOURS === "reverse" ? "reverse" : "keep", adultsOnly: env.ARENA_ADULTS_ONLY !== "false", sessionBreak: env.ARENA_SESSION_BREAK !== "false" };
  if (SPEED === 1) return c;
  const scaled = (v) => (typeof v === "number" ? Math.max(1, Math.round(v / SPEED)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, scaled(x)])) : v);
  for (const k of ["opener", "decider", "gapMs", "reviewMs", "graceMs", "breatherMs", "leadMs", "resumeWaitMs", "sessionLimitMs"]) c[k] = scaled(DEFAULTS[k]);
  return c;
}

// ---------- live connections ----------
const store = new Store(join(DATA, "arena.sqlite"));
if (env.ARENA_PILOT === "1") {
  const existing = store.load()?.state;
  if (SPEED !== 1 || (existing && (!existing.config.pilot || existing.config.initialEntry !== "invite" || existing.config.opener.w !== 300000))) {
    throw new Error("Choose a separate DATA_DIR for a real-time invitation pilot. Existing event preserved.");
  }
}
store.q.sweep.run(Date.now());
const crowd = new Crowd();
const ballot = new ThreadBallot();
const rooms = { player: new Set(), desk: new Set(), watch: new Set() };
let arena = null, twitch = null, watchTimer = null, deskTimer = null, snapshot = null;
const compact = (s) => s.config.size > 8;

function send(ws, message) {
  if (ws.readyState !== 1) return;
  if (ws.bufferedAmount > 512 * 1024) return ws.terminate(); // reconnect to a fresh snapshot
  ws.send(message);
}
const wrap = (view) => `{"t":"view","now":${clockNow()},"view":${view}}`;

// Share the safe public projection across all viewers. On a vote or reveal,
// or when one more game finishes, opted-in readers get a few bytes instead of
// the whole field. Every reconnect gets a full view.
function watchSnapshot() {
  if (!snapshot) {
    const v = publicView(arena.state, crowd);
    v.chatLive = twitch?.status === "live";
    v.chatReplies = v.chatLive && !!twitch.canPost;
    v.thread = ballot.view(arena.state);
    v.inviteOnly = entry === "invite";
    v.room = ORIGIN ? new URL(ORIGIN).host : null; // the overlay prints this, so a viewer always knows where to go
    const { stage, progress, thread, ...field } = v;
    snapshot = { field: JSON.stringify(field), stage: JSON.stringify(stage), progress: JSON.stringify(progress), thread: JSON.stringify(thread), view: JSON.stringify(v) };
  }
  return snapshot;
}
function pushTo(ws, force = false) {
  if (ws.kind === "watch") {
    const frame = watchSnapshot();
    ws.snapshot = frame;
    return send(ws, wrap(frame.view));
  }
  const s = arena.state;
  const view = JSON.stringify(ws.kind === "player"
    ? playerView(s, ws.session.seat, crowd, { compact: compact(s) })
    : { ...deskView(s, ws.session.role, crowd), thread: ballot.view(s, true), connectedSeats: [...new Set([...rooms.player].filter(p => p.session.arena === s.id).map(p => p.session.seat))], entry, twitch: { status: twitch.status, canPost: !!twitch.canPost, detail: twitch.detail, login: twitch.t?.login || null } });
  if (!force && ws.lastView === view) return;
  ws.lastView = view; send(ws, wrap(view));
}
function pushWatchers() {
  watchTimer = null;
  if (!rooms.watch.size) return;
  const next = watchSnapshot();
  const full = wrap(next.view), small = (key) => `{"t":"${key}","now":${clockNow()},"${key}":${next[key]}}`;
  // Most viewers share the identical previous snapshot. Compare a large
  // field once per previous snapshot, not once per browser.
  const diff = new Map();
  for (const ws of rooms.watch) {
    const before = ws.snapshot;
    ws.snapshot = next;
    if (before === next) continue;
    if (!diff.has(before)) {
      diff.set(before, before?.field !== next.field ? null : ["stage", "progress", "thread"].filter((k) => before[k] !== next[k]));
    }
    const changed = diff.get(before);
    if (!changed || (changed.length && !ws.stageUpdates)) send(ws, full);
    else for (const key of changed) send(ws, small(key));
  }
}
function later(ms = 250) {
  snapshot = null;
  watchTimer ??= setTimeout(pushWatchers, ms);
}
function desksLater(ms = 60) {
  deskTimer ??= setTimeout(() => {
    deskTimer = null;
    for (const ws of rooms.desk) pushTo(ws);
  }, ms);
}
function crowdChanged() {
  later(1000);
  desksLater(1000);
  if (compact(arena.state)) return;
  crowdChanged.t ??= setTimeout(() => {
    crowdChanged.t = null;
    for (const ws of rooms.player) pushTo(ws);
  }, 1000);
}
function updatePlayers(seats) {
  // Include every device belonging to either participant. Do not touch any
  // other board's PGNs, clocks, roster or draw path on an ordinary move.
  queueMicrotask(() => {
    for (const ws of rooms.player) if (!seats || seats.has(ws.session.seat)) pushTo(ws);
  });
}
function onChange(state, events, actor) {
  if (!arena) return;
  if (events.some(e => e.type === "event.created")) twitch.resetEvent(state.id);

  const e = events.length === 1 ? events[0] : null;
  if (e?.type === "game.move") {
    const g = state.games[e.game];
    return updatePlayers(new Set([g.w, g.b]));
  }
  ballot.sync(state);
  twitch?.cancelUnless(state.show);
  const privacy=events.some(e=>e.type==="seat.privacy" && e.noSpotlight);
  if (privacy) {
    twitch?.cancelWave();
    // Don't wait behind a one-second tally update for a withdrawn feature.
    clearTimeout(watchTimer); watchTimer=null;
  }
  if (compact(state)) {
    // A lobby readiness toggle has no emitted game event. Board check-ins,
    // moves and provisional results only affect the participants, except
    // when the last board closes the wave and publishes every review time.
    if (state.phase === "lobby" && !events.length && actor.startsWith("player:")) {
      updatePlayers(new Set([actor.slice(7)]));
    } else if (events.length && events.every(x => ["game.move", "game.ended", "game.scheduled", "seat.ready", "match.provisional"].includes(x.type))) {
      const seats = new Set();
      for (const x of events) {
        const g = state.games[x.game];
        if (g) { seats.add(g.w); seats.add(g.b); }
        if (x.node) for (const id of state.matches[x.node].slots) seats.add(id);
      }
      updatePlayers(seats);
    } else if (e?.type === "seat.joined") {
      onChange.lobbyTimer ??= setTimeout(() => { onChange.lobbyTimer = null; updatePlayers(); }, 250);
    } else if (e?.type !== "stage" && !e?.type?.startsWith("thread.")) updatePlayers();
    desksLater();
  } else {
    updatePlayers();
    queueMicrotask(() => { for (const ws of rooms.desk) pushTo(ws); });
  }
  later(privacy ? 0 : 250);
  for (const event of events) announce(state, event);
}

// ---------- Twitch ----------
const minutes = (at) => Math.max(1, Math.round((at - clockNow()) / 60_000));
const link = () => ORIGIN || `http://localhost:${PORT}`;
function announce(s, e) {
  if (!twitch) return;
  if (e.type === "wave.opened" || e.type === "session.closed") {
    const v = { ...publicView(s), thread: ballot.view(s) };
    const last = recap(v);
    const caption = last ? "Wave "+last.wave+" is in. "+waveLine(v,last)+" " : "";
    const remain = v.seats.filter(p=>p.playing).length;
    const start = e.type === "wave.opened" ? "Wave "+e.wave+" opens in about "+minutes(e.startsAt)+" min." :
      "The bracket is saved for wave "+(e.wave+1)+".";
    const call = e.type === "wave.opened" && compact(s) ? "Nominate with !thread and a seat number, or visit " : "Follow the field at ";
    twitch.say(caption + remain + " remain. "+start+" "+call+link(), "wave");
  }
  if (e.type === "event.finished") twitch.say(e.champion ? `Seat ${s.draw.order.indexOf(e.champion) + 1} is the last board standing. Thank you to everyone who played, watched or lurked.` : "The event has ended without a champion. Thank you to everyone who came.", "wave");
  if (e.type === "stage" && e.show.mode === "vote") twitch.say(`${e.show.encore ? "Room Encore · Which finished position deserves another look?" : "Which position should we unpack?"} Type !1 to !${e.show.options.length}, or vote privately at ${link()}`, "stage", e.show.id);
  if (e.type === "stage" && e.show.mode === "moment" && e.show.step === 0) twitch.say(`${e.show.encore ? "Room Encore · Your pick!" : "One Useful Move ·"} What would you play? Type !move and a move, like !move Nf3. Every idea is welcome. No scores.`, "stage", e.show.id);
}
function answer(what, slots) {
  const v = publicView(arena.state, crowd);
  if(what==="field" || what==="seat") return fieldReply({ ...v, inviteOnly: entry === "invite" }, link(), slots);
  if (what === "rules") return `Two hearts each. Lose a match, lose a heart. Entry is free. Full rules: ${link()}/rules`;
  if (what === "room") return `Room card: lurking counts. Tone tags welcome. Ask before giving advice. No engine talk about live games. Nobody owes a reason for leaving. ${link()}/rules#room`;
  if (what === "next") return v.startsAt && v.startsAt > clockNow() ? `Wave ${v.wave} starts in about ${minutes(v.startsAt)} min.` : v.phase === "lobby" ? "Doors are open. The draw hasn't happened yet." : v.phase === "running" ? `Wave ${v.wave} is being played now. Results appear when the whole wave is settled.` : v.phase === "intermission" ? `We're between sessions. ${v.note}` : "The event has finished.";
  return `Stillpoint Arena · ${v.config.size} seats · two hearts each. Watch, vote or enter at ${link()}`;
}

// ---------- http ----------
const TYPES = { ".webp":"image/webp", ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".ttf": "font/ttf", ".txt": "text/plain; charset=utf-8", ".md": "text/plain; charset=utf-8" };
const PAGES = { "/": "watch.html", "/play": "play.html", "/host": "host.html", "/overlay": "overlay.html", "/practice": "practice.html", "/rules": "rules.html" };
const FIXED = { "/vendor/chess.js": "node_modules/chess.js/dist/esm/chess.js", "/LICENSE": "LICENSE" };
const IMPORT_MAP = '{"imports":{"chess.js":"/vendor/chess.js"}}';
const mapHash = createHash("sha256").update(IMPORT_MAP).digest("base64");
const HEADERS = {
  "content-security-policy": `default-src 'none'; script-src 'self' 'sha256-${mapHash}'; style-src 'self' 'unsafe-inline'; img-src 'self'; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`,
  "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cross-origin-opener-policy": "same-origin",
  ...(SECURE ? { "strict-transport-security": "max-age=15552000" } : {}),
};
// Different loopback ports often host independent rehearsals on the same laptop.
const cookieSuffix = ORIGIN ? "" : "_" + PORT;
const cookies = req => {
  const jar = Object.create(null);
  for (const part of (req.headers.cookie || "").split(/;\s*/)) {
    const i = part.indexOf("="), name = part.slice(0, i);
    if (i <= 0 || !name.endsWith(cookieSuffix)) continue;
    jar[name.slice(0, name.length - cookieSuffix.length)] = part.slice(i + 1);
  }
  return jar;
};
const cookie = (name, value, age = 30 * 86400) => `${name}${cookieSuffix}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${SECURE ? "; Secure" : ""}`;
const sameOrigin = (req) => { const o = req.headers.origin; return !!o && (ORIGIN ? o === ORIGIN : o === `http://${req.headers.host}`); };
const address = (req) => (env.TRUST_PROXY === "1" && req.headers["x-forwarded-for"]?.split(",").at(-1).trim()) || req.socket.remoteAddress;

const buckets = new Map();
function allow(key, max, perMs) {
  const now = Date.now(); if (buckets.size > 20_000) buckets.clear();
  const b = buckets.get(key) || { n: max, at: now };
  b.n = Math.min(max, b.n + ((now - b.at) * max) / perMs); b.at = now; buckets.set(key, b);
  if (b.n < 1) return false;
  b.n -= 1; return true;
}
const same = (a, b) => timingSafeEqual(Buffer.from(digest(String(a))), Buffer.from(digest(String(b))));
async function body(req) {
  if (!/^application\/json\b/.test(req.headers["content-type"] || "")) throw new Refused("type", "Expected JSON.");
  let text = "";
  for await (const chunk of req) { text += chunk; if (text.length > 4096) throw new Refused("large", "That request is too large."); }
  try { const j = JSON.parse(text); if (j && typeof j === "object") return j; } catch { /* fall through */ }
  throw new Refused("json", "That request couldn't be read.");
}
const token = () => randomBytes(32).toString("base64url");
const SYSTEM = { role: "system" };

const API = {
  async "/api/join"(req, res) {
    const b = await body(req);
    // A real, single-use invitation can admit an entire club on the same NAT.
    // The transaction still atomically claims the invitation with the seat.
    if (!allow("join:" + address(req), 6, 60_000) &&
        !(entry === "invite" && typeof b.code === "string" && store.q.validInvite.get(digest(b.code.trim()), arena.state.id))) {
      throw new Refused("rate", "Too many tries. Please wait a minute.");
    }
    const now = store.session(cookies(req).arena_player);
    if (now?.arena === arena.state.id && arena.state.seats[now.seat]) throw new Refused("already", "This browser already has a seat in this event.");
    if (arena.state.config.adultsOnly && b.adult !== true) throw new Refused("age", "This event is for players aged 18 or over.");
    if (b.rules !== true) throw new Refused("rules", "Please confirm that you've read the player rules.");
    if (entry === "invite" && typeof b.code !== "string") throw new Refused("invite", "This event is by invitation. Please enter your code.");
    const seat = randomBytes(5).toString("hex"), tk = token();
    arena.run({ type: "join", seat, alias: b.alias, noSpotlight:b.noSpotlight === true }, SYSTEM, {
      invite: entry === "invite" ? { code: b.code.trim(), seat } : undefined,
      session: { token: tk, role: "player", arena: arena.state.id, seat },
    });
    res.setHeader("set-cookie", cookie("arena_player", tk));
    return { ok: true };
  },
  /** A private key that opens the same seat on another device. Making a new one cancels the old one. */
  async "/api/return-key"(req) {
    const s = store.session(cookies(req).arena_player);
    if (!s || s.arena !== arena.state.id) throw new Refused("seat", "You don't have a seat in this event.");
    const key = randomBytes(12).toString("base64url");
    store.transact(() => { store.q.dropKeys.run(s.seat); store.addSession({ token: "return:" + key, role: "player", arena: s.arena, seat: s.seat, kind: "return" }); });
    return { key };
  },
  async "/api/return"(req, res) {
    if (!allow("return:" + address(req), 10, 60_000)) throw new Refused("rate", "Too many tries. Please wait a minute.");
    const b = await body(req); const s = store.session("return:" + String(b.key || "").trim(), "return");
    if (!s || s.arena !== arena.state.id || !arena.state.seats[s.seat]) throw new Refused("key", "That return key isn't valid for this event.");
    const tk = token();
    store.transact(() => {
      store.q.dropKeys.run(s.seat);
      store.addSession({ token: tk, role: "player", arena: s.arena, seat: s.seat });
    });
    res.setHeader("set-cookie", cookie("arena_player", tk));
    return { ok: true };
  },
  async "/api/staff"(req, res) {
    if (!allow("staff:" + address(req), 10, 60_000)) throw new Refused("rate", "Too many tries. Please wait a minute.");
    const b = await body(req);
    const role = same(b.key, KEYS.arbiter) ? "arbiter" : same(b.key, KEYS.host) ? "host" : null;
    if (!role) throw new Refused("key", "That key isn't right.");
    const tk = token(); store.addSession({ token: tk, role, days: 2 });
    res.setHeader("set-cookie", cookie("arena_staff", tk, 2 * 86400));
    return { ok: true, role };
  },
  async "/api/leave-desk"(req, res) {
    const tk = cookies(req).arena_staff;
    if (tk) { store.q.dropSession.run(digest(tk)); for (const ws of rooms.desk) if (ws.tokenHash === digest(tk)) ws.close(4001, "signed out"); }
    res.setHeader("set-cookie", cookie("arena_staff", "", 0));
    return { ok: true };
  },
};

const server = createServer(async (req, res) => {
  for (const [k, v] of Object.entries(HEADERS)) res.setHeader(k, v);
  const path = (req.url || "/").split("?")[0];
  const reply = (code, data) => { res.writeHead(code, { "content-type": "application/json", "cache-control": "no-store" }); res.end(JSON.stringify(data)); };
  try {
    if (req.method === "POST" && Object.hasOwn(API, path)) {
      if (!sameOrigin(req)) return reply(403, { ok: false, message: "Wrong origin." });
      return reply(200, await API[path](req, res));
    }
    if (req.method !== "GET" && req.method !== "HEAD") return reply(405, { ok: false });
    if (path === "/healthz") return reply(200, { ok: true });
    let file = null;
    if (Object.hasOwn(PAGES, path)) file = join(ROOT, "public", PAGES[path]);
    else if (Object.hasOwn(FIXED, path)) file = join(ROOT, FIXED[path]);
    else {
      const clean = normalize(decodeURIComponent(path));
      const base = clean.startsWith("/core/") ? ROOT : join(ROOT, "public");
      const full = join(base, clean);
      if (full.startsWith(base + sep) && TYPES[extname(full)] && !clean.includes("\0")) file = full;
    }
    const data = file && (await readFile(file).catch(() => null));
    if (!data) { res.writeHead(404, { "content-type": "text/plain" }); return res.end("Not found"); }
    if (path === "/" && !cookies(req).arena_visitor) res.setHeader("set-cookie", cookie("arena_visitor", token()));
    res.writeHead(200, { "content-type": TYPES[extname(file)], "cache-control": /\/(fonts|pieces)\//.test(path) ? "public, max-age=86400" : "no-cache" });
    res.end(req.method === "HEAD" ? undefined : data);
  } catch (error) {
    if (error instanceof Refused) return reply(400, { ok: false, code: error.code, message: error.message });
    if (error instanceof URIError) return reply(400, { ok: false });
    console.error(error); if (!res.headersSent) reply(500, { ok: false, message: "Something went wrong on our side." });
  }
});
server.requestTimeout = 15_000;

// ---------- websocket ----------
const wss = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false });
server.on("upgrade", (req, socket, head) => {
  let url;
  try { url = new URL(req.url, "http://x"); } catch { return socket.destroy(); }
  const kind = url.searchParams.get("as");
  const bye = (code) => { socket.write(`HTTP/1.1 ${code} Refused\r\nConnection: close\r\n\r\n`); socket.destroy(); };
  if (url.pathname !== "/live" || !Object.hasOwn(rooms, kind)) return bye(404);
  if (!sameOrigin(req)) return bye(403);
  const who = address(req);
  const jar = cookies(req), tk = kind === "player" ? jar.arena_player : kind === "desk" ? jar.arena_staff : null;
  const session = kind === "watch" ? null : store.session(tk);
  const allowed = kind === "watch" || (kind === "player" ? session?.role === "player" && session.arena === arena.state.id : ["host", "arbiter"].includes(session?.role));
  // An audience sharing an IP must not spend a player's reconnect allowance.
  const bucket = allowed && session ? "session:" + digest(tk) : "ws:" + who;
  if (!allow(bucket, kind === "watch" ? 360 : 60, 60_000)) return bye(429);
  wss.handleUpgrade(req, socket, head, (ws) => {
    ws.on("error", () => {});
    if (!allowed) return ws.close(4003, "sign in");
    Object.assign(ws, { kind, session, tokenHash: tk && digest(tk), voter: jar.arena_visitor ? "w:" + digest(jar.arena_visitor).slice(0, 24) : null, alive: true, tokens: 30, filled: Date.now() });
    ws.stageUpdates = kind === "watch" && url.searchParams.get("stage") === "1";
    rooms[kind].add(ws);
    if (kind === "player") desksLater();
    ws.on("close", () => { rooms[kind].delete(ws); if (kind === "player") desksLater(); });
    ws.on("pong", () => { ws.alive = true; });
    ws.on("message", (raw) => receive(ws, raw, clockNow()));
    pushTo(ws, true);
  });
});

function receive(ws, raw, at) { // `at` is stamped before anything else happens to the message
  const t = Date.now(); ws.tokens = Math.min(30, ws.tokens + (t - ws.filled) / 100); ws.filled = t;
  if (--ws.tokens < 0) return ws.close(4008, "too many messages");
  let m; try { m = JSON.parse(raw); } catch { return ws.close(4000, "unreadable"); }
  if (m?.t === "ping") return send(ws, JSON.stringify({ t: "pong", c: m.c, now: clockNow() }));
  if (typeof m?.id !== "string" || m.id.length > 64 || !m.cmd || typeof m.cmd !== "object") return ws.close(4000, "unreadable");
  const ack = (extra) => send(ws, JSON.stringify({ t: "ack", id: m.id, ...extra }));
  try {
    if (ws.kind === "watch") return ack({ ok: crowdInput(ws, m.cmd) });
    if (!store.q.session.get(ws.tokenHash, t)) return ws.close(4003, "sign in");
    const actor = { role: ws.session.role, seat: ws.session.seat };
    const extra = ws.kind === "desk" ? deskOnly(m.cmd, actor) : null;
    if (extra) return ack({ ok: true, ...extra });
    ack({ ok: true, ...arena.run(m.cmd, actor, { cid: m.id, at }) });
  } catch (error) {
    if (error instanceof Refused) return ack({ ok: false, code: error.code, message: error.message });
    console.error(error); ack({ ok: false, code: "fault", message: "Something went wrong on our side. Nothing was changed." });
  }
}
function crowdInput(ws, cmd) {
  if (!ws.voter || (cmd.stageId != null && arena.state.show.id !== cmd.stageId)) return false;
  const ok = cmd.type === "thread" ? ballot.enter(arena.state, ws.voter, cmd.slot, cmd.round) :
    cmd.type === "vote" ? crowd.vote(arena.state, ws.voter, cmd.n) : cmd.type === "idea" ? crowd.idea(arena.state, ws.voter, cmd.text) : false;
  if (ok) crowdChanged();
  return ok;
}
function deskOnly(cmd, actor) {
  if (cmd.type === "stage" && cmd.mode === "moment" && cmd.encore) {
    const show = arena.state.show;
    if (!show.encore || show.mode !== "vote" || show.id !== cmd.pollId)
      throw new Refused("stage", "That Encore vote is closed.");
    const counts = crowd.votes(show), high = Math.max(...counts);
    if (!high || counts[show.options.indexOf(cmd.key)] !== high)
      throw new Refused("stage", "Choose a leading position after at least one vote.");
  }
  if (cmd.type === "inspect") {
    if (actor.role !== "arbiter") throw new Refused("role", "Only the arbiter can look at a stopped board.");
    const board = inspect(arena.state, cmd.node);
    if (!board) throw new Refused("inspect", "Only a stopped or questioned board can be opened.");
    arena.note(actor, "arbiter.inspected", { game: board.game }); return { board };
  }
  if (cmd.type === "invites") {
    const n = Math.min(256, Math.max(1, Math.floor(Number(cmd.count) || arena.state.config.size)));
    const codes = Array.from({ length: n }, () => randomBytes(6).toString("base64url"));
    store.transact(() => codes.forEach((c) => store.q.addInvite.run(digest(c), arena.state.id)));
    entry = "invite"; later(); rooms.desk.forEach((w) => pushTo(w)); return { codes };
  }
  if (cmd.type === "newEvent") {
    const s = arena.state;
    if (s.phase !== "finished" && !(s.phase === "lobby" && !Object.keys(s.seats).length)) throw new Refused("phase", "Finish or stop the current event first.");
    if (!Number.isInteger(cmd.size) || !Object.hasOwn(BRACKETS, cmd.size)) throw new Refused("size", "Arena runs with 4, 8, 100 or 128 seats.");
    const name = String(cmd.name || "").replace(/[\p{C}]/gu, "").trim().slice(0, 60) || "Stillpoint Arena";
    if (env.ARENA_PILOT === "1" && cmd.entry !== "invite") throw new Refused("invite", "This pilot only accepts invitation codes.");
    entry = cmd.entry === "invite" ? "invite" : "open";
    arena.open({ name, config: configFor(cmd.size) });
    for (const ws of rooms.player) ws.close(4003, "new event");
    return {};
  }
  return null;
}

const pulse = setInterval(() => {
  for (const room of Object.values(rooms)) for (const ws of room) { if (ws.session && ws.session.expires <= Date.now()) { ws.close(4003, "sign in"); continue; } if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); }
}, 15_000);

twitch = new Twitch({
  file: join(DATA, "twitch.json"), secret: env.TWITCH_CLIENT_SECRET, spacing: Number(env.TWITCH_SPACING_MS || 20_000), seatGap: Number(env.TWITCH_SEAT_GAP_MS || 30_000), answer,
  since: kind => kind === "thread" ? ballot.since : Math.floor(arena.state.show.openedAt || 0),
  onThread: (who, slot) => { if (ballot.fromChat(arena.state, who, slot)) crowdChanged(); },
  onVote: (who, n) => { if (crowd.vote(arena.state, who, n)) crowdChanged(); },
  onIdea: (who, text) => { if (crowd.idea(arena.state, who, text)) crowdChanged(); },
  onForget: (who) => {
    const forgotten = ballot.forget(arena.state, who);
    if (crowd.forget(who) || forgotten) crowdChanged();
  },
  onStatus: () => { later(); rooms.desk.forEach((ws) => pushTo(ws)); },
});
arena = new Authority(store, { onChange, defaults: { name: env.ARENA_NAME || "Last Board Standing", config: configFor() } });
// New rooms persist their entry choice. Issuing invitations locks the room
// to invites even if all codes were used before a restart.
entry = store.q.hasInvites.get(arena.state.id) ? "invite" : arena.state.config.initialEntry || entry;
ballot.sync(arena.state, Date.now(), true);
twitch.resetEvent(arena.state.id);
twitch.start().catch((e) => console.warn("Twitch is off:", e.message));

server.listen(PORT, env.BIND || "127.0.0.1", () => {
  const at = ORIGIN || `http://127.0.0.1:${server.address().port}`;
  console.log(`\nStillpoint Arena is open.\n\n  Room and entry   ${at}/\n  Player rules     ${at}/rules\n  OBS overlay      ${at}/overlay\n  Private desk links   run npm run desk in a private terminal.\n`);
  if (SPEED !== 1) console.log(`Rehearsal speed: every clock and wait is ${SPEED} times shorter.\n`);
});
function shutdown() {
  clearInterval(pulse); clearTimeout(watchTimer); clearTimeout(deskTimer); clearTimeout(onChange.lobbyTimer); clearTimeout(crowdChanged.t); arena.close(); twitch.stop(); for (const r of Object.values(rooms)) for (const ws of r) ws.close(1012, "restarting");
  server.close(); setTimeout(() => { store.close(); process.exit(0); }, 100);
}
process.on("SIGTERM", shutdown); process.on("SIGINT", shutdown);
