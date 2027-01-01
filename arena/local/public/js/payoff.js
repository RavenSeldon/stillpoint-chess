/** Wave two, after the release barrier. Same numbers on air and on the web.
 * The grid only animates on release or a deliberate replay, never on a click. */
import { seatNo, secondWave } from "../core/story.js";
import { h, region } from "./ui.js";

// Seat numbers are a stable address after the draw. Ranges do not reseed when
// players leave. Use the same ranges for the main broadcast and the release.
export function seatRanges(size) {
  return Array.from({ length: Math.ceil(size / 100) }, (_, i) => {
    const start = i * 100 + 1, end = Math.min(start + 99, size);
    return { start, end, label: start === end ? seatNo(start) : seatNo(start) + "–" + end };
  });
}

function comebackRanges(size, seats, inspectRange) {
  // On air these are already filtered by secondWave for stream permission.
  const groups = seatRanges(size).map(range => ({
    ...range, picks: seats.filter(slot => slot >= range.start && slot <= range.end)
  }));
  const max = Math.max(1, ...groups.map(g => g.picks.length));
  return h(".sh-bands",
    h("strong", inspectRange ? "Find winners by seat" : "On-air winners by seat"),
    h("div", groups.map(({label, picks, start}) => {
      const attrs = { "data-start": start, style: "--share:" + (100 * picks.length / max) + "%" };
      if (inspectRange) Object.assign(attrs, {
        type: "button", disabled: !picks.length, onclick: () => inspectRange(start),
        "aria-label": "Seats " + label + " · " + picks.length + " last-heart winners"
      });
      return h(inspectRange ? "button" : "div", attrs,
        h("span", label), h("i", { "aria-hidden": "true" }), h("b", String(picks.length)));
    }))
  );
}

export function reveal(el, v, recap, {choose, selected, replay, next = "", inspectRange} = {}) {
  const cut = secondWave(v, recap, choose ? selected : null);
  el.hidden = !cut;
  if (!cut) { el.replaceChildren(); delete el.dataset.sig; return; }
  const {seats, left, total} = cut, n = seats.length;
  const air = !choose, grouped = v.config.size > 256 && (air || !!inspectRange);
  region(el,[v.id, seats,total,left,replay,grouped],()=>{
    const cols = n > 35 ? 8 : n > 25 ? (n > 30 ? 7 : 6) : 5;
    const tiles = grouped ? [] : seats.map((slot,i)=>{
      const props = {style:"--delay:"+Math.min(1650, i*55)+"ms", "data-number":slot};
      if (choose) Object.assign(props,{type:"button",onclick:()=>choose(v.seats.find(s=>s.slot===slot).id),
        "aria-label":"Inspect seat "+slot+", won on one heart"});
      return h(choose?"button":"span",props,seatNo(slot));
    });
    return h("section.sh-plate",{"aria-label":"Still here · Wave two results"},
      h(".sh-copy",h(".sh-kicker","Red Thread  /  Wave 02"),
        h("h2","Still here",h("em",".")),
        h(".sh-count",h("b",total+" "),total===1?"player won":"players won"," on their last heart."),
        h(".sh-count",left+" left in the field."),
        h(".sh-route",{"aria-live":air?"off":"polite"})),
      h(".sh-right",grouped ? comebackRanges(v.config.size,seats,inspectRange) :
        h(".sh-grid",{"data-dense":n>35,"data-wide":cols>5 || seats.some(n=>n>99),style:"--cols:"+cols,"aria-label":"Last-heart winners"},tiles),
        h(".sh-note")));
  });
  const {slot,legs,verdict,carry} = cut;
  const source = choose ? "Your view" : cut.source;
  region(el.querySelector(".sh-route"),[slot,source,legs,verdict],()=>!slot?[]:[
    h("strong",source+" · Seat "+seatNo(slot)),
    h(".sh-legs", legs.map(({wave,result,opp})=>h("span", "W"+seatNo(wave)+" "+result+(opp?" vs "+seatNo(opp):"")))),
    h("div",verdict)
  ]);
  for (const tile of el.querySelectorAll("[data-number]")) {
    const chosen = +tile.dataset.number === slot;
    tile.classList.toggle("sh-chosen",chosen);
    tile.classList.toggle("sh-carry",+tile.dataset.number===carry);
    if (choose) tile.setAttribute("aria-pressed",String(chosen));
  }
  const note = el.querySelector(".sh-note");
  const text = grouped ? (air ? next || "Find your seat in the room" : "Choose a range to see who made it through.") :
    air ? (n>0&&n<total?"Featured seats · ":"")+(next || "Last-heart winners  /  Wave 02") : "Pick a seat to see how they stayed in.";
  if(note.textContent!==text) note.textContent=text;
}
