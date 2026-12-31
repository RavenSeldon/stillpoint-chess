/**
 * The only writer. Every command is stamped on arrival and handled to completion before the next one,
 * so no lock wait can turn a move that arrived in time into a loss.
 */
import { performance } from "node:perf_hooks";
import { randomBytes } from "node:crypto";
import { createArena, dispatch, nextDeadline, recover, Refused } from "../core/arena.js";
import { digest } from "./store.js";

export const clockNow = () => performance.timeOrigin + performance.now();
const BEAT = 50, STALL = 150, FAULT = 5000;
const SYSTEM = { role: "system" };
export const actorKey = (a) => (a.role === "player" ? `player:${a.seat}` : a.role);

export class Authority {
  constructor(store, { onChange, defaults }) {
    this.store = store; this.onChange = onChange; this.stats = { commands: 0, stalls: 0, commitMs: [] };
    const saved = store.load();
    if (saved) {
      this.seq = saved.seq;
      const r = recover(saved.state, clockNow());
      this.state = saved.state;
      this.#commit(r.state, r.events, "system");
    } else this.open(defaults);
    this.beat = clockNow();
    this.beatTimer = setInterval(() => this.#watch(), BEAT);
    this.#arm();
  }
  open({ name, config }) {
    const id = randomBytes(6).toString("hex");
    const state = createArena({ id, name, seed: randomBytes(32).toString("hex"), now: clockNow(), config });
    this.seq = 0;
    this.#commit(state, [{ type: "event.created", at: clockNow(), commit: state.draw.commit }], "system", { fresh: true });
    this.#arm();
  }
  #commit(state, events, actor, extra = {}) {
    const t = performance.now();
    const seq = this.store.commit({ state, events, seq: this.seq, actor, ...extra });
    if (seq === null) throw new Refused("invite", "That invitation has already been used or isn't for this event.");
    this.state = state; this.seq = seq;
    const ms = this.stats.commitMs; ms.push(performance.now() - t); if (ms.length > 5000) ms.shift();
    this.onChange?.(state, events, actor);
  }
  /** Time during which this process could not listen is given back. A long gap stops the boards instead. */
  #watch() {
    const now = clockNow(), gap = now - this.beat;
    this.beat = now;
    if (gap < STALL || !Object.values(this.state.games).some((g) => g.status === "running")) return;
    this.stats.stalls++;
    if (gap >= FAULT) { const r = recover(this.state, now); this.#commit(r.state, r.events, "system"); }
    else { const r = dispatch(this.state, { type: "stall", ms: gap - BEAT }, SYSTEM, now); this.#commit(r.state, r.events, "system"); }
    this.#arm();
  }
  #arm() {
    clearTimeout(this.timer);
    const at = nextDeadline(this.state);
    if (at == null) return;
    this.timer = setTimeout(() => { this.#watch(); this.tick(); }, Math.min(60_000, Math.max(0, Math.ceil(at - clockNow()))));
  }
  tick(now = clockNow()) {
    const at = nextDeadline(this.state);
    if (at != null && at <= now) { const r = dispatch(this.state, { type: "tick" }, SYSTEM, now); this.#commit(r.state, r.events, "system"); }
    this.#arm();
  }
  /** `at` is the arrival stamp, taken before any parsing or lookup. */
  run(cmd, actor, { cid = null, at = clockNow(), ...extra } = {}) {
    this.#watch();
    const who = actorKey(actor); let receipt = null;
    if (cid) {
      const body = digest(JSON.stringify(cmd));
      const seen = this.store.receipt(who, cid);
      if (seen === body) return { repeated: true };
      if (seen) throw new Refused("reused", "That request id was already used for something else.");
      receipt = { cid, body };
    }
    this.stats.commands++;
    this.tick(at); // time that has passed counts even if the command is then refused
    const r = dispatch(this.state, cmd, actor, at);
    this.#commit(r.state, r.events, who, { receipt, ...extra });
    this.#arm();
    return { repeated: false };
  }
  note(actor, type, data) { this.#commit(this.state, [{ type, at: clockNow(), ...data }], actorKey(actor)); }
  close() { clearTimeout(this.timer); clearInterval(this.beatTimer); }
}
