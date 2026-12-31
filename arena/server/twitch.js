/**
 * Optional Twitch layer. It can read votes and post a few sparse lines. It has no way to reach a game.
 * If anything here fails, the tournament carries on.
 */
import { readFileSync, writeFileSync, renameSync, existsSync } from "node:fs";
import WebSocket from "ws";

export const TWITCH = {
  id: process.env.TWITCH_ID_URL || "https://id.twitch.tv/oauth2",
  api: process.env.TWITCH_API_URL || "https://api.twitch.tv/helix",
  ws: process.env.TWITCH_WS_URL || "wss://eventsub.wss.twitch.tv/ws",
};
export const SCOPES = ["user:read:chat", "user:write:chat", "user:bot", "channel:bot"];
const SUBSCRIPTIONS = ["channel.chat.message", "channel.chat.clear_user_messages"];
const LINE_TTL = 45_000, BATCH_WINDOW = 250;
const form = (data) => ({ method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(data), signal: AbortSignal.timeout(10_000) });

export function saveTokens(path, tokens) {
  writeFileSync(path + ".new", JSON.stringify(tokens), { mode: 0o600 });
  renameSync(path + ".new", path);
}

/** Null source means our own room. A populated source must be us. A missing field is treated as unknown and dropped. */
export function isLocal(event, broadcaster) {
  if (event.broadcaster_user_id !== broadcaster || !("source_broadcaster_user_id" in event)) return false;
  return event.source_broadcaster_user_id === null || event.source_broadcaster_user_id === broadcaster;
}

export function parseChat(text) {
  const t = String(text).trim();
  let m;
  if ((m = /^!([1-4])$/.exec(t))) return { kind: "vote", n: Number(m[1]) };
  if ((m = /^!move\s+(\S{2,10})$/i.exec(t))) return { kind: "idea", text: m[1] };
  if ((m = /^!(seat|thread)\s+([0-9]{1,3})$/i.exec(t)) && +m[2] >= 1 && +m[2] <= 128) {
    const slot = Number(m[2]);
    return m[1].toLowerCase() === "thread" ? { kind: "thread", slot } : { kind: "ask", what: "seat", slot };
  }
  if ((m = /^!(arena|next|rules|room|field)\b/i.exec(t))) return { kind: "ask", what: m[1].toLowerCase() };
  return null;
}

export class Twitch {
  constructor({ file, secret, log = console, onVote, onIdea, onThread, onForget, answer, since = () => 0, onStatus = () => {}, spacing = 20_000, seatGap = 30_000 }) {
    Object.assign(this, { file, secret, log, onVote, onIdea, onThread, onForget, answer, since, onStatus, spacing, seatGap });
    this.status = "off"; this.seen = new Set(); this.queue = new Map(); this.lastSent = 0; this.tries = 0; this.asked = new Map(); this.seats = new Map(); this.seatsAt = 0; this.stopped = false;
    this.eventSince = 0;
    this.postingIssue = secret ? "" : "Reading votes. Posting needs a client secret.";
  }
  get canPost() { return this.status === "live" && !this.stopped && !this.postingIssue; }
  #set(status, detail = "") {
    this.status = status;
    this.detail = status === "live" ? this.postingIssue : detail;
    this.onStatus();
  }
  #readOnly() {
    this.postingIssue = "Reading votes. Posting was refused. Check chat permissions and run Twitch login again.";
    this.queue.clear(); this.seats.clear(); this.app = null;
    if (this.status === "live") this.#set("live");
  }
  #checkScopes(scopes) {
    if (Array.isArray(scopes) && this.secret && (!scopes.includes("user:write:chat") || !scopes.includes("user:bot"))) this.#readOnly();
  }
  /** Drop the old room's questions and announcements. Preserve per-channel pacing. */
  resetEvent(id, openedAtMs = Date.now()) {
    if (id === this.eventId) return;
    this.eventId = id;
    this.eventSince = Math.floor(openedAtMs);
    this.queue.clear(); this.seats.clear(); this.asked.clear();
  }
  async start() {
    if (!existsSync(this.file)) return this.#set("off", "Not linked");
    this.t = JSON.parse(readFileSync(this.file, "utf8"));
    if (!(await this.#validate())) return;
    this.hourly = setInterval(() => this.#validate(), 3_600_000);
    this.pump = setInterval(() => this.#flush().catch((e) => this.log.warn("Twitch send:", e.message)), Math.min(1000, this.spacing));
    this.#connect(TWITCH.ws);
  }
  stop(status = "off", detail = "") {
    this.stopped = true; this.queue.clear(); this.seats.clear(); clearInterval(this.hourly); clearInterval(this.pump); clearTimeout(this.dead); clearTimeout(this.retry);
    this.socket?.close(); this.next?.close(); this.#set(status, detail);
  }
  async #validate() {
    try {
      const r = await fetch(`${TWITCH.id}/validate`, { headers: { authorization: `OAuth ${this.t.access}` }, signal: AbortSignal.timeout(10_000) });
      if (r.ok) {
        const account = await r.json();
        if (account.user_id !== this.t.userId || (account.client_id && account.client_id !== this.t.clientId) ||
            (account.scopes && !account.scopes.includes("user:read:chat"))) {
          this.stop("unlinked", "Check the Twitch account and permissions. Run the login again.");
          return false;
        }
        this.#checkScopes(account.scopes);
        return true;
      }
      if (r.status === 401) return await this.#refresh();
    } catch (error) { this.log.warn("Twitch validate:", error.message); }
    return true; // Twitch being unreachable is not the same as a withdrawn permission
  }
  async #refresh() {
    this.refreshing ??= (async () => {
      const r = await fetch(`${TWITCH.id}/token`, form({ grant_type: "refresh_token", refresh_token: this.t.refresh, client_id: this.t.clientId, ...(this.secret ? { client_secret: this.secret } : {}) }));
      if (!r.ok) {
        if (r.status >= 500) throw new Error(`Twitch token service returned ${r.status}`);
        this.stop("unlinked", "Permission was withdrawn or expired. Run the Twitch login again."); return false;
      }
      const j = await r.json();
      this.#checkScopes(j.scope);
      this.t = { ...this.t, access: j.access_token, refresh: j.refresh_token };
      saveTokens(this.file, this.t); // refresh tokens work once, so store before use
      return true;
    })().finally(() => { this.refreshing = null; });
    return this.refreshing;
  }
  #connect(url, handover = false) {
    if (this.stopped) return;
    if (handover && this.next) return;
    const ws = new WebSocket(url, { handshakeTimeout: 9000 });
    const welcome = setTimeout(() => ws.terminate(), 12_000);
    ws.once("message", () => clearTimeout(welcome));
    if (handover) this.next = ws; else { this.socket = ws; this.#set("connecting"); }
    ws.on("message", (raw) => { try { this.#message(ws, JSON.parse(raw), handover); } catch (e) { this.log.warn("Twitch message:", e.message); } });
    ws.on("error", (e) => this.log.warn("Twitch socket:", e.message));
    ws.on("close", () => { clearTimeout(welcome);
      if (ws === this.next) {
        this.next = null;
        if (!this.socket) return this.#lost();
      } if (ws === this.socket) this.#lost(); });
  }
  #lost() {
    if (this.stopped) return;
    clearTimeout(this.dead); this.socket = null;
    this.#set("reconnecting", "Chat votes pause. Games are not affected.");
    const wait = Math.min(60_000, 1000 * 2 ** this.tries++) * (0.5 + Math.random() / 2);
    if (!this.next) this.retry = setTimeout(() => { if (!this.socket && !this.next) this.#connect(TWITCH.ws); }, wait);
  }
  #alive(ws) {
    if (ws !== this.socket) return;
    clearTimeout(this.dead);
    this.dead = setTimeout(() => ws.terminate(), (this.keepalive + 3) * 1000);
  }
  #message(ws, { metadata, payload }, handover) {
    if (this.stopped || (ws !== this.socket && ws !== this.next)) return;
    const type = metadata.message_type;
    if (type === "session_welcome") {
      this.keepalive = payload.session.keepalive_timeout_seconds || 10;
      if (handover) { clearTimeout(this.retry); this.tries = 0; const old = this.socket; this.socket = ws; this.next = null; old?.close(); this.#set("live"); }
      else this.#subscribe(payload.session.id, ws).catch((e) => { this.log.warn("Twitch subscribe:", e.message); ws.close(); });
      return this.#alive(ws);
    }
    this.#alive(ws);
    if (type === "session_reconnect") return this.#connect(payload.session.reconnect_url, true);
    if (type === "revocation") return this.stop("unlinked", "Twitch withdrew the chat subscription. Run the Twitch login again.");
    if (type === "notification") {
      if (this.#dup(metadata.message_id)) return;
      if (payload.subscription.type === "channel.chat.message") this.#chat(payload.event, metadata.message_timestamp);
      // A timeout or ban removes that person's vote. It never touches a chess result.
      else if (payload.event.broadcaster_user_id === this.t.broadcaster) this.onForget?.(`t:${payload.event.target_user_id}`);
    }
  }
  #dup(id) {
    if (this.seen.has(id)) return true;
    this.seen.add(id); if (this.seen.size > 5000) this.seen.delete(this.seen.values().next().value);
    return false;
  }
  async #api(path, body, token, again = true) {
    const r = await fetch(TWITCH.api + path, { method: "POST", headers: { authorization: `Bearer ${token}`, "client-id": this.t.clientId, "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });
    if (r.status === 401 && again && token === this.t.access && (await this.#refresh())) return this.#api(path, body, this.t.access, false);
    return r;
  }
  async #subscribe(session_id, socket) {
    for (const type of SUBSCRIPTIONS) {
      const r = await this.#api("/eventsub/subscriptions", { type, version: "1", condition: { broadcaster_user_id: this.t.broadcaster, user_id: this.t.userId }, transport: { method: "websocket", session_id } }, this.t.access);
      if (socket !== this.socket || this.stopped) return;
      // A conflicting subscription could belong to a different session.
      if (r.status !== 202) throw new Error(`${type} returned ${r.status}`);
    }
    this.tries = 0;
    this.#set("live");
  }
  #chat(event, timestamp) {
    if (!isLocal(event, this.t.broadcaster) || event.chatter_user_id === this.t.userId && this.t.userId !== this.t.broadcaster) return;
    if (this.#dup("chat:" + event.message_id)) return;
    const c = parseChat(event.message?.text);
    if (!c) return;
    const now = Date.now(), at = timestamp === undefined ? now : Date.parse(timestamp);
    // A delayed !1 or !thread belongs to the stage or draw that was open when sent.
    const boundary = c.kind === "ask" ? 0 : Math.floor(this.since(c.kind) ?? 0);
    if (!Number.isFinite(at) || at < Math.max(this.eventSince, boundary, now - LINE_TTL) || at > now + 5000) return;
    const who = `t:${event.chatter_user_id}`;
    if (c.kind === "vote") this.onVote?.(who, c.n, at);
    else if (c.kind === "idea") this.onIdea?.(who, c.text, at);
    else if (c.kind === "thread") this.onThread?.(who, c.slot, at);
    else if (c.what === "seat") this.askSeat(c.slot, at);
    else if (this.canPost && now - (this.asked.get(c.what) || 0) > 30_000) {
      this.asked.set(c.what, now);
      this.queue.set("ask:" + c.what, { what: c.what, at });
    }
  }
  /** One entry per possible seat. A surge gets one link to search the whole field. */
  askSeat(slot, at = Date.now()) {
    if (!this.canPost || !Number.isInteger(slot) || slot < 1 || slot > 128) return;
    // Repeated cheers for the same person must not keep restarting the batch window.
    if (!this.seats.has(slot) || at - this.seats.get(slot) > LINE_TTL) this.seats.set(slot, at);
  }
  #nextLine(now) {
    for (const [k, v] of this.queue) if (now - v.at > LINE_TTL) this.queue.delete(k);
    for (const [n, at] of this.seats) if (now - at > LINE_TTL) this.seats.delete(n);
    const keys = [...this.queue.keys()];
    // Let a live show cut ahead of status lookups, even when an earlier query is pending.
    const announcement = this.queue.has("stage") ? "stage" : keys.find(k => !k.startsWith("ask:"));
    const readyBatch = this.seats.size && now - this.seatsAt >= this.seatGap &&
      now - Math.min(...this.seats.values()) >= BATCH_WINDOW;
    const sharedLookup = this.seats.size > 8 && this.queue.has("ask:field");
    if (!announcement && (readyBatch || sharedLookup)) {
      const slots = [...this.seats.keys()];
      this.seats.clear(); this.seatsAt = now;
      if (slots.length <= 8) return { what: "seat", slots };
      this.queue.delete("ask:field");
      this.asked.set("field", now);
      return { what: "field" };
    }
    const key = announcement || keys[0];
    const item = this.queue.get(key);
    this.queue.delete(key);
    return item;
  }
  /** Newer lines with the same key replace older ones. Lines older than 45 seconds are dropped. */
  say(text, key, stageId) {
    if (text && !this.postingIssue && !this.stopped) this.queue.set(key, { text, at: Date.now(), stageId });
  }
  // A queued story may mention a now-private seat or one of their games.
  cancelWave() { this.queue.delete("wave"); }
  cancelUnless(show) {
    const current = show.mode === "vote" || (show.mode === "moment" && !show.step) ? show.id : null;
    if (this.queue.get("stage")?.stageId !== current) this.queue.delete("stage");
  }
  async #appToken() {
    if (this.app && this.app.until > Date.now()) return this.app.token;
    const r = await fetch(`${TWITCH.id}/token`, form({ client_id: this.t.clientId, client_secret: this.secret, grant_type: "client_credentials" }));
    if (!r.ok) {
      if ([400, 401, 403].includes(r.status)) this.#readOnly();
      throw new Error(`app token returned ${r.status}`);
    }
    const j = await r.json();
    this.app = { token: j.access_token, until: Date.now() + (j.expires_in - 60) * 1000 };
    return this.app.token;
  }
  async #flush() {
    if (this.sending || !this.canPost || (!this.queue.size && !this.seats.size) || Date.now() - this.lastSent < this.spacing) return;
    this.sending = true;
    try {
      // App token plus for_source_only keeps us out of other channels' rooms in Shared Chat.
      const token = await this.#appToken();
      // Resolve from the current public state after token acquisition. A poll could close in the meantime.
      if (!this.canPost) return;
      const item = this.#nextLine(Date.now());
      if (!item) return;
      const text = item.text || this.answer(item.what, item.slots);
      if (!text) return;
      this.lastSent = Date.now();
      const r = await this.#api("/chat/messages", { broadcaster_id: this.t.broadcaster, sender_id: this.t.userId, message: text.slice(0, 480), for_source_only: true }, token);
      if (r.status === 401 || r.status === 403) this.#readOnly();
      if (r.status === 429) this.lastSent = Date.now() + 30_000;
      const j = r.ok ? (await r.json()).data?.[0] : null;
      if (!j?.is_sent) this.log.warn("Twitch line not sent:", r.status, j?.drop_reason?.code || "");
    } catch (error) {
      this.lastSent = Date.now();
      throw error;
    } finally { this.sending = false; }
  }
}
