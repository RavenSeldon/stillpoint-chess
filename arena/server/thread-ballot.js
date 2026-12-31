/**
 * A nomination is independent of the seat a visitor follows privately. The
 * opening ballot spans waves 1 + 2. After that each wave gets a fresh one.
 * Only the broadcast can use this, never the authority or pairing code.
 */
import { randomUUID } from "node:crypto";
const MINIMUM = 3;
const optedOut = (s, slot) => s.seats?.[s.draw.order?.[slot - 1]]?.noSpotlight === true;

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
    } else {
      // Only scan identities if a nominated seat has just opted out.
      // Removing the choices prevents a later opt-in from restoring old votes.
      let revoked = false;
      for (const slot of this.#counts.keys()) {
        if (!optedOut(state, slot)) continue;
        this.#counts.delete(slot);
        revoked = true;
      }
      if (revoked) {
        for (const [who, slot] of this.#choices) {
          if (!this.#counts.has(slot)) this.#choices.delete(who);
        }
      }
      if (state.recap && state.recap.wave !== this.#released?.wave) {
        // Keep the qualified room pick on replay when the next ballot opens.
        this.#released = { wave:state.recap.wave, slot:this.view(state)?.slot || 0 };
      } else if (this.#released?.slot && optedOut(state, this.#released.slot)) {
        this.#released = { wave:this.#released.wave, slot:0 };
      }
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
        !Number.isInteger(slot) || slot < 1 || slot > s.draw.order.length || optedOut(s, slot) ||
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
    const [top, count] = leaders[0] ?? [0,0];
    const slot = count >= MINIMUM ? top : 0;
    return { round:this.#round, released:this.#released, open:s.phase==="running", reopened:this.#again,
      total:this.#choices.size, minimum:MINIMUM, slot, count,
      ...(desk ? {leaders:leaders.slice(0,5).filter(([,n])=>n>=MINIMUM)} : {}) };
  }
}
