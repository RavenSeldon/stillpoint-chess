import { Board, spoken } from "./board.js";
import { h, hearts } from "./ui.js";
import { Chess } from "../core/chess.js";

// Fictional double-elimination run using familiar opening traps. The finale
// replays the move score of Morphy's 1858 Opera Game with fictional seats.
const names = ["Nova", "Kitsune", "Midas", "Vesper", "Onyx", "Sol", "Oracle", "Raja"];
export const comebackChapters = [
  {
    node: "A", rival: "Kitsune", title: "Four moves.",
    story: "Kitsune brings the queen out early. Nova chases it with a knight. Somewhere on the other side of the board, one pawn needs help.",
    line: "e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#",
    note: "The bishop protects the queen on f7. Kitsune takes the first heart. Nova has one left.",
  },
  {
    node: "G", rival: "Midas", title: "Take the queen.",
    story: "Sol sent Midas down here. Now both players are one loss from the exit. Midas has just won Nova’s queen. Nova is still looking at the king.",
    line: "e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1 Bxf7+ Ke7 Nd5#",
    note: "Two knights and a bishop close the net. Nova survives the first elimination match.",
  },
  {
    node: "I", rival: "Vesper", title: "The long way home",
    story: "Vesper arrives from a loss to Oracle. Nova has spent half the game moving the same queen. One more trip will do it.",
    line: "d4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qxb2 Bc3 Bb4 Qd2 Bxc3 Qxc3 Qc1#",
    note: "The pawn on c2 cuts the white queen off from c1. Four players make it through.",
  },
  {
    node: "L", rival: "Onyx", title: "Nowhere to run",
    story: "Onyx came through Raja and Sol to get here. A bishop just blocked the check. Look at how little room the white king has left.",
    line: "e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5 Nxf7 Qxg2 Rf1 Qxe4+ Be2 Nf3#",
    note: "The bishop on e2 is pinned to its king. It can see the knight, but it can’t take it.",
  },
  {
    node: "M", rival: "Oracle", title: "The last ticket",
    story: "Kitsune is waiting in the final. Oracle took Nova’s queen and had to walk the king into the open. Which piece can join the attack?",
    line: "e4 e5 Nf3 Nf6 Nxe5 Nc6 Nxc6 dxc6 d3 Bc5 Bg5 Nxe4 Bxd8 Bxf2+ Ke2 Bg4#",
    note: "The second bishop checks from g4. After four straight wins, Nova gets another shot at Kitsune.",
  },
  {
    node: "N", rival: "Kitsune", title: "Make them play twice",
    story: "Kitsune is unbeaten. A win here takes the title. Nova needs this game just to earn one more.",
    line: "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Qe2 Ngf6 Nd6#",
    note: "The e-pawn can’t move off the queen’s file. Kitsune loses a first heart. The bracket resets.",
  },
  {
    node: "O", rival: "Kitsune", title: "One heart each",
    story: "The deciding game borrows the moves of Paul Morphy’s 1858 Opera Game. Nova gives up the queen on b8. There’s one last piece to bring home.",
    line: "e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#",
    note: "The bishop guards d8. Nova lost in four moves, won six games in a row and takes the crown on one heart.",
  },
];

export function comebackView() {
  const button = (text, action, label = text) => h("button", { type: "button", onclick: action, "aria-label": label }, text);
  const box = h(".cb-board"), label = h(".cb-label"), title = h("h3"), story = h("p.cb-story");
  const pair = h(".cb-pair"), prompt = h("p.cb-prompt"), feedback = h("p.cb-feedback", { role: "status" });
  const status = h("span.cb-counter.code", { "aria-live": "polite" });
  let index, positions, ply;
  const board = new Board(box, { label: "Comeback puzzle", onMove: tryMove });
  const previous = button("← Previous wave", () => load(index - 1));
  const next = button("Next wave →", () => load(index + 1));
  const first = button("Start", () => render(0), "Replay from the start");
  const back = button("←", () => render(ply - 1), "Previous move");
  const forward = button("→", () => render(ply + 1), "Next move");
  const puzzle = button("Find mate", () => render(positions.length - 2));
  const reveal = button("Reveal move", () => render(positions.length - 1));
  reveal.classList.add("primary");
  const steps = comebackChapters.map((chapter, i) => button(String(i + 1), () => load(i), `Wave ${i + 1} against ${chapter.rival}`));

  function load(i) {
    if (!comebackChapters[i]) return;
    index = i;
    const chapter = comebackChapters[i], game = new Chess();
    positions = [{ fen: game.fen() }];
    for (const san of chapter.line.split(" ")) {
      const m = game.move(san, { strict: true });
      positions.push({ fen: m.after, last: m.lan, san: m.san, side: m.color });
    }
    steps.forEach((el, n) => el.setAttribute("aria-pressed", String(n === i)));
    previous.disabled = i === 0;
    next.disabled = i === comebackChapters.length - 1;
    label.textContent = `Wave ${i + 1} of 7 · Board ${chapter.node}`;
    title.textContent = chapter.title;
    story.textContent = chapter.story;
    render(positions.length - 2);
  }
  function player(name, colour, lives) {
    return h(".cb-player",
      h(`span.portrait.p${names.indexOf(name)}`, { "aria-hidden": "true" }),
      h("span", name, h("small", colour)), hearts(lives));
  }
  function render(n, solved = false) {
    if (!positions[n]) return;
    ply = n;
    const chapter = comebackChapters[index], end = positions.length - 1;
    const final = n === end, playable = n === end - 1;
    const side = positions[end].side, winner = index === 0 ? chapter.rival : "Nova";
    const novaWhite = (winner === "Nova") === (side === "w");
    const novaHearts = index === 0 && !final ? 2 : 1;
    const otherHearts = (index === 0 || index === 5 ? 2 : 1) - Number(final && index !== 0);
    pair.replaceChildren(player("Nova", novaWhite ? "White" : "Black", novaHearts),
      player(chapter.rival, novaWhite ? "Black" : "White", otherHearts));
    board.set({ ...positions[n], side, seat: playable ? side : null });
    status.textContent = n ? `${Math.ceil(n / 2)}${n % 2 ? "." : "…"} ${positions[n].san}` : "Start";
    first.disabled = back.disabled = n === 0;
    forward.disabled = final;
    reveal.hidden = !playable;
    puzzle.hidden = playable;
    prompt.textContent = playable ? `Play as ${winner} · ${side === "w" ? "White" : "Black"} to mate in one.`
      : final ? `${winner} wins · ${positions[n].san}` : `Replay · Move ${Math.ceil(n / 2)} of ${Math.ceil(end / 2)}`;
    feedback.textContent = playable ? "Choose a piece and its destination. Take your time."
      : final ? (solved ? "You found it. " : "") + chapter.note
      : n ? spoken(positions[n].san) : "Use the arrows to replay the game one move at a time.";
  }
  function tryMove(uci) {
    if (ply !== positions.length - 2) return;
    if (positions.at(-1).last === uci) { render(ply + 1, true); return; }
    const move = new Chess(positions[ply].fen).move(uci);
    feedback.textContent = `${move.san} is legal. ${move.san.endsWith("+") ? "The king can still escape check." : "Look for a move that gives check."} Try again.`;
  }

  load(0);
  return h("section.comeback", { "aria-label": "Fictional comeback replay" },
    h(".cb-head", h(".cb-kicker", "Fictional replay · Seven mate-in-one puzzles"), h("h2", "Nova’s comeback"),
      h(".cb-steps", { role: "group", "aria-label": "Choose a wave" }, steps)),
    h(".cb-grid",
      h(".cb-play", box, h(".cb-transport.row", first, back, status, forward)),
      h(".cb-copy", label, title, pair, story, prompt, feedback, h(".cb-actions.row", reveal, puzzle), h(".cb-nav.row", previous, next))));
}
