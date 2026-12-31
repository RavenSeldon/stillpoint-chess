import { Board } from "./board.js";
import { getBracket, MIN_FIELD, waveCount } from "../core/bracket.js";
import { h } from "./ui.js";
for (const [fen, text] of [["8/8/8/8/3N4/p7/2K5/k7 b - - 0 1", "Black's time runs out. White has one knight, so our rule says draw. Under FIDE's online rule White would win, because 1...a2 2.Nb3 is mate."], ["k7/p1K5/1N6/8/8/8/8/8 b - - 0 1", "The same four pieces. Black must take the knight, so White can never mate. This is a draw under both rules."]]) {
  const box = h("div", { style: "max-width:300px" }); new Board(box, { label: text, small: true }).set({ fen });
  document.getElementById("examples").append(h("div", box, h("p.quiet", text)));
}

import { connect } from "./net.js";
const net = connect("watch");
net.on("view", v => {
  const c = v.config, large = c.size >= MIN_FIELD;
  const final = waveCount(c.size) - 1;
  const breaks = getBracket(c.size).breaks?.filter(n => n < final - 1) || [];
  const seats = document.getElementById("rule-seats");
  seats.textContent = seats.textContent.replace(/^.*? seats,/, c.size + (c.capacity ? " of " + c.capacity : "") + " seats,");
  document.getElementById("rule-field").textContent = large
    ? (v.phase === "lobby"
      ? `If fewer than ${c.size} players are ready, the host can close entry early with everyone ready, as long as there are at least ${MIN_FIELD}. `
      : `The opening wave has ${Math.floor(c.size / 2)} boards${c.size % 2 ? " and one randomly drawn rest" : ""}. The final is scheduled for wave ${final}, with a rematch in wave ${final + 1} if needed. `) +
      "Until the final, the bracket pairs players with the same number of hearts. When a group is odd, one person rests for a wave and keeps their hearts. Check My seat for your next game."
    : "The draw fixes your path through the bracket. Check My seat for your next game.";
  document.getElementById("rule-colours").textContent = c.deciderColours === "keep" ? "with the same colours" : "with reversed colours";
  document.getElementById("rule-age").hidden = !c.adultsOnly;
  document.getElementById("rule-break").textContent = [
    c.pilot && "This playtest pauses after wave two. Keep the same browser if play resumes.",
    c.sessionBreak && c.size === 8 && "A break is scheduled after wave three.",
    c.sessionBreak && breaks.length > 0 && `We pause after ${breaks.length === 1 ? "wave" : "waves"} ${new Intl.ListFormat("en").format(breaks.map(String))} while more than two players remain.`,
    "Sessions also pause between waves once 90 minutes have passed. The host announces the next start. Return with the same browser or use a private return key.",
    c.opener.w !== 300000 && "This is a rehearsal. Clocks and waits are shorter than the tournament rules below."
  ].filter(Boolean).join(" ");
});
