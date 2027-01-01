// Private practice. No vote, socket, engine or live study deck.
import { Board, spoken } from "./board.js";
import { $, h, comfortPanel, prefs, onPrefs } from "./ui.js";
import { BREAK_STUDIES } from "../core/studies.js";
import { Chess, replay } from "../core/chess.js";

// Each decoy has a legal defence and a concrete reason it misses the target.
// Missing a mate in one needn't mean losing the game.
const pack = [
  { index:1, traps:[
    ["g3g8", "h8g8", "Your king on f6 can’t reach g8. Black can take the queen."]
  ]},
  { index:3, traps:[
    ["e6f6", "f8g8", "The rook checks up the f-file. The king escapes along the eighth rank."]
  ]},
  { index:4, lead:"The queen on c7 covers a7, b7 and b8. Only a8 is open.", traps:[
    ["g3b8", "a7b8", "Your king guards b6. Nothing guards the queen on b8."],
    ["c7b8", "a8b8", "The queen leaves her post on c7. Black can take her on b8."]
  ]},
  { index:5, lead:"The queen takes the rook. Only g1 is open.", traps:[
    ["b2g2", "h2g2", "Your queen on b3 can’t guard the rook on g2. White takes it."],
    ["b2g2", "g1f1", "The rook checks the g-file. White escapes to f1 on the diagonal."]
  ]},
  { index:7, lead:"The rook cuts off the first rank. White can only block with the knight.", traps:[
    ["h3h2", "h1h2", "The rook on b3 can’t guard h2. White takes the checking rook."],
    ["f3e4", "h1g2", "Your king leaves f3 and gives White the escape square g2."]
  ]}
];
const board = new Board($("board"), { label:"Counterplay", onMove:play });
$("prefs").append(comfortPanel());
const coordinates = () => document.body.classList.toggle("no-coords",!prefs().coords);
coordinates();
onPrefs(coordinates);
const txt = (id, value) => { $(id).textContent = value; };
const action = (label, fn, main = false) => h(main ? "button.primary" : "button", { type:"button", onclick:fn }, label);
const name = side => side === "w" ? "White" : "Black";
const last = () => n === pack.length-1;
const nextLabel = () => last() ? "See your run" : "Next position →";
let n, study, colour, game, step, open, clean, blind, results, order, miss;
let race = false, began = 0, best = Infinity;

/* local */
// The guide describes the visible position. It never runs a move, peeks at
// the winning line or touches the timer when it opens.
function guideCue(copy) {
  txt("practice-next", copy);
}
$("practice-help").onclick = () => {
  const guide = $("practice-guide");
  guide.showModal();
  guide.scrollTop = 0;
};
/* end-local */
function paint() {
  document.body.dataset.racing = String(race && open);
  const history = game.history({verbose:true});
  board.set({ fen:game.fen(), side:colour, seat:open ? colour : null, last:history.at(-1)?.lan });
  $("seat").hidden = false;
  txt("seat", name(colour) + (open ? " to play" : ""));
  $("line").classList.remove("review");
  txt("line",history.map(m=>m.san).join("  "));
  $("trail").replaceChildren(...pack.map((_,i)=>h("i",{className:results[i] || (i===n ? "here" : "")})));
  $("trail").setAttribute("aria-label", pack.map((_,i) => {
    const label = { done:"solved first time", replay:"solved with practice", seen:"review or skip" }[results[i]];
    return (i+1) + " " + (label || (i===n ? "current position" : "up next"));
  }).join(", "));
  txt("round",(race ? "Timed · " : "")+"0"+(n+1)+" / 0"+pack.length);
  $("hint").hidden = $("skip").hidden = !open || race;
  $("option").hidden = !open;
  txt("feedback","");
}
function focus() {
  if (open && blind) board.squares.get(board.cursor).focus({preventScroll:true});
  else $("title").focus({preventScroll:true});
}
function start(timed = false) {
  race = timed === true;
  blind = race;
  results = [];
  order = pack.map(()=>[Math.random()<.5, Math.random()<.5]);
  enter(0);
  began = performance.now();
}
function enter(next) {
  n = next;
  study = BREAK_STUDIES[pack[n].index];
  colour = new Chess(study.fen).turn();
  clean = true;
  retry();
  if (n>0 || race) $("board").scrollIntoView({block:"nearest"});
}
function retry(at = 0) {
  step = at;
  miss = null;
  results[n] = null;
  game = replay(study.line.slice(0,at),study.fen);
  promptMove();
}
function promptMove() {
  open = true;
  paint();
  const left = study.line.length-step===1 ? "one" : "two";
  txt("call","Mate in "+left+" · "+name(colour));
  txt("title",step ? "Finish it." : study.title);
  const lastMove = game.history().at(-1);
  const cue = step ? name(colour==="w"?"b":"w")+" played "+lastMove+". " : "";
  txt("ask",cue+(blind ? "Make your move on the board." : "Choose a move or play on the board."));
  /* local */
  guideCue(race ? "Your timer is running. Play on the board. The other side replies automatically. Choose End timed run to return to untimed practice." :
    step ? "You’ve already made the first move. Can you give check again and cover every escape? Finish the position with one more move." :
    name(colour) + " to play. Can you checkmate in " + left + (left === "one" ? " move?" : " moves?") +
    (blind ? " Tap a piece, then its destination. Show choices brings back both suggestions." :
      " Pick one of the two moves, or tap a piece and then its destination. There’s no timer."));
  /* end-local */
  txt("option",race ? "End timed run" : blind ? "Show choices" : "Hide choices");
  if (blind) {
    $("moves").replaceChildren();
    return;
  }
  const list = [study.line[step], pack[n].traps[step/2][0]];
  if (order[n][step/2]) list.reverse();
  const legal = game.moves({verbose:true});
  $("moves").replaceChildren(...list.map(uci=>{
    const m = legal.find(item=>item.lan===uci);
    const label = m.san.replace(/[+#]$/, "");
    const img = h("img", { alt:"", src:"./pieces/"+colour+m.piece.toUpperCase()+".svg" });
    return h("button", { onclick:()=>play(uci), "aria-label":spoken(label)+" from "+m.from }, img, label);
  }));
}

// Rebuild from the actual line. Looking back never changes the result, rewinds
// to an earlier puzzle or allows a move on a historical board.
function inspect(branch, ply, keyboard = false) {
  open = false;
  const trap = branch === "attempt";
  const forced = branch === "forced";
  const solved = branch === "solved";
  const moves = trap ? miss.moves : forced ? study.line.slice(0,1) : study.line;
  const history = replay(moves,study.fen).history({verbose:true});
  const current = history[ply-1];
  const end = ply === moves.length;
  game = replay(moves.slice(0,ply),study.fen);
  paint();
  $("seat").hidden = true;
  const line = $("line");
  line.classList.add("review");
  // Do not give away the defence while the player is considering the check.
  const pending = trap && !miss.shown && !end;
  if (trap && end) miss.shown = true;
  const visible = pending ? history.slice(0,-1) : history;
  const labels = ["Start",...visible.map(m=>m.san)];
  const go = i=>inspect(branch,i,true);
  line.replaceChildren(...labels.map((label,i)=>h("button",{
    type:"button", "aria-current":i===ply?"step":null,
    "aria-label":i ? name(visible[i-1].color)+" plays "+spoken(label) : "Starting position",
    onclick:()=>go(i), onkeydown:e=>{
      const dir = e.key==="ArrowRight" ? 1 : e.key==="ArrowLeft" ? -1 : 0;
      if(!dir) return;
      e.preventDefault();
      go(Math.max(0,Math.min(labels.length-1,i+dir)));
    }
  },label)));
  const tag = solved && end ? "Checkmate" : trap ? "Your line" : forced ? "Your move" : "Solution";
  txt("call",tag+" · "+(current ? name(current.color) : name(colour)));
  const lastSan = current?.san;
  const retryHere = ()=>{ retry(step); focus(); };
  const undo = action(step ? "Retry finish" : "Try again",retryHere);
  const forward = action(pending && ply===step+1 ? "Show reply" : "Next move →",()=>inspect(branch,ply+1));
  if (!ply) {
    txt("title",study.title);
    txt("ask",name(colour)+" to play. Step through the moves below the board.");
  } else if (trap && end) {
    txt("title",history.length>step+1 ? name(current.color)+" plays "+lastSan : "A draw.");
    txt("ask",miss.note);
  } else if (trap && ply===step+1) {
    txt("title",name(current.color)+" plays "+lastSan);
    txt("ask","How can "+name(game.turn())+" escape?");
  } else if (end && !forced) {
    txt("title",solved ? (n===4?"Check meets mate.":"You found it.") : lastSan+" · Mate");
    txt("ask",study.finish);
  } else {
    txt("title",name(current.color)+" plays "+lastSan);
    txt("ask",ply===1 ? pack[n].lead : "The only reply. Now find the finish.");
  }
  const movesBox = $("moves");
  if (forced && end) {
    movesBox.replaceChildren(action("Show reply",()=>{
      game = replay(study.line.slice(0,2),study.fen);
      step=2;
      promptMove();
      focus();
    },true));
  } else if (!end) {
    if (!ply) { forward.classList.add("primary"); movesBox.replaceChildren(forward); }
    else if (pending && ply===step+1) movesBox.replaceChildren(undo,forward);
    else movesBox.replaceChildren(action("Back",()=>inspect(branch,ply-1)),forward);
  } else if (trap) {
    movesBox.replaceChildren(undo,action("See the line",()=>{
      results[n]="seen";
      inspect("solution",1);
    }));
  } else if (solved) movesBox.replaceChildren(action(nextLabel(),advance,true));
  else {
    movesBox.replaceChildren(action("Retry",()=>{ retry(); focus(); }),action(last()?"Your run":"Next →",advance));
    $("feedback").append(action("Compare your line",()=>inspect("attempt",miss.moves.length)));
  }
  /* local */
  guideCue(!end ? "Step through one move at a time. Use the moves below the board to go back and see what changed." :
    forced ? "Your first move worked. Choose Show reply to see the only escape, then find the finishing move." :
    trap ? "Follow the king. Which square was still safe? Try the position again or choose See the line to watch the finish." :
    "Checkmate. Tap Start below the board and replay each move to see how the last escape disappeared.");
  /* end-local */
  if (keyboard) line.children[ply].focus({preventScroll:true});
  else focus();
}

// An arbitrary legal board move must face a defence that really escapes the
// target distance. A random reply could still leave immediate mate available.
function refute(uci) {
  const [decoy,reply,note] = pack[n].traps[step/2];
  const legal = game.moves({verbose:true});
  const mateInTwo = study.line.length-step===3;
  const defence = legal.find(m=>uci===decoy && m.lan===reply) || legal.find(m=>
    !mateInTwo || !new Chess(m.after).moves().some(san=>san.endsWith("#")));
  const moves = [...study.line.slice(0,step),uci];
  if (defence) moves.push(defence.lan);
  const explanation = !defence ? "No legal moves and no check. That’s stalemate." :
    uci===decoy ? note : mateInTwo ? "This reply leaves no mate in one. Try a different first move." :
    "The king survives this turn. Try another move.";
  return {moves,note:explanation,shown:false};
}

function play(uci) {
  if (!open) return;
  const when = performance.now();
  open = false;
  game.move(uci);
  if (game.isCheckmate()) {
    results[n] = clean ? "done" : "replay";
    if (!race) return inspect("solved",study.line.length);
    // Count only a continuous board run, ending on the final input. There
    // are no interstitial buttons or compulsory review steps in this mode.
    if (last()) return summary(when);
    enter(n+1);
    focus();
  } else if (uci===study.line[step]) {
    if (!race) return inspect("forced",1);
    game.move(study.line[step+1]);
    step+=2;
    promptMove();
    focus();
  } else {
    clean = false;
    miss = refute(uci);
    if (!race) return inspect("attempt",step+1);
    race = false;
    if (miss.moves.length>step+1) game.move(miss.moves.at(-1));
    paint();
    /* local */
    guideCue("The timer has stopped. Practise here keeps this position. Restart race goes back to the first puzzle and starts the clock again.");
    /* end-local */
    txt("call","Timed run ended");
    txt("title","They found a way out.");
    txt("ask",miss.note);
    $("moves").replaceChildren(action("Restart race",()=>{start(true);focus();}),
      action("Practise here",()=>{retry(step);focus();}));
    focus();
  }
}
function advance() {
  if(last()) return summary();
  enter(n+1);
  focus();
}
function summary(when) {
  open = false;
  paint();
  const first = results.filter(v=>v==="done").length;
  const solved = first+results.filter(v=>v==="replay").length;
  txt("call","Private practice · complete");
  txt("title",solved+" of 5 solved.");
  txt("ask",first+" on the first try without a hint. "+(solved===5?"Try hiding the choices for a second run.":"Every position is yours to try again."));
  if (race) {
    const elapsed = Math.round((when-began)/100)/10;
    const previous = best;
    best = Math.min(best,elapsed);
    txt("call","Five clean · Board only");
    txt("title",elapsed.toFixed(1)+" seconds");
    txt("ask",(elapsed<previous && isFinite(previous)?"A new best. ":"")+"Best this visit · "+best.toFixed(1)+" seconds.");
  }
  /* local */
  guideCue("You reached the end of the five positions. Play again starts an untimed practice run. Race yourself starts the clock immediately.");
  /* end-local */
  txt("feedback","Race yourself · Five in a row on the board. Time appears at the end.");
  $("moves").replaceChildren(action("Play again",()=>{start();focus();}),action("Race yourself",()=>{start(true);focus();}));
  focus();
}
$("option").onclick = ()=>{ if (race) start(); else { blind = !blind; promptMove(); } focus(); };
$("skip").onclick = ()=>{ results[n]="seen"; advance(); };
$("hint").onclick = ()=>{ clean = false; txt("feedback",study.hint); };
start();
