import assert from "node:assert/strict";
import test from "node:test";
import { exhibition } from "../demo/roster.js";

globalThis.document={documentElement:{dataset:{}}};
const {threadPath,threadBrief}=await import("../public/js/thread.js");
delete globalThis.document;

const frames=exhibition(1000);
const brief=(v,saved)=>threadBrief(v,threadPath(v,saved).at(-1));

test("A private catch-up follows confirmed handoffs and rewinds in a thousand-seat field",()=>{
  const saved=[3,1];
  assert.match(brief(frames[0],saved).text,/Wave 01 · One heart left/);
  assert.match(brief(frames[1],[3]).text,/Wave 02 · Last heart lost/);
  assert.match(brief(frames[1],saved).text,/Carried in wave 02/);
  assert.equal(brief(frames.at(-1),saved).text,"Champion");
  assert.doesNotMatch(JSON.stringify(brief(frames[0],saved)),/Carried|lost|02|Champion/);
  assert.equal(brief(frames[0],[1001]),null);
  assert.equal(brief({...frames[1],stopped:true},[3]).text,"Event closed");
});

test("A paired seat can recover the published board during a held wave without seeing the result",()=>{
  const v=structuredClone(frames[1]);
  v.seats=frames[0].seats;
  for(const m of v.bracket)if(m.wave===2){m.status="playing";m.winner=null}
  const current=brief(v,[3,1]);
  assert.equal(current.text,"Wave 01 · One heart left");
  assert.equal(current.pairing,"Wave 02 · Board H0751 · vs seat 01");
  assert.equal(brief({...v,phase:"intermission"},[3,1]).pairing,"");
  const rest={...v,bracket:v.bracket.filter(m=>m.wave===1)};
  assert.equal(brief(rest,[3,1]).pairing,"");
  const closed=structuredClone(frames[1]);
  closed.bracket.find(m=>m.node==="H0751").note="Advanced";
  assert.equal(brief(closed,[3,1]).text,"Run complete");
});

test("An opt-out never appears as an alias in the shortcut and a pass never creates a handoff",()=>{
  const released=structuredClone(frames[1]);
  released.seats[0].noSpotlight=true;
  assert.equal(brief(released,[3,1]).text,"Carried in wave 02");
  assert.doesNotMatch(JSON.stringify(brief(released,[3,1])),/Raja/);
  released.bracket.find(m=>m.node==="H0751").note="Advanced";
  assert.equal(threadPath(released,[3,1]).length,1);
});

test("Older replays remain isolated from any future pairing supplied by mistake",()=>{
  const mixed={...frames[0],bracket:frames[1].bracket};
  const path=threadPath(mixed,[3,1]);
  assert.equal(path.length,1);
  assert.equal(path[0].stops.length,1);
  assert.equal(path[0].carry,null);
});
