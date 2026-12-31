import test from "node:test";
import assert from "node:assert/strict";
import { Sim, REPEAT } from "./helpers.js";
import { BRACKETS } from "../core/bracket.js";
import { dispatch, survivors } from "../core/arena.js";
import { checkedMove, boardOutcome } from "../core/chess.js";
import { publicView } from "../core/views.js";
import { fieldReply } from "../server/field-chat.js";
import { exhibition, rivals, miniatures } from "../demo/roster.js";

for (const size of [100,128]) {
  test(size+" · one route per seat per wave, equal lives, reset and no reset",()=>{
    const bracket=BRACKETS[size];
    assert.equal(bracket.matches.length,2*size-1);
    for(let run=0;run<80;run++){
      const seats=Array.from({length:size},(_,i)=>({index:i,lives:2,played:0}));
      const refs=new Map(seats.map(x=>["S:"+(x.index+1),x]));
      let wave=0,seen=new Set(),random=run+101;
      for(const [node,i,x,y] of bracket.matches){
        if(wave!==i){
          if(wave===1||wave===2)assert.equal(seen.size,size);
          seen=new Set(); wave=i;
        }
        const a=refs.get(x), b=refs.get(y);
        if(node===bracket.reset && run%2===0)break;
        for (const player of [a,b]){
          assert.ok(player?.lives>0);
          assert.ok(!seen.has(player));seen.add(player);player.played++;
        }
        if(node===bracket.final)assert.deepEqual([a.lives,b.lives],[2,1]);
        else assert.equal(a.lives,b.lives);
        random=(Math.imul(random,1664525)+1013904223)>>>0;
        const win=(node===bracket.final ? run%2===0 : random<0x80000000)?a:b;
        const loss=win===a?b:a;
        loss.lives--;
        refs.set("W:"+node,win);refs.set("L:"+node,loss);
      }
      assert.equal(seats.filter(x=>x.lives).length,1);
      assert.ok(seats.every(s=>s.played>=2));
    }
  });
}

test("100 · draw, breaks at 3/6/9, rest slots and unbeaten champion in 198 matches",()=>{
  const sim=new Sim({size:100},112);sim.draw();
  assert.equal(survivors(sim.state).length,100);
  assert.equal(Object.values(sim.state.seats).filter(x=>x.status==="not_drawn").length,12);
  const field=[],breaks=[];
  while(sim.state.phase!=="finished"){
    if(sim.state.phase==="intermission"){breaks.push(sim.state.wave);sim.host({type:"session"});}
    field.push(survivors(sim.state).length);
    sim.start();
    for(const g of sim.games("running")){
      const [a,b]=sim.state.matches[g.node].slots;
      assert.ok(sim.state.seats[a].hearts>=sim.state.seats[b].hearts);
      sim.as(b,{type:"resign",game:g.id});
    }
    assert.ok(sim.next());
    assert.ok(field.length<=12);
  }
  assert.deepEqual(field,[100,100,75,50,32,20,12,7,4,3,2]);
  assert.deepEqual(breaks,[3,6,9]);
  assert.equal(Object.keys(sim.state.matches).length,198);
  assert.equal(sim.state.seats[sim.state.champion].hearts,2);
});

test("100 · server clock, repetition and immutable move path across 50 running boards",()=>{
  const sim=new Sim({size:100}); sim.draw(); sim.start();
  const [g,h]=sim.games("running");
  const before=sim.state, snapshot=structuredClone(before);
  sim.play(g.id,REPEAT);
  assert.equal(sim.state.games[g.id].outcome.reason,"repetition");
  assert.equal(sim.state.games[g.id.slice(0,-1)+"2"].decider,true);
  assert.deepEqual(before,snapshot);
  assert.equal(checkedMove([],"e2e4q"),false);
  assert.equal(checkedMove([],"e2e5"),false);
  assert.throws(()=>dispatch(before,{type:"move",game:h.id,turn:0,uci:"e2e4"},{role:"player",seat:g.w},sim.now),e=>e.code==="seat");
  const next=dispatch(before,{type:"tick"},{role:"system"},h.turnAt+h.clock.w);
  assert.equal(next.state.games[h.id].outcome.reason,"timeout");
  assert.deepEqual(before,snapshot);
});

test("100 · two empty seats and simultaneous absences never create phantom champions",()=>{
  const s=new Sim({size:100});s.draw();
  // Intentionally no check-ins on any of the fifty boards.
  assert.ok(s.next());assert.ok(s.next());assert.ok(s.next());
  assert.equal(s.state.phase,"finished");assert.equal(s.state.champion,null);
});

test("Rehearsal, audience links and miniatures agree with published chess rules",()=>{
  assert.equal(new Set(rivals).size,128);
  for (const moves of miniatures) assert.equal(boardOutcome(moves).reason,"checkmate");
  const frames=exhibition(), end=frames.at(-1);
  assert.equal(end.bracket.length,199);
  assert.equal(end.seats.filter(x=>x.playing).length,1);
  assert.equal(end.seats.find(x=>x.playing).alias,"Raja");
  assert.equal(frames[10].seats.filter(x=>x.hearts===1).length,2);
  const sim=new Sim({size:100});sim.draw();
  const v=publicView(sim.state);
  const text=fieldReply(v,"https://example.test",42);
  assert.ok(text.endsWith("/#seat=e1.42"));
  assert.ok(!text.includes(v.seats[41].alias));
  assert.match(fieldReply(v,"https://example.test"),/100 remain/);
});
