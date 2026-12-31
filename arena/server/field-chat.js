/** Only consume the already-redacted projection. Never interpolate a viewer
 *  message, identifier or user-supplied alias into these new chat responses. */
export function fieldReply(v, link, asking = []) {
  if (v.phase === "lobby") return `${v.inviteOnly ? "Invitations only" : "Entry is open"} for ${v.config.size} players. Follow any seat after the draw. ${link}`;
  const label = (seat) => v.stopped ? "event closed" : !seat.playing ? "run complete" :
    v.champion===seat.alias ? "champion" : seat.hearts===2 ? "two hearts" : "last heart";
  const asked = v.config.size > 8 ? [asking].flat().map(n=>v.seats[n-1]).filter(s=>s && !s.noSpotlight) : [];
  if (asked.length === 1) return `Seat ${asked[0].slot} at wave ${v.wave} · ${label(asked[0])}. Follow the route ${link}/#seat=${v.id}.${asked[0].slot}`;
  if (asked.length) return `Wave ${v.wave} · ${asked.map(s=>`Seat ${s.slot} ${label(s)}`).join(" · ")}. Search by seat at ${link}/#bracket`;
  const alive = v.seats.filter(s=>s.playing);
  if (v.phase==="finished") return `The event has ended. Find the final results at ${link}/#bracket`;
  const last = alive.filter(s=>s.hearts===1).length;
  return `Wave ${v.wave} · ${alive.length} remain · ${last} on their last heart. ${v.config.size > 8?"Search by seat number at ":"Follow the draw at "}${link}/#bracket`;
}
