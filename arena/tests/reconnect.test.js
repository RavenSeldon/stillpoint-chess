import { test } from "node:test";
import assert from "node:assert/strict";
import { connect } from "../public/js/net.js";

test("a sleeping seat retries only an unconfirmed move on the same board and turn", async t => {
  const sockets = [];
  let online;
  class Socket {
    readyState = 0;
    sent = [];
    constructor() { sockets.push(this); }
    send(data) { this.sent.push(JSON.parse(data)); }
    close() { this.readyState = 3; this.onclose({code:1006}); }
    receive(data) { this.onmessage({data:JSON.stringify(data)}); }
    start(moves = [], id = "event") {
      this.readyState = 1;
      this.onopen();
      this.receive({ t:"view", now:Date.now(), view:{ id, board:{id:"A", status:"running", colour:"w", turn:"w", moves} } });
    }
  }
  const original = Object.getOwnPropertyDescriptors(globalThis);
  const overrides = { WebSocket: Socket, location: {protocol:"https:",host:"test.invalid"},
    addEventListener: (_,cb)=>{online=cb;}, removeEventListener:()=>{} };
  for (const [key,value] of Object.entries(overrides)) Object.defineProperty(globalThis,key,{value,configurable:true});
  const net = connect("player");
  t.after(() => {
    net.close();
    for (const key of Object.keys(overrides)) {
      if (original[key]) Object.defineProperty(globalThis,key,original[key]);
      else delete globalThis[key];
    }
  });
  const cmd = { type:"move", game:"A", turn:0, uci:"e2e4" };
  sockets[0].start();
  const inFlight = net.send(cmd);
  const first = sockets[0].sent.at(-1);
  const action = net.send({type:"withdraw"});
  sockets[0].close();
  assert.equal((await action).ok,false);
  assert.equal((await net.send({type:"resign"})).ok,false);
  online(); online();
  assert.equal(sockets.length,2);
  sockets[1].start();
  assert.deepEqual(sockets[1].sent.filter(x=>x.cmd), [first]);
  sockets[1].close(); online();
  sockets[2].start(["e2e4","e7e5"]);
  assert.equal((await inFlight).ok,true);
  assert.equal(sockets[2].sent.filter(x=>x.cmd).length,0);
  const stale = net.send({...cmd,turn:2,uci:"g1f3"});
  sockets[2].close(); online();
  sockets[3].start(["e2e4","e7e5"], "other-event");
  assert.equal((await stale).ok,false);
  assert.equal(sockets[3].sent.filter(x=>x.cmd).length,0);
});
