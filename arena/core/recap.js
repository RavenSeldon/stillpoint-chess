/**
 * What the last finished wave means, in words. Shared by the room, the overlay and chat.
 * Freeze the counts and numbered seats at release. Keep aliases and private reasons out.
 */
const has = (m, id) => m.slots.some((s) => s?.id === id);
const paired = (m) => m.status === "sealed" && m.winner && m.slots.every((s) => s?.id);
const played = (m) => paired(m) && m.note !== "Advanced";

/** Wins since a player's most recent loss, before `wave`. Zero for somebody who has never lost. */
export function comebackRun(v, id, wave = Infinity) {
  const route = v.bracket.filter((m) => paired(m) && m.wave < wave && has(m, id));
  const loss = route.findLastIndex((m) => m.winner !== id);
  return loss < 0 ? 0 : route.slice(loss + 1).filter(played).length;
}

function summary(v, wave, hit, out, left) {
  const won = new Set(v.bracket.filter((m) => m.wave === wave && played(m)).map((m) => m.winner));
  const runs = v.seats.filter((s) => s.playing && s.hearts === 1 && won.has(s.id))
    .map((s) => ({ slot: s.slot, run: comebackRun(v, s.id, wave + 1) })).filter((x) => x.run > 0);
  const survivors = runs.map((x) => x.slot).sort((a, b) => a - b);
  const comeback = runs.sort((a, b) => b.run - a.run || a.slot - b.slot)[0] || null;
  const parts = [hit && `${hit} dropped to one heart`, out && `${out} finished their run`].filter(Boolean).join(", ");
  const story = comeback?.run >= 2 ? `Seat ${comeback.slot} has won ${comeback.run} straight on one heart.`
    : comeback ? `${survivors.length} won on their last heart.`
    : out ? null : "Everyone who stayed gets another game.";
  return { wave, hit, out, left, survivors, comeback, text: parts ? parts + "." : "The field held.", story };
}

/** Only called at the release boundary. A double absence has no winner or loser to count. */
export function recordWave(s, hearts) {
  const seats = s.draw.order.map((id, i) => ({ id, slot: i + 1, hearts: hearts[i], playing: hearts[i] > 0 }));
  const bracket = Object.values(s.matches).filter((m) => m.legs.length && m.slots.includes(m.winner))
    .map((m) => ({
      wave: m.wave, status: m.status, slots: m.slots.map((id) => ({ id })), winner: m.winner,
      note: s.games[m.legs.at(-1)].unplayed ? "Advanced" : null,
    }));
  const hit = hearts.filter((n, i) => s.waveHearts[i] === 2 && n === 1).length;
  const out = hearts.filter((n, i) => s.waveHearts[i] > 0 && n === 0).length;
  return summary({ seats, bracket }, s.wave, hit, out, hearts.filter(Boolean).length);
}

/** The latest wave whose results are all final, or null. */
export function recap(v) {
  if (Object.hasOwn(v, "recap")) return v.recap;
  // Offline previews can also be built directly from a public draw.
  if (v.phase === "lobby") return null;
  for (let wave = v.wave; wave > 0; wave--) {
    const all = v.bracket.filter((m) => m.wave === wave);
    if (!all.length || all.some((m) => m.status !== "sealed")) continue;
    const games = all.filter(paired);
    if (!games.length) return null;
    const people = new Map(v.seats.map((s) => [s.id, s]));
    const losers = games.map((m) => people.get(m.slots.find((s) => s.id !== m.winner).id));
    const hit = losers.filter((s) => s.playing).length, out = losers.length - hit;
    const left = v.seats.filter((s) => s.playing).length;
    return summary(v, wave, hit, out, left);
  }
  return null;
}

/** One calm line for a wave in progress. */
export function pulse(p) {
  const left = p.total - p.done;
  return !p.done ? "Games are under way." : left === 1 ? "Waiting on the last result." : left <= 5 ? "Down to the last few."
    : p.done * 2 >= p.total ? "Past halfway." : "Results will land together.";
}
