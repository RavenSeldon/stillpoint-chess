/** Editorial decisions consume only published fixtures and seat numbers. */
export const seatNo = n => String(n).padStart(2,"0");
export function pick(v) {
  const number = v.featuredSlot || v.thread?.slot;
  return v.seats.find(s => s.slot === number);
}

// The opening two waves form one chapter. A player's later exit must never
// change what happened at the end of it. No clocks, aliases or reasons here.
export function secondWave(v, r = v.recap) {
  if (r?.wave !== 2 || !r.survivors?.length) return null;
  const seats = r.survivors;
  const released = v.thread?.released;
  const choice = pick(released?.wave === 2 ? {...v, thread:released} : v);
  const slot = choice?.slot ?? seats[0];
  const subject = v.seats.find(s=>s.slot===slot);
  if (!subject) return null;
  const byId = new Map(v.seats.map(s=>[s.id,s.slot]));
  const legs = [1,2].map(wave=>{
    const game = v.bracket.find(m=>m.wave===wave && m.status==="sealed" && m.slots.some(s=>s?.id===subject.id));
    const opp = game && byId.get(game.slots.find(s=>s?.id!==subject.id)?.id);
    const result = !game ? "Rest" : !opp ? "Rest" : game.note==="Advanced" ? (game.winner===subject.id?"Pass":"Closed") :
      !game.winner ? "Closed" : game.winner===subject.id ? "Win" : "Loss";
    return {wave,opp,result};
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
  return { seats, slot, legs, verdict, source, carry, survived, left:r.left };
}

export function waveLine(v,r) {
  const story = secondWave(v,r);
  if (!story) return r ? r.text+(r.story?" "+r.story:"") : "";
  const n = story.seats.length;
  return n+" "+(n===1?"player won":"players won")+" on their last heart. "+story.source+" · Seat "+seatNo(story.slot)+". "+story.verdict;
}
