import { h, region } from "./ui.js";
import { spoken } from "./board.js";
import { replay } from "../core/chess.js";

// The host owns the on-air board. A viewer may explore the two published
// continuations locally. Exploring sends nothing, including the branch chosen.
const sessions = new WeakMap();
const pieces={k:"king",q:"queen",r:"rook",b:"bishop",n:"knight",p:"pawn"};
function describe(game) {
  const list = game.board().flat().filter(Boolean);
  return ["w","b"].map(c=>(c==="w"?"White. ":"Black. ")+list.filter(p=>p.color===c).map(p=>pieces[p.type]+" "+p.square).join(", ")).join(". ")+".";
}

function ballot(scene, act, chat, address, session) {
  const {id,duel:d}=scene;
  const feedback=h("p.quiet",{role:"status"},scene.reopened?"The room restarted. Pick again.":chat?"Pick privately here or publicly in chat. You can switch.":"Choose privately. You can change your pick.");
  const choice=h(".duel-choices");
  function paint() {
    buttons.forEach((button,i)=>button.setAttribute("aria-pressed",String(session.pick===i)));
    if (session.pick!=null) feedback.textContent="You chose "+d.labels[session.pick]+". You can switch until the reveal.";
  }
  const buttons=d.labels.map((label,i)=>{
    const text=[h("span",chat?"!"+(i+1):String(i+1)),h("strong",label)];
    if(!act)return h("div",text);
    return h("button",{type:"button","aria-label":"Choice "+(i+1)+", "+spoken(label),onclick:async()=>{
      // Never silently discard a second pick while the first is in flight.
      const revision=++session.revision;
      feedback.textContent="Sending "+label+"…";
      const res=await act({type:"vote",stageId:id,n:i+1});
      if(!feedback.isConnected || session.revision!==revision)return;
      if(!res.ok){feedback.textContent=res.message||"Pick missed. Check the connection or wait for the reveal.";return}
      session.pick=i; paint();
    }},text);
  });
  choice.append(...buttons);
  if(act) paint();
  return [h("p.kicker","Counterplay"),h("h2",scene.title.replace(/^Counterplay · /,"")),h("p",d.prompt),
    choice,act?feedback:h("p.quiet",chat?"Type !1 or !2 in chat.":"Pick at "+address),h("small.duel-count")];
}

export function renderDuel(root,scene,act,chat,address,board,demo=false,director=null) {
  let session=sessions.get(root);
  if(!session || session.id!==scene.id) {
    session={id:scene.id,pick:null,revision:0,local:null};
    sessions.set(root,session);
  }
  const {id,step,duel:d,ideas}=scene;
  const total=ideas.count;
  const side=scene.startFen.split(" ")[1];
  const display=(fen,last,caption)=>{
    board.set({fen,side,last});
    if (board.grid.dataset.position!==fen || board.grid.dataset.caption!==caption) {
      board.grid.dataset.position=fen;
      board.grid.dataset.caption=caption;
      board.grid.setAttribute("aria-label",caption+" "+describe(board.game));
    }
  };
  if(step===0) {
    display(scene.startFen,null,d.prompt);
    region(root,[id,0,chat,!!act],()=>[...ballot(scene,act,chat,address,session), director]);
    root.querySelector(".duel-count").textContent=total+" "+(total===1?"pick":"picks")+" · Results hidden";
    return;
  }
  if(demo && !session.revealed){
    session.local={choice:session.pick ?? d.answer,ply:1};
    session.revealed=true;
  }
  const count=d.moves.map(move=>(ideas.top||[]).find(x=>x.uci===move)?.count||0);
  const right=count[d.answer];
  const verdict=!total?"Answer":right*2===total?"Split decision":right*2>total?"The room found it":"The trap won";
  const summary=total>0&&h("p.quiet.duel-tally",right+" of "+total+" picked "+d.labels[d.answer]+".");
  const atHost={choice:d.choice,ply:step-1};
  const selected=session.local||atHost;
  const {choice,ply}=selected;
  const correct=choice===d.answer;
  const line=d.lines[choice];
  const active=!!act && !!session.local;
  const key=[id,step,d.choice,choice,ply,active,!!act,count];
  const moveTo=(choice,ply,button)=>{
    session.local=choice==null?null:{choice,ply};
    renderDuel(root,scene,act,chat,address,board,demo,director);
    const target=root.querySelector(button);
    if(target&&!target.disabled)target.focus({preventScroll:true});
    else root.querySelector(".duel-result button[aria-pressed=true]")?.focus({preventScroll:true});
  };
  // A new frame carries a fresh on-air position even if the viewer is paused.
  // Include that position in the signature so Follow host never uses a stale frame.
  const focus=root.contains(document.activeElement)?document.activeElement.dataset.focus:null;
  const built=region(root,key,()=>{
    const game=replay(line.slice(0,ply),scene.startFen);
    const san=game.history();
    const ending=game.isCheckmate()?"Checkmate":game.isStalemate()?"Stalemate":game.isInsufficientMaterial()?"Draw":null;
    const label=ply?san.join("  "):"Starting position";
    const caption=(correct?"Answer. ":"Trap. ")+san.map(spoken).join(". ")+(ending?". "+ending:"")+".";
    display(game.fen(),line[ply-1]||null,caption);
    const heading=h("p.kicker","Counterplay · "+verdict);
    if(!act) {
      return [heading,h("h2",(correct?"Answer · ":"Trap · ")+d.labels[choice]),
        h("p",correct?scene.thought:d.why),
        ply>0&&h("p.code",label,ending?"  ·  "+ending:""),
        h("div.duel-trap",h("strong",correct?d.trap:"Answer · "+d.labels[d.answer]),h("p",correct?d.why:scene.thought)),
        summary];
    }
    const switches=d.labels.map((value,i)=>h("button",{
      type:"button","aria-pressed":String(i===choice),"data-focus":"line"+i,
      onclick:()=>moveTo(i,Math.min(Math.max(1,ply),d.lines[i].length),'[data-focus=line'+i+']')},
      h("small",(i===d.answer?"Answer":"Trap")+(session.pick===i?" · You":"")),
      h("strong",value),h("span",count[i]+" "+(count[i]===1?"pick":"picks"))));
    const stepButton=(dir,disabled)=>h("button",{type:"button","data-focus":dir<0?"prev":"next",
      disabled, "aria-label":dir<0?"Previous move":"Next move",
      onclick:()=>moveTo(choice,ply+dir,dir<0?"[data-focus=prev]":"[data-focus=next]")},dir<0?"←":"→");
    return [heading,h("h2.duel-review",scene.title.replace(/^Counterplay · /,"")),
      h(".duel-result",{role:"group","aria-label":"Compare the two moves"},switches),
      h(".duel-step",stepButton(-1,ply===0),h("span",{role:"status","aria-label":caption},label),stepButton(1,ply===line.length)),
      h(".duel-why"+(correct?"":".duel-trap"),ending&&h("strong",ending+". "),correct?scene.thought:d.why),
      summary,director,
      h(".duel-foot",!demo&&(active?h("button",{"data-focus":"follow",onclick:()=>moveTo(null,0,'[data-focus=line'+d.choice+']')},"Follow host ↗"):h("small","Following host")),
        !demo&&!scene.more&&h("a",{href:"./counterplay",target:"_blank",rel:"noopener"},"Try a fresh position ↗"))];
  });
  if(built && focus)root.querySelector('[data-focus="'+focus+'"]')?.focus({preventScroll:true});
}
