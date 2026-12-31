/** Editorial decisions consume only published fixtures and seat numbers. */
export const seatNo = n => String(n).padStart(2,"0");
export function pick(v) {
  const number = v.featuredSlot || v.thread?.slot;
  return v.seats.find(s => s.slot === number && !s.noSpotlight);
}

// The opening two waves form one chapter. A player's later exit must never
// change what happened at the end of it. No clocks, aliases or reasons here.
export function secondWave(v, r = v.recap, inspect = null) {
  if (r?.wave !== 2 || !r.survivors?.length) return null;
  // The public standings and a visitor's private inspection remain complete.
  // The producer, OBS and chat get only the seats eligible for a feature.
  const allowed = new Set(v.seats.filter(s=>!s.noSpotlight).map(s=>s.slot));
  const seats = inspect ? r.survivors : r.survivors.filter(n=>allowed.has(n));
  const released = v.thread?.released;
  const choice = pick(released?.wave === 2 ? {...v, thread:released} : v);
  const slot = inspect?.slot ?? choice?.slot ?? seats[0];
  const subject = v.seats.find(s=>s.slot===slot);
  const total = r.survivors.length;
  if (!subject) return {seats,total,slot:null,legs:[],left:r.left,verdict:"",source:"",carry:null};
  const byId = new Map(v.seats.map(s=>[s.id,s.slot]));
  const legs = [1,2].map(wave=>{
    const game = v.bracket.find(m=>m.wave===wave && m.status==="sealed" && m.slots.some(s=>s?.id===subject.id));
    const opp = game && byId.get(game.slots.find(s=>s?.id!==subject.id)?.id);
    const result = !game ? "Rest" : !opp ? "Rest" : game.note==="Advanced" ? (game.winner===subject.id?"Pass":"Closed") :
      !game.winner ? "Closed" : game.winner===subject.id ? "Win" : "Loss";
    return {wave,opp:inspect||allowed.has(opp)?opp:undefined,result};
  });
  const survived = seats.includes(slot);
  const [a,b] = legs.map(m=>m.result);
  const carry = a==="Loss" && b==="Loss" && seats.includes(legs[1].opp) ? legs[1].opp : null;
  const verdict = survived && a !== "Loss" ? "Won wave two on one heart." : survived ? "Lost the opener. Won with one heart left." :
    a==="Win" && b==="Win" ? "Two wins. Two hearts intact." :
    carry ? "Run complete. Carry the thread to seat "+seatNo(carry)+"?" :
    a==="Loss" && b==="Loss" ? "Their run ends here." :
    a==="Win" && b==="Loss" ? "A first loss. One heart spent." : "Their path through wave two.";
  const source = v.featuredSlot ? "Host pick" : choice ? "Room pick" : "Comeback";
  return { seats, total, slot, legs, verdict, source, carry, survived, left:r.left };
}

export function waveLine(v,r) {
  const story = secondWave(v,r);
  if (!story) return r ? r.text+(r.story?" "+r.story:"") : "";
  const n = story.total;
  if (!story.slot) return n+(n===1?" player won":" players won")+" on their last heart.";
  return n+" "+(n===1?"player won":"players won")+" on their last heart. "+story.source+" · Seat "+seatNo(story.slot)+". "+story.verdict;
}
