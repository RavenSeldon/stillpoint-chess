/** One public projection powers the large room, broadcast and solo rehearsal.
 *  In particular this never asks for a live board, turn or readiness. */
import { chime, clock, h, hearts, region, copy } from "./ui.js";
import { comebackRun, pulse, recap } from "../core/recap.js";

import { pick } from "../core/story.js";
import { renderThread, visibleThread } from "./thread.js";
import { reveal, seatRanges } from "./payoff.js";

const pad = x=>String(x).padStart(2,"0");
const portraits = ["Nova","Kitsune","Midas","Vesper","Onyx","Sol","Oracle","Raja"];
const maps = new WeakMap();
const PAGE_SIZE = 40;
const alive = v=>v.seats.filter(s=>s.playing);
const lookup = (m,id)=>m.slots.some(s=>s?.id===id);
const status = (s,v)=> v.champion===s.alias ? "Champion" : !s.playing ? "Run complete" : s.hearts===2 ? "Two hearts" : "Last heart";
const result = (m,id)=>m.status!=="sealed"?"In play":m.note==="Advanced"?(m.winner===id?"Pass":"Closed"):m.slots.some(s=>s?.empty)?"Pass":!m.winner?"Closed":m.winner===id?"Win":"Loss";
const face = (s,demo)=>{
  const i=demo ? portraits.indexOf(s.alias) : -1;
  return i<0 ? h("span.hf-monogram",{"aria-hidden":"true"},[...s.alias][0]) : h("i.portrait.p"+i,{"aria-hidden":"true"});
};

export function pathFor(v,id) {
  const matches=v.bracket.filter(m=>lookup(m,id)).sort((a,b)=>a.wave-b.wave);
  return matches.map(m=>({node:m.node,wave:m.wave,label:v.reviewing?.has(m.node)?"Review":result(m,id),opp:m.slots.find(s=>s?.id!==id)}));
}

function milestones(v){
  const left=alive(v), safe=left.filter(x=>x.hearts===2).length;
  return h(".hf-stats",[[left.length,"Remaining"],[safe,"Two hearts"],[left.length-safe,"Last heart"],[v.seats.length-left.length,"Finished"]]
    .map(([count,label],i)=>h("div",h("strong",String(count)),h("span",label))));
}

function trace(v,id,focus){
  const played=pathFor(v,id);
  return h(".hf-record",played.length?played.slice().reverse().map(m=>h(".hf-game",
    h("small","W"+pad(m.wave)),h("span.hf-badge."+m.label.toLowerCase().split(" ")[0],m.label),
    m.opp?.id && focus?h("button",{type:"button",onclick:()=>focus(m.opp.id)},m.opp.alias):h("span",m.opp?.alias||"Open slot"),
    h("small",m.node))):h("p.quiet","No pairings yet."));
}

// Private players get only their own public results. The history and PGN
// viewer above this component are separate, and contain their own games.
export function personalPath(v){
  const reviewing=new Set(v.matches.filter(m=>m.status!=="sealed" && m.status!=="playing").map(m=>m.node));
  return h("section.hf-history",h("h2","Your route"),trace({...v,reviewing},v.me.id),
    h("p.quiet","The public field shows confirmed results. Your live board stays between you and your opponent."));
}

function headline(v,story) {
  if (v.champion) return v.champion+" wins.";
  if (v.phase==="finished") return "The event has closed.";
  if (story && v.config.size !== 100) {
    const left=alive(v).length;
    const last=v.wave;
    if (last===1) return "Kitsune takes Raja’s first heart. "+(v.config.size/2)+" players still have both.";
    if (last===2) return "Raja survives. "+left+" players remain.";
    if (left===2) return v.seats[1].hearts===1 ? "One heart each. Next game decides it." : "Raja needs two wins against Kitsune.";
    return left+" left. Raja is still here on one heart.";
  }
  if (story) return [
    "Kitsune takes Raja’s first heart. Fifty players still have both.",
    "Raja survives. Twenty-five players have finished their runs.",
    "Half the field remains. Raja has no heart to spare.",
    "Thirty-two remain. Raja is still here.",
    "Twenty remain. A fifth of the field.",
    "Twelve remain. Only two have both hearts.",
    "Seven left. Kitsune earns a place in the final.",
    "The last four. Three are fighting for the other seat.",
    "Three left. Raja has one opponent between him and the fox.",
    "The rematch. Raja must beat Kitsune twice.",
    "Reset. The crown comes down to one game.",
  ][v.wave-1];
  const reset = v.bracket.at(-1)?.wave;
  if(v.wave===reset) return "The reset. One heart each.";
  if(v.wave===reset-1) return "The final. One win might earn a rematch.";
  if(v.phase==="intermission") return v.note||"The field is resting between sessions.";
  const last=recap(v);
  if(last && v.startsAt) return "Wave "+last.wave+" is in. "+last.text+(last.story?" "+last.story:"");
  return "Pick someone to follow. Results land together when the wave is done.";
}

/** A count of finished games. It never says whose. */
function progressBar(root,p){
  root.hidden=!p;
  region(root,p||null,()=>p&&[h("p",h("strong",p.done+" of "+p.total)," games in. ",h("span",pulse(p))),
    h(".hf-bar",{"aria-hidden":"true"},h("i",{style:"width:"+100*p.done/p.total+"%"}))]);
}
const lives=s=>s.playing?s.hearts:0;
/** Seats whose hearts just changed, compared with what this screen last showed. Empty on a first look. */
function changes(memo,v){
  const before=memo.id===v.id?memo.lives:null, hits=new Map();
  const now=new Map(v.seats.map(s=>[s.id,lives(s)]));
  if(before)for(const [id,n] of now)if(before.has(id)&&before.get(id)>n)hits.set(id,before.get(id));
  memo.id=v.id;memo.lives=now;
  return hits;
}
/** Each changed seat keeps its old colour until its turn comes. */
function land(el,n,was){el.classList.add("hf-hit");el.style.setProperty("--was",was===2?"var(--two)":"var(--one)");el.style.setProperty("--d",Math.min(n*40,2400)+"ms");}

function news(v,s){
  const last=recap(v), m=last&&pathFor(v,s.id).find(x=>x.wave===last.wave);
  if(v.champion===s.alias)return "The last board standing.";
  if(!m||m.label!=="Win"&&m.label!=="Loss")return null;
  return m.label==="Win"?"Won wave "+last.wave+(s.hearts===2?". Both hearts intact.":". Still in on one heart."):
    s.playing?"Lost a heart in wave "+last.wave+". One left.":"Run complete.";
}

function tile(s,v,action){
  const title=pad(s.slot)+" · "+s.alias+" · "+status(s,v);
  const tag=action?"button":"i";
  return h(tag+".hf-tile.hf-"+(s.playing?s.hearts:0),{title,"aria-label":title,
    type:action?"button":null,onclick:action?()=>action(s.id):null},action||s.playing?pad(s.slot):"");
}

export function fieldView(root,v,{frames,step,select,initial,demo=false,nominate}={}){
  let ui=maps.get(root);
  if(!ui || ui.id!==v.id || ui.story!==!!frames || !root.contains(ui.wrap)){
    const deepLink=()=> {
      if(demo)return;
      const [event,seat]=new URLSearchParams(location.hash.slice(1)).get("seat")?.split(".")||[];
      if(event===v.id)return v.seats.find(s=>s.slot===Number(seat))?.id;
    };
    const paged = v.config.size > 256;
    // A deliberate public link takes priority. Otherwise begin on the
    // visible leg of a private tie, including after a reload or a rewind.
    const requested=initial||deepLink();
    const state={id:v.id,story:!!frames,focus:requested||v.seats[0]?.id,
      following:!requested,filter:"all",page:0,range:0};
    function focusPage(){
      if (paged) state.page = Math.max(0, Math.floor(state.v.seats.findIndex(s=>s.id===state.focus) / PAGE_SIZE));
    }
    const choose=(id,{privateThread=false}={})=>{
      state.following=privateThread && !id;
      state.focus=id||state.focus;
      if (!demo) {
        const seat = state.v.seats.find(s=>s.id===id);
        // The copyable public seat link remains an explicit action. Private
        // follows, returns and carries should never expose a destination.
        if (privateThread) {
          const url=new URL(location.href);
          if (new URLSearchParams(url.hash.slice(1)).has("seat")) {
            url.hash="";
            history.replaceState(history.state,"",url.href);
          }
        } else if (seat) history.replaceState(null,"","#seat="+v.id+"."+seat.slot);
      }
      state.filter="all"; state.range=0; search.value="";
      focusPage();
      render();
    };
    if(!demo){
      if(root.onSeat)window.removeEventListener("hashchange",root.onSeat);
      root.onSeat=()=>{const id=deepLink();if(id&&root.contains(state.wrap)){choose(id);card.scrollIntoView({block:"center"});}};
      window.addEventListener("hashchange",root.onSeat);
    }
    const search=h("input",{type:"search",placeholder:paged?"Name or #seat anywhere…":"Find a player or seat…","aria-label":"Search by name or seat",
      oninput:()=>{state.page=0;if(paged){state.filter="all";state.range=0;}refreshGrid();}});
    const surprise=h("button.hf-pick",{type:"button",onclick:()=>{
      const pool=alive(state.v).filter(s=>s.id!==state.focus);
      if(!pool.length)return;
      choose(pool[Math.floor(Math.random()*pool.length)].id);card.scrollIntoView({block:"center"});
    }},"Pick one for me");
    const grid=h(".hf-grid",{role:"group","aria-label":"Players in draw order"}), filters=h(".hf-filters");
    const previous=h("button",{type:"button","aria-label":"Previous seats",onclick:()=>{state.page--;refreshGrid();}},"←");
    const forward=h("button",{type:"button","aria-label":"Next seats",onclick:()=>{state.page++;refreshGrid();}},"→");
    const pages=h("select",{"aria-label":"Jump to seats",onchange:()=>{state.page=Number(pages.value);refreshGrid();}});
    const pager=h(".hf-pages",{hidden:true},previous,pages,forward);
    const rangeLabel=h("span");
    const limit=h(".hf-limit",{hidden:true},rangeLabel,h("button",{type:"button",onclick:()=>{
      state.page=0; state.range=0; refreshGrid(); search.focus();
    }},"Clear"));
    const inspectRange=start=>{
      state.page=0; state.filter="all"; state.range=start; search.value="";
      refreshGrid(); limit.scrollIntoView({block:"start"}); grid.querySelector("button")?.focus({preventScroll:true});
    };
    const title=h("div"), bar=h(".hf-progress",{hidden:true}), hero=h("div"), stats=h("div"), card=h("section.hf-card"), footer=h("div.hf-directory");
    const panel=h("section"), thread=h("section"), room=h("div"), feedback=h("small",{role:"status"});
    const resume=h("button.rt-resume",{type:"button",hidden:true,onclick:()=>{
      choose(null,{privateThread:true});
      thread.scrollIntoView({block:"start",behavior:"instant"});
      thread.querySelector("h3")?.focus({preventScroll:true});
    }});
    let nominated=null;
    const nominateButton=h("button",{type:"button",onclick:async()=>{
      const {slot}=state.selected, {round}=state.v.thread;
      nominateButton.disabled=true;
      const r=await nominate({type:"thread",slot,round});
      nominateButton.disabled=false;
      if(state.v.thread?.round!==round)return;
      nominated=r.ok?slot:null;
      feedback.textContent=r.ok?"Seat "+pad(slot)+" nominated. You can change your pick.":r.message||"That pick is unavailable.";
    }});
    const inspectPick=h("button.sh-room-pick",{type:"button",onclick:()=>{
      const seat=pick(state.v);
      if(seat)choose(seat.id);
    }});
    const ballot=h(".sh-ballot",{hidden:true},room,inspectPick,nominateButton,feedback);
    const wrap=h("section.hf-wrap",{"data-paged":paged},title,hero,resume,bar,panel,stats,thread,ballot,h(".hf-columns",
      h("section.hf-map",h(".hf-search",h("h3","The field"),surprise,search),filters,paged&&[limit,pager],grid),card),footer);
    state.wrap=wrap;
    const memo={};
    const refreshGrid=(hits=null)=>{
      const q=search.value.trim().toLowerCase().replace(/^#/,"");
      let n=0;
      const exact=paged && /^#\d+$/.test(search.value.trim());
      const winners=state.range && new Set(recap(state.v)?.survivors);
      const list=state.v.seats.filter(s=>(state.filter==="all"||(s.playing&&s.hearts===state.filter))&&
        (!winners || (s.slot>=state.range && s.slot<state.range+100 && winners.has(s.slot))) &&
        (!q||String(s.slot)===q||pad(s.slot)===q||(exact&&Number(q)===s.slot)||(!exact&&s.alias.toLowerCase().includes(q))));
      const names=!!q||!!state.range;
      const size=names?10:PAGE_SIZE;
      if (paged) {
        if(q)list.sort((a,b)=>Number(b.slot===Number(q))-Number(a.slot===Number(q)));
        limit.hidden=!state.range;
        rangeLabel.textContent=state.range?"Wave 02 · "+list.length+" winners in "+pad(state.range)+"–"+Math.min(state.range+99,state.v.seats.length):"";
        const count=Math.ceil(list.length/size);
        state.page=Math.max(0,Math.min(count-1,state.page));
        pager.hidden=count<2;
        previous.disabled=state.page===0;forward.disabled=state.page>=count-1;
        if(count>1){
          region(pages,[size,list.length,names,state.filter],()=>Array.from({length:count},(_,i)=>{
            const lo=i*size+1, hi=Math.min(lo+size-1,list.length);
            return h("option",{value:i},(!names&&state.filter==="all"?"Seats ":"")+lo+"–"+hi+" of "+list.length);
          }));
          pages.value=String(state.page);
        }
      }
      grid.classList.toggle("hf-list",names);
      const old=document.activeElement;
      const oldId=grid.contains(old)?old.dataset.seat:null;
      const shown=paged?list.slice(state.page*size,(state.page+1)*size):list;
      grid.replaceChildren(...shown.map(s=>{
        const t=tile(s,state.v,paged?id=>{
          choose(id);
          // Keep private following and the room ballot within reach on phones.
          thread.scrollIntoView({block:"start",behavior:"instant"});
          (thread.querySelector(".rt-tie") || thread.querySelector("h3"))?.focus({preventScroll:true});
        }:choose);
        t.dataset.seat=s.id;
        t.setAttribute("aria-pressed",String(s.id===state.focus));
        if(names)t.append(h("span",s.alias));
        if(hits?.has(s.id))land(t,n++,hits.get(s.id));
        return t;
      }));
      if(!list.length) grid.append(h("p.quiet","No matching seats. Try a different name or filter."));
      if(oldId)[...grid.children].find(el=>el.dataset.seat===oldId)?.focus({preventScroll:true});
      for(const item of filters.children)item.setAttribute("aria-pressed",String(!state.range&&item.dataset.key===String(state.filter)));
    };
    for(const [key,text] of [["all","All seats"],[2,"Two hearts"],[1,"Last heart"]]){
      const b=h("button",{type:"button",onclick:()=>{state.filter=key;state.page=0;state.range=0;refreshGrid();}},text);
      b.dataset.key=key;filters.append(b);
    }
    function refreshShow(v){
      state.v=v;
      const active=recap(v), s=state.selected;
      const revealed=!!frames||v.phase==="intermission"||v.startsAt||v.phase==="finished";
      reveal(panel,v,revealed?active:null,{choose,selected:s,inspectRange:paged?inspectRange:null});
      const b=v.thread;
      ballot.hidden=!nominate || !b?.open;
      if(ballot.hidden)return;
      if(state.round!==b.round || (nominated && v.seats.some(p=>p.slot===nominated&&p.noSpotlight))){
        nominated=null;
        feedback.textContent="";
        state.round=b.round;
      }
      const featured=pick(v);
      inspectPick.hidden=!featured||featured.id===s.id;
      const caption=featured?"Inspect "+pad(featured.slot):"";
      if(inspectPick.textContent!==caption)inspectPick.textContent=caption;
      nominateButton.hidden=!!s.noSpotlight;
      const text="Nominate seat "+pad(s.slot);
      if(nominateButton.textContent!==text)nominateButton.textContent=text;
      region(room,[b,v.featuredSlot,v.chatLive,s.slot,s.noSpotlight],()=>[
        h("strong",b.slot?"Room pick · "+pad(b.slot)+" ("+b.count+" of "+b.total+")":"Room pick · "+(b.minimum||3)+" nominations for one seat"),
        v.featuredSlot?" · Host pinned "+pad(v.featuredSlot):"",
        h("small",(b.reopened?"Nominations restarted. Pick again. ":"")+
          (s.noSpotlight?"This seat is available for private following only.":"You can change your pick."+(v.chatLive?" In chat, !thread "+s.slot+".":"")))]);
    }
    function render(hits){
      const v=state.v;
      const route=visibleThread(thread,v,demo);
      const tied=route.at(-1)?.seat;
      if (state.following && tied && tied.id!==state.focus) {
        state.focus=tied.id;
        if (!state.range && !search.value && state.filter==="all") focusPage();
      }
      refreshGrid(hits);
      const s=v.seats.find(x=>x.id===state.focus)||v.seats[0];
      state.selected=s;
      renderThread(thread,v,{selected:s,choose,demo,resume,path:route});
      refreshShow(v);
      const path=pathFor(v,s.id), recent=path.at(-1);
      const wins=path.filter(p=>p.label==="Win").length;
      const live=recent?.label==="In play";
      const rest=s.playing&&v.phase==="running"&&v.wave!==recent?.wave;
      const current=!s.playing ? "Run complete" : v.champion===s.alias ? "Champion" :
        rest?"Rest wave":live?"Facing "+recent.opp.alias:wins+" win"+(wins===1?"":"s")+" · "+status(s,v).toLowerCase();
      const latest=news(v,s);
      card.replaceChildren(...[h("p.kicker","Inspecting · Seat "+pad(s.slot)),
        h(".hf-person",face(s,demo),h("div",h("h3",s.alias),h("small",current)),hearts(s.hearts,s.playing)),
        latest&&h("p.hf-news",latest),
        trace(v,s.id,choose),h("p.fine","Select an opponent to follow their route."),
        !demo && h("button",{type:"button",onclick:e=>copy(location.origin+"/#seat="+v.id+"."+s.slot,e.currentTarget)},"Copy public seat link")].filter(Boolean));
    }
    const update=(v,idx)=>{
      if(!state.v){state.v=v;focusPage();}
      if(state.range&&v.recap?.wave!==2){state.range=0;state.page=0;}
      state.v=v;
      if(frames){
        const move=i=>select(Math.max(0,Math.min(frames.length-1,i)));
        if(!title.firstChild)title.append(h(".hf-title",h("div",h("p.kicker","Scripted replay · "+v.config.size+" players"),h("h2","Raja’s last heart")),
          h(".row",h("button",{"aria-label":"Previous wave",onclick:()=>move(state.index-1)},"←"),
          h("button.primary",{onclick:()=>move(state.index===frames.length-1?0:state.index+1)},"Next wave →"))),
          h(".hf-timeline",frames.map((f,i)=>h("button",{"aria-label":"Wave "+(i+1),onclick:()=>move(i)},pad(i+1)))));
        state.index=idx;
        title.querySelector(".primary").textContent=idx===frames.length-1?"Start again":"Next wave →";
        title.querySelector("button").disabled=idx===0;
        [...title.lastChild.children].forEach((el,i)=>el.setAttribute("aria-pressed",String(i===idx)));
      }
      hero.replaceChildren(h(".hf-caption",h("span.kicker","Wave "+pad(v.wave)),h("span",{role:"status"},headline(v,!!frames))));
      stats.replaceChildren(milestones(v));
      surprise.hidden=alive(v).length<2;
      render(changes(memo,v));
      const group=v.bracket.filter(m=>m.wave===v.wave && m.slots[0] && m.slots[1]);
      const pairs=rows=>h(".hf-pairs",rows.map(m=>h("div",h("small",m.node),...m.slots.map(s=>s?.id?h("button",{
          type:"button",onclick:()=>{choose(s.id);card.scrollIntoView({block:"center"});}
        },s.alias+(m.winner===s.id?" ✓":"")):h("small","Open slot")))));
      const details=h("details",{open:footer.firstChild?.open},h("summary","Wave "+v.wave+" · All boards ("+group.length+")"));
      if(paged && group.length>20) {
        const chunks=Array.from({length:Math.ceil(group.length/20)},(_,i)=>group.slice(i*20,(i+1)*20));
        const select=h("select",{"aria-label":"Board range",onchange:()=>details.lastChild.replaceWith(pairs(chunks[select.value]))},
          chunks.map((chunk,i)=>h("option",{value:i},chunk[0].node+" – "+chunk.at(-1).node)));
        details.append(select,pairs(chunks[0]));
      } else details.append(pairs(group));
      footer.replaceChildren(details);
    };
    ui={id:v.id,story:!!frames,wrap,update,bar,refreshShow};maps.set(root,ui);
    root.replaceChildren(wrap);
    if(deepLink())requestAnimationFrame(()=>card.scrollIntoView({block:"center"}));
  }
  const key=JSON.stringify([v.phase,v.note,v.wave,!!v.startsAt,v.champion,v.seats,v.bracket,v.recap]);
  if(key!==ui.key){ui.key=key;ui.update(v,step);}else ui.refreshShow(v);
  progressBar(ui.bar,v.progress);
}

// The producer can cut to a story without receiving any private board data.
// Talk only about the pairing and its sealed route. A result may be in review.
export function spotlight(v, now) {
  if (v.phase !== "running") return null;
  const people = new Map(v.seats.filter(s=>!s.noSpotlight).map(s => [s.id, s]));
  const pairs = v.bracket.filter(m => m.wave === v.wave && m.status === "playing" && m.slots.every(s => people.has(s?.id)));
  if (!pairs.length) return null;
  const index = Math.floor(now / 18000) % pairs.length;
  const nominee=pick(v);
  const pinned=nominee&&pairs.find(m=>lookup(m,nominee.id));
  const [a,b] = (pinned||pairs[index]).slots.map(s => people.get(s.id));
  const history = v.bracket.filter(m => m.status === "sealed" && m.wave < v.wave && m.note!=="Advanced" && m.winner && m.slots.every(s => s?.id));
  const last = history.findLast(m => lookup(m,a.id) && lookup(m,b.id));
  const one = [a,b].filter(s => s.hearts===1);
  const streak = s => comebackRun(v,s.id,v.wave);
  const rally = streak(a) >= streak(b) ? a : b;
  const line = last ? "Rematch · "+pad(people.get(last.winner).slot)+" took wave "+last.wave :
    streak(rally)>=2 ? pad(rally.slot)+" has won "+streak(rally)+" straight on one heart" :
    one.length===2 ? "Only one can stay in the field" :
    one.length===1 ? pad(one[0].slot)+" needs a win to stay in" :
    v.wave === 1 ? "Two hearts each · No elimination in the opener" : "Both still unbeaten";
  const story=pinned&&v.wave===2&&nominee.hearts===1&&history.some(m=>lookup(m,nominee.id)&&m.winner!==nominee.id)
    ? "Seat "+pad(nominee.slot)+" lost the opener. One win to stay." : line;
  return { seats:[a.slot,b.slot], line:story, ...(pinned&&{label:(v.featuredSlot?"Host":"Room")+" pick · Seat "+pad(nominee.slot)}) };
}

// A thousand public numbers would be illegible on a broadcast. Keep each
// hundred in the same place. Only confirmed heart counts feed these bars.
function groupedField(v) {
  const bands=seatRanges(v.config.size).map(range=>({...range,two:0,one:0}));
  for (const seat of v.seats) {
    if (seat.playing) bands[Math.floor((seat.slot-1)/100)][seat.hearts===2?"two":"one"]++;
  }
  return h(".hf-bands", h("div",h("span","Seats"),h("span","Still in"),h("span","Two"),h("span","Last")),
    bands.map(({start,end,label,one,two})=>h("div",{"data-start":start},h("span",label),
      h("i",{"aria-hidden":"true"},h("b",{style:"width:"+(100*two/(end-start+1))+"%"}),
        h("b",{style:"width:"+(100*one/(end-start+1))+"%"})), h("span",two.toString()), h("span",one.toString()))));
}
const airs = new WeakMap();
export function broadcast(root,v,now = Date.now(),{sound=false}={}) {
  let ui=airs.get(root);
  if(!ui||!root.contains(ui.wrap)){
    ui={words:h("div"),bar:h(".hf-progress",{hidden:true}),next:h("p.hf-next",{hidden:true}),focus:h("div"),field:h(".hf-side"),memo:{}};
    ui.wrap=h(".hf-air",h("div",ui.words,ui.bar,ui.next,ui.focus),ui.field);
    ui.scene=h("section",{hidden:true});
    airs.set(root,ui); root.replaceChildren(ui.wrap,ui.scene);
  }
  const active=alive(v), filled=v.phase!=="lobby";
  const grouped=v.config.size>256;
  ui.wrap.classList.toggle("hf-large",grouped);
  const champion=v.seats.find(s=>s.alias===v.champion);
  const waiting=filled&&v.phase==="running"&&v.startsAt>now;
  // Between waves the room sees what just happened. During one it sees who is playing.
  const replay=v.replayAt!=null && now-v.replayAt<18000;
  const last=waiting||v.phase==="intermission"||replay?recap(v):null;
  const soon=waiting?"Wave "+v.wave+" opens in "+clock(Math.ceil((v.startsAt-now)/1000)*1000).replace(/\.\d$/,""):"";
  reveal(ui.scene,v,last,{replay:v.replayAt,next:soon || (v.phase==="intermission"?"Between sessions · Results saved":"")});
  ui.wrap.hidden=!ui.scene.hidden;
  const hits=changes(ui.memo,v);
  if(!ui.scene.hidden){
    if(hits.size&&sound)chime(true);
    return;
  }
  // Keep the opening pick visible while the next two opponents check in.
  // The two fixtures are public even if neither person has arrived yet.
  const preview=last?.wave===1 && waiting && v.wave===2 && !!pick(v);
  const focus=last&&!preview?null:spotlight(v,now);
  ui.wrap.classList.toggle("hf-preview",preview);
  const ready=v.readyCount ?? 0;
  region(ui.words,[v.id,v.wave,v.phase,v.note,v.entries,ready,v.config.size,v.champion,active.length,v.boards,!!v.progress,last],()=>{
    const games=v.bracket.filter(m=>m.wave===v.wave&&m.status==="playing");
    const kicker=!filled?"Ready for the draw":champion?"Champion":last?"Wave "+pad(last.wave)+" results":"Wave "+pad(v.wave);
    const count=!filled?ready+" / "+v.config.size:champion?"Seat "+pad(champion.slot):active.length+" left";
    const line=!filled?v.entries+" entered · Two hearts each":champion?"Last board standing":v.phase==="finished"?"Event closed":
      last?last.text:v.phase==="intermission"?(v.note||"Between sessions"):v.progress?null:games.length+(games.length===1?" match":" matches")+" awaiting results";
    return [h("p.kicker",kicker),h("h2",{className:champion?"hf-crowned":""},count),line&&h("p",line),
      last?.story&&h("p.hf-story",last.story),
      last&&v.phase==="intermission"&&h("p",v.note||"Between sessions"),
      filled&&!champion&&h(".hf-key",h("span","Two hearts  "+active.filter(s=>s.hearts===2).length),h("span","Last heart  "+active.filter(s=>s.hearts===1).length))];
  });
  progressBar(ui.bar,replay?null:v.progress);
  ui.next.hidden=!waiting;
  if(ui.next.textContent!==soon)ui.next.textContent=soon;
  region(ui.focus,focus,()=>focus&&h(".hf-focus",h("p.kicker",focus.label||"Pairing to follow"),h("strong",focus.seats.map(pad).join("  ×  ")),h("p",focus.line)));
  const final=filled&&active.length<=8;
  region(ui.field,[v.id,filled,final,v.champion,filled?v.seats.map(s=>[s.slot,lives(s),s.noSpotlight]):[ready,v.config.size]],()=>{
    if(champion && !champion.noSpotlight){
      const slot=new Map(v.seats.filter(s=>!s.noSpotlight).map(s=>[s.id,s.slot]));
      return h(".hf-last.hf-route",h("p.kicker","How they got here"),pathFor(v,champion.id).filter(m=>m.opp?.id).map(m=>
        h("div",h("span","Wave "+pad(m.wave)),h("span",slot.has(m.opp.id)?"Seat "+pad(slot.get(m.opp.id)):"Opponent"),h("span.hf-badge."+m.label.toLowerCase(),m.label))));
    }
    if(final)return h(".hf-last",active.map(s=>{
      const el=h("div",h("span","Seat "+pad(s.slot)),hearts(s.hearts));
      el.dataset.slot=s.slot;if(hits.has(s.id))land(el,0,hits.get(s.id));return el;
    }));
    if(grouped && !filled) return h(".hf-gates",
      h("p.kicker","Opening wave"),h("strong",Math.floor(v.config.size/2)+" boards"),
      h("p","Free entry · Two hearts"),h("p","Take a seat, then press “I’m ready”."),
      h("p","Seat numbers arrive with the draw."));
    if(grouped && active.length>64) return groupedField(v);
    let n=0;
    const printed=filled?v.seats:Array.from({length:v.config.size},(_,i)=>({slot:i+1,playing:i<ready,hearts:2}));
    return h(".hf-airgrid",{style:"--across:"+(grouped?8:v.config.size>100?16:10),"aria-hidden":"true"},(grouped?active:printed).map(s=>{
      const el=tile({...s,alias:"Seat "+s.slot},v);
      el.dataset.slot=s.slot;if(hits.has(s.id))land(el,n++,hits.get(s.id));return el;
    }));
  });
  for(const el of ui.field.firstChild?.children||[]){
    const inFocus=el.dataset.start ? focus?.seats.some(slot=>slot>=+el.dataset.start&&slot<+el.dataset.start+100) :
      focus?.seats.includes(Number(el.dataset.slot));
    el.classList.toggle("on-air",!!inFocus);
  }
  if(hits.size&&sound)chime(true);
}
