/**
 * The six opening sequences are from Ben Amuwo’s Stillpoint, First Light
 * (src/data/content.ts, GPL-3.0-or-later). New lessons and recall UI for this local edition.
 * Line choices are a repertoire. A different legal continuation can be just as good.
 */
import { h, onPrefs, prefs } from "./ui.js";
import { Board, spoken } from "./board.js";
import { Chess, toUci } from "../core/chess.js";

const lines = [
  {
    id:"italian", title:"Italian Game", side:"w", moves:"e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3",
    idea:"Put your bishop where it can see f7. Then prepare a pawn push through the centre.",
    detail:"The king guards f7. A bishop pointing at that pawn can be useful even if it never takes it.",
    notes:[
      "One pawn opens two doors. The bishop on f1 and the queen on d1 can both come out.",
      "Black takes an equal share of the centre and frees the bishop on f8.",
      "Your knight comes into play with a question. Who’s protecting e5?",
      "Black brings out a knight to defend the pawn.",
      "Look down the diagonal from c4. Only the black king guards f7.",
      "Black has the same idea. The bishop on c5 looks straight at f2.",
      "That little step makes room for a partner. A pawn on c3 can support a later d4.",
      "Black’s knight now attacks your pawn on e4.",
      "You keep e4 safe and open a path for the other bishop. The push to d4 can wait."
    ]
  },
  {
    id:"ruy", title:"Ruy Lopez", side:"w", moves:"e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7",
    idea:"Attack the knight guarding the centre. Keep the pressure while your king finds safety.",
    detail:"After 3…a6 4.Bxc6 dxc6 5.Nxe5, Black can reply 5…Qd4. The queen attacks both the knight and e4.",
    notes:[
      "A pawn in the centre gives both your queen and bishop a diagonal.",
      "Black claims the other half of the centre.",
      "Your knight attacks the pawn on e5.",
      "The knight on c6 takes on the job of defending e5.",
      "Your bishop attacks that defender. Black now has to think about a trade.",
      "The a-pawn attacks your bishop. Exchange or retreat?",
      "One step back keeps the bishop aimed at c6.",
      "A second knight joins in. Your e4 pawn is under attack.",
      "Your king slips to g1. The rook on f1 can slide to e1 to support the centre.",
      "Black clears f8. A short castle is now possible on Black’s next turn."
    ]
  },
  {
    id:"queens", title:"Queen’s Gambit", side:"w", moves:"d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7",
    idea:"Offer a pawn from the side to draw Black’s central pawn away. Watch what happens if Black declines.",
    detail:"Trading your c-pawn for a d-pawn can leave you with both central pawns and more room to develop.",
    notes:[
      "The pawn takes space and gives your dark-squared bishop a way out.",
      "Black blocks the pawn’s path forward and takes a share of the centre.",
      "Your c-pawn offers a trade. If Black takes, you can play e4.",
      "Black declines. A pawn on e6 reinforces d5 but hems in the bishop on c8.",
      "Your knight adds a second attack on d5.",
      "The knight on f6 joins the queen and the e6 pawn in defending d5.",
      "Your bishop looks through the knight to the queen. Moving the knight could be expensive.",
      "Black places a bishop between the knight and the queen and clears f8 for castling."
    ]
  },
  {
    id:"sicilian", title:"Sicilian Najdorf", side:"b", moves:"e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6",
    idea:"Challenge the centre from the side. Give your pieces room on the queenside.",
    detail:"The pawn on a6 controls b5. It also supports a future push to b5, when the position allows it.",
    notes:[
      "White claims space and opens a path for the bishop on f1.",
      "You reach into the centre from c5. If White plays d4, this pawn can take it.",
      "The knight helps White prepare d4.",
      "Your d-pawn covers e5 and gives the bishop on c8 a diagonal.",
      "White uses both central pawns to open the game.",
      "You trade a c-pawn for a d-pawn. The c-file is now half-open for your rook.",
      "White’s knight lands deep in the centre, where it can jump to b5.",
      "You bring out a knight with an attack on e4.",
      "White’s second knight guards e4.",
      "The pawn on a6 now covers b5. White’s knights would risk being taken there."
    ]
  },
  {
    id:"caro", title:"Caro-Kann", side:"b", moves:"e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5",
    idea:"Prepare a pawn challenge on d5. Give the light-squared bishop a way out before the door closes.",
    detail:"Imagine playing …e6 while your bishop is still on c8. Compare that narrow diagonal with the view from f5.",
    notes:[
      "White’s first pawn controls d5. You’ll want backup to put a pawn there.",
      "Now the c-pawn can support a push to d5.",
      "White builds a broad centre with two pawns.",
      "You attack e4 with a pawn that has support from c6.",
      "White’s knight defends e4.",
      "You exchange one pair of central pawns, opening the d-file on your side.",
      "White’s knight lands on e4. Can a fresh piece make it move again?",
      "Your bishop escapes the pawn chain with an attack on the knight. Now …e6 won’t close it in."
    ]
  },
  {
    id:"french", title:"French Advance", side:"b", moves:"e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6",
    idea:"Let White take space. Find the pawn holding the chain together and put it under pressure.",
    detail:"From b6 the queen eyes b2. If your c5 pawn trades on d4, the queen’s diagonal to d4 opens too.",
    notes:[
      "White occupies the centre.",
      "You prepare …d5. Your light-squared bishop will have to wait.",
      "White claims more space and frees the bishop on c1.",
      "Your d-pawn attacks e4, backed up by e6.",
      "White pushes forward. See how the pawn on d4 holds e5 in place?",
      "You strike at d4, the support for White’s advanced pawn.",
      "White adds another link to the chain to guard d4.",
      "You bring a knight into play with another attack on d4.",
      "White’s knight adds another defender.",
      "Your queen looks at b2. Once the c5 pawn moves, she can also bear down on d4."
    ]
  }
];

// A single line of sight in each opening. Only shown after the relevant move,
// never in a recall exercise. The board underneath keeps every click.
const sightlines = {
  italian: [5,"c4","f7","The bishop looks through d5 and e6 to f7."],
  ruy: [7,"a4","c6","The bishop still attacks the knight through b5."],
  queens: [3,"c4","d5","The c-pawn challenges the pawn on d5."],
  sicilian: [10,"a6","b5","The pawn controls b5 even while that square is empty."],
  caro: [8,"f5","e4","The bishop comes out with an attack on the knight."],
  french: [10,"b6","b2","The queen reaches the pawn on b2 along the open squares of the b-file."]
};
function traceLine(board,from,to) {
  const ns="http://www.w3.org/2000/svg";
  const svg=(tag,attrs)=>{
    const node=document.createElementNS(ns,tag);
    for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value);
    return node;
  };
  const point=sq=>{
    const x=(sq.charCodeAt(0)-97)*100+50, y=850-Number(sq[1])*100;
    return board.side==="w" ? [x,y] : [800-x,800-y];
  };
  const [x,y]=point(from), [a,b]=point(to);
  const angle=Math.atan2(b-y,a-x)*180/Math.PI, length=Math.hypot(a-x,b-y);
  const layer=svg("svg",{viewBox:"0 0 800 800",class:"dj-ray","aria-hidden":"true"});
  const group=svg("g",{transform:`translate(${x} ${y}) rotate(${angle})`});
  for(const [stroke,width] of [["#501939",13],["#ffce92",6]]){
    group.append(svg("path",{d:`M34 0 H${length-39} m-14 -12 l14 12 -14 12`,fill:"none",stroke,
      "stroke-width":width,"stroke-linecap":"round","stroke-linejoin":"round"}));
  }
  for (const [cx,cy] of [[x,y],[a,b]]) {
    layer.append(svg("circle",{cx,cy,r:44,fill:"none",stroke:"#501939","stroke-width":7}),
      svg("circle",{cx,cy,r:44,fill:"none",stroke:"#ffce92","stroke-width":3}));
  }
  layer.append(group);
  return layer;
}

const colour = side => side === "w" ? "White" : "Black";
const reviewKey = "stillpoint.grove.dojo.v1";
const intervals = [1, 3, 7, 14, 30];
function readReviews() {
  try {
    const obj = JSON.parse(localStorage.getItem(reviewKey));
    if (obj && typeof obj === "object" && !Array.isArray(obj)) return obj;
  } catch { /* Optional on local files. */ }
  return {};
}
function reviewFor(saved, line) {
  const r = saved[line.id];
  return (Number.isInteger(r?.level) && r.level >= 0 && r.level <= intervals.length &&
    Number.isSafeInteger(r.next) && r.next > 0 && r.next < 8.64e15) ? r : null;
}
function when(r) {
  if (!r) return "";
  if (r.next <= Date.now()) return "Ready to revisit";
  return "Revisit " + new Date(r.next).toLocaleDateString(undefined, {month:"short", day:"numeric"});
}
// Repeated runs on one day can’t jump ahead on the review schedule.
function record(saved, line, helped) {
  const now = new Date(), prior = reviewFor(saved, line);
  if (prior && prior.next > +now) return true;
  const level = helped ? 0 : Math.min((prior?.level || 0) + 1, intervals.length);
  now.setDate(now.getDate() + (intervals[level - 1] || 1));
  now.setHours(0, 0, 0, 0);
  saved[line.id] = {level, next: +now};
  try { localStorage.setItem(reviewKey, JSON.stringify(saved)); return true; }
  catch { return false; }
}

export function mountDojo(root) {
  if (root.querySelector("#dojo-line")) return;
  const saved = readReviews();
  let line = lines.find(l => reviewFor(saved,l)?.next <= Date.now()) || lines[0];
  let seq, i, recall, helped, hintLevel, persisted = true;
  const action = (label, onclick, name = "") => h("button"+name,{type:"button",onclick},label);
  const select = h("select#dojo-line",{"aria-label":"Choose an opening",onchange:()=>{
    line = lines.find(l=>l.id===select.value);
    reset(false);
  }}, ["w","b"].map(side=>h("optgroup",{label:"Play as "+colour(side)},
    lines.filter(l=>l.side===side).map(l=>h("option",{value:l.id,selected:l===line},l.title)))));
  const sideLabel = h("span.dj-side");
  const field = h("div"), files = h(".files",{"aria-hidden":"true"});
  const board = new Board(field,{label:"Opening Dojo",onMove:play});
  const walk = action("Walkthrough",()=>{if(recall) reset(false);},"#dojo-walk");
  const drill = action("Recall",()=>{if(!recall) reset(true);},"#dojo-recall");
  const progress = h(".dj-progress",{"aria-hidden":"true"}), counter = h("small");
  const title = h("h2"), note = h("p"), extra = h("p.dj-extra");
  const trace = action("",()=>{
    const [,from,to,caption]=sightlines[line.id];
    const showing=!field.querySelector(".dj-ray");
    if(showing)field.append(traceLine(board,from,to));
    else field.querySelector(".dj-ray").remove();
    trace.setAttribute("aria-pressed",String(showing));
    trace.textContent=showing?"Hide arrow":"Trace "+from+" → "+to;
    extra.textContent=showing ? caption : "";
  },"#dojo-trace");
  const status = h(".dj-note",{role:"status","aria-atomic":"true"},title,note,extra,trace);
  const undo = action("Back",back,"#dojo-back");
  const next = action("Next move",advance,".primary#dojo-next");
  const hint = action("Hint",giveHint,"#dojo-hint");
  const start = action("Start over",()=>reset(recall),"#dojo-reset");
  const typed = h("input#dojo-typed",{type:"text","aria-label":"Type an opening move",placeholder:"Type a move",autocomplete:"off",spellcheck:false,autocapitalize:"off",maxLength:10});
  const form = h("form.dj-form",{onsubmit:e=>{
    e.preventDefault();
    const uci = toUci(board.game, typed.value);
    if (uci) play(uci);
    else {
      extra.textContent="I can’t play that move here. Try a square pair like e2e4, or tap the board.";
      typed.select();
    }
  }},typed,h("button",{type:"submit"},"Play"));
  const moves = h("p.dj-score"), watch = h("p"), review = h("p.dj-review");
  const more = h("details.dj-details",h("summary","Moves & review"),moves,watch,review);
  const hero = h(".dj-cover",h(".dj-heading",h("span","✦  No clock"),h("h1","Opening Dojo")));
  root.append(h(".dj-room",hero,
    h(".dj-board",h(".dj-top",select,sideLabel),field,files),
    h(".dj-lesson",h(".dj-tabs",{role:"group","aria-label":"Practice mode"},walk,drill),
      h(".dj-track",progress,counter),status,form,
      h(".dj-nav",undo,next,hint,start),more)));

  function reset(mode) {
    recall = mode; helped = false;
    const game = new Chess();
    seq = line.moves.split(" ").map((san,j)=>{
      const m = game.move(san);
      return {san, from:m.from,to:m.to,uci:m.from+m.to, side:m.color,
        name:(1+Math.floor(j/2))+(m.color==="w"?". ":"… ")+san,fen:game.fen()};
    });
    walk.setAttribute("aria-pressed",String(!recall));
    drill.setAttribute("aria-pressed",String(recall));
    root.classList.toggle("dj-drill",recall);
    sideLabel.dataset.side = line.side;
    sideLabel.textContent = "You play "+colour(line.side);
    files.replaceChildren(...[...(line.side==="w"?"abcdefgh":"hgfedcba")].map(f=>h("span",f)));
    more.open = false;
    i = recall && line.side==="b" ? 1 : 0;
    draw();
  }
  function draw() {
    board.cancel(); typed.value = ""; hintLevel = 0;
    field.querySelector(".dj-ray")?.remove();
    const [at,from,to]=sightlines[line.id];
    trace.hidden=recall || i!==at;
    trace.setAttribute("aria-pressed","false");
    trace.textContent="Trace "+from+" → "+to;
    const last = seq[i-1], target = seq[i], done = !target;
    if (!i || (i===1 && recall && line.side==="b")) board.cursor = line.side==="w"?"e2":"e7";
    board.set({fen:last?.fen,side:line.side,seat:done?null:target.side,last:last?.uci});
    field.querySelectorAll(".dj-glow").forEach(s=>s.classList.remove("dj-glow"));
    progress.replaceChildren(...seq.map((_,j)=>h("i",{className:j<i?"filled":""})));
    counter.textContent=i+" / "+seq.length;
    form.hidden = hint.hidden = !recall || done;
    next.hidden = recall && !done;
    next.textContent = done ? (recall ? "Recall again" : "Try recall") : "Next move  →";
    hint.textContent="Hint";
    undo.textContent = recall ? "Undo" : "Back";
    undo.disabled= i <= (recall && line.side==="b" ? 1 : 0);
    extra.textContent="";
    if (!recall) {
      title.textContent=last? last.name+"  ·  "+last.from+" → "+last.to : "The idea";
      note.textContent=last ? line.notes[i-1] : line.idea;
      extra.textContent=!trace.hidden ? "" : done ? "That’s the line. Ready to play your side?" :
        colour(target.side)+" plays "+spoken(target.san)+" next.";
    } else if (done) {
      title.textContent="Line complete";
      note.textContent=last.side===line.side?line.notes[i-1]:"You played "+seq[i-2].san+". "+line.notes[i-2]+" "+last.name+". "+line.notes[i-1];
      extra.textContent=when(reviewFor(saved,line))+". "+(persisted?"You can keep playing.":"Saved for this visit only.");
    } else {
      title.textContent=colour(target.side)+" to move";
      note.textContent=last ? last.name+"   "+line.notes[i-1] : "How does this line begin? Tap a piece, then its destination.";
      if (last && i>1) extra.textContent="You played "+seq[i-2].san+". "+line.notes[i-2];
    }
    moves.textContent=i ? seq.slice(0,i).map((s,j)=>j%2?s.san:s.name).join("  ") : "Starting position";
    watch.textContent=recall && !done ? "Your opponent replies automatically. Hint lights up the piece to move. Tap again to see the move." : line.detail;
    const date = when(reviewFor(saved,line));
    review.textContent=(date?date+". ":"")+"A recall run without help or retries spaces out your next review. Dates stay in this browser when storage is available.";
  }
  function advance() {
    if (i===seq.length) {
      reset(true);
      board.squares.get(board.cursor).focus();
    } else if (!recall) { i++; draw(); }
  }
  function play(uci) {
    const target = seq[i];
    if (!target) return;
    board.cancel();
    if (uci!==target.uci) {
      const alt = board.legal.find(m=>m.from+m.to===uci);
      extra.textContent=(alt?.san || "That move")+" is legal. This line takes another path. Try again.";
      helped = true; if (form.contains(document.activeElement)) typed.select(); return;
    }
    i++;
    if (recall && i<seq.length) i++; // The opponent's scripted response.
    if (recall && i===seq.length) persisted=record(saved,line,helped) && persisted;
    const fromForm = form.contains(document.activeElement);
    draw();
    if (fromForm) (form.hidden ? next : typed).focus({preventScroll:true});
  }
  function back() {
    if (undo.disabled) return;
    helped = true;
    do { i--; } while (recall && i>0 && seq[i].side!==line.side);
    draw();
  }
  function giveHint() {
    const target = seq[i];
    if (!target) return;
    helped = true; hintLevel++;
    board.squares.get(target.from).classList.add("dj-glow");
    if (hintLevel===1) {
      hint.textContent="Show move";
      extra.textContent="Start with the piece on "+target.from+".";
    } else {
      board.squares.get(target.to).classList.add("dj-glow");
      extra.textContent=target.from+" → "+target.to+". "+line.notes[i];
    }
  }
  const coords = p => root.classList.toggle("no-coords",!p.coords);
  coords(prefs()); onPrefs(coords);
  reset(false);
}
