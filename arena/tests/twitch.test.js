import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WebSocketServer } from "ws";
import { boot } from "./server.helpers.js";
import { Client, jar, post, until } from "../scripts/bots.js";
import { Twitch, TWITCH, isLocal, parseChat } from "../server/twitch.js";
import { fieldReply } from "../server/field-chat.js";

test("chat filters", () => {
  const e = { broadcaster_user_id: "1", source_broadcaster_user_id: null };
  assert.equal(isLocal(e, "1"), true, "null source is our own room");
  assert.equal(isLocal({ ...e, source_broadcaster_user_id: "1" }, "1"), true);
  assert.equal(isLocal({ ...e, source_broadcaster_user_id: "2" }, "1"), false, "Shared Chat guest");
  assert.equal(isLocal({ broadcaster_user_id: "1" }, "1"), false, "missing field");
  assert.equal(isLocal({ ...e, broadcaster_user_id: "3" }, "1"), false);
  assert.deepEqual(parseChat(" !2 "), { kind: "vote", n: 2 }); assert.equal(parseChat("!22"), null); assert.equal(parseChat("hello !1"), null);
  assert.deepEqual(parseChat("!seat 042"), {kind:"ask",what:"seat",slot:42});
  assert.equal(parseChat("!seat 129"),null);
  assert.equal(parseChat("!seat someone"),null);
  assert.equal(parseChat("!seat 66 play e4"),null);
  assert.deepEqual(parseChat("!ThReAd 042"), {kind:"thread",slot:42});
  for (const malformed of ["!thread 0", "!thread 129", "!thread 1x", "!thread 42 play e4", "!thread Player"]) {
    assert.equal(parseChat(malformed), null);
  }
  assert.deepEqual(parseChat("!move Nb3"), { kind: "idea", text: "Nb3" });
});

/** A local stand-in written from Twitch's documentation. It is not Twitch. */
async function mockTwitch() {
  const m = { sent: [], subs: [], refreshes: 0, valid: "old", n: 0, sockets: [] };
  const srv = createServer(async (req, res) => {
    let body = ""; for await (const c of req) body += c;
    const out = (code, j) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(j)); };
    const bearer = req.headers.authorization?.split(" ")[1];
    if (req.url === "/id/validate") return bearer === m.valid ? out(200, { user_id: "1", login: "host", scopes:m.scopes }) : out(401, {});
    if (req.url === "/id/token") {
      const f = new URLSearchParams(body);
      if (f.get("grant_type") === "client_credentials") return out(200, { access_token: "app", expires_in: 5000 });
      if (m.revoked || f.get("refresh_token") !== `r${m.refreshes}`) return out(400, { message: "Invalid refresh token" });
      m.refreshes++; m.valid = `new${m.refreshes}`; return out(200, { access_token: m.valid, refresh_token: `r${m.refreshes}` });
    }
    if (req.url === "/api/eventsub/subscriptions") { if (bearer !== m.valid) return out(401, {}); m.subs.push(JSON.parse(body)); return out(202, {}); }
    if (req.url === "/api/chat/messages") { m.sent.push({ bearer, ...JSON.parse(body) }); return out(m.postStatus || 200, { data: [{ is_sent: true, drop_reason: null }] }); }
    out(404, {});
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r)); const port = srv.address().port;
  const wss = new WebSocketServer({ server: srv });
  const msg = (ws, type, payload, id = `d${++m.n}`, timestamp) => ws.send(JSON.stringify({ metadata: { message_id: id, message_type: type, message_timestamp:timestamp }, payload }));
  wss.on("connection", (ws, req) => { m.sockets.push(ws); ws.path = req.url; ws.on("error", () => {}); msg(ws, "session_welcome", { session: { id: `s${m.sockets.length}`, keepalive_timeout_seconds: 10, reconnect_url: null } }); });
  Object.assign(m, {
    env: { TWITCH_ID_URL: `http://127.0.0.1:${port}/id`, TWITCH_API_URL: `http://127.0.0.1:${port}/api`, TWITCH_WS_URL: `ws://127.0.0.1:${port}/ws` },
    chat: (user, text, over = {}, id, timestamp) => msg(m.sockets.at(-1), "notification", { subscription: { type: "channel.chat.message" }, event: { broadcaster_user_id: "1", source_broadcaster_user_id: null, chatter_user_id: user, message_id: `c${++m.n}`, message: { text }, ...over } }, id, timestamp),
    clear: (user) => msg(m.sockets.at(-1), "notification", { subscription: { type: "channel.chat.clear_user_messages" }, event: { broadcaster_user_id: "1", target_user_id: user } }),
    transfer: () => msg(m.sockets.at(-1), "session_reconnect", { session: { id: "x", reconnect_url: `ws://127.0.0.1:${port}/moved` } }),
    revoke: () => msg(m.sockets.at(-1), "revocation", { subscription: { type: "channel.chat.message", status: "authorization_revoked" } }),
    close: () => { wss.clients.forEach((c) => c.terminate()); srv.close(); },
  });
  return m;
}

test("votes, ideas, Shared Chat, handover, hard loss, token refresh and withdrawal", { timeout: 40_000 }, async () => {
  const m = await mockTwitch(); m.valid = "x"; // stored token has expired, so the first thing needed is a refresh
  const dir = mkdtempSync(join(tmpdir(), "arena-tw-"));
  writeFileSync(join(dir, "twitch.json"), JSON.stringify({ clientId: "cid", access: "old", refresh: "r0", userId: "1", broadcaster: "1", login: "host" }));
  const s = await boot({ ...m.env, TWITCH_CLIENT_SECRET: "shh", TWITCH_SPACING_MS: "50" }, dir);
  const desk = new Client(s.base, "desk", jar(await post(s.base, "/api/staff", { key: "host-key" })));
  const page = await fetch(s.base + "/"), watch = new Client(s.base, "watch", jar(page));
  await until(() => desk.view?.twitch.status === "live", 5000, "live chat");
  assert.equal(JSON.parse(readFileSync(join(dir, "twitch.json"))).refresh, "r1", "the new one-time token is stored");
  assert.deepEqual(m.subs.map((x) => x.type), ["channel.chat.message", "channel.chat.clear_user_messages"]);

  await desk.send({ type: "stage", mode: "vote", options: ["study:a", "study:b"] });
  m.chat("u1", "!1"); m.chat("u2", "!2"); m.chat("u2", "!1"); m.chat("u3", "!2"); m.chat("u4", "!3"); m.chat("u5", "!1", { source_broadcaster_user_id: "9" });
  m.chat("u6", "!2", {}, "dup"); m.chat("u7", "!2", {}, "dup");
  assert.equal((await watch.send({ type: "vote", n: 1, stageId: "old-poll" })).ok, false);
  assert.equal((await watch.send({ type: "vote", n: 2 })).ok, true);
  await until(() => String(watch.view.stage.votes) === "2,3", 4000, `votes 2,3 but saw ${watch.view.stage.votes}`);
  m.clear("u3"); await until(() => String(watch.view.stage.votes) === "2,2", 4000, "a timed-out voter to be removed");

  await desk.send({ type: "stage", mode: "moment", key: "study:a" });
  m.chat("u1", "!move a2"); m.chat("u2", "!move a2"); m.chat("u3", "!move Qh8"); m.chat("u4", "<script>");
  await until(() => watch.view.stage.ideas?.count === 2, 4000, "two legal ideas");
  assert.equal(watch.view.stage.ideas.top, null);
  await desk.send({ type: "stage", mode: "next" }); await desk.send({ type: "stage", mode: "next" });
  await until(() => watch.view.stage.ideas.top, 4000); assert.deepEqual(watch.view.stage.ideas.top, [{ uci: "a3a2", count: 2 }]);

  m.chat("u1", "!rules"); m.chat("u2", "!rules"); await until(() => m.sent.some((x) => /Two hearts/.test(x.message)), 4000);
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(m.sent.filter((x) => /Two hearts/.test(x.message)).length, 1, "the room is answered once");
  assert.ok(m.sent.every((x) => x.bearer === "app" && x.for_source_only === true), "only our own room is written to");

  m.chat("u6", "!field"); m.chat("u7", "!seat 3"); m.chat("u8", "!seat 4");
  await until(()=>m.sent.filter(x=>x.message.startsWith("Entry is open")).length===2,4000);
  const old = m.sockets.at(-1); m.transfer(); await until(() => old.readyState === 3, 4000, "the old socket to close after the welcome");
  assert.equal(m.sockets.at(-1).path, "/moved"); assert.equal(m.subs.length, 2, "a handover keeps its subscriptions");
  m.sockets.at(-1).terminate(); await until(() => m.subs.length === 4, 6000, "a fresh subscription after a hard loss");
  await until(() => desk.view.twitch.status === "live", 4000);
  m.revoke(); await until(() => desk.view.twitch.status === "unlinked", 4000);
  assert.equal((await fetch(s.base + "/healthz")).status, 200, "the tournament carries on");
  for (const c of [desk, watch]) c.close(); await s.stop(); m.close();
  assert.ok(!/TypeError|ReferenceError/.test(s.p.log), s.p.log);
});

test("EventSub stand-in · 100 players, Red Thread through chat and the room, seat links and grouped answers", {timeout:15000}, async()=>{
  const { Sim }=await import("./helpers.js");
  const { Store }=await import("../server/store.js");
  const sim=new Sim({size:100});sim.draw();
  sim.state.seats[sim.state.draw.order[87]].noSpotlight=true;
  const dir=mkdtempSync(join(tmpdir(),"arena-field-tw-"));
  const store=new Store(join(dir,"arena.sqlite"));
  store.commit({state:sim.state,seq:0,events:sim.log,actor:"system",fresh:true});
  store.close();
  const m=await mockTwitch();
  writeFileSync(join(dir,"twitch.json"),JSON.stringify({clientId:"cid",access:"old",refresh:"r0",userId:"1",broadcaster:"1",login:"host"}));
  const server=await boot({...m.env,TWITCH_CLIENT_SECRET:"shh",TWITCH_SPACING_MS:"300",TWITCH_SEAT_GAP_MS:"1500"},dir);
  const room = new Client(server.base, "watch", jar(await fetch(server.base+"/")));
  try {
    await until(()=>m.subs.length===2 && room.view?.chatLive);
    assert.equal(room.view.chatReplies,true);
    assert.equal(room.view.boards,50);
    const {round} = room.view.thread;
    assert.equal(room.view.thread.minimum,3);
    m.chat("outside","!thread 89",{source_broadcaster_user_id:"44"});
    m.chat("late","!thread 89",{},undefined,new Date(Date.now()-10000).toISOString());
    m.chat("optout","!thread 88");
    assert.equal((await room.send({type:"thread",slot:88,round})).ok,false);
    m.chat("one","!thread 7");
    m.chat("one","!thread 42");
    m.chat("two","!thread 42");
    m.chat("three","!thread 101");
    assert.ok((await room.send({type:"thread",slot:42,round})).ok);
    await until(()=>room.view.thread.total===3 && room.view.thread.slot===42 && room.view.thread.count===3,4000);
    assert.equal(room.view.thread.leaders,undefined);
    assert.doesNotMatch(JSON.stringify(room.view.thread),/t:one|t:two|t:outside/);
    m.clear("two");
    await until(()=>room.view.thread.total===2 && room.view.thread.count===2,4000);
    assert.equal(room.view.thread.slot,0,"withdrawn chat vote drops the seat below the minimum");
    assert.equal(m.sent.length,0,"no per-person reply to thread nominations");
    m.chat("outside","!seat 99",{source_broadcaster_user_id:"44"});
    m.chat("viewer","!seat 42");
    m.chat("viewer","!field");
    await until(()=>m.sent.length===2,4000);
    const messages=m.sent.map(x=>x.message).join(" ");
    assert.match(messages,/100 remain/);
    assert.match(messages,/Seat 42 .*two hearts.*#seat=e1\.42/);
    // Batch lookups without featuring a seat that declined the spotlight.
    for(const [who,n] of [["a",7],["b",61],["c",88],["d",61]])m.chat(who,"!seat "+n);
    await until(()=>m.sent.length===3,4000);
    await new Promise(r=>setTimeout(r,400));
    assert.equal(m.sent.length,3);
    assert.match(m.sent[2].message,/Seat 7 two hearts · Seat 61 two hearts/);
    assert.doesNotMatch(m.sent.map(x=>x.message).join(" "),/Seat 88|Seat 99|Player \d|H00|check.in/);
    assert.ok(m.sent.every(x=>x.for_source_only));
    m.postStatus=403;
    m.chat("moderator","!rules");
    await until(()=>room.view.chatReplies===false,4000);
    assert.equal(room.view.chatLive,true,"voting survives an outbound denial");
  } finally {
    room.close(); await server.stop();m.close();
  }
});

test("queued chat prompts disappear when a study is revealed or removed", () => {
  const t = new Twitch({secret:"mock"});
  t.say("Seat 88", "wave");
  t.cancelWave();
  assert.equal(t.queue.has("wave"),false,"a stale story leaves the posting queue");
  t.say("Vote now", "stage", "v1");
  t.say("Start", "wave");
  t.cancelUnless({mode:"vote", id:"v1"});
  assert.equal(t.queue.size, 2);
  t.cancelUnless({mode:"bracket"});
  assert.deepEqual([...t.queue.keys()], ["wave"]);
  t.say("Move?", "stage", "m1");
  t.cancelUnless({mode:"moment", step:1, id:"m1"});
  assert.equal(t.queue.has("stage"),false);
});

// Keep every endpoint on loopback, including during token validation and handover.
async function bridge(t, { scopes, ...opts } = {}) {
  const m = await mockTwitch(), saved = { ...TWITCH };
  Object.assign(TWITCH, { id:m.env.TWITCH_ID_URL, api:m.env.TWITCH_API_URL, ws:m.env.TWITCH_WS_URL });
  m.scopes = scopes;
  const dir = mkdtempSync(join(tmpdir(),"arena-chat-")), file = join(dir, "twitch.json");
  writeFileSync(file,JSON.stringify({clientId:"cid",access:"old",refresh:"r0",userId:"1",broadcaster:"1",login:"host"}));
  const client = new Twitch({ file, secret:"local-test", spacing:40, seatGap:100, ...opts });
  t.after(() => {
    client.stop(); m.close(); Object.assign(TWITCH, saved);
    rmSync(dir,{recursive:true,force:true});
  });
  await client.start();
  await until(() => client.status === "live", 4000, "local EventSub subscription");
  return { client, m };
}

test("read-only chat still takes local Red Thread nominations, votes and ideas from the current scene", async t => {
  const seen = [];
  const boundary = Date.now() - 1_000;
  const {client, m} = await bridge(t, {
    secret: undefined, since: () => boundary,
    onVote: (...args) => seen.push(["vote", ...args]),
    onIdea: (...args) => seen.push(["idea", ...args]),
    onThread: (...args) => seen.push(["thread", ...args])
  });
  assert.equal(client.canPost, false);
  assert.match(client.detail, /client secret/);
  client.resetEvent("event-one", boundary - 10_000);
  const early = new Date(boundary-1).toISOString(), fresh = new Date(boundary).toISOString();
  for (const line of ["!thread 7", "!1", "!move Nf3"]) m.chat("early", line, {}, undefined, early);
  m.chat("future", "!thread 7", {}, undefined, new Date(Date.now()+60_000).toISOString());
  m.chat("visitor", "!thread 7", {source_broadcaster_user_id:"other"});
  m.chat("other", "!thread 7", {}, undefined, "invalid-date");
  m.chat("fan", "!thread 42", {}, "same-envelope", fresh);
  m.chat("fan", "!thread 42", {}, "same-envelope", fresh);
  m.chat("fan", "!thread 42", {message_id:"shared-chat-id"}, undefined, fresh);
  m.chat("fan", "!thread 42", {message_id:"shared-chat-id"}, undefined, fresh);
  m.chat("q", "!seat 12");
  m.chat("q", "!field");
  m.chat("v", "!2", {}, undefined, fresh);
  m.chat("w", "!move e4", {}, undefined, fresh);
  await until(()=>seen.some(x=>x[0]==="idea" && x[1]==="t:w"));
  assert.deepEqual(seen, [
    ["thread","t:fan",42,boundary], ["thread","t:fan",42,boundary],
    ["vote","t:v",2,boundary], ["idea","t:w","e4",boundary],
  ]);
  assert.equal(client.queue.size + client.seats.size + m.sent.length, 0);
});

test("a hundred concurrent !seat lookups share one searchable field link, behind live announcements", async t => {
  const v = {phase:"running", wave:2, config:{size:100}, seats:Array.from({length:100},(_,i)=>({slot:i+1,playing:true,hearts:1}))};
  const {client,m} = await bridge(t, {answer:(what,slots)=>fieldReply(v,"https://example.test",slots)});
  assert.equal(client.canPost,true);
  client.lastSent = Date.now() + 2000; // fill the pending queue before releasing the pump
  for (let i=1;i<=100;i++) m.chat("fan"+i, "!seat "+i);
  m.chat("fan", "!field");
  await until(()=>client.seats.size===100 && client.queue.has("ask:field"));
  client.say("Choose the story", "stage", "v1");
  client.say("Wave two", "wave");
  client.lastSent=0;
  await until(()=>m.sent.length>=3);
  assert.equal(m.sent[0].message,"Choose the story");
  assert.equal(m.sent[1].message,"Wave two");
  assert.match(m.sent[2].message,/Search by seat number at https:\/\/example\.test\/#bracket/);
  assert.doesNotMatch(m.sent[2].message,/!seat|fan|Seat [0-9]/);
  assert.equal(client.seats.size+client.queue.size,0);
  // No !field command is needed for overflow to get the same answer.
  v.wave++;
  for (let i=100;i>0;i--) m.chat("fan"+i,"!seat "+i);
  await until(()=>m.sent.length===4);
  assert.equal(m.sent[3].message,m.sent[2].message.replace("Wave 2", "Wave 3"));
  assert.equal(client.seats.size+client.queue.size,0);
});

test("new event clears old nominations, questions and announcements and discards delayed requests", async t => {
  const calls = [];
  const {client,m} = await bridge(t,{onThread:(who,n)=>calls.push(n),answer:()=>"Current room"});
  client.resetEvent("old", Date.now()-10000);
  client.lastSent = Date.now()+2000;
  m.chat("1","!seat 5");
  m.chat("2","!field");
  await until(()=>client.seats.size===1 && client.queue.size===1);
  client.say("Old wave","wave");
  const start = Date.now();
  client.resetEvent("new",start);
  assert.equal(client.seats.size+client.queue.size,0);
  const stale=new Date(start-1).toISOString();
  m.chat("1","!seat 1", {}, undefined, stale);
  m.chat("2","!thread 1", {}, undefined, stale);
  m.chat("3","!field");
  m.chat("4","!thread 3");
  await until(()=>calls.length);
  assert.deepEqual(calls,[3]);
  assert.equal(client.seats.size,0);
  assert.equal(client.queue.size,1);
  client.askSeat(4,Date.now()-50_000);
  client.lastSent=0;
  await until(()=>m.sent.length);
  assert.deepEqual(m.sent.map(x=>x.message),["Current room"]);
  assert.equal(client.seats.size,0);
});

test("read-only token scopes never advertise a chat reply", async t => {
  const {client} = await bridge(t,{scopes:["user:read:chat"]});
  assert.equal(client.canPost,false);
  assert.match(client.detail,/permissions/);
});

test("a rejected posting permission keeps chat voting active and clears pending replies", async t => {
  const votes = [];
  const {client,m} = await bridge(t,{log:{warn(){}},onVote:(who,n)=>votes.push(n)});
  assert.equal(client.canPost,true);
  m.postStatus = 403;
  client.say("Wave one","wave");
  client.say("Next","ask:next");
  await until(()=>!client.canPost);
  assert.equal(client.status,"live");
  assert.equal(client.queue.size,0);
  m.chat("fan","!seat 42");
  m.chat("fan","!1");
  await until(()=>votes.length);
  assert.equal(client.seats.size,0);
  assert.equal(m.sent.length,1);
});
