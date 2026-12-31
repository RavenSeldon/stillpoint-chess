/** Links one Twitch channel with the device code flow. Tokens stay in the Arena data directory on this machine. */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { SCOPES, TWITCH, saveTokens } from "../server/twitch.js";

const clientId = process.env.TWITCH_CLIENT_ID;
if (!clientId) { console.error("Set TWITCH_CLIENT_ID first. Create an application at https://dev.twitch.tv/console/apps"); process.exit(1); }
import { DATA as dir } from "../server/paths.js";
const post = (path, data) => fetch(`${TWITCH.id}/${path}`, { method: "POST", body: new URLSearchParams(data) });
const start = await post("device", { client_id: clientId, scopes: SCOPES.join(" ") });
if (!start.ok) { console.error("Twitch refused to start the login:", start.status, await start.text()); process.exit(1); }
const d = await start.json();
console.log(`\nSign in as the channel that hosts the event:\n\n  ${d.verification_uri}\n  Code: ${d.user_code}\n`);
const until = Date.now() + d.expires_in * 1000;
for (;;) {
  await new Promise((r) => setTimeout(r, d.interval * 1000));
  if (Date.now() > until) { console.error("The code expired. Run this again."); process.exit(1); }
  const secret = process.env.TWITCH_CLIENT_SECRET;
  const r = await post("token", { client_id: clientId, scopes: SCOPES.join(" "), device_code: d.device_code, grant_type: "urn:ietf:params:oauth:grant-type:device_code", ...(secret ? { client_secret: secret } : {}) });
  const j = await r.json();
  if (!r.ok) { if (j.message === "authorization_pending") continue; console.error("Login failed:", j.message); process.exit(1); }
  const who = await (await fetch(`${TWITCH.id}/validate`, { headers: { authorization: `OAuth ${j.access_token}` } })).json();
  if (!who.user_id || who.client_id !== clientId || !who.scopes?.includes("user:read:chat")) throw new Error("Check the Twitch account, application and chat permissions.");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  saveTokens(join(dir, "twitch.json"), { clientId, access: j.access_token, refresh: j.refresh_token, userId: who.user_id, broadcaster: who.user_id, login: who.login });
  console.log(`Linked ${who.login}. Restart Arena to use it.`);
  break;
}
