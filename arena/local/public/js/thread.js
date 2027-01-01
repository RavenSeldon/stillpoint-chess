/** The viewer's private thread. A tie is separate from inspecting a seat,
 *  sharing its public link or nominating it in chat. Only seat numbers persist. */
import { h } from "./ui.js";

const pad = n => String(n).padStart(2, "0");
const here = new WeakMap();

/** Rebuild the route from released pairings, never from a saved result. In a
 *  replay, rewinding before a handoff hides that handoff and every later one. */
export function threadPath(v, slots) {
  if (!slots.length) return [];
  const seats = new Map(v.seats.map(s => [s.id, s]));
  const path = [];
  let seat = v.seats.find(s => s.slot === slots[0]), since = 0;
  while (seat) {
    const stops = [];
    let losses = 0, run = 0, carry = null;
    const pairings = v.bracket.filter(m => m.slots.some(x => x?.id === seat.id)).sort((a,b) => a.wave-b.wave);
    for (const m of pairings) {
      if (m.status !== "sealed" || m.wave > v.wave) continue;
      const opponent = seats.get(m.slots.find(x => x?.id !== seat.id)?.id);
      const won = m.winner === seat.id;
      const lost = opponent && m.winner === opponent.id;
      const pass = m.note === "Advanced" || !opponent;
      if (lost) losses++;
      if (won && !pass && losses === 1) run++;
      if (m.wave <= since) continue;
      let label = "Closed";
      if (pass) label = !opponent || won ? "Pass" : "Closed";
      else if (won && seat.alias === v.champion && m.wave === v.wave) label = "Crown";
      else if (won) label = run === 1 ? "Survived" : "Win";
      else if (lost) label = losses === 1 ? "Loss" : "Finished";
      stops.push({ wave:m.wave, label, opponent:opponent?.slot });
      // A first loss followed by a departure is never a handoff. Nor is
      // an administrative advance where there wasn't a game to follow.
      carry = label === "Finished" && !seat.playing ? opponent : null;
    }
    path.push({seat, stops, carry:v.stopped ? null : carry, since, run});
    if (!carry || slots[path.length] !== carry.slot) break;
    since = stops.at(-1).wave;
    seat = carry;
  }
  return path;
}

// A continuous strand that loops back through itself to form a heart.
function knot() {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 64 30");
  svg.setAttribute("aria-hidden", "true");
  const line = document.createElementNS(ns, "path");
  line.setAttribute("d", "M1 16 C14 16 19 7 28 20 C35 30 42 28 39 23 C35 17 20 14 22 7 C24 1 30 2 33 9 C36 1 45 2 44 9 C43 15 31 25 29 24 C26 22 36 15 44 15 S55 18 63 13");
  svg.append(line);
  return svg;
}

function story(v, {seat, stops, carry, since, run}) {
  const last = stops.at(-1);
  if (v.stopped) return "The event has closed.";
  if (seat.alias === v.champion) return "Last board standing. The crown is theirs.";
  if (carry) return `Their last heart went to ${carry.alias} in wave ${last.wave}. Follow the winner?`;
  if (!seat.playing) return "Their run is complete. The route stays here.";
  if (last?.label === "Survived" && last.wave === 2) {
    const count = v.recap?.wave === 2 && v.recap.survivors?.includes(seat.slot) && v.recap.survivors.length;
    return count > 1 ? `One of ${count} who survived wave two on their last heart.` :
      "One heart. One more chance. They made it through wave two.";
  }
  if (last?.label === "Survived") return `Still here. They won wave ${last.wave} on one heart.`;
  if (last?.label === "Loss") return `A heart down in wave ${last.wave}. The next win keeps them in.`;
  if (last?.label === "Win" && run) return `${run} wins on one heart. Still here.`;
  if (last?.label === "Win") return `Wave ${last.wave} won. Both hearts intact.`;
  if (since && !last) return `The thread changed hands in wave ${since}.`;
  if (last?.label === "Pass") return `Through wave ${last.wave}.`;
  return "Your thread follows this seat as each wave settles.";
}

function route(path) {
  const stops = path.flatMap(({seat, stops, since}) => [
    h("li.rt-seat", { "aria-label": (since ? "Carried to seat " : "Seat ") + seat.slot + ", " + seat.alias },
      h("small", since ? "Carry" : "Seat"), h("b", pad(seat.slot))),
    ...stops.map(({wave, label, opponent}) => h("li", {
      "data-result": label,
      "aria-label": `Wave ${wave}${opponent ? " against seat " + opponent : ""}. ${label}.`
    }, h("small", "W" + pad(wave)), h("b", label)))
  ]);
  return h("ol.rt-line", { role:"list", "aria-label":"Your route through confirmed results" }, stops);
}

// The seat and the latest result come from this public frame alone. A replay
// can move backwards. Never read the last raw number from the saved list.
export function visibleThread(el, v, demo) {
  const key = "stillpoint.pixy.thread." + (demo ? "demo." : "room.") + v.id;
  let state = here.get(el);
  if (!state || state.key !== key) {
    let tied = [];
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (Array.isArray(saved) && saved.length <= v.seats.length && saved.every(Number.isInteger)) tied = saved;
    } catch { /* Local files and private browsers can disable storage. */ }
    state = {key, tied, body:h("div.rt-body"), status:h("span.sr", {role:"status"})};
    here.set(el,state);
    el.classList.add("rt-thread");
    el.setAttribute("aria-label", "Red Thread");
    el.replaceChildren(state.body, state.status);
  }

  return threadPath(v, state.tied);
}

// A spectator may return after several waves. Summarise the most recent
// confirmed stop, and separately identify a current *published* pairing.
// No last-read watermark, personal seat state, clocks or presence required.
export function threadBrief(v, leg) {
  if (!leg) return null;
  const {seat, stops, carry, since, run} = leg;
  const last = stops.at(-1);
  let text = seat.hearts === 2 ? "Two hearts" : "Last heart";
  if (v.stopped) text = "Event closed";
  else if (seat.alias === v.champion) text = "Champion";
  else if (carry) text = "Wave " + pad(last.wave) + " · Last heart lost";
  else if (!seat.playing) text = "Run complete";
  else if (last) {
    const result = {
      Survived: "Won on one heart", Win: run ? run + " wins on one heart" : "Won with both hearts",
      Loss: "One heart left", Pass: "Advanced", Closed: "Closed"
    }[last.label] || last.label;
    text = "Wave " + pad(last.wave) + " · " + result;
  } else if (since) text = "Carried in wave " + pad(since);
  let pairing = "";
  if (seat.playing && !v.stopped && v.phase === "running") {
    const board = v.bracket.find(m=>m.wave===v.wave && m.status==="playing" && m.slots.some(s=>s?.id===seat.id));
    const rival = board?.slots.find(s=>s?.id && s.id!==seat.id);
    const other = rival && v.seats.find(s=>s.id===rival.id);
    if (other) pairing = "Wave " + pad(v.wave) + " · Board " + board.node + " · vs seat " + pad(other.slot);
  }
  return { text, pairing };
}

export function renderThread(el, v, {selected, choose, demo=false, resume, path=visibleThread(el,v,demo)}) {
  const state = here.get(el), key = state.key;
  const current = path.at(-1);
  const seat = current?.seat || selected;
  const preview = current && selected.id !== seat.id;
  const carry = current?.carry;
  const message = current ? story(v,current) :
    "Keep this seat through every wave. If they go out, you can follow the player who beat them.";
  // A progress count or a different board receiving an update shouldn't
  // replace these buttons under a finger or disturb keyboard focus.
  const brief = threadBrief(v,current);
  state.latest = {v, selected, choose, demo, resume};
  const signature = JSON.stringify([selected.slot, seat.alias, message, brief, path.map(x=>[x.seat.slot,x.seat.alias,x.stops])]);
  if (state.signature === signature) return;
  state.signature = signature;
  const focus = el.contains(document.activeElement) && document.activeElement.dataset.action;
  const update = slots => {
    state.tied = slots;
    try {
      if (slots.length) localStorage.setItem(key,JSON.stringify(slots));
      else localStorage.removeItem(key);
    } catch { /* Retain the active thread in memory for this visit. */ }
    // Keep the route out of the address bar and leave the newly reached
    // readout in focus. A repeated Enter must never release a fresh tie.
    state.latest.choose(slots.length ? null : state.latest.selected.id, {privateThread:true});
    el.querySelector("h3")?.focus({preventScroll:true});
  };
  const action = (kind, label, onclick) => h("button.rt-"+kind, {type:"button", "data-action":kind, onclick}, label);
  const actions = current ? [
    carry && action("carry", "Carry to seat " + pad(carry.slot), () => update([...path.map(x=>x.seat.slot),carry.slot])),
    preview && action("return", "Back to " + pad(seat.slot), () => state.latest.choose(null,{privateThread:true})),
    preview && selected.id !== carry?.id && action("switch", "Switch to seat " + pad(selected.slot), () => update([selected.slot])),
    action("release", "Release", () => update([]))
  ] : [action("tie","Tie to seat " + pad(seat.slot), () => update([seat.slot]))];
  const privacy = current ? "Only on this device" : "Private";
  state.body.replaceChildren(
    h("div.rt-intro",
      h("div.rt-heading", knot(), h("h3", {tabIndex:-1}, "Red Thread"), h("small", privacy)),
      h("p", h("strong", pad(seat.slot) + " · " + seat.alias), "  ", message),
      brief?.pairing && h("p.rt-pairing",brief.pairing)),
    h("div.rt-actions",actions),
    ...(current ? [route(path)] : [])
  );
  if (resume) {
    resume.hidden = !current;
    if (current) resume.replaceChildren(
      h("span.rt-pin", knot(), "Thread · " + pad(seat.slot)),
      h("span.rt-result", brief.text),
      h("b", "Catch up ↓")
    );
    else resume.replaceChildren();
  }
  const announcement = current ? `Your thread is on seat ${seat.slot}, ${seat.alias}. ${message} ${brief.pairing}` : "";
  if (state.status.textContent !== announcement) state.status.textContent = announcement;
  if (focus) {
    const buttons = [...state.body.querySelectorAll("button")];
    (buttons.find(x=>x.dataset.action===focus) || el.querySelector("h3"))?.focus({preventScroll:true});
  }
}
