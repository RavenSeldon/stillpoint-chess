import { join } from "node:path";
import { readFileSync } from "node:fs";
import { DATA } from "../server/paths.js";

const keys = JSON.parse(readFileSync(join(DATA, "keys.json"), "utf8"));
const base = process.env.PUBLIC_ORIGIN?.replace(/\/$/, "") || "http://127.0.0.1:" + (process.env.PORT || 8787);
console.log("Private desk links. Keep this terminal off stream.");
for (const role of ["host", "arbiter"]) {
  const key = process.env[role.toUpperCase() + "_KEY"] || keys[role];
  console.log(role, base + "/host#" + encodeURIComponent(key));
}
