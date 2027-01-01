import { renderDuel } from "./duel.js";
/** The public picture: a circle of players that closes as people leave, the bracket, and the shared position. */
import { Board, spoken } from "./board.js";
import { sanOf } from "../core/crowd.js";
import { at, h, hearts, plural, region, span } from "./ui.js";

const seatEls = new WeakMap();
/** The address a viewer can type. The server supplies the public one. */
export const where = (v) => v.room || location.host;
export function headline(v, now) {
  if (v.phase === "lobby") return { title: "Doors are open", text: `${plural(v.entries, "person")} here so far. ${v.readyCount ?? 0} ready for ${v.config.size} seats.`.replace("persons", "people") };
  if (v.phase === "finished") return v.champion ? { title: `${v.champion} is the last board standing`, text: "Thank you to everyone who played, watched or stayed quiet." } : { title: "The event has ended", text: "There is no champion this time." };
  if (v.phase === "intermission") return { title: "Between sessions", text: v.note || `Play picks up again at wave ${v.wave + 1}. Every result is saved.` };
  if (v.startsAt && v.startsAt > now) return { title: `Wave ${v.wave} starts at ${at(v.startsAt)}`, text: `That's in ${span(v.startsAt - now)}.` };
  return { title: `Wave ${v.wave} is being played`, text: `${plural(v.boards, "board")} still open. Results appear once they are final.` };
}

export function drawRing(el, v, now) {
  let kit = seatEls.get(el);
  if (!kit) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); svg.setAttribute("viewBox", "0 0 100 100"); svg.setAttribute("preserveAspectRatio", "none"); svg.setAttribute("aria-hidden", "true");
    kit = { svg, middle: h(".middle"), seats: new Map() }; el.classList.add("ring"); el.replaceChildren(svg, kit.middle); seatEls.set(el, kit);
  }
  const head = headline(v, now);
  region(kit.middle, head, () => [h("h2", head.title), h("p.quiet", head.text)]);
  const live = v.seats.filter((x) => x.playing), n = live.length || v.config.size;
  const rx = 28 + 11 * (n / v.config.size), ry = 30 + 10 * (n / v.config.size); // the circle closes
  const place = new Map(live.map((x, i) => { const a = -Math.PI / 2 + ((i + 0.5) / n) * 2 * Math.PI; return [x.id, [50 + rx * Math.cos(a), 50 + ry * Math.sin(a)]]; }));
  const pairs = v.bracket.filter((m) => m.status === "playing" && m.wave === v.wave).map((m) => m.slots.map((s) => place.get(s?.id))).filter(([a, b]) => a && b);
  const ns = "http://www.w3.org/2000/svg", key = JSON.stringify([rx, ry, pairs]);
  if (kit.key !== key) {
    kit.key = key;
    const mk = (t, a) => { const x = document.createElementNS(ns, t); for (const k in a) x.setAttribute(k, a[k]); return x; };
    kit.svg.replaceChildren(mk("ellipse", { cx: 50, cy: 50, rx, ry }), ...pairs.map(([a, b]) => mk("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1] })));
  }
  for (const [id, x] of kit.seats) if (!place.has(id)) { x.remove(); kit.seats.delete(id); }
  for (const x of live) {
    let s = kit.seats.get(x.id); if (!s) { s = h(".seat"); kit.seats.set(x.id, s); el.append(s); }
    const [l, t] = place.get(x.id); s.style.left = l + "%"; s.style.top = t + "%"; s.classList.toggle("gold", v.champion === x.alias && v.phase === "finished");
    region(s, [x.alias, x.hearts], () => [h("span", x.alias), hearts(x.hearts)]);
  }
}
export const roll = (v) => { const gone = v.seats.filter((x) => !x.playing); return gone.length ? `Played tonight: ${gone.map((x) => x.alias).join(", ")}` : ""; };

export function bracketView(v) {
  const waves = Math.max(0, ...v.bracket.map((m) => m.wave)), of = (r) => { const [k, n] = r.split(":"); return k === "S" ? `Seat ${n}` : `${k === "W" ? "Winner" : "Loser"} of board ${n}`; };
  const last = v.bracket.filter((m) => m.wave === waves)[0];
  return h(".bracket", { tabIndex: 0, role: "region", "aria-label": "Bracket" }, Array.from({ length: waves }, (_, i) => h("section", h("h3", `Wave ${i + 1}`),
    v.bracket.filter((m) => m.wave === i + 1).map((m) => h(".m" + (m.status === "playing" ? ".now" : ""), h("small", `Board ${m.node}`),
      m.slots.map((s, k) => h("div", { className: s && m.winner === s.id ? "won" : "" }, s ? (s.empty ? "Empty seat" : s.alias) : of(m.from[k]), s && m.winner === s.id && h("span.sr", " won"))),
      m === last && m.status === "waiting" && h("small", "Only if the unbeaten finalist loses once"), m.note && h("small", m.note))))));
}

/** Shared position or vote. `act` is null on the overlay. */
export class Stage {
  constructor(el, { demo = false } = {}) { this.demo = demo; this.el = el; this.boards = []; }
  render(v, act = null, director = null) {
    const s = v.stage; this.el.hidden = s.mode === "bracket"; if (s.mode === "bracket") { this.el.dataset.sig = ""; this.id = null; return; }
    if (this.id !== s.id || (!act && this.chatLive !== v.chatLive)) {
      this.chatLive = v.chatLive;
      this.id = s.id; this.pick = null; this.el.dataset.sig = ""; this.boards = [];
      if (s.mode === "vote") {
        this.counts = []; this.buttons = [];
        const feedback = h("p.quiet", {role:"status"}, s.reopened?"The room restarted. Please vote again.":"Your vote is private. You can change it.");
        this.el.replaceChildren(h("h2", s.encore?"Room Encore · Pick a replay":"Which position should we unpack?"), h(".options", s.options.map((o, i) => {
          const box = h("div"), b = new Board(box, { label: o.title, small: true }); b.set({ fen: o.fen, side: o.fen.split(" ")[1] });
          const count = h("p.quiet"); this.counts.push(count);
          const button = act && h("button", { type: "button", id: `vote-${o.n}`, "aria-pressed": "false", onclick: async () => {
            if (this.pick === o.n || this.pendingVote === s.id) return;
            this.pendingVote = s.id;
            const r = await act({ type: "vote", n: o.n });
            if (this.id !== s.id) return;
            this.pendingVote = null;
            if (!r.ok) { feedback.textContent = r.message || "We couldn’t record that vote. Check whether the poll is still open."; return; }
            feedback.textContent = "Vote recorded. You can change it.";
            this.pick = o.n; this.buttons.forEach((x, k) => { x.classList.toggle("picked", k === i); x.setAttribute("aria-pressed", String(k === i)); }); } }, `Choose ${o.n}`);
          if (button) this.buttons.push(button);
          return h("div", h("h3", `${o.n}. ${o.title}`), box, button, count);
        })), act ? feedback : h("p.quiet", s.reopened && "Room restarted. Vote again. ", !v.chatLive ? `Vote at ${where(v)}` : `In chat, type ${s.options.map((o) => "!" + o.n).join(" or ")}. Or vote privately at ${where(v)}`));
      } else {
        const box = h("div"); this.board = new Board(box, { label: "The shared position" }); this.side = h("div");
        this.el.replaceChildren(h(".stage", box, this.side));
      }
    }
    if (s.mode === "vote") return s.votes.forEach((n, i) => { const t = plural(n, "vote"); if (this.counts[i].textContent !== t) this.counts[i].textContent = t; });
    if (s.duel) return renderDuel(this.side,s,act,v.chatLive,where(v),this.board,this.demo,director);
    this.board.set({ fen: s.fen, side: s.startFen.split(" ")[1], last: s.last });
    const side = s.startFen.split(" ")[1] === "w" ? "White" : "Black";
    region(this.side, { ...s, votes: 0, ideas: s.ideas.top || !act ? s.ideas : 0, act: !!act }, () => [
      h("h2", (s.encore?"Room Encore · ":"")+s.title), s.by && h("p.quiet", `Shared by ${s.by}`),
      s.step === 0 && h("p", (s.reopened?"Room restarted. Send your idea again. ":"")+`${side} to move. What would you play?`),
      s.thought && h("p", s.thought),
      s.sans.length > 0 && h("p.code", s.sans.join("  "), h("span.sr", s.sans.map(spoken).join(", then "))),
      s.step === 0 && act && h("form.moveform", { onsubmit: async (e) => { e.preventDefault(); const i = e.target.querySelector("input"); const r = await act({ type: "idea", text: i.value }); if (!e.target.isConnected) return; e.target.nextSibling.textContent = r.ok ? "Your idea is in. You can change it." : r.message || "That isn't a legal move here. Try something like Nb3 or a3a2."; } },
        h("label.sr", { htmlFor: "idea" }, "Your move idea"), h("input#idea", { autocomplete: "off", maxLength: 10, placeholder: "Your idea, like Nb3" }), h("button", "Send")),
      s.step === 0 && act && h("p.quiet", { role: "status" }, "Ideas stay private until the move is shown. Nobody is scored."),
      !act && s.step === 0 && h("p.quiet", `${v.chatLive ? "Type !move and a move in chat." : `Send a move at ${where(v)}.`} ${plural(s.ideas.count, "idea")} so far.`),
      s.ideas.top?.length > 0 && [h("h3", "The room's ideas"), h("ul.bars", s.ideas.top.map((t) => h("li", h("span.code", sanOf(s.startFen, t.uci)), h("i", { style: `width:${Math.max(3, (100 * t.count) / s.ideas.count)}%` }), h("span", String(t.count)))))],
    ]);
  }
}
