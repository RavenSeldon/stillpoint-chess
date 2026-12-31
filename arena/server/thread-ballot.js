/**
 * A nomination is independent of the seat a visitor follows privately. The
 * opening ballot spans waves 1 + 2. After that each wave gets a fresh one.
 * Only the broadcast can use this, never the authority or pairing code.
 */
import { randomUUID } from "node:crypto";
export class ThreadBallot {
  #choices = new Map();
  #counts = new Map();
  #key = null;
  #round = null;
  #since = 0;
  #again = false;
  #event = null;
  #released = null;
  sync(state, at = Date.now(), restart = false) {
    if (this.#event !== state.id) {
      this.#released = null;
      this.#event = state.id;
    } else if (state.recap && state.recap.wave !== this.#released?.wave) {
      // Keep the previous room pick on the replay when the next ballot opens.
      this.#released = { wave:state.recap.wave, slot:this.view(state)?.slot || 0 };
    }
    const key = state.config.size > 8 && state.draw.order ?
      state.id + "." + Math.max(2, state.wave) : null;
    if (key === this.#key) return;
    this.#choices.clear();
    this.#counts.clear();
    this.#key = key;
    this.#round = key ? randomUUID() : null;
    this.#since = Math.floor(at);
    this.#again = restart && state.phase === "running";
  }
  get since() { return this.#since; }
  #remove(who) {
    const slot = this.#choices.get(who);
    if (!slot) return false;
    this.#choices.delete(who);
    const count = this.#counts.get(slot);
    if (count === 1) this.#counts.delete(slot);
    else this.#counts.set(slot, count - 1);
    return true;
  }
  enter(s, who, slot, round) {
    if (!this.#key || this.#round !== round || s.phase !== "running" || !who ||
        !Number.isInteger(slot) || slot < 1 || slot > s.draw.order.length ||
        (!this.#choices.has(who) && this.#choices.size >= 20000)) return false;
    if (this.#choices.get(who) === slot) return true;
    this.#remove(who);
    this.#choices.set(who, slot);
    this.#counts.set(slot, 1 + (this.#counts.get(slot) || 0));
    return true;
  }
  fromChat(s, who, slot) { return this.enter(s, who, slot, this.#round); }
  forget(s, who) { return s.phase === "running" && this.#remove(who); }
  view(s, desk = false) {
    if (!this.#round) return null;
    const leaders = [...this.#counts].sort(([a,x],[b,y]) => y-x || a-b);
    const [slot, count] = leaders[0] ?? [0,0];
    return { round:this.#round, released:this.#released, open:s.phase==="running", reopened:this.#again,
      total:this.#choices.size, slot, count, ...(desk ? {leaders:leaders.slice(0,5)} : {}) };
  }
}
