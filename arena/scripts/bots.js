/** Test players. They use the same socket and rules as people. */
import WebSocket from "ws";
import { randomUUID } from "node:crypto";
import { replay, legalUcis } from "../core/chess.js";

export const post = (base, path, data, headers = {}) => fetch(base + path, { method: "POST", headers: { "content-type": "application/json", origin: base, ...headers }, body: JSON.stringify(data) });
export const jar = (r) => r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

export class Client {
  constructor(base, kind, cookie = "", { onView } = {}) { Object.assign(this, { base, kind, cookie, onView, waiting: new Map(), raw: [], view: null, closed: false }); this.open(); }
  open() {
    this.ws = new WebSocket(`${this.base.replace("http", "ws")}/live?as=${this.kind}`, { headers: { origin: this.base, cookie: this.cookie } });
    this.ws.on("message", (d) => {
      const text = d.toString(), m = JSON.parse(text);
      if (m.t === "view") { if (this.keep) this.raw.push(text); this.view = m.view; this.skew = m.now - Date.now(); this.onView?.(m.view, this); }
      if (m.t === "ack") { this.waiting.get(m.id)?.done(m); this.waiting.delete(m.id); }
    });
    this.ws.on("open", () => { for (const w of this.waiting.values()) this.ws.send(w.text); });
    this.ws.on("error", () => {});
    this.ws.on("close", (code) => { this.code = code; if (!this.closed && code !== 4003) setTimeout(() => this.open(), 60); });
  }
  send(cmd, id = randomUUID()) {
    return new Promise((done) => { const text = JSON.stringify({ id, cmd }); this.waiting.set(id, { text, done }); if (this.ws.readyState === 1) this.ws.send(text); });
  }
  close() { this.closed = true; this.ws.close(); }
}

export async function until(test, ms = 20_000, what = "condition") {
  const end = Date.now() + ms;
  for (;;) { const v = await test(); if (v) return v; if (Date.now() > end) throw new Error(`Timed out waiting for ${what}`); await new Promise((r) => setTimeout(r, 15)); }
}

export class Bot extends Client {
  static async join(base, alias, opts = {}) {
    const r = await post(base, "/api/join", { alias, adult: true, rules: true, code: opts.code }, opts.headers);
    if (!r.ok) throw new Error((await r.json()).message);
    const bot = new Bot(base, "player", jar(r)); Object.assign(bot, { alias, think: 10, maxPlies: 44, acked: new Map() }, opts); bot.onView = () => bot.look(); return bot;
  }
  async look() {
    const v = this.view, b = v.board; if (this.idle || !v.me) return;
    if (v.phase === "lobby" && !v.me.ready) return void this.send({ type: "ready" });
    if (!b) return;
    if (b.status === "checkin" && !b.present || b.status === "held" && b.hold.released && !b.hold.ready) return void this.send({ type: "ready", game: b.id });
    if (b.status !== "running" || b.turn !== b.colour) return;
    const key = `${b.id}:${b.moves.length}`; if (this.busy === key) return; this.busy = key;
    await new Promise((r) => setTimeout(r, this.think * (0.5 + Math.random())));
    if (this.closed) return;
    if (b.moves.length >= this.maxPlies && Math.random() < 0.3) return void this.send({ type: "resign", game: b.id });
    const uci = pickMove(b.moves);
    const r = await this.send({ type: "move", game: b.id, turn: b.moves.length, uci });
    if (r.ok) this.acked.set(key, uci); else this.busy = null;
  }
}
export function pickMove(moves) {
  const g = replay(moves), all = g.moves({ verbose: true });
  const mate = all.find((m) => m.san.endsWith("#")); const value = { p: 1, n: 3, b: 3, r: 5, q: 9 };
  const m = mate || all.map((x) => [x, (value[x.captured] || 0) + Math.random() * 3]).sort((a, b) => b[1] - a[1])[0][0];
  return legalUcis(g).includes(m.lan) ? m.lan : m.from + m.to + (m.promotion || "");
}
