/** Resume a real intermission on an isolated local server. Exercise the
 * producer, overlay, phone audience and offline file without Twitch. */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { Store } from "../server/store.js";
import { publicView } from "../core/views.js";
import { Sim } from "./helpers.js";
import { boot } from "./server.helpers.js";

const dir=mkdtempSync(join(tmpdir(),"red-thread-"));
const errors=[];
let browser,svc;
try {
  const sim=new Sim({size:100,pilot:true,initialEntry:"invite"});
  sim.state.name='The Hundred';
  sim.draw();
  for(const n of [1,2]){
    sim.start();
    const games=sim.games("running");
    for (const g of games){
      sim.play(g.id,["f2f3","e7e5","g2g4","d8h4"],0);
      if(n===2 && games.indexOf(g)<2){
        for(const seat of [g.w,g.b])sim.as(seat,{type:"consent",node:g.node,yes:true});
        sim.as(g.b,{type:"moment",node:g.node,game:g.id,ply:3});
      }
    }
    sim.next();
  }
  assert.equal(sim.state.phase,"intermission");
  const slot=sim.state.recap.survivors[0];
  sim.host({type:"featureThread",slot});
  const store=new Store(join(dir,"arena.sqlite"));
  store.commit({state:sim.state,events:sim.log,seq:0,actor:"system",fresh:true});
  store.close();
  svc=await boot({ARENA_SIZE:"100",ARENA_ENTRY:"invite",ARENA_PILOT:"1",ARENA_SPEED:"1"},dir);
  browser=await chromium.launch(process.env.CHROME?{executablePath:process.env.CHROME}:{channel:"chrome"});
  const page=async(path,width,height)=>{
    const p=await browser.newPage({viewport:{width,height}});
    p.on("pageerror",e=>errors.push(e.message));
    p.setDefaultTimeout(6500);
    await p.goto(path.startsWith("file:")?path:svc.base+path);
    await p.evaluate(()=>document.fonts.ready);
    return p;
  };
  const shot=async(p,file)=>process.env.SHOTS&&p.screenshot({path:join(process.env.SHOTS,file+".png"),animations:"disabled"});
  const fits=async(p)=>assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,"width "+p.viewportSize().width);
  const obs=await page("/overlay",1920,1080);
  await obs.waitForSelector(".sh-plate");
  assert.equal(await obs.locator(".sh-grid span").count(),25);
  assert.match(await obs.innerText(".sh-route"),/lost the opener/i);
  assert.doesNotMatch(await obs.innerText("body"),/Player \d|!seat|!thread/);
  await shot(obs,"wave-two-obs");
  for (const theme of ["redlight","washi","hours","palace","neon"]){
    await obs.evaluate(t=>{document.documentElement.dataset.palette=t;},theme);
    await obs.evaluate(()=>document.fonts.ready);
    assert.ok(await obs.evaluate(()=>document.querySelector("#roll").getBoundingClientRect().bottom<=innerHeight&&
      [...document.querySelectorAll(".sh-plate,.sh-copy,.sh-right")].every(e=>e.scrollHeight<=e.clientHeight+1&&e.scrollWidth<=e.clientWidth+1)),theme+" OBS crop");
  }
  const room=await page("/",390,844);
  await room.waitForSelector(".sh-grid button");
  await room.click(".sh-grid button[data-number='"+slot+"']");
  await room.click(".rt-tie");
  await room.locator(".sh-plate").scrollIntoViewIfNeeded();
  await shot(room,"wave-two-mobile");
  for(const w of [320,375,390,820,1120]){
    await room.setViewportSize({width:w,height:860});
    await fits(room);
  }
  const host=await page("/host#host-key",1280,980);
  await host.waitForSelector(".desk-recap");
  await host.selectOption("#offers-filter","match");
  for(const input of await host.locator("input[name=opt]").all())await input.check();
  await host.click("button:has-text('Open Encore vote')");
  await room.waitForSelector("#vote-2");
  assert.equal(await host.isDisabled("#reveal-1"),true);
  await room.click("#vote-2");
  await host.waitForSelector("#reveal-2:enabled");
  assert.equal(await host.isDisabled("#reveal-1"),true);
  await host.click("#reveal-2");
  await obs.waitForSelector(".stage :text('Room Encore')");
  await host.click(".desk-recap button");
  await obs.waitForSelector(".sh-plate:visible");
  await host.setViewportSize({width:390,height:844});
  await fits(host);
  // Check the second size and the on-air transition with real projections,
  // including wider seat numbers. No WebSocket is needed on this page.
  const extra=new Sim({size:128,pilot:true});
  extra.draw();
  const fixture=await page("/rules",1920,1080);
  await fixture.addStyleTag({url:"/field.css"});
  await fixture.addStyleTag({url:"/payoff.css"});
  await fixture.evaluate(()=>{
    document.body.className="air";
    document.body.innerHTML='<main id="air"><h1 id="name">The Hundred</h1><div id="ring"></div><p id="roll">Follow the field</p></main>';
  });
  for (const wave of [1,2]){
    extra.start();
    const games=extra.games("running");
    const first=games.find(g=>extra.state.draw.order.indexOf(g.b)>98)||games[0];
    for (const game of games) extra.as(game.b,{type:"resign",game:game.id});
    extra.next();
    if (wave===1)extra.host({type:"featureThread",slot:extra.state.draw.order.indexOf(first.b)+1});
    const view=publicView(extra.state);
    await fixture.evaluate(async({v,now})=>{
      const {broadcast}=await import("/js/field.js");
      broadcast(document.querySelector("#ring"),v,now);
      await document.fonts.ready;
    },{v:view,now:extra.now});
    if(wave===1){
      assert.match(await fixture.innerText(".hf-focus"),/lost the opener/);
      await shot(fixture,"last-heart-matchup");
    } else {
      assert.equal(await fixture.locator(".sh-grid span").count(),32);
      assert.ok(await fixture.locator(".sh-grid span").evaluateAll(list=>list.every(el=>el.scrollWidth<=el.clientWidth+1)),"three-digit tiles fit");
      await shot(fixture,"still-here-128");
    }
    assert.ok(await fixture.evaluate(()=>document.querySelector("#roll").getBoundingClientRect().bottom<=innerHeight),"crop with 128 seats");
  }
  const demo=await page(new URL("../dist-demo/Stillpoint-Hundred.html#thread",import.meta.url).href,1280,1020);
  await demo.waitForSelector(".sh-grid button");
  await shot(demo,"wave-two-demo");
  await demo.click("[aria-label='Wave 1']");
  await demo.click(".hf-grid button[aria-label^='03 ']");
  await demo.click(".rt-tie");
  await demo.click("[aria-label='Wave 2']");
  await demo.click(".rt-carry");
  await demo.click("[aria-label='Wave 12']");
  assert.match(await demo.innerText(".rt-thread"),/crown/i);
  await demo.reload();
  await demo.waitForSelector(".rt-release");
  await fits(demo);
  await demo.click("#home");
  await demo.setViewportSize({width:320,height:742});
  await fits(demo);
  await demo.click("#thread-cue");
  await demo.waitForSelector(".sh-grid button");
  await fits(demo);
  assert.deepEqual(errors,[]);
  console.log("Saved pilot, 25 and 32 comeback seats, 5 overlay palettes, 320px–1280px, Encore winner, replay, offline carry through crown and reload passed.");
} finally {
  await browser?.close();
  await svc?.stop();
  rmSync(dir,{recursive:true,force:true});
}
