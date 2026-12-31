/**
 * Two operational waves with synthetic players. Run in arena/ with
 * node scripts/playtest.js > playtest-report.json
 * Uses a fresh, private loopback service. Never reads a live room, keys or channel.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as pause } from "node:timers/promises";
import { STUDIES } from "../core/studies.js";
import { replay } from "../core/chess.js";
import { boot } from "../tests/server.helpers.js";
import { Client, jar, post, until } from "./bots.js";

const size = 100, viewers = 9, speed = 15;
const svc = await boot({
  ARENA_SIZE:String(size), ARENA_ENTRY:"invite", ARENA_SPEED:String(speed),
  ARENA_ADULTS_ONLY:"true", PUBLIC_ORIGIN:"", TWITCH_CLIENT_SECRET:"",
});
const peers = new Set(), players = new Map();
const privateNote = "Private rehearsal question " + randomUUID();
let problem, audienceFrames = 0, stageUpdates = 0, progressUpdates = 0, threadUpdates = 0;
function check() {
  if (problem) throw problem;
  assert.equal(svc.p.exitCode, null, "temporary service stopped");
}
const wait = (name, fn) => until(() => { check(); return fn(); }, 25000, name);
const report = text => console.error("  ok", text);
function connect(kind, cookie, compact=false) {
  const c = new Client(svc.base, compact ? "watch&stage=1" : kind, cookie, { onView(v) {
    if (kind !== "watch") return;
    audienceFrames++;
    const text = JSON.stringify(v);
    if (text.includes(privateNote) ||
        (v.stage.mode==="moment" && v.stage.step<2 && (v.stage.sans.length || v.stage.ideas.top !== null)) ||
        /"(?:moves|clock|board|connectedSeats|present|grace|graceUntil|hold|calls|outcome|challenge|questioned|pollKeys|pgn|consent|moments|ready)"\s*:/.test(text) ||
        v.bracket.some(m => m.status !== "sealed" && (m.winner !== null || m.note !== null)) ||
        (v.phase==="running" && v.wave<=2 && (v.boards!==50 || v.seats.some(s=>!s.playing) ||
         v.seats.filter(s=>s.hearts===2).length!==(v.wave===1?100:50) ||
         v.bracket.some(m=>m.wave===v.wave && m.status!=="playing") || v.recap?.wave===v.wave))) {
      problem ??= new Error("An audience frame disclosed a private field or unconfirmed winner");
    }
  }});
  // Apply the same patch as public/js/net.js. Keep one full-view spectator
  // alongside these clients so both protocols must agree on every reveal.
  if (compact) c.ws.on("message", raw => {
    const patch = JSON.parse(raw);
    if (patch.t === "stage") stageUpdates++;
    else if (patch.t === "progress") progressUpdates++;
    else if (patch.t === "thread") threadUpdates++;
    else return;
    c.view = { ...c.view, [patch.t]:patch[patch.t] };
    c.onView(c.view);
  });
  peers.add(c);
  c.ws.once("close", () => {
    if (!c.closed) problem ??= new Error("Unexpected " + kind + " socket loss");
  });
  return c;
}
async function send(c, cmd, id, expectOk=true) {
  check();
  let timer;
  try {
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("No response to " + cmd.type)), 6000);
    });
    const result = await Promise.race([c.send(cmd, id), timeout]);
    assert.equal(result.ok, expectOk, cmd.type + " unexpected response " + result.code);
    return result;
  } finally { clearTimeout(timer); }
}
async function staff(role) {
  const res = await post(svc.base, "/api/staff", {key:role+"-key"});
  assert.ok(res.ok, role + " could not sign in");
  return connect("desk", jar(res));
}
async function rehearsal() {
  const [host, arbiter] = await Promise.all([staff("host"),staff("arbiter")]);
  const audience = await Promise.all(Array.from({length:viewers}, async (_,i) => {
    const res = await fetch(svc.base+"/");
    assert.ok(res.ok);
    await res.arrayBuffer();
    return connect("watch", jar(res), i>0);
  }));
  const everyone = fn => audience.every(p => p.view && fn(p.view));
  const {codes} = await send(host, {type:"invites",count:size});
  assert.equal(new Set(codes).size,size);
  // A watch party or college chess club may share an address. Use genuine
  // single-use codes from the desk and no address overrides.
  const enter = (alias,code) => post(svc.base, "/api/join", {alias, code, adult:true, rules:true});
  const admit = async index => {
    const alias = "Guest "+(index+1);
    const r = await enter(alias,codes[index]);
    const result = await r.json();
    assert.ok(r.ok, "Shared-address invitation failed for " + alias + " (" + (result.code || r.status) + ")");
    const player = connect("player",jar(r));
    players.set(alias,player);
    await send(player,{type:"ready"});
  };
  // Reuse a code before the shared-address throttle could mask a bug.
  await admit(0);
  const duplicate = await enter("Duplicate guest",codes[0]);
  assert.equal((await duplicate.json()).code,"invite");
  for (let i=1;i<size;i+=10) {
    await Promise.all(codes.slice(i,i+10).map((_,k)=>admit(i+k)));
  }
  await wait("100 ready players",()=>host.view?.people.filter(s=>s.ready).length === size);
  await send(host,{type:"draw",phrase:"one hundred"});
  await wait("opening draw",()=>host.view.wave===1 && host.view.desk.length===50 && everyone(v=>v.seats.length===size));
  const games = host.view.desk.map(({node,game})=>({node, ...game}));
  const seats = g=>[players.get(g.white),players.get(g.black)];
  const sameBoard = (g,status)=>seats(g).every(p=>p?.view?.board?.id===g.id && p.view.board.status===status);
  assert.equal(new Set(games.flatMap(seats)).size,size);
  await wait("both seats on fifty boards",()=>games.every(g=>sameBoard(g,"checkin")));
  const [appeal,late,dropped,other] = games;
  await Promise.all(games.flatMap(g=>seats(g).slice(0,g===late?1:2).map(p=>send(p,{type:"ready",game:g.id}))));
  report("100 separate player sessions on one IP, 50 boards, 99 check-ins");

  const round = audience[0].view.thread.round;
  await send(audience[0],{type:"featureThread",slot:42},undefined,false);
  await send(audience[0],{type:"thread",slot:42,round:"stale"},undefined,false);
  await Promise.all(audience.map((p,i)=>send(p,{type:"thread",slot:i===0?17:42,round})));
  await send(audience[0],{type:"thread",slot:42,round});
  await wait("one nomination per viewer",()=>everyone(v=>v.thread.slot===42 && v.thread.count===9 && v.thread.total===9));
  assert.ok(threadUpdates>=viewers-1);
  report("9 Red Thread nominations, one change, stale ballot and viewer pin declined");

  // Use an added study when available, otherwise the supplied mate in two.
  const key = Object.keys(STUDIES).find(k=>!["a","b","c","d"].includes(k)) ?? "d";
  const study = STUDIES[key], pick = "study:"+key;
  await send(host,{type:"stage",mode:"vote",options:["study:c",pick]});
  await wait("viewer poll",()=>everyone(v=>v.stage.mode==="vote"));
  await Promise.all(audience.map((p,i)=>send(p,{type:"vote",n:i<3?1:2,stageId:p.view.stage.id})));
  await wait("consistent ballot",()=>everyone(v=>String(v.stage.votes)==="3,6") && String(host.view.stage.votes)==="3,6");
  await send(host,{type:"stage",mode:"moment",key:pick});
  await wait("selected study",()=>everyone(v=>v.stage.title===study.title && v.stage.step===0));
  const idea = replay(study.line.slice(0,1),study.fen).history()[0];
  await Promise.all(audience.slice(0,4).map(p=>send(p,{type:"idea",text:idea,stageId:p.view.stage.id})));
  await wait("four hidden ideas",()=>everyone(v=>v.stage.ideas?.count===4 && v.stage.ideas.top===null));
  await send(host,{type:"stage", mode:"next"});
  await wait("clue without moves",()=>everyone(v=>v.stage.thought && !v.stage.sans.length && v.stage.ideas.top===null));
  await send(host,{type:"stage",mode:"next"});
  await wait("legal reveal",()=>everyone(v=>v.stage.sans[0]===idea && v.stage.ideas.top?.[0]?.count===4));
  assert.ok(stageUpdates>=viewers-1, "Expected the browser's stage-only protocol");
  report("9 spectator ballots, 4 private ideas, clue and legal reveal");

  await wait("late player in grace while another game runs",()=>seats(late)[1].view.board?.grace && sameBoard(appeal,"running"));
  await send(seats(late)[1],{type:"ready",game:late.id});
  await wait("all games running",()=>games.every(g=>sameBoard(g,"running")));
  report("late check-in recovered during grace while other clocks ran");

  const move = (g, turn, uci, id)=>send(seats(g)[turn%2],{type:"move",game:g.id,turn,uci},id);
  const lost = players.get(dropped.white), retryID = randomUUID();
  await move(dropped,0,"e2e4",retryID);
  lost.closed=true; lost.ws.terminate();
  await move(dropped,1,"c7c5");
  await pause(250);
  const back = connect("player",lost.cookie);
  players.set(dropped.white,back);
  await wait("recovered both plies",()=>back.view?.board?.moves?.length===2);
  assert.equal(back.view.me.id,lost.view.me.id);
  assert.deepEqual(back.view.board.moves,["e2e4","c7c5"]);
  const retry = await move(dropped,0,"e2e4",retryID);
  assert.equal(retry.repeated,true,"A retry must not apply a move twice");
  await move(dropped,2,"g1f3");
  report("same player reconnected, recovered opponent move, retry deduplicated");

  const mate = "e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7".split(" ");
  for (const [turn,uci] of mate.entries()) await move(appeal,turn,uci);
  await send(seats(appeal)[1],{type:"challenge",node:appeal.node,note:privateNote});
  await wait("arbiter receives question",()=>arbiter.view?.desk.some(m=>m.node===appeal.node && m.status==="held"));
  assert.ok(sameBoard(other,"running"));
  await move(other,0,"d2d4");
  const inspected = await send(arbiter,{type:"inspect",node:appeal.node});
  assert.deepEqual(inspected.board.moves,replay(mate).history());
  await send(host,{type:"inspect",node:appeal.node},undefined,false);
  await send(host,{type:"stage",mode:"bracket"});
  await wait("safe audience refresh",()=>everyone(v=>v.stage.mode==="bracket" && v.bracket.find(m=>m.node===appeal.node)?.status==="playing"));
  await send(arbiter,{type:"ruleMatch",node:appeal.node,decision:"uphold",why:"Checkmate verified on the move record."});
  await wait("private ruling",()=>seats(appeal).every(p=>p.view.matches.some(m=>m.node===appeal.node && m.status==="sealed")) &&
    !host.view.desk.some(m=>m.node===appeal.node) && everyone(v=>v.progress?.done===1));
  assert.equal(seats(appeal)[1].view.me.hearts,1);
  assert.ok(everyone(v=>v.seats.every(s=>s.hearts===2) && v.boards===50 && v.recap===null));
  assert.ok(progressUpdates>=viewers-1);
  assert.ok(sameBoard(other,"running"));
  await move(other,1,"d7d5");
  report("disputed mate inspected privately and upheld while other boards kept playing");

  // Short scripted finishes for the rest of the room. Two partially played
  // boards resign. The remaining 47 boards finish with either colour mating.
  const quiet = games.filter(g=>![appeal,dropped,other].includes(g));
  const blackMate = "f2f3 e7e5 g2g4 d8h4".split(" ");
  await Promise.all(quiet.map(async(g,i)=>{
    const line=i%2?mate:blackMate;
    for (const [turn,uci] of line.entries()) await move(g,turn,uci);
  }));
  await send(seats(dropped)[1],{type:"resign",game:dropped.id});
  await send(seats(other)[0],{type:"resign",game:other.id});
  await wait("second wave",()=>host.view.wave===2 && host.view.desk.length===50 && everyone(v=>v.wave===2));
  const pairs=host.view.desk.map(m=>m.game);
  await wait("second wave on every seat",()=>pairs.every(g=>sameBoard(g,"checkin")));
  assert.equal(new Set(pairs.flatMap(seats)).size,size);
  assert.equal(pairs.filter(g=>seats(g).every(p=>p.view.me.hearts===1)).length,25);
  assert.equal(pairs.filter(g=>seats(g).every(p=>p.view.me.hearts===2)).length,25);
  assert.ok(everyone(v=>v.seats.filter(s=>s.hearts===1).length===50 && v.seats.filter(s=>s.hearts===2).length===50));
  assert.ok(everyone(v=>v.thread.round===round && v.thread.count===9 && v.recap.wave===1 && v.recap.hit===50 &&
    v.bracket.find(m=>m.node===appeal.node)?.winner===seats(appeal)[0].view.me.id));
  assert.equal(host.view.id,back.view.id);
  report("50 results released together, 100 players assigned to 50 wave-two boards");

  await Promise.all(pairs.flatMap(g=>seats(g).map(p=>send(p,{type:"ready",game:g.id}))));
  await send(host,{type:"featureThread",slot:42});
  await wait("host selection",()=>everyone(v=>v.featuredSlot===42));
  await wait("wave two running",()=>pairs.every(g=>sameBoard(g,"running")));
  const lastHeart = pairs.filter(g=>seats(g)[0].view.me.hearts===1);
  const offered = lastHeart.slice(0,2);
  const options = [];
  await Promise.all(pairs.map(async(g,i)=>{
    const line = i%2 ? mate : blackMate;
    for (const [turn,uci] of line.entries()) await move(g,turn,uci);
  }));
  for (const g of offered) {
    const node = seats(g)[0].view.matches.find(m=>m.wave===2).node;
    const owner = seats(g)[0];
    await Promise.all(seats(g).map(p=>send(p,{type:"consent",node,yes:true})));
    await send(owner,{type:"moment",node,game:g.id,ply:pairs.indexOf(g)%2?mate.length-1:blackMate.length-1});
    options.push(node+":"+owner.view.me.id);
  }
  await wait("wave two release",()=>host.view.recap?.wave===2 && everyone(v=>v.recap?.wave===2));
  const expected = lastHeart.map(g=>seats(g)[pairs.indexOf(g)%2?0:1].view.me.id).sort();
  for (const {view:v} of audience) {
    const r=v.recap;
    assert.deepEqual([r.hit,r.out,r.left,r.comeback.run],[25,25,75,1]);
    assert.deepEqual(r.survivors.map(n=>v.seats[n-1].id).sort(),expected);
    assert.equal(v.bracket.filter(m=>m.wave===2 && m.status==="sealed").length,50);
  }
  report("all 25 last-heart winners match the players who actually delivered mate");
  await send(host,{type:"replayThread",wave:1},undefined,false);
  await send(host,{type:"replayThread",wave:2});
  await wait("replay",()=>everyone(v=>v.replayAt && v.stage.mode==="bracket"));
  await send(host,{type:"stage",mode:"vote",options,encore:true});
  await wait("encore",()=>everyone(v=>v.stage.encore && v.stage.mode==="vote"));
  const pollId=audience[0].view.stage.id;
  await send(host,{type:"stage",mode:"moment",key:options[1],pollId,encore:true},undefined,false);
  await Promise.all(audience.map((p,i)=>send(p,{type:"vote",n:i<3?1:2,stageId:pollId})));
  await wait("encore votes",()=>everyone(v=>String(v.stage.votes)==="3,6"));
  await send(host,{type:"stage",mode:"moment",key:options[0],pollId,encore:true},undefined,false);
  await send(host,{type:"stage",mode:"moment",key:options[1],pollId:"stale",encore:true},undefined,false);
  await send(host,{type:"stage",mode:"moment",key:options[1],pollId,encore:true});
  await wait("winning position",()=>everyone(v=>v.stage.mode==="moment" && v.stage.encore && v.stage.step===0));
  await send(seats(offered[1])[1],{type:"consent",node:options[1].split(":")[0],yes:false});
  await wait("withdrawal clears encore",()=>everyone(v=>v.stage.mode==="bracket"));
  report("wave-two replay, two consented moments, winning vote and immediate withdrawal");
  const db = new DatabaseSync(join(svc.dir,"arena.sqlite"),{readOnly:true});
  try {
    const counts = Object.fromEntries(db.prepare("SELECT type, COUNT(*) AS n FROM log GROUP BY type").all().map(row=>[row.type,row.n]));
    for (const type of ["match.challenged","arbiter.inspected","ruling.match"]) assert.equal(counts[type],1);
    assert.equal(counts["match.sealed"],100);
    const plies = games=>games.reduce((n,_,i)=>n+(i%2?mate:blackMate).length,0);
    assert.equal(counts["game.move"],mate.length+3+2+plies(quiet)+plies(pairs));
  } finally { db.close(); }
  check();
  report("100 results sealed exactly once");
  return {
    result:"pass", kind:"Disposable loopback rehearsal with synthetic clients", node:process.version, speed,
    players:size, invitationAddresses:1, reusedInviteRefused:true, spectators:viewers, staff:2,
    openingBoards:games.length, lateCheckInRecovered:true, reconnectedSeats:1, duplicateMoveIgnored:true,
    activeBoardContinuedDuringAppeal:true, upheldAppeals:1, hostInspectionDenied:true,
    study:study.title, votes:[3,6], hiddenIdeasRevealed:4, audienceFramesChecked:audienceFrames, stageUpdates,
    monitoredPrivateFieldsDetected:false, sealedResults:100, nextWaveBoards:pairs.length, progressUpdates, threadUpdates,
    threadNominations:9, lastHeartWinners:25, waveTwoRemaining:75, encoreVotes:[3,6], encoreWithdrawal:true,
    nextWaveHearts:{one:50,two:50}, unexpectedDisconnects:0,
    limits:"Accelerated, scripted chess and web voting. No live Twitch, WAN, browser rendering or human participants."
  };
}

try { console.log(JSON.stringify(await rehearsal(),null,2)); }
finally {
  for(const peer of peers) peer.close();
  if(svc.p.exitCode===null && svc.p.signalCode===null) await svc.stop();
  rmSync(svc.dir,{recursive:true,force:true}); // freshly allocated by boot() for this run only
}
