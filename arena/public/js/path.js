/**
 * Spectator bracket. Build scenarios from the public match graph only.
 * Simulated wins/losses never replace player names or change the draw.
 */
import { BRACKETS } from "../core/bracket.js";
import { h } from "./ui.js";

// Columns within each lane. Draw only direct winners' edges between adjacent
// columns. Unresolved slots show the source board, including crossovers.
const LAYOUT = {
  8: [["ABCD", "EF", "K"], ["GH", "IJ", "L", "M"]],
  4: [["AB", "C"], ["D", "E"]],
};

export function bracketModel(v) {
  const format = BRACKETS[v.config.size];
  const preview = !v.bracket.length;
  const matches = preview ? format.matches.map(([node, wave, ...from]) =>
    ({ node, wave, from, slots: [null, null], status: "waiting" })) : v.bracket;
  const seats = preview ? Array.from({ length: format.size }, (_, i) =>
    ({ slot: i + 1, alias: "Seat " + (i + 1), hearts: 2, playing: true })) : v.seats;
  const byNode = new Map(matches.map(m => [m.node, m]));
  const destination = new Map(matches.flatMap(m => m.from.map(ref => [ref, m])));
  return { format, preview, matches, byNode, destination, seats, finished: v.phase === "finished" };
}

/** Trace settled boards first, then a hypothetical clean run from the next pairing.
 * A player with one heart must win the final and reset. The unbeaten finalist
 * can lose the first final and still win the event. */
export function tracePath(model, slot, loseNext = false) {
  const { matches, seats, preview, destination, format, finished } = model;
  const seat = seats.find(s => s.slot === slot);
  if (!seat) return null;
  const known = preview ? [] : matches.filter(m => m.slots.some(s => s?.id === seat.id));
  const history = known.filter(m => m.status === "sealed").map(m => m.node);
  const last = known.at(-1);
  let next;
  if (!finished && seat.playing) {
    if (!last) next = destination.get("S:" + slot);
    else if (last.status === "playing") next = last;
    else {
      const advances = last.winner === seat.id || last.slots.some(s => s?.empty);
      next = destination.get((advances ? "W:" : "L:") + last.node);
    }
  }
  const canLose = !!next && seat.hearts === 2;
  const route = [];
  let hearts = seat.hearts;
  while (next) {
    const loss = canLose && loseNext && route.length === 0;
    route.push({ node: next.node, loss });
    if (loss) hearts--;
    if (next.node === format.final && hearts === 2) break;
    next = destination.get((loss ? "L:" : "W:") + next.node);
  }
  return { seat, history, route, canLose };
}

const boardName = (ref) => {
  const [kind, key] = ref.split(":");
  return kind === "S" ? "Seat " + key : (kind === "L" ? "Loser of " : "Winner of ") + key;
};

function card(model, node) {
  const m = model.byNode.get(node), reset = node === model.format.reset;
  const skipped = m.status === "waiting" && model.finished;
  const label = skipped ? "Unused" : m.status === "playing" ? "Open" :
    m.status === "sealed" ? "Closed" : reset ? "If needed" : "Wave " + m.wave;
  const block = h("article.pt-match", { "data-match": node, "data-state": skipped ? "unused" : m.status },
    h(".pt-code", h("strong", h("span.sr", "Board "), node),
      h("span", label), label.startsWith("Wave") || h("span.sr", "Wave " + m.wave)),
    skipped ? h(".pt-slot", "Not needed") : m.slots.map((s, i) => {
      const winner = s?.id != null && m.winner === s.id;
      const seat = model.seats.find(person => s?.id != null && person.id === s.id);
      const slot = model.preview && m.from[i].startsWith("S:") ? Number(m.from[i].slice(2)) : seat?.slot;
      const name = s ? (s.empty ? "Empty seat" : s.alias) : boardName(m.from[i]);
      return h(".pt-slot" + (winner ? ".pt-won" : "") + (!s || s.empty ? ".pt-unknown" : ""),
        { "data-seat": slot },
        seat && h("span.pt-number", h("span.sr", "Seat "), String(seat.slot).padStart(2, "0")),
        h("span", name), winner && h("span.pt-mark", h("span.sr", " won the match"), h("span", { "aria-hidden": "true" }, "✓")));
    }), m.note && h(".pt-note", m.note));
  return block;
}

function lane(model, cols, title, subtitle) {
  return h(".pt-lane", h("h3", title, h("span", subtitle)), h(".pt-tree",
    cols.map((nodes, i) => h(".pt-round" + (nodes.length === cols[i + 1]?.length ? ".pt-direct" : ""),
      Array.from(nodes, node => h(".pt-cell", card(model, node)))))));
}

function describe(trace, v) {
  if (!trace) return "Choose a seat to trace its path through the bracket.";
  const { history, route, seat } = trace;
  const result = v.champion === seat.alias && v.phase === "finished" ? "Champion" :
    v.phase === "finished" ? "Event ended" : "Run complete";
  const label = route.length === 0 ? result : "Possible route";
  return [h("strong", label), history.map(n => h("span.pt-past", h("span.sr", "Completed board "), n)),
    route.map(({ node, loss }) => h("span." + (loss ? "pt-loss" : "pt-win"),
      h("span.sr", loss ? "Lose board " : "Win board "), node, loss && " −1"))];
}

// Selection stays local to this page and survives changes to the public scores.
let focused = {};
export function pathView(v) {
  const model = bracketModel(v);
  const { format, seats, preview } = model;
  if (focused.id !== v.id) focused = { id: v.id, slot: 0 };
  const [upper, lower] = LAYOUT[format.size];
  const follow = h("select#path-follow", { "aria-label": preview ? "Trace a seat" : "Follow a player" },
    h("option", { value: "0" }, preview ? "Trace a seat" : "All players"),
    seats.map(s => h("option", { value: s.slot, selected: s.slot === focused.slot },
      preview ? s.alias : String(s.slot).padStart(2, "0") + " · " + s.alias)));
  const clean = h("button#path-win", { type: "button" }, "Win from here");
  const fall = h("button#path-lose", { type: "button" }, "Lose next, then win");
  const summary = h(".pt-summary", { role: "status" });
  const root = h(".pt-map",
    h(".pt-top", h("h2", preview ? "Bracket preview" : "Tournament bracket"),
      h(".pt-controls", follow, clean, fall)),
    summary,
    h(".pt-body",
      h(".pt-main", lane(model, upper, "Upper bracket", "Two hearts"),
        lane(model, lower, "Comeback bracket", "One heart")),
      h(".pt-finish", h("h3", "Finals"), h(".pt-duel",
        h(".pt-end", h(".pt-title", "Grand final"), card(model, format.final)),
        h(".pt-end", h(".pt-title", "Reset"), card(model, format.reset))),
        h("p", "If the unbeaten finalist loses once, both play again with one heart."),
        v.champion && h(".pt-champ", h("span", "Champion"), v.champion))));
  function update() {
    let trace = tracePath(model, focused.slot);
    const lose = trace?.canLose && trace.route[0].node === focused.lossOn;
    if (lose) trace = tracePath(model, focused.slot, true);
    else focused.lossOn = null; // never carry a hypothetical loss into a new match
    clean.hidden = fall.hidden = !trace?.canLose;
    clean.setAttribute("aria-pressed", String(!lose));
    fall.setAttribute("aria-pressed", String(!!lose));
    summary.replaceChildren(...[describe(trace, v)].flat(2));
    for (const x of root.querySelectorAll("[data-match]")) {
      const n = x.dataset.match;
      const step = trace?.route.find(r => r.node === n);
      x.classList.toggle("pt-done", !!trace?.history.includes(n));
      x.classList.toggle("pt-future", !!step);
      x.classList.toggle("pt-drop", !!step?.loss);
    }
    for (const x of root.querySelectorAll("[data-seat]"))
      x.classList.toggle("pt-selected", Number(x.dataset.seat) === focused.slot);
  }
  follow.onchange = () => { focused.slot = Number(follow.value); focused.lossOn = null; update(); };
  clean.onclick = () => { focused.lossOn = null; update(); };
  fall.onclick = () => { focused.lossOn = tracePath(model, focused.slot).route[0].node; update(); };
  update();
  return root;
}
