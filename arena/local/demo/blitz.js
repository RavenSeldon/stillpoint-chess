import { h, clock, chime, say, prefs, onPrefs, dialog } from "./ui.js";
import { Board, spoken } from "./board.js";
import { icon } from "./arena-ui.js";
import { other, flagOutcome, replay, toUci, toPgn } from "../core/chess.js";
import { Chess } from "chess.js";
import { chooseMove } from "./spar.js";

const SAVE = "stillpoint.glow.blitz.v1";
const seconds = { 1: 1, 3: 2, 5: 3 };
const tc = n => n + "+" + seconds[n];
const sideName = c => c === "w" ? "White" : "Black";
const resultLabel = {
  checkmate: "Checkmate", resignation: "Resignation", timeout: "Time",
  timeout_material: "Time and insufficient material", material: "Insufficient material",
  repetition: "Threefold repetition", fifty_moves: "Fifty moves", stalemate: "Stalemate"
};

// Same pinned chess.js and full move history on either side of the worker.
// Keep the search isolated from the clock and never resume a cancelled worker.
function workerMain() {
  self.onmessage = ({data}) => {
    const game = new Chess();
    for (const lan of data.moves) game.move(lan);
    self.postMessage(chooseMove(game, data.ms, data.seed));
  };
}
function makeWorker() {
  const rules = document.querySelector('script[data-module="vendor/chess.js"]')?.textContent;
  if (!rules) throw Error("Private worker source missing");
  const code = [rules.replace(/^export \{.*$/m, ""), "\n", chooseMove.toString(), "\n(", workerMain.toString(), ")();"];
  const url = URL.createObjectURL(new Blob(code, {type:"text/javascript"}));
  try { return new Worker(url); } finally { URL.revokeObjectURL(url); }
}

export function mountBlitz(root) {
  let minutes = 3, colour = "w", game, match, proposal, worker, replyTimer;
  let start = null, paused = false, ticket = 0, tickTimer, peek = 0, warned = 0;
  const live = () => match && !match.outcome;
  const mine = () => match.side === game.turn();
  const ownMove = () => live() && !paused && mine() && !checkFlag();
  const remaining = c => Math.max(0, match.time[c] - (start !== null && game.turn() === c ? performance.now() - start : 0));
  const button = (id, title, action) => h("button#bz-"+id, { type:"button", onclick:action }, title);
  const backup = h("p.quiet.bz-backup", { hidden:true }, "This browser couldn’t save your game. Use Save PGN before leaving.");

  function save() {
    if (!match) return;
    try {
      localStorage.setItem(SAVE, JSON.stringify({...match, time:{w:remaining("w"), b:remaining("b")}}));
      backup.hidden = true;
    } catch { backup.hidden = false; }
  }
  function restore() {
    try {
      const saved = JSON.parse(localStorage.getItem(SAVE));
      if (!saved || ![1,3,5].includes(saved.minutes) || !["w","b"].includes(saved.side)
        || !["w","b"].every(c => Number.isFinite(saved.time[c]) && saved.time[c]>=0)
        || !Array.isArray(saved.moves)) return;
      game = replay(saved.moves);
      match = saved;
      colour = match.side;
      minutes = match.minutes;
      board.cursor = colour==="w"?"e2":"e7";
      paused = !match.outcome;
    } catch { /* A damaged or unavailable save must never block a new game. */ }
  }

  // The launch screen waits for an explicit Play, even after a colour change.
  const times = [1,3,5].map(n => h("button", {"data-time":n, onclick:()=>{minutes=n;select();}},
    h("span",tc(n)), h("small", ({1:"Bullet",3:"Classic",5:"Steady"})[n])));
  const sides = ["w","b"].map(c => h("button", {"data-side":c, onclick:()=>{colour=c;select();}},
    h("i.bz-disc",{"aria-hidden":"true"}), sideName(c)));
  const pace = h("p.bz-pace", {role:"status"});
  const launch = button("start","",begin);
  launch.className = "primary";
  const back = button("back","Back to game",()=>{setup.hidden=true; arena.hidden=false; paint();});
  const setup = h("section.bz-cover",
    h(".bz-invite", h("p.kicker", icon("bolt"), " Local game  ·  Unrated"),
      h("h1","Blitz"), h("p.bz-intro","Play ",h("strong","Nova"),", your computer rival."),
      h(".bz-times",{role:"group","aria-label":"Time per player"},times), pace,
      h(".bz-sides",{role:"group","aria-label":"Play as"},sides),
      h(".row.bz-launch",launch,back)));
  function select() {
    times.forEach(b=>b.setAttribute("aria-pressed",String(Number(b.dataset.time)===minutes)));
    sides.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.side===colour)));
    pace.textContent = minutes + (minutes===1?" minute":" minutes") + " + " + seconds[minutes] + (minutes===1?" second":" seconds") + " per move.";
    launch.replaceChildren("Play "+tc(minutes),icon("arrow"));
    back.hidden = !match;
  }
  async function begin() {
    if (live() && !await dialog({title:"Replace this game?",body:"The paused game will be replaced. You can go back and save the moves first.",yes:"Replace game"})) return;
    stopWork();
    const today = new Date();
    const date = [today.getFullYear(),today.getMonth()+1,today.getDate()].map(n=>String(n).padStart(2,"0")).join(".");
    match = {minutes,side:colour,seed:Math.floor(Math.random()*256),date,moves:[],time:{w:minutes*60000,b:minutes*60000}};
    game = new Chess();
    board.cursor = colour==="w"?"e2":"e7";
    paused = false; proposal = null; start = null; warned = 0; peek = 0;
    field.value = warning.textContent = "";
    setup.hidden = true; arena.hidden = false;
    save(); paint();
    arena.scrollIntoView({block:"nearest"});
    focusBoard();
  }
  function focusBoard() { (mine() && !paused ? board.squares.get(board.cursor) : toggle).focus({preventScroll:true}); }

  const boardBox = h("div");
  const board = new Board(boardBox,{onMove:choose,label:"Blitz board"});
  const letters = h(".files",{"aria-hidden":"true"});
  const turn = h("h2#bz-turn",{role:"status"});
  const detail = h("p.bz-note");
  const format = h("span.kicker");
  const clocks = ["w","b"].reduce((obj,c)=>{
    obj[c] = h("button.time",{type:"button",onclick:()=>{
      peek = Date.now()+5000;
      say("White "+clock(remaining("w"))+". Black "+clock(remaining("b"))+".");tick();
    }});
    return obj;
  },{});
  const top = h(".plate"), bottom = h(".plate");
  const log = h("div#bz-log", {tabIndex:0,role:"region","aria-label":"Moves"});
  const warning = h("p.bz-warning", {role:"status"});
  const field = h("input#bz-input",{placeholder:"e4, Nf3, e2e4…","aria-label":"Type a move",spellcheck:false,autocomplete:"off",autocapitalize:"off",maxLength:12});
  const submit = h("button", {type:"submit"}, "Move");
  const form = h("form.moveform",{onsubmit:e=>{
    e.preventDefault();
    if (!ownMove() || proposal) return;
    const lan = toUci(game,field.value);
    if (!lan) { warning.textContent = "That move isn’t legal here. Try both squares, like e2e4."; field.select(); return; }
    field.value = "";
    choose(lan);
  }},field,submit);
  const send = button("send","Send move",()=>{if(proposal && ownMove()){play(proposal);focusBoard();}});
  send.className = "primary";
  const confirm = h(".row.bz-confirm",send,button("cancel","Cancel",()=>{proposal=null;paint();focusBoard();}));
  const toggle = button("pause","Pause",()=>{
    if (!live()) return;
    if (!paused && (start!==null || mine())) { pause(); return; }
    if (document.hidden || root.hidden) return;
    paused = false;
    if (match.moves.length || !mine()) startClock();
    paint();
    if (!mine()) reply();
    else focusBoard();
  });
  const resign = button("resign","Resign",async()=>{
    pause();
    if (live() && await dialog({title:"Resign this game?",body:"You can still save the moves afterwards.",yes:"Resign",danger:true})) finish({winner:other(match.side),reason:"resignation"});
  });
  const newGame = button("new","New game",()=>{
    pause(); minutes=match.minutes; colour=match.side;
    arena.hidden=true; setup.hidden=false; select();
    launch.focus({preventScroll:true});setup.scrollIntoView({block:"nearest"});
  });
  const savePGN = button("save","Save PGN",()=>{
    const pgn = toPgn({moves:match.moves,white:match.side==="w"?"You":"Nova",black:match.side==="b"?"You":"Nova",
      outcome:match.outcome,event:"Stillpoint Blitz",round:1,date:match.date,tc:match.minutes*60+"+"+seconds[match.minutes]});
    const url = URL.createObjectURL(new Blob([pgn],{type:"application/x-chess-pgn"}));
    h("a",{href:url,download:"stillpoint-blitz.pgn"}).click();
    setTimeout(()=>URL.revokeObjectURL(url),1500);
  });
  const arena = h("section.bz-arena", {hidden:true},
    h(".bz-table",h(".bz-line",format,toggle),top,boardBox,letters,bottom),
    h(".bz-box",turn,detail,confirm,form,warning,
      h(".bz-journal",h("span.kicker","Moves"),log),
      h(".row.bz-tools",savePGN,resign,newGame),backup));
  root.replaceChildren(setup,arena);

  function stopWork(){
    ticket++;
    worker?.terminate(); worker=null;
    clearTimeout(replyTimer); clearInterval(tickTimer);
  }
  function pause(){
    if (!live() || paused || checkFlag()) return;
    match.time[game.turn()] = remaining(game.turn());
    start = null; stopWork(); paused = true;
    save(); paint();
  }
  function refresh(){
    root.classList.toggle("no-coords", !prefs().coords);
    if (!prefs().confirm) proposal = null;
    if (match) paint();
    if (!setup.hidden) select();
  }
  function startClock(){
    start=performance.now();
    clearInterval(tickTimer);
    tickTimer=setInterval(tick,100);
  }
  function checkFlag() {
    if (start===null || remaining(game.turn())>0) return false;
    finish(flagOutcome(game,game.turn()));
    return true;
  }
  function tick(){
    if (!match || checkFlag()) return;
    for (const c of ["w","b"]) {
      const t = remaining(c), target = clocks[c];
      const visible = !live() || prefs().clocks==="always" || peek>Date.now() || (prefs().clocks==="low" && t<60000);
      const label=visible ? clock(t) : "Show time";
      target.disabled=visible;
      if (target.textContent!==label) {
        target.textContent=label;
        target.setAttribute("aria-label",sideName(c)+" · "+label);
      }
      target.classList.toggle("on",start!==null && game.turn()===c);
    }
    if (!paused && live() && mine() && prefs().cues && start!==null) {
      const mark = [10,30,60].find(n=>n<match.minutes*60 && remaining(match.side)<=n*1000);
      if (mark && (!warned || mark<warned)) {warned=mark;warning.textContent=mark+" seconds or less.";}
    }
  }
  function choose(lan){
    if (!ownMove() || proposal) return;
    field.value=warning.textContent="";
    if (!prefs().confirm) return play(lan);
    proposal=lan;paint();send.focus();
  }
  function finish(outcome){
    match.time[game.turn()] = remaining(game.turn());
    start=null;stopWork();
    match.outcome=outcome;proposal=null;paused=false;
    warning.textContent="";
    save();paint();
  }
  function play(lan){
    if (!live() || paused || checkFlag()) return;
    const c=game.turn(), ms=remaining(c);
    if (ms<=0) return finish(flagOutcome(game,c));
    const step=game.move(lan);
    match.time[c]=ms+seconds[match.minutes]*1000;
    match.moves.push(step.lan);
    start=null;proposal=null;warning.textContent="";
    if (game.isCheckmate()) return finish({winner:c, reason:"checkmate"});
    if (game.isDraw()) return finish({winner:null,reason:game.isStalemate()?"stalemate":game.isInsufficientMaterial()?"material":game.isThreefoldRepetition()?"repetition":"fifty_moves"});
    startClock();save();paint();
    if (mine()) { say("Nova played "+spoken(step.san)+".");chime(); }
    else reply();
  }
  function reply(){
    const generation=++ticket, began=performance.now();
    const current=()=>generation===ticket && live() && !paused && !mine() && start!==null;
    function schedule(lan){
      if (!current()) return;
      worker?.terminate();worker=null;
      clearTimeout(replyTimer);
      replyTimer=setTimeout(()=>{
        if (!current()) return;
        try {play(lan);}
        catch {pause();warning.textContent="The computer paused. Resume to try again.";}
      }, Math.max(0,350-(performance.now()-began)));
    }
    function fallback(){
      if (!current()) return;
      const priority=m=>m.san.includes("#")?2:m.captured?1:0;
      const moves=game.moves({verbose:true});
      schedule(moves.sort((a,b)=>priority(b)-priority(a))[0]?.lan);
    }
    try {
      worker=makeWorker();
      worker.onmessage=e=>schedule(e.data);
      worker.onerror=e=>{e.preventDefault();fallback();};
      worker.postMessage({moves:match.moves,ms:({1:330,3:565,5:820})[match.minutes],seed:match.seed});
    } catch {fallback();}
  }
  function paint(){
    const {side,outcome,moves} = match;
    const view=new Chess(game.fen());
    const preview=proposal && !paused && view.move(proposal);
    board.set({fen:view.fen(),side,seat:mine()&&live()&&!paused&&!preview?side:null,last:moves.at(-1),preview:preview?.lan});
    if (letters.dataset.side!==side) {
      letters.dataset.side=side;
      letters.replaceChildren(...Array.from(side==="w"?"abcdefgh":"hgfedcba",f=>h("span",f)));
      top.replaceChildren(h("span",h("i.portrait.p0",{"aria-hidden":"true"}),"Nova · "+sideName(other(side))),clocks[other(side)]);
      bottom.replaceChildren(h("span",h("i.bz-disc",{"data-side":side}),"You · "+sideName(side)),clocks[side]);
    }
    const history=game.history();
    const text=history.map((san,i)=>(i%2?"":(i/2+1)+". ")+san).join("  ");
    log.textContent=text||"No moves yet";log.scrollTop=log.scrollHeight;
    format.textContent="Blitz  ·  "+tc(match.minutes);
    toggle.hidden=resign.hidden=!!outcome;
    const waiting = !mine() && !moves.length && start===null;
    toggle.textContent=paused?"Resume":waiting?"Start game":"Pause";
    toggle.classList.toggle("primary",paused || waiting);
    newGame.hidden=live()&&!paused;
    newGame.classList.toggle("primary",!!outcome);
    turn.textContent=outcome ? (!outcome.winner?"Draw":outcome.winner===side?"You won":"Nova won") :
      paused?"Paused":preview?"Play "+preview.san+"?":mine()?(game.isCheck()?"In check · Your move":"Your move"):waiting?"You have Black":"Nova’s move";
    detail.textContent=outcome ? resultLabel[outcome.reason] :
      paused?"Both clocks stopped. Resume when you’re ready.":
      !moves.length ? (mine()?"Your first move starts the clock.":waiting?"Press Start game when you’re ready. White moves first.":"White moves first.") :
      preview?"Your clock runs until you send the move.":"Last move · "+history.at(-1);
    confirm.hidden=!preview;
    form.hidden=!!(preview || paused || outcome);
    submit.disabled=field.readOnly=!mine();
    tick();
  }
  document.addEventListener("visibilitychange",()=>{if(document.hidden)pause();});
  addEventListener("pagehide",pause);
  onPrefs(refresh);
  restore();
  if (match) { setup.hidden=true;arena.hidden=false; }
  refresh();
  return {pause,refresh};
}
