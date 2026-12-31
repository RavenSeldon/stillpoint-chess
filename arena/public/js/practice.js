import { Board, spoken } from "./board.js";
import { comfortPanel, h, prefs, say } from "./ui.js";
import { Chess, START_FEN, toUci } from "../core/chess.js";
const POS = { start: ["Starting position", START_FEN], promote: ["A pawn about to promote", "7k/P7/8/8/8/8/6p1/K7 w - - 0 1"], check: ["A king in check", "4k3/8/8/8/7b/8/3PP3/3QKB2 w - - 0 1"], castle: ["Room to castle", "r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1"] };
let game = new Chess(), last = null, waiting = null;
const box = h("div"), turn = h("p.turn", { role: "status" }), confirm = h(".confirm"), typed = h("input#typed", { autocomplete: "off", maxLength: 10, placeholder: "Type a move" });
document.getElementById("practice").append(h("h1", "Try the controls"), h("p", "No clock, no opponent, no record. You move both sides. Everything here works the same way in a real game."),
  h(".room", h(".table", turn, box, confirm), h("div", h(".panel",
    h("ul.facts", h("li", "Tap a piece, then a square."), h("li", "Or drag it. Dropping it somewhere impossible puts it back."), h("li", "Or use the arrow keys and Enter. Escape cancels."), h("li", "Or type a move, like Nf3 or g1f3.")),
    h("form.moveform", { onsubmit: (e) => { e.preventDefault(); const u = toUci(game, typed.value); if (u) { typed.value = ""; choose(u); } else say("That isn't a legal move here."), turn.textContent = u ? turn.textContent : "That isn't a legal move here"; } }, h("label.sr", { htmlFor: "typed" }, "Type a move"), typed, h("button", "Play"))),
    h("label.field", h("span", "Start from"), h("select#from", { onchange: (e) => { game = new Chess(POS[e.target.value][1]); last = waiting = null; draw(); } }, Object.entries(POS).map(([k, [t]]) => h("option", { value: k }, t)))),
    comfortPanel({ play: true }))));
const board = new Board(box, { label: "Practice board", onMove: choose });
function choose(uci) { if (prefs().confirm && !waiting) { waiting = uci; draw(); confirm.querySelector("button").focus(); } else commit(uci); }
function commit(uci) { const m = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); last = uci; waiting = null; say(spoken(m.san)); draw(); }
function draw() {
  const show = new Chess(game.fen()); if (waiting) show.move({ from: waiting.slice(0, 2), to: waiting.slice(2, 4), promotion: waiting[4] });
  document.body.classList.toggle("no-coords", !prefs().coords);
  board.set({ fen: show.fen(), side: "w", seat: waiting ? null : game.turn(), last, preview: waiting });
  turn.textContent = waiting ? "Check your move" : game.isGameOver() ? "This position is finished" : `${game.turn() === "w" ? "White" : "Black"} to move${game.isCheck() ? ", in check" : ""}`;
  confirm.replaceChildren(...(waiting ? [h("button.primary", { type: "button", onclick: () => commit(waiting) }, "Send move"), h("button", { type: "button", onclick: () => { waiting = null; draw(); } }, "Take it back")] : []));
}
draw();
