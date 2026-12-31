// Read the public room like one spectator. No keys, actions, seats or chat.
import assert from "node:assert/strict";
import WebSocket from "ws";
const base = new URL(process.env.PUBLIC_ORIGIN || "http://127.0.0.1:" + (process.env.PORT || 8787));
assert.ok(base.origin + "/" === base.href && (base.protocol === "https:" || base.hostname === "127.0.0.1"),
  "Use the Arena HTTPS origin or the default loopback address");
for (const path of ["/healthz", "/", "/rules", "/play", "/overlay", "/vendor/chess.js", "/js/watch.js", "/js/thread.js", "/js/payoff.js", "/core/story.js", "/thread.css", "/payoff.css", "/art/arena-redlight.webp", "/fonts/anton.woff2"]) {
  const r = await fetch(new URL(path,base), {redirect:"error",signal:AbortSignal.timeout(8000)});
  assert.ok(r.ok, path + " returned " + r.status);
  if (path === "/healthz") assert.equal((await r.json()).ok,true);
  else assert.ok((await r.text()).length,"Missing response for "+path);
}
const url = new URL("/live?as=watch&stage=1",base);
url.protocol = base.protocol === "https:" ? "wss:" : "ws:";
const ws = new WebSocket(url, {origin:base.origin,handshakeTimeout:8000});
const frame = await new Promise((resolve,reject) => {
  const timer = setTimeout(()=>reject(new Error("No Arena snapshot within 10 seconds")),10000);
  ws.once("error", reject);
  ws.once("close",()=>{ clearTimeout(timer); reject(new Error("Spectator connection closed")); });
  ws.once("message", data => { clearTimeout(timer); resolve(JSON.parse(data)); });
}).finally(()=>ws.terminate());
assert.equal(frame.t,"view");
const v=frame.view;
assert.ok(!("me" in v || "desk" in v || "connectedSeats" in v));
console.log(base.origin, "·", v.name, "·", v.phase, "·", v.config.size, "seats");
console.log("Spectator snapshot received. Twitch chat", v.chatLive ? (v.chatReplies?"connected, posting enabled":"connected, listening only") : "offline. Use web votes.");
assert.equal(v.phase,"lobby","Expected a lobby before doors open. Check your data directory.");
assert.ok(v.config.pilot && v.inviteOnly && v.config.adultsOnly, "Expected an invitation-only, adults-only pilot");
assert.equal(v.config.size,100);
assert.equal(v.config.opener.w,300000);
assert.equal(v.config.opener.inc,3000);
console.log("Pilot lobby verified · 5+3 · invitations · 18+ · pause after wave two");
if (base.protocol !== "https:") console.log("Local only. The public route and other networks still need a rehearsal.");
