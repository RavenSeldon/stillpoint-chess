import { Chess } from "chess.js";
import assert from "node:assert/strict";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
const {chromium,webkit,firefox}=await import(process.env.PLAYWRIGHT_MODULE||"playwright");
const engines = process.env.CHECK_FIREFOX ? [firefox] : [chromium,...(process.env.CHECK_WEBKIT?[webkit]:[])];
const entry=pathToFileURL(resolve("dist-demo/Stillpoint-Thousand.html")).href;
for (const engine of engines) {
 const browser=await engine.launch();
 try {
  const page=await browser.newPage({offline:true,reducedMotion:"reduce",viewport:{width:1440,height:900}});
  page.setDefaultTimeout(5400);
  const errors=[];
  page.on("request",r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
  page.on("pageerror",e=>{console.error(e);errors.push(e.message)});
  const loc=s=>page.locator(s);
  const click=s=>loc(s).click();
  const room=async s=>{await click("#tab-"+s);await loc("#"+s).waitFor()};
  const snap=async name=>{
    await page.evaluate(()=>document.fonts.ready);
    if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+"/"+engine.name()+"-"+name+".png"});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name);
  };
  await page.goto(entry);
  await loc("#players .runner").first().waitFor();
  assert.equal(await loc("html").getAttribute("data-palette"),"grove");
  for(const width of [320,390,768,1024,1440]){
    await page.setViewportSize({width,height:width<500?844:900});
    await snap("lobby"+width);
    await click("#tab-blitz");await snap("blitz"+width);
    await click("#tab-dojo");await snap("dojo"+width);
    await click("#tab-lobby");
  }
  await click("#spark"); await snap("guide");
  await loc(".guide-options button").first().click();await snap("guide-step");
  await click(".guide-body .primary");await loc("#dojo-line").waitFor();
  assert.equal(await loc("#dojo-line option").count(),6);
  for(const [id,from,to] of [
    ["ruy","a4","c6"],["queens","c4","d5"],["sicilian","a6","b5"],
    ["caro","f5","e4"],["french","b6","b2"],["italian","c4","f7"]
  ]){
    await loc("#dojo-line").selectOption(id);
    let i=0;
    while(!await loc("#dojo-trace").isVisible() && i++<10)await click("#dojo-next");
    const game=new Chess();
    game.loadPgn(await loc(".dj-score").textContent());
    assert(game.attackers(to,game.get(from).color).includes(from), id);
    await click("#dojo-trace");
    assert.equal(await loc(".dj-ray circle").count(),4);
    if(id==="italian"||id==="french")await snap("trace-"+id);
  }
  assert.match(await loc(".dj-note").innerText(),/f7/);
  await click("#dojo-recall");assert.equal(await loc(".dj-ray").count(),0);await click("#dojo-hint");
  await loc("#dojo-typed").fill("e2e4");await loc("#dojo-typed").press("Enter");
  assert.match(await loc(".dj-score").textContent(),/e4.*e5/);
  await click("#tab-blitz");
  const workers=[];page.on("worker",w=>workers.push(w));
  await click("#bz-start");await loc("#bz-input").fill("e4");await loc("#bz-input").press("Enter");
  await page.waitForFunction(()=>document.querySelector("#bz-log")?.innerText.trim().split(/\s+/).length>=3);
  assert(workers.length);
  await snap("in-blitz"); await click("#sidus");
  assert.match(await loc(".sidus-panel").innerText(),/How fast/);
  await page.keyboard.press("Escape");
  assert.equal(await loc("#bz-pause").innerText(),"Resume");
  await click("#bz-pause");await room("dojo");
  assert.match(await loc(".dj-score").textContent(),/e4.*e5/);
  await room("blitz");assert.equal(await loc("#bz-pause").innerText(),"Resume");
  await room("lobby");await click("#settings");await snap("comfort");
  await click("#c-large");await click("#c-still");
  await page.setViewportSize({width:320,height:710});
  await snap("comfort320");await page.keyboard.press("Escape");await snap("large320");
  await click("#sidus");await snap("guide320");await page.keyboard.press("Escape");
  await click("#settings");await click("#c-large");await page.keyboard.press("Escape");
  await click("#vote-cue");await snap("vote320");await click("#tab-lobby");
  await click("#enter");await snap("seat320");
  await page.getByRole("button",{name:"4 players",exact:true}).click();
  await click(".signup button.primary");await click("#skip");await loc("#pause-solo").waitFor();
  await click("#pause-solo");await snap("pause");
  await page.getByRole("button",{name:"Back to Arena"}).click();
  await loc("#enter:enabled").waitFor();
  assert.match(await loc("#enter").innerText(),/Back to my seat/);
  await room("blitz");assert.equal(await loc("#bz-pause").innerText(),"Resume");
  await page.reload();await loc("#enter:enabled").waitFor();
  assert.match(await loc("#enter").innerText(),/Back to my seat/);
  await click("#tab-seat");await click("#pause-solo");
  await page.getByRole("button",{name:"Back to Arena"}).click();
  await click(".door.practice");await click("#practice-help");await snap("practice-help");
  await page.keyboard.press("Escape");await click("#lobby");await loc("#enter:enabled").waitFor();
  assert.match(await loc("#enter").innerText(),/Back to my seat/);
  assert.deepEqual(errors,[]);
  console.log("PASS",engine.name(),"offline handoffs, pause, controls, sizes, review, guide, local-only requests");
 }finally{await browser.close()}
}
