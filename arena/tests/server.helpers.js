import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
export const freePort = () => new Promise((r) => { const s = createServer().listen(0, () => { const { port } = s.address(); s.close(() => r(port)); }); });
export async function boot(env = {}, dir = mkdtempSync(join(tmpdir(), "arena-")), port = null) {
  port ??= await freePort();
  const p = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", "server/index.js"], { env: { ...process.env, PUBLIC_ORIGIN: "", TWITCH_CLIENT_SECRET: "", ARENA_PILOT: "", ARENA_ENTRY: "open", PORT: port, BIND: "127.0.0.1", DATA_DIR: dir, HOST_KEY: "host-key", ARBITER_KEY: "arbiter-key", TRUST_PROXY: "1", ...env }, stdio: ["ignore", "pipe", "pipe"] });
  p.log = ""; p.stdout.on("data", (d) => { p.log += d; }); p.stderr.on("data", (d) => { p.log += d; });
  for (let i = 0; !p.log.includes("Arena is open"); i++) { if (i > 300) throw new Error("server did not start: " + p.log); await new Promise((r) => setTimeout(r, 20)); }
  return { p, dir, port, base: `http://127.0.0.1:${port}`, stop: (sig = "SIGTERM") => new Promise((r) => { p.once("exit", r); p.kill(sig); }) };
}
