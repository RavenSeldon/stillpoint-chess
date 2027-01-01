/**
 * Votes and move ideas from chat and the web. Memory only, one entry per person, last one wins.
 * Nothing anyone types is ever displayed: input becomes an option number or a legal move, or it is dropped.
 */
import { Chess, replay, toUci } from "./chess.js";
import { momentFor } from "./arena.js";

const LIMIT = 20_000, MAX_SPELLINGS = 256;
export class Crowd {
  #id = null; #key = null; #entries = new Map();
  #position = null; #spellings = new Map();
  #room(show) {
    if (this.#id !== show.id || this.#key !== show.key) {
      this.#id = show.id; this.#key = show.key;
      this.#entries.clear(); this.#spellings.clear(); this.#position = null;
    }
    return this.#entries;
  }
  #put(show, voter, value) {
    const room = this.#room(show);
    if (!room.has(voter) && room.size >= LIMIT) return false;
    if (room.get(voter) === value) return true; // already counted, and saying so again is not an error
    room.set(voter, value);
    return true;
  }
  vote(state, voter, n) {
    const show = state.show;
    if (show.mode === "moment" && show.step === 0 && (n === 1 || n === 2)) {
      const move=momentFor(state,show.key)?.duel?.moves[n-1];
      return !!move && this.#put(show,voter,move);
    }
    if (show.mode !== "vote" || !Number.isInteger(n) || n < 1 || n > show.options.length) return false;
    return this.#put(show, voter, n);
  }
  idea(state, voter, text) {
    const show = state.show;
    if (show.mode !== "moment" || show.step !== 0) return false;
    if (typeof text !== "string") return false;
    const raw = text.trim();
    if (!raw || raw.length > 16) return false;
    const room = this.#room(show);
    if (room.size >= LIMIT && !room.has(voter)) return false;
    // The starting position is immutable while a show accepts suggestions.
    // Generate its legal moves once even if thousands of distinct ideas arrive.
    if (!this.#position) {
      const moment = momentFor(state, show.key);
      if (!moment) return false;
      const legal = new Chess(moment.fen).moves({ verbose: true });
      this.#position = { moves: () => legal };
    }
    // Keep toUci's exact case and disambiguation rules. Never cache invalid input.
    const uci = this.#spellings.get(raw) || toUci(this.#position, raw);
    if (!uci) return false;
    if (show.key.startsWith("study:counter-") && !momentFor(state,show.key)?.duel?.moves.includes(uci)) return false;
    if (this.#spellings.size < MAX_SPELLINGS) this.#spellings.set(raw, uci);
    return this.#put(show, voter, uci);
  }
  forget(voter) { return this.#entries.delete(voter); }
  votes(show) {
    const tally = show.options.map(() => 0);
    for (const n of this.#room(show).values()) tally[n - 1]++;
    return tally;
  }
  ideas(show, reveal) {
    const room = this.#room(show);
    if (!reveal) return { count: room.size, top: null };
    const tally = new Map();
    for (const uci of room.values()) tally.set(uci, (tally.get(uci) || 0) + 1);
    return { count: room.size, top: [...tally].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([uci, count]) => ({ uci, count })) };
  }
}
export const sanOf = (fen, uci) => replay([uci], fen).history()[0];
