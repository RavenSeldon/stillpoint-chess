import { createArena, dispatch, nextDeadline, colourOf, turnOf } from "../core/arena.js";
export const T0 = 1_800_000_000_000;
export class Sim {
  constructor(config = {}, n = config.size || 8) {
    this.now = T0; this.log = [];
    this.state = createArena({ id: "e1", name: "Test night", seed: "seed-1", now: T0, config });
    for (let i = 1; i <= n; i++) { this.sys({ type: "join", seat: `p${i}`, alias: `Player ${i}` }); this.as(`p${i}`, { type: "ready" }); }
  }
  run(cmd, actor) { const r = dispatch(this.state, cmd, actor, this.now); this.state = r.state; this.log.push(...r.events); return r; }
  sys(cmd) { return this.run(cmd, { role: "system" }); }
  as(seat, cmd) { return this.run(cmd, { role: "player", seat }); }
  host(cmd) { return this.run(cmd, { role: "host" }); }
  arb(cmd) { return this.run(cmd, { role: "arbiter" }); }
  to(t) { this.now = t; return this.sys({ type: "tick" }); }
  wait(ms) { return this.to(this.now + ms); }
  draw() { this.host({ type: "draw", phrase: "tea" }); }
  next() { const t = nextDeadline(this.state); if (t == null) return false; this.to(Math.max(t, this.now)); return true; }
  games(status) { return Object.values(this.state.games).filter((g) => g.status === status); }
  checkin(skip = []) { for (const g of this.games("checkin")) for (const id of [g.w, g.b]) if (!skip.includes(id) && !g.present[colourOf(g, id)]) this.as(id, { type: "ready", game: g.id }); }
  start() { this.checkin(); while (this.games("checkin").length) this.next(); }
  play(gameId, ucis, think = 100) { for (const uci of ucis) { const g = this.state.games[gameId]; this.now += think; this.as(g[turnOf(g)], { type: "move", game: gameId, turn: g.moves.length, uci }); } }
}
export const REPEAT = "g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8".split(" ");
