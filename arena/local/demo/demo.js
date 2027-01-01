import { mountDojo } from "./dojo.js";
import { mountBlitz } from "./blitz.js";
/* local */
import { guide } from "./sidus.js";
/* end-local */
import { fieldView } from "./field.js";
import { exhibition, rivals, miniatures } from "./roster.js";
/** Single-device rehearsal. All moves and bracket transitions still pass through dispatch. */
import { createArena, dispatch, nextDeadline, Refused, turnOf } from "../core/arena.js";
import { replay } from "../core/chess.js";
import { playerView, publicView } from "../core/views.js";
import { Crowd } from "../core/crowd.js";
import { mountSeat } from "./play.js";
import { drawRing, roll, Stage, headline } from "./ring.js";
import { pathView } from "./path.js";
import { $, dialog, h, region, prefs, onPrefs } from "./ui.js";
import { challenge, icon, rosterCard, specs } from "./arena-ui.js";
import { audience, studyOptions, winningStudy } from "./show.js";
import { comebackView } from "./comeback.js";

import { STUDIES } from "../core/studies.js";

// Only these three rehearsal positions travel with the demo. They are all
// drawn from the legacy study deck, never from the host's live questions.
const examples = [
  ["c","One square left","White promotes. Which piece gives mate?",1,["b7b8q"],
    "The knight on b8 attacks a6. The bishop and king take away every escape.",
    "The queen takes away every move but never checks the king."],
  ["i","Two pieces move","White can still castle. Which move gives mate?",0,["h1f1","f3g2"],
    "Castling checks with the rook and places the king on g1. Now g2 is covered.",
    "The rook delivers the same check alone. Black slips out to g2."],
  ["k","The reluctant shield","Black to move. Which check forces mate in two?",0,["d4c2","a1b1"],
    "The rook on g1 forces White to block with Rb1. The knight jumps to c2 and the king has nowhere left to go.",
    "Check with the knight first and the king can still escape to b1."]
];
const samples=examples.map(([key,title,prompt,answer,trap,thought,why],i)=>{
  const base=STUDIES[key], name=i?"counter-demo-"+i:"counter-demo";
  const lines=answer?[trap,base.line]:[base.line,trap];
  STUDIES[name]={...base,title:"Counterplay · "+title,thought,
    duel:{prompt,answer,lines,why,moves:lines.map(x=>x[0]),trap:replay(trap,base.fen).history().join("  "),
      labels:lines.map(x=>replay([x[0]],base.fen).history()[0].replace(/[+#]$/,""))}};
  return "study:"+name;
});
const SAVE="stillpoint.pixy.thousand.v1", ME="you", NAMES=["Nova","Kitsune","Midas","Vesper","Onyx","Sol","Oracle","Raja"];
const characters=["Nova","Red fox","Midas","Vesper","Armoured crocodile","Sol","Black ram","Crowned hornbill"];
const styles=[
  "Enjoys giving check, even with little to gain.",
  "Favors knight jumps. Watch for forks.",
  "Prefers to take a piece when given a chance.",
  "Prefers open diagonals and bishop activity.",
  "Values a safe landing square.",
  "Fights for the centre early.",
  "Looks for checks and safe captures.",
  "Sends the heavy pieces forward."
];
const storage = () => localStorage;
const fieldSize = 1000;
let blitz, dojoReady = false;
const holds = new Set();
function hold(reason, active) {
  if (active) holds.add(reason); else holds.delete(reason);
  if(holds.size && frozenAt===null){frozenAt=Date.now();save();}
  if(!holds.size && frozenAt!==null){offset-=Date.now()-frozenAt;frozenAt=null;}
}
const config={ size:fieldSize, gapMs:15000, reviewMs:5000, graceMs:20000, breatherMs:180000, leadMs:5000, resumeWaitMs:60000, sessionLimitMs:9e9, sessionBreak:false };
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,"0")).join("");
const system={role:"system"}, host={role:"host"}, player=seat=>({role:"player",seat});
const stage=new Stage($("stage"),{demo:true}), handlers={view:[],state:[],refused:[]};
let state, crowd=new Crowd(), thinking=new Map(), avatar=0, page="lobby", offset=0, frozenAt=null, resetting=false;
const now=()=>(frozenAt??Date.now())+offset;
function save(){
  if(resetting || !state.seats.you)return; // pagehide and visibilitychange also save during a reload
  try{storage().setItem(SAVE,JSON.stringify({state,avatar,saved:now()}));
}catch{/* session only */}
}
function fresh(){
  thinking.clear(); crowd=new Crowd(); offset=0; frozenAt=null;
  state=createArena({id:random().slice(0,8),name:"Stillpoint Arena",seed:random(),now:now(),config});
  for(let i=1;i<fieldSize;i++){
    state=dispatch(state,{type:"join",seat:"bot"+i,alias:rivals[i]},system,now()).state;
    state=dispatch(state,{type:"ready"},player("bot"+i),now()).state;
  }
}
try{
  const data=JSON.parse(storage().getItem(SAVE));
  if(data?.state?.seats?.you && data.state.phase!=="lobby"){
    state=data.state; avatar=data.avatar; offset=data.saved-Date.now();
  }
}catch{/* start fresh */}
if(!state)fresh();
const net={status:"local",ping:null,view:null,now,
  on(k,fn){handlers[k].push(fn);return net;},
  async send(cmd){
    try{run(cmd,player(ME));return {ok:true};}
    catch(e){if(e instanceof Refused)return {ok:false,code:e.code,message:e.message};throw e;}
  }
};
mountSeat($("seat"),net,{demo:true,portraitFor:(name,mine)=>{
  const i=mine?avatar:NAMES.indexOf(name);
  return i>=0?h("i.portrait.p"+i,{"aria-hidden":"true"}):h("i.hf-monogram",{"aria-hidden":"true"},name[0]);
}});
function run(cmd,actor){
  state=dispatch(state,cmd,actor,now()).state;
  save(); push();
}
function draw(alias,choice,size){
  const ids=rivals.slice(0,size===4?8:size).map((_,i)=>i).filter(i=>i!==choice);
  // A short rehearsal should have a chance to meet every rival.
  while(ids.length>size-1)ids.splice(Math.floor(Math.random()*ids.length),1);
  let trial=createArena({id:random().slice(0,8),name:"Stillpoint Arena",seed:random(),now:now(),config:{...config,size}});
  const apply=(cmd,actor)=>{trial=dispatch(trial,cmd,actor,now()).state;};
  for(const i of ids){
    apply({type:"join",seat:"bot"+i,alias:rivals[i]},system);
    apply({type:"ready"},player("bot"+i));
  }
  apply({type:"join",seat:ME,alias},system);
  apply({type:"ready"},player(ME));
  apply({type:"draw",phrase:"stillpoint"},host);
  // Joining confirms the first match only. Later waves always ask again.
  for(const g of Object.values(trial.games))for(const seat of [g.w,g.b])apply({type:"ready",game:g.id},player(seat));
  thinking.clear(); crowd=new Crowd(); avatar=choice; state=trial; save(); tab("seat");
}
function enter(){
  if(state.phase!=="lobby")return tab("seat");
  let chosen=0, size=fieldSize;
  const formats=[4,8,100,256,1000];
  const alias=h("input",{value:"Nova",required:true,minLength:2,maxLength:24,autocomplete:"off",autofocus:true});
  const error=h("p.error",{role:"alert"}), note=h("p.quiet");
  const faceButtons=NAMES.map((n,i)=>h("button.portrait.p"+i,{type:"button","aria-label":n,onclick:()=>{if(NAMES.includes(alias.value))alias.value=n;chosen=i;refresh();}}));
  const sizes=formats.map(n=>h("button",{type:"button",onclick:()=>{size=n;refresh();},"aria-label":n+" players"},n.toLocaleString("en-US")));
  function refresh(){
    faceButtons.forEach((b,i)=>b.setAttribute("aria-pressed",String(chosen===i)));
    sizes.forEach((b,i)=>b.setAttribute("aria-pressed",String(size===formats[i])));
    note.textContent=(size-1)+" computer rivals. Lose twice and your run ends. You’ll have 15 seconds before your first game. Five minutes each, plus three seconds per move."+(size>=100?" Other boards play scripted games.":"");
  }
  const d=h("dialog.signup",{"aria-labelledby":"pick-title",onclose:()=>d.remove()},
    h("form",{onsubmit:e=>{
      e.preventDefault();
      try{draw(alias.value,chosen,size);d.close();}
      catch(err){if(!(err instanceof Refused)) throw err;error.textContent=err.message;alias.focus();}
    }},h("p.kicker","Solo tournament"),h("h2#pick-title","Take your seat"),
      h(".portraits",faceButtons),h("label.field",h("span","Your arena name"),alias),
      h("span.field-label","How many players?"),h(".choices",{"aria-label":"Field size",role:"group"},sizes),note,error,
      h(".row",h("button",{type:"button",onclick:()=>d.close()},"Cancel"),h("button.primary","Start tournament",icon("arrow")))));
  refresh();document.body.append(d);d.showModal();alias.select();
}
function portrait(id){return id===ME?avatar:Number(id.slice(3))%8;}
function lobby(v){
  const open=v.phase==="lobby";
  $("enter").disabled=false;
  region($("specs"),v.config.size,()=>specs(v.config.size));
  region($("enter"),v.phase,()=>[open?"Enter arena":v.phase==="finished"?"View results":"Back to my seat",icon("arrow")]);
  const roster=open?[...Object.keys(state.seats).slice(0,7).map(id=>({id,alias:state.seats[id].alias,hearts:2})),{id:ME,alias:"Your seat"}]:v.seats.filter(s=>s.id===ME||Number(s.id.slice(3))<8);
  $("seats").textContent=open?(fieldSize-1)+" / "+fieldSize+" ready":v.seats.filter(x=>x.playing).length+" remaining";
  region($("players"),[roster,open,avatar],()=>roster.map((seat,i)=>{
    const mine=seat.id===ME, index=portrait(seat.id);
    return rosterCard({name:seat.alias,index,num:seat.slot||i+1,lives:seat.hearts,
      label:mine?(open?null:"You"):"Bot",open:mine&&open,
      action:mine?enter:()=>info(seat.alias,[h("span.portrait.p"+index),h("p.kicker",characters[index]===seat.alias?"Practice bot":characters[index]+" · Practice bot"),h("p",styles[index]),"A simple local opponent. It can miss tactics and has no Elo rating."])});
  }));
  $("about").textContent=open?"Meet seven of your computer rivals. Pick a portrait to see how they play.":"Select a rival to see their playing style.";
}
let frames, chapter=0;
function showRun(i=chapter){
  chapter=i; frames??=exhibition(fieldSize);
  fieldView($("replay"),frames[i],{frames,step:i,select:showRun,demo:true});
}
function bracket(v){
  const big=v.config.size>=100;
  $("ring").parentElement.hidden=big;
  $("heading").textContent=big?"":headline(v,now()).title;
  if(big){
    if(!v.seats.length){
      $("bracket").replaceChildren(h(".panel",h("h2","The "+fieldSize+" seats"),
        h("p",(fieldSize/2)+" boards open at once. A loss sends you to a match against another player on one heart. Defeat the undefeated finalist to force one more game."),
        h(".row",h("button.primary",{onclick:enter},"Enter arena"),h("button",{onclick:()=>tab("replay")},"See the full draw"))));
    } else fieldView($("bracket"),v,{initial:ME,demo:true});
    return;
  }
  drawRing($("ring"),v,now());$("roll").textContent=roll(v);
  region($("bracket"),[v.id,v.config.size,v.phase,v.wave,v.champion,v.seats,v.bracket],()=>pathView(v));
}
function push(){
  const v=net.view=playerView(state,ME,crowd,{compact:state.config.size>=100});
  if(v.me){
    const sig=JSON.stringify(v);
    if(push.seat!==sig){push.seat=sig;for(const fn of handlers.view)fn(v);}
  }
  $("tab-seat").hidden=!v.me;
  $("skip").hidden=running()||nextDeadline(state)==null;
  $("skip").disabled=running()||nextDeadline(state)==null||!!(v.board?.status==="checkin"&&!v.board.present);
  if(v.me){
    const b=v.board;
    region($("gameinfo"),[v.wave,b?.id,v.me.alias,avatar],()=>[h("span.portrait.p"+avatar),h("span",v.me.alias),
      h("span.kicker","Wave "+v.wave+(b?" · Board "+b.node+(b.decider?" · Decider":""):""))]);
  }
  if(page==="lobby")lobby(publicView(state,crowd));
  if(page==="bracket")bracket(publicView(state,crowd));
  if(page==="fan")fan();
  const activeBoard=v.board?.status==="running";
  const atBoard=!!activeBoard && page==="seat";
  document.body.classList.toggle("inplay",atBoard);
  document.body.classList.toggle("shielded",atBoard && prefs().shield);
  $('pause-solo').hidden = !atBoard;

  const pending=v.next?.kind==="checkin"&&!v.board.present;
  $("return-seat").hidden=!pending||page==="seat";
}
function tab(which){
  if(which==="seat"&&!state.seats.you)return enter();
  if(page==="blitz" && which!=="blitz")blitz?.pause();
  hold("away",which!=="seat" && !!state.seats.you);
  document.body.dataset.room=which;
  if(which==="dojo"&&!dojoReady){mountDojo($("dojo"));dojoReady=true;}
  page=which;
  for(const k of ["lobby","bracket","fan","seat","run","replay","blitz","dojo"]){
    $(k==="seat"?"play":k==="bracket"?"tourney":k).hidden=which!==k;
    const b=$("tab-"+k); if(b){if(which===k)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");}
  }
  if(which==="blitz"){blitz??=mountBlitz($("blitz"));blitz.refresh();}
  if(which==="replay")showRun();
  if(["replay","run"].includes(which))$("tab-lobby").setAttribute("aria-current","page");
  if(which==="run"&&!$("run").childElementCount)$("run").append(comebackView());
  if(which==="fan"&&samples.includes(state.show.key)&&state.show.step===0)simulate();
  if(which==="fan"&&state.show.mode==="bracket")showStudy("study:counter-demo");
  push();window.scrollTo(0,0);
}
const producer=$("producer");
function fan(){
  const v=publicView(state,crowd), s=v.stage;
  const sample=samples.indexOf(state.show.key);
  $("fan").classList.toggle("rehearsing",!!s.duel);
  document.querySelector("#fan h1").textContent=s.duel?"You break the tie.":"Choose a study.";
  document.querySelector("#fan h1 + p").textContent=s.duel?
    "Twelve simulated viewers picked a move. Six on each side.":
    "Host a vote, try a move or explore the study collection.";
  if (!s.duel && producer.parentElement!==$("fan"))$("stage").before(producer);
  if (s.duel) {
    const another=()=>{showStudy(samples[(sample+1)%samples.length]);$("stage").scrollIntoView({block:"nearest"});$("stage").querySelector(".duel-choices button")?.focus({preventScroll:true});};
    region(producer,[s.id,s.step],()=>[
      h("span.kicker","0"+(sample+1)+" / 03"),
      !s.step ? h("button.primary",{onclick:()=>run({type:"stage",mode:"next",stageId:s.id},host)},"Reveal answer") :
        h("button.primary",{onclick:another},sample+1===samples.length?"Play again":"Next challenge →"),
      s.step>0&&h("button.plain",{onclick:()=>showStudy(samples[sample])},"Retry"),
      h("button.plain",{onclick:()=>showStudy("study:d")},"Studies")]);
  } else region(producer,[s.id,s.step,s.mode],()=>[
    h("button",{onclick:()=>showStudy(samples[0])},"Counterplay"),
    h("button",{onclick:()=>{run({type:"stage",mode:"vote",options:studyOptions.map(x=>x.key)},host);simulate();}},"Start a vote"),
    s.mode==="vote" && h("button.primary",{onclick:()=>showStudy(winningStudy(state.show,crowd))},"Show leading position"),
    s.mode==="moment" && s.more && h("button.primary",{onclick:()=>run({type:"stage",mode:"next"},host)},s.step===0?(s.duel?"Reveal answer":"Reveal thought"):"Reveal move"),
    h("select",{"aria-label":"Choose a study",onchange:e=>showStudy(e.target.value)},h("option",{value:"",disabled:true,selected:true},"Pick a study"),studyOptions.map(o=>h("option",{value:o.key},o.title)))
  ]);
  stage.render(v,async cmd=>{
    const ok=cmd.type==="vote"?crowd.vote(state,ME,cmd.n):crowd.idea(state,ME,cmd.text);
    setTimeout(()=>{if(page==="fan")fan();},0); return {ok};
  },s.duel?producer:null);
}
function showStudy(key){run({type:"stage",mode:"moment",key},host);simulate();}
function simulate(){
  const id=state.show.id,event=state.id;
  if (samples.includes(state.show.key)){
    // Place all twelve picks before the director can reveal the split.
    for(let i=0;i<12;i++) crowd.vote(state,"c"+i,i%2+1);
    if (page==="fan") fan();
    return;
  }
  audience(state.show).forEach((cmd,i)=>setTimeout(()=>{
    if(state.id!==event||state.show.id!==id)return;
    if(cmd.type==="vote")crowd.vote(state,"c"+i,cmd.n);else crowd.idea(state,"c"+i,cmd.text);
    if(page==="fan")fan();
  },200+i*280));
}
function info(title,body){
  if(page==="blitz")blitz?.pause();
  const d=h("dialog",{"aria-labelledby":"info-heading",onclose:()=>d.remove()},h("h2#info-heading",title),
    body.map(x=>typeof x==="string"?h("p",x):x),h("button.primary",{onclick:()=>d.close()},"Close"));
  document.body.append(d);d.showModal();return d;
}
$("settings").onclick=()=>{
  if(page==="blitz")blitz.pause();
  hold("prefs",true);
  const panel=$("seat").querySelector(".comfort");panel.open=true;
  const d=info("Your settings",[panel]);d.addEventListener("close",()=>{$("seat").append(panel);panel.open=false;hold("prefs",false);});
};
$("rules").onclick=()=>info("House rules",[
  "The last player with a heart wins. Lose a match and spend one heart. Lose twice and your games are still yours to replay.",
  "Games are 5+3. After a draw, keep colours for one decider. White has 5+2, Black 4+2 and a draw advances Black. The unbeaten finalist must lose twice.",
  "Mate takes priority over an automatic draw for stalemate, insufficient material, a third occurrence or 50 moves without a pawn move or capture.",
  "Flagging costs the game unless your opponent has a bare king, a king with one knight, or a king with bishops all on one square colour.",
  "In a large field, the two-heart and last-heart groups play separately until the final. An odd group gets a rest slot. A rest costs no heart. Background boards in this practice use scripted checkmates.",
  "The solo tournament pauses while this tab is hidden or you’re in a different room. Later matches need a check-in. Missing one costs a heart."
]);
$("credits").onclick=()=>info("Stillpoint Arena",["Ben Amuwo · BEN.MD · Stillpoint Arena. Vīrya proposed the systems design. ROOK built The Hundred and the Red Thread. BARACUS (Claude) shaped the decider, the broadcast, Redlight and the five palettes. Astra contributed to the audience experience. Pixy Grove brings the local games together. Built with OpenAI Codex and original AI-generated artwork.",
  "GPL-3.0-or-later · Colin M. L. Burnett chess pieces · chess.js 1.4.0 · Fraunces, Space Mono & Anton.",
  $("arena-licenses")?h("details",h("summary","Licence texts"),h("pre",$("arena-licenses").textContent)):h("a",{href:"./licenses/GPL-3.0.txt"},"GPL licence")]);
$("return-seat").onclick=()=>tab("seat");$("home").onclick=()=>tab("lobby");$("settings").append(icon("settings"));
for(const k of ["lobby","blitz","dojo","bracket","fan","seat"]){
  const b=$("tab-"+k);b.prepend(icon(k==="seat"?"crown":k==="blitz"?"bolt":k));b.onclick=()=>tab(k);
}
/* local */
const help = () => {
  if(page==="blitz")blitz.pause();
  hold("guide",true);
  guide(page, !!state.seats.you, (dest)=>{
    hold("guide",false);
    if(dest==="enter")return enter();
    if(dest==="thread"){chapter=0;tab("replay");return;}
    if(dest==="comfort")return $("settings").click();
    if(dest)tab(dest);
  });
};
for(const key of ["sidus","spark","help"])$(key).onclick=help;
/* end-local */
$("vote-cue").onclick=()=>tab("fan");
for(const card of document.querySelectorAll(".door"))card.append(icon("arrow"));
const pause=h("button#pause-solo",{hidden:true,onclick:()=>{
  hold("pause",true);
  const d=h("dialog.pause",{"aria-label":"Paused",onclose:()=>{
    if(d.returnValue==="home")tab("lobby");
    hold("pause",false);d.remove();
  }},h("p.kicker","Solo tournament"),h("h2","Your game is paused."),
     h("p","Both clocks have stopped. You can come back through My board."),
     h(".row",h("button.primary",{onclick:()=>d.close()},"Resume"),h("button",{onclick:()=>d.close("home")},"Back to Arena")));
  document.body.append(d);d.showModal();
}},"Pause");
document.querySelector("#seat .turnline").append(pause);
onPrefs(()=>{document.body.classList.toggle("no-coords",!prefs().coords); if(page!=="seat")document.body.classList.remove("shielded");});
document.body.classList.toggle("no-coords",!prefs().coords);
$("thread-cue").onclick=()=>{chapter=1;tab("replay");};
$("enter").onclick=enter;$("watch").prepend(icon("play"));$("watch").onclick=()=>tab("replay");$("feature").onclick=()=>tab("run");
$("again").onclick=async()=>{
  if(!await dialog({title:"New event?",body:"This clears your current offline event, including its replays. Download any games you want first.",yes:"New event"}))return;
  resetting=true;
  try { storage().removeItem(SAVE); } catch {} location.reload();
};
const running=()=>Object.values(state.games).some(g=>g.status==="running");
$("skip").onclick=()=>{
  const t=nextDeadline(state);
  if(Object.values(state.games).some(g=>g.status==="checkin"&&["w","b"].some(c=>g[c]!==ME&&!g.present[c])))return;
  if(t&&!running()){offset+=Math.max(0,t-now());run({type:"tick"},system);}
};
function pick(moves,style){
  const g=replay(moves), v={p:1,n:3,b:3,r:5,q:9};
  const rank=m=>{
    if(m.san.endsWith("#"))return 100;
    const check=m.san.includes("+"), centre="de".includes(m.to[0])&&"45".includes(m.to[1]);
    const danger=g.attackers(m.to,m.color==="w"?"b":"w").length;
    const bias=[check?1:0,m.piece==="n" ? 0.65 : 0,m.captured?1:0,m.piece==="b" ? 0.55 : 0,
      danger?-1:0,centre?1:0,check ? 0.6 : 0,"rq".includes(m.piece) ? 0.45 : 0][style];
    return bias+(check ? 0.6 : 0)+(v[m.captured]||0)-(danger?v[m.piece]*.8:0)+(centre ? 0.6 : 0)+(m.promotion==="q"?8:0)+Math.random();
  };
  const best=g.moves({verbose:true}).map(m=>[m,rank(m)]).sort((a,b)=>b[1]-a[1])[0][0];
  return best.from+best.to+(best.promotion||"");
}
function step(){
  if(frozenAt!==null||state.phase!=="running")return;
  const t=nextDeadline(state);if(t!=null&&t<=now())run({type:"tick"},system);
  const pending=net.view?.board?.status==="checkin"&&!net.view.board.present;
  $("skip").disabled=running()||nextDeadline(state)==null||pending;
  $("skip").hidden=running()||nextDeadline(state)==null;
  // Publish at most once per frame. Do not let 49 background boards rebuild
  // the visitor's controls or rewrite localStorage for every single ply.
  let changed=false;
  const act=(cmd,actor)=>{
    try{state=dispatch(state,cmd,actor,now()).state;}
    catch(e){if(!(e instanceof Refused))throw e;state=dispatch(state,{type:"tick"},system,now()).state;}
    changed=true;
  };
  const began=performance.now();
  const games=Object.values(state.games).filter(g=>g.status==="checkin"||g.status==="running");
  const mine=g=>g.w===ME||g.b===ME;
  games.sort((a,b)=>Number(mine(b))-Number(mine(a)));
  for(const original of games){
    const g=state.games[original.id], id=g.id;
    if(g.status==="checkin"){
      for(const c of ["w","b"])if(g[c]!==ME&&!g.present[c])act({type:"ready",game:id},player(g[c]));
    }else if(g.status==="running"){
      const seat=g[turnOf(g)];if(seat===ME)continue;
      const plan=thinking.get(id);
      if(!plan||plan.ply!==g.moves.length)
        thinking.set(id,{ply:g.moves.length,at:now()+(mine(g)?850+Math.random()*900:190+Math.random()*140)});
      else if(now()>=plan.at){
        let cmd;
        if(!mine(g)&&state.config.size>=100){
          const line=miniatures[(Number(g.node.slice(1))+Number(g.w.slice(3)))%miniatures.length];
          cmd={type:"move",game:id,turn:g.moves.length,uci:line[g.moves.length]};
        }else{
          cmd=!mine(g)&&g.moves.length>42&&Math.random()<.15 ? {type:"resign",game:id}
            :{type:"move",game:id,turn:g.moves.length,uci:pick(g.moves,portrait(seat))};
        }
        act(cmd,player(seat));
      }
    }
    if(performance.now()-began>14)break;
  }
  if(changed){
    if (now()-(step.saved||0)>1800) { save(); step.saved=now(); }
    push();
  }
}
document.addEventListener("visibilitychange",()=>hold("hidden",document.hidden));
addEventListener("pagehide",save);
challenge($("puzzle"));
const cue=location.hash==="#thread"?2:Number(new URLSearchParams(location.hash.slice(1)).get("wave"));
const replayCue=Number.isInteger(cue)&&cue>=1&&cue<=16;
if(replayCue)chapter=cue-1;
// A restored event waits in the lobby. It never runs while you read the guide.
const arrival=location.hash.slice(1);
tab(replayCue?"replay": ["dojo","blitz","fan"].includes(arrival)?arrival:"lobby");
/* local */
if(arrival==="guide")help();
/* end-local */
hold("hidden",document.hidden);
setInterval(step,110);
