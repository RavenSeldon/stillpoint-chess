import { h, hearts } from "./ui.js";
import { Board } from "./board.js";
import { replay, toUci } from "../core/chess.js";
import { BREAK_STUDIES } from "../core/studies.js";

const paths = {
  dojo:"M3 5q4-2 9 1 5-3 9-1v14q-4-2-9 1-5-3-9-1ZM12 6v14",
  arrow:"M4 12h16m-6-6 6 6-6 6",
  play:"M6 3l14 9-14 9Z",
  crown:"M3 6l5 5 4-8 4 8 5-5-2 11H5ZM6 21h12",
  players:"M14 20v-1a6 6 0 0 0-12 0v1m6-9a4 4 0 1 1 .01 0M16 4a4 4 0 0 1 0 7m1 3a6 6 0 0 1 5 6",
  clock:"M12 3a9 9 0 1 0 .01 0M12 7v5l3 2",
  life:"M12 21 3 12C-2 6 7 0 12 7 17 0 26 6 21 12Z",
  ticket:"M3 5h18v4a3 3 0 0 0 0 6v4H3v-4a3 3 0 0 0 0-6zM15 6v2m0 3v2m0 3v2",
  settings:"M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 0-4 0 2 2 0 1 0 4 0M17 17a2 2 0 1 0-4 0 2 2 0 1 0 4 0",
  lobby:"M3 10l9-7 9 7v10h-6v-7H9v7H3Z",
  bracket:"M3 4h5v6H3m0 4h5v6H3m5-13h5v10H8m5-5h8",
  fan:"M3 5h18v13H10l-5 4v-4H3zM8 11h.3m3.6 0h.3m3.6 0h.3",
  bolt:"M14 2 4 14h7l-1 8 10-13h-7z",
  plus:"M4 12h16M12 4v16",
  back:"M15 6 9 12l6 6",
  next:"M9 6l6 6-6 6",
};
export function icon(key) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg"), line = document.createElementNS(ns, "path");
  svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("class","glyph"); svg.setAttribute("aria-hidden","true");
  line.setAttribute("d", paths[key]); svg.append(line); return svg;
}
export function specs(size,tc="5 + 3") {
  return [["players",(size-1).toLocaleString("en-US")+" bots + you"],["clock",tc],["ticket","Free entry"]].map(([k,t])=>h("span",icon(k),t));
}
export function rosterCard({name, index, num, lives, label, open, action}) {
  return h(action ? "button.runner" : ".runner", {type:action?"button":null,onclick:action},
    h("span.num",String(num).padStart(2,"0")), h("span."+(open?"openface":"portrait.p"+index),open&&icon("plus")),
    h("span.who", name, label&&h("span.bot", label)), open?icon("arrow"):hearts(lives,!!lives));
}

// A local composed study independent of the live match and of public polling.
export function challenge(el) {
  // Private positions only. The desk's studies stay a surprise for the room's vote.
  const exercises = [3,1,2,4].map(i=>BREAK_STUDIES[i]);
  const box=h("div"), title=h("h3"), side=h("p.quiet"), status=h("p.answer",{role:"status"}), tag=h("span.kicker"),
        board=new Board(box,{label:"Lobby study",onMove:tryMove});
  let index=0, step=0;
  const reveal=h("button.plain",{onclick:()=>{step===current().line.length ? reset(0) : solve();}}),
    arrow=(what,n)=>h("button.plain",{"aria-label":n<0?"Previous puzzle":"Next puzzle",onclick:()=>reset(n)},icon(what));
  const current=()=>exercises[index];
  function draw(last, message) {
    const s=current(), g=replay(s.line.slice(0,step),s.fen), done=step===s.line.length;
    board.set({fen:g.fen(), side:s.fen.split(" ")[1], seat:done?null:g.turn(), last});
    status.textContent=message || (done?g.history().join(" ")+" · "+s.finish:"Try a move on the board.");
    reveal.textContent=done?"Try again":"Reveal line";
  }
  function reset(delta){
    index=(index+delta+exercises.length)%exercises.length; step=0;
    tag.textContent="Puzzle 0"+(index+1)+" / 04";
    title.textContent="Mate in "+(current().line.length===3?"two":"one");
    side.textContent=(current().fen.split(" ")[1]==="w"?"White":"Black")+" to move";
    board.cancel(); draw(null);
  }
  function solve(){step=current().line.length;draw(current().line.at(-1));}
  function tryMove(uci){
    const s=current();
    if(uci!==s.line[step]) {
      board.cancel();
      return draw(step?current().line[step-1]:null, "Try another move. "+current().hint);
    }
    step++;
    if(step<s.line.length) step++;
    draw(s.line[step-1], step===s.line.length ? null:"One move left. Find mate.");
  }
  el.replaceChildren(h(".titleline",h("h2","One Useful Move"),h(".arrows",arrow("back",-1),arrow("next",1))),
    h(".problem",box,h(".challenge-text",tag,title,side,status,reveal)));
  reset(0);
}

// Mount once. No shared stage state, automatic advances or network requests.
export function intermission(el) {
  const box = h("div"), title = h("h3"), goal = h("p.quiet"), number = h("span.kicker");
  const board = new Board(box, { label: "Private puzzle", onMove: play });
  const message = h("p.answer", { role: "status" });
  const move = h("input", { "aria-label": "Puzzle move in algebraic notation or coordinates",
    placeholder: "Enter a move", autocomplete: "off", autocapitalize: "off", maxLength: 12 });
  const form = h("form", { onsubmit(event) {
    event.preventDefault();
    const uci = toUci(board.game, move.value);
    if (uci) play(uci);
    else { message.textContent = "Try a legal move in chess notation or type both squares."; move.select(); }
  } }, move, h("button", { type: "submit" }, "Play"));
  let index = 0, step = 0;
  const study = () => BREAK_STUDIES[index];
  const hint = h("button.plain", { onclick: () => { message.textContent = study().hint; } }, "Hint");
  const reveal = h("button.plain", { onclick() {
    if (step === study().line.length) return start(0);
    step = study().line.length;
    draw();
  } });
  const arrow = (label, delta) => h("button.plain", { "aria-label": label, onclick: () => start(delta) },
    icon(delta < 0 ? "back" : "next"));

  function start(delta) {
    index = (index + delta + BREAK_STUDIES.length) % BREAK_STUDIES.length;
    number.textContent = "Puzzle " + (index + 1) + " / " + BREAK_STUDIES.length;
    title.textContent = study().title;
    step = 0;
    board.cancel();
    draw();
  }

  function draw() {
    const { line, fen, finish } = study(), done = step === line.length;
    const game = replay(line.slice(0, step), fen), side = fen.split(" ")[1];
    board.set({ fen: game.fen(), side, seat: done ? null : side, last: line[step - 1] });
    const who = side === "w" ? "White" : "Black";
    goal.textContent = done ? "Checkmate" : who + " to move · Mate in " + (line.length - step === 3 ? "two" : "one");
    message.textContent = step ? game.history().join(" ") + " · " + (done ? finish : "Only one reply. Find the finish.")
      : "Try a move on the board or type it below.";
    move.value = "";
    if (done && form.contains(document.activeElement)) reveal.focus({ preventScroll: true });
    hint.hidden = form.hidden = done;
    reveal.textContent = done ? "Try again" : "Show line";
  }

  function play(uci) {
    const { line, fen } = study();
    if (step === line.length) return;
    if (uci === line[step]) {
      // Each two-move study has a single legal reply. Play it for the visitor.
      step = Math.min(step + 2, line.length);
      return draw();
    }
    board.cancel();
    const game = replay([...line.slice(0, step), uci], fen);
    // Give one concrete escape. In a two-mover the reply must also prevent mate next move.
    const escape = game.moves().find(reply => {
      if (line.length - step === 1) return true;
      game.move(reply);
      const safe = !game.moves().some(m => m.endsWith("#"));
      game.undo();
      return safe;
    });
    message.textContent = escape ? game.history().at(-1) + " allows " + escape + ". Try another way."
      : "That leaves a stalemate. Look for a check.";
    if (document.activeElement === move) move.select();
  }

  el.classList.add("puzzle-break");
  el.replaceChildren(
    h(".titleline", h("h2", "Puzzle break"), h(".arrows", arrow("Previous practice puzzle", -1), arrow("Next practice puzzle", 1))),
    h(".problem", box, h("div", number, title, goal, message, form, h(".row", hint, reveal),
      h("p.fine", "No clock. Your moves stay on this device."))));
  start(0);
}
