/** Wave two, after the release barrier. Same numbers on air and on the web.
 * The grid only animates on release or a deliberate replay, never on a click. */
import { seatNo, secondWave } from "../core/story.js";
import { h, region } from "./ui.js";

export function reveal(el, v, recap, {choose, selected, replay, next = ""} = {}) {
  const cut = secondWave(v, recap);
  el.hidden = !cut;
  if (!cut) { el.replaceChildren(); delete el.dataset.sig; return; }
  const {seats, left} = cut, n = seats.length;
  const air = !choose;
  region(el,[v.id, seats,left,replay],()=>{
    const cols = n > 25 ? (n > 30 ? 7 : 6) : 5;
    const tiles = seats.map((slot,i)=>{
      const props = {style:"--delay:"+Math.min(1650, i*55)+"ms", "data-number":slot};
      if (choose) Object.assign(props,{type:"button",onclick:()=>choose(v.seats.find(s=>s.slot===slot).id),
        "aria-label":"Inspect seat "+slot+", won on one heart"});
      return h(choose?"button":"span",props,seatNo(slot));
    });
    return h("section.sh-plate",{"aria-label":"Still here · Wave two results"},
      h(".sh-copy",h(".sh-kicker","Red Thread  /  Wave 02"),
        h("h2","Still here",h("em",".")),
        h(".sh-count",h("b",n+" "),n===1?"player won":"players won"," on their last heart."),
        h(".sh-count",left+" left in the field."),
        h(".sh-route",{"aria-live":air?"off":"polite"})),
      h(".sh-right",h(".sh-grid",{"data-wide":cols>5 || seats.some(n=>n>99),style:"--cols:"+cols,"aria-label":"Last-heart winners"},tiles),
        h(".sh-note")));
  });
  const local = selected && choose ? secondWave({...v,featuredSlot:selected.slot},recap) : null;
  const {slot,legs,verdict,carry} = local || cut;
  const source = local ? "Your view" : cut.source;
  region(el.querySelector(".sh-route"),[slot,source,legs,verdict],()=>[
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
  const text = air ? next || "Last-heart winners  /  Wave 02" : "Pick a seat to see how they stayed in.";
  if(note.textContent!==text) note.textContent=text;
}
