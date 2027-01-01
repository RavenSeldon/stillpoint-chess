import { h } from "./ui.js";

// Each entry starts from an intention. The final action navigates, never starts a clock.
export function guide(page,joined,done) {
  const topics = [
    ["dojo","Learn an opening","Dojo","Why does the bishop go to c4?",[
      "Pick Italian Game in Dojo. Choose Next move five times. Stop at Bc4, the white bishop’s move.",
      "Choose Trace c4 → f7. Follow the arrow through d5 and e6 to the pawn on f7. Only the black king guards it.",
      "Choose Recall and play White. Tap e2, then e4. The other side replies for you. Hint shows a piece, then Show move gives its destination."
    ],"Open Dojo"],
    ["blitz","Play one quick game","Blitz","How fast is 3 + 2?",[
      "Each side gets three minutes. Each move you finish adds two seconds to your clock. Pick 5 + 3 for more time.",
      "Choose White, then Play 3+2. You can think until your first move. Tap e2, then e4, or type e4 and choose Move. As Black, choose Start game.",
      "Pause gives you time away. Choose Resume when you’re ready. Save PGN keeps a copy of the moves."
    ],"Open Blitz"],
    [joined?"seat":"enter",joined?"Return to my board":"Enter a tournament","Arena","What happens if I lose?",[
      "You get two hearts. A match loss costs one. Lose both and you can still replay your games. A drawn opener leads to one deciding game.",
      "For a short run pick 4 players. Start tournament checks you in. Your first game starts after 15 seconds, or sooner if you choose Skip wait. Your rival is a computer. Large fields use scripted games on other boards.",
      "Tap a piece, then a square. Pause stops both clocks. At the next wave choose Check in. Open Your games to save moves before New event clears the tournament."
    ],joined?"Return to my board":"Choose my seat"],
    ["thread","Follow a survivor","Red Thread","Can I follow the player who beat mine?",[
      "Watch the scripted replay. In wave 01, search The field for #3. Select Midas, then Tie to seat 03. If you already have a thread, Release clears it.",
      "Choose Next wave. When Midas loses his last heart, Carry to seat 01 lets you follow the winner.",
      "Jump to wave 16. Catch up shows the trail. This story is separate from your own Bracket."
    ],"Open wave 01"],
    ["fan","Break the tie","Counterplay","A pawn can become a queen. Should it?",[
      "In the first position, White’s pawn can step onto b8. Choose Q for a queen or N for a knight. Which one delivers checkmate?",
      "Twelve simulated viewers split six to six. Your vote breaks the tie. Choose Reveal answer.",
      "Switch between Trap and Answer. See whether the black king is in check. If it has no legal move and isn’t in check, that’s a draw."
    ],"Open Counterplay"],
    ["comfort","Make it quieter","Settings","What would make the next move easier?",[
      "The sliders open Settings. Try No motion, Larger text or a different palette. Focus Shield clears the space around your tournament board.",
      "Confirm each move lets you preview before you send. Your clock keeps running until you send the move.",
      "Use the arrow keys to move between squares and Enter to choose. If you prefer a quiet puzzle, try Practice under Off the clock."
    ],"Open settings"]
  ];
  let selection=null, next=null;
  const panel=h("div.guide-body");
  const title=h("h2#guide-title",{tabIndex:-1});
  const back=h("button.guide-back",{onclick:()=>render(null)},"← All topics");
  const badge=h("p.kicker","Sīdus guide");
  const close=h("button.guide-close",{"aria-label":"Close guide",onclick:()=>box.close()},"×");
  const box=h("dialog.sidus-panel",{"aria-labelledby":"guide-title",onclose:()=>{box.remove();done(next);}},
    h(".guide-bar",badge,back,close),title,panel);
  function render(i){
    const topic=topics[i];
    back.hidden=!topic; badge.hidden=!!topic;
    box.dataset.art=topic?.[0]||"home";
    if(!topic){
      title.textContent="What do you feel like?";
      panel.replaceChildren(h("p.guide-intro","Just you and this device. Pick one thing to try."),
        h("div.guide-options",topics.map(([,name,where],n)=>h("button",{onclick:()=>{selection=n;render(n);}},h("span",name),h("small",where),h("i",{"aria-hidden":"true"},"→")))));
    }else{
      const [target,,where,question,steps,action]=topic;
      title.textContent=question;
      panel.replaceChildren(h("p.kicker",where+" · Local play"),
        h("ol",steps.map(step=>h("li",step))),
        h("button.primary",{onclick:()=>{next=target;box.close();}},action+"  →"));
    }
    box.scrollTop=0;
    if(box.open){
      if(topic||selection===null)title.focus({preventScroll:true});
      else panel.querySelectorAll("button")[selection].focus();
    }
  }
  const current=topics.findIndex(([key])=>key===(page==="replay"?"thread":page));
  render(current<0?null:current);
  document.body.append(box);box.showModal();title.focus({preventScroll:true});
}
