/**
 * npm run rehearse              seven bots and a seat for you, waits and clocks 10 times shorter
 * npm run rehearse -- --bots 8  bots only, then prints timings
 */
import { rivals } from "../demo/roster.js";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? Number(process.argv[i + 1]) : d; };
const bots = arg("bots", 7), size = arg("size", 8), speed = arg("speed", 10), port = arg("port", 8787);
Object.assign(process.env, { BIND:"127.0.0.1", ARENA_ENTRY:"open", PORT: port, DATA_DIR: mkdtempSync(join(tmpdir(), "arena-rehearsal-")), HOST_KEY: "rehearsal", ARENA_SIZE: size, ARENA_SPEED: speed, ARENA_SESSION_BREAK: "false", ARENA_NAME: size >= 100 ? "The Hundred" : "Rehearsal", TRUST_PROXY: "1" });
delete process.env.PUBLIC_ORIGIN;
delete process.env.ARENA_PILOT;
delete process.env.TWITCH_CLIENT_SECRET;
await import("../server/index.js");
const { Bot, Client, jar, post, until } = await import("./bots.js");
await new Promise((r) => setTimeout(r, 300));
const base = `http://127.0.0.1:${port}`, times = [];
const names = size>=100?rivals:["Amber Kite", "Velvet Otter", "Lunar Fern", "Cedar Comet", "Misty Harbour", "Paper Heron", "Tidal Pebble", "Copper Willow"];
const team = [];
for (let i = 0; i < bots; i++) {
  const b = await Bot.join(base, names[i], { think: size>=100 ? 1200 : bots < size ? 700 : 40, maxPlies: 60, headers: { "x-forwarded-for": `10.9.0.${i}` } });
  const send = b.send.bind(b); b.send = async (cmd) => { const t = performance.now(), r = await send(cmd); if (cmd.type === "move") times.push(performance.now() - t); return r; };
  team.push(b);
}
const desk = new Client(base, "desk", jar(await post(base, "/api/staff", { key: "rehearsal" })));
if (bots < size) console.log(`${bots} bots are ready. Take a seat at ${base}/ and press "I'm ready". The draw happens by itself.`);
await until(() => desk.view?.people.filter((p) => p.ready).length >= size, 3_600_000);
const began = Date.now(); await desk.send({ type: "draw", phrase: "rehearsal" });
await until(() => desk.view.phase === "finished", 12*3_600_000);
times.sort((a, b) => a - b); const q = (p) => times[Math.floor(p * (times.length - 1))]?.toFixed(1);
console.log(`\n${desk.view.champion || "Nobody"} won in ${((Date.now() - began) / 1000).toFixed(0)} s. ${times.length} bot moves, move to saved answer on this machine: median ${q(0.5)} ms, 95% ${q(0.95)} ms, 99% ${q(0.99)} ms, worst ${q(1)} ms.`);
process.exit(0);
