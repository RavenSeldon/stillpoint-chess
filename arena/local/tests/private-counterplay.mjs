import assert from "node:assert/strict";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";

const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||"playwright");

for(const [engine,opts] of [[chromium,{executablePath:process.env.CHROME||undefined}],...(process.env.CHECK_WEBKIT ? [[webkit,{}]] : [])]){
 const b=await engine.launch({headless:true,...opts});
 try{
 for(const wide of [false,true]){
 const errors=[];
 const p=await b.newPage({viewport:wide?{width:1140,height:790}:{width:375,height:812},reducedMotion:"reduce",offline:true});
 p.setDefaultTimeout(2800);
 p.on("pageerror",e=>errors.push(e.message));
 p.on("requestfailed",r=>errors.push(r.url().slice(0,80)));
 await p.goto(pathToFileURL(resolve("dist-demo/Counterplay.html")).href);
 const get=s=>p.locator(s);
 const press=s=>p.locator("#moves button").filter({hasText:s}).click();
 const move=async uci=>{
   for(const sq of [uci.slice(0,2),uci.slice(2)])await get('[data-sq="'+sq+'"]').click();
 };
 const lines=[["g3g7"],["e6e8"],["g3c7","f1g2"],["b3h3","h3g2"],["b3b1","b1e1"]];
 await get("#moves button").first().waitFor();
 await p.evaluate(()=>document.fonts.ready);
 if(process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+"/private-"+(wide?"full":"small")+".png",fullPage:true});
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 const man=sq=>get('[data-sq="'+sq+'"]').getAttribute("data-man");
 const grab=async name=>{if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+"/"+name+"-"+(wide?"wide":"phone")+".png",fullPage:true});};
 await press("Qg8");
 assert.equal(await man("g8"),"wq");
 await press("Show reply");
 assert.equal(await man("g8"),"bk");
 await grab("escape");
 await get("#line [aria-current]").press("ArrowLeft");
 assert.equal(await man("g8"),"wq");
 await get("#line [aria-current]").press("ArrowRight");
 assert.equal(await man("g8"),"bk");
 await press("See the line");
 assert.equal(await man("g7"),"wq");
 await get("#feedback button").click();
 assert.equal(await man("g8"),"bk");
 await press("See the line"); await press("Retry");
 await get("#hint").click(); assert.match(await get("#feedback").innerText(),/queen/i);
 await press("Qg7");
 await get("#line button").first().click();
 assert.equal(await man("g3"),"wq");
 await press("Next move");
 assert.equal(await man("g7"),"wq");
 await press("Next position");
 for(const [i,line] of [["Re8"],["Qc7","Bg2"],["Qxh3","Qxg2"],["Rb1","Rxe1"]].entries()) {
   for(const [j,label] of line.entries()){
     await press(label);
     if(!j && line.length>1) {
       await press("Show reply");
       assert.equal(await get("#title").innerText(),"Finish it.");
     }
   }
   assert.match(await get("#line").innerText(),/#/);
   await press(i===3?"See your run":"Next position");
 }
 assert.equal(await get("#title").innerText(),"5 of 5 solved.");
 assert.match(await get("#ask").innerText(),/4 on the first try/);
 await press("Race yourself");await move("g3g8");await press("Restart race");
 for(const line of lines){
   for(const uci of line)await move(uci);
 }
 assert.match(await get("#title").innerText(),/seconds/);
 await press("Play again");await get("#option").click();assert.equal(await get("#moves button").count(),0);
 await get('[data-sq="g3"]').focus();for (const key of ["Enter","ArrowUp","ArrowUp","ArrowUp","ArrowUp","Enter"])await p.keyboard.press(key);
 assert.match(await get("#line").innerText(),/Qg7#/);
 await press("Next position");
 {
   await get("#option").click();await press("Rf6"); await press("Show reply"); assert.equal(await man("g8"),"bk"); await press("Try again");
   await get("#skip").click();
   for (const [first,wrong,firstReply,second,reply,end] of [
     ["Qc7","Qb8","b8","Qb8","b8","Bg2"],
     ["Qxh3","Rxg2","g2","Rxg2","f1","Qxg2"],
     ["Rb1","Rxh2","h2","Ke4","g2","Rxe1"]]){
     await press(wrong);await press("Show reply");assert.match(await man(firstReply),/k$/);
     await press("Try again");await press(first);
     await get("#line button").first().click();await press("Next move");await press("Show reply");
     await press(second);await press("Show reply");assert.match(await man(reply),/k$/);
     await grab("second");
     await press("Retry finish");assert.equal(await get("#title").innerText(),"Finish it.");
     await press(second);await press("Show reply");await press("See the line");
     await press("Next move");await press("Next move");
     assert.match(await get("#line").innerText(),/#/);
     await get("#feedback button").click();await press("Retry finish");
     await press(end);
     if(end==="Rxe1")await press("See your run");else await press("Next position");
   }
   assert.equal(await get("#title").innerText(),"4 of 5 solved.");
   assert.match(await get("#ask").innerText(),/1 on the first try/);
   await press("Play again");
 }
 await get("#prefs summary").click();
 await get("#c-coords").uncheck(); assert(await p.evaluate(()=>document.body.classList.contains("no-coords")));
 await get("#c-coords").check();
 for(const theme of ["washi","neon","hours","palace","redlight"]){
   await p.locator("label.theme").filter({has:p.locator("#c-theme-"+theme)}).click();
   assert.equal(await get("html").getAttribute("data-palette"),theme);
 }
 await get("#c-large").check();
 await p.setViewportSize({width:320,height:640});
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 assert.deepEqual(errors,[]);
 console.log("PASS",engine.name(),wide?"desktop":"phone","stepped defence and mate, comparison, no-click race transitions, scoring, keyboard, themes, large text");
 await p.close();
 }
 }finally{await b.close()}
}
