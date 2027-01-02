import { readdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join, relative } from "node:path";
import { validateContent } from "../dist/assets/data/content.js";

// The bundled positions are immutable. Reject an invalid release once,
// before packaging it, without replaying the library on every phone launch.
console.log(`Checked ${validateContent()} built-in exercises`);
const out = "dist";
async function walk(directory) {
  const all = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const absolute = join(directory, entry.name);
    // A second trainer build can share dist with an earlier Pages package.
    if (directory === out && entry.name === "arena") continue;
    if (entry.isDirectory()) all.push(...(await walk(absolute)));
    else all.push(absolute);
  }
  return all;
}

// dist/assets also contains unbundled test modules and can retain stale
// hashed bundles from earlier builds. Cache only the current Vite output.
const manifest = JSON.parse(await readFile(join(out, ".vite", "manifest.json"), "utf8"));
const bundles = new Set(Object.values(manifest).flatMap(chunk =>
  [chunk.file, ...(chunk.css || []), ...(chunk.assets || [])]));
const assets = (await walk(out)).sort()
  .filter((file) => !file.endsWith("sw.js"))
  .map((file) => "./" + relative(out, file).replaceAll("\\", "/"))
  .filter(path => !path.startsWith("./.vite/") &&
    (!path.startsWith("./assets/") || bundles.has(path.slice(2))));
const digest = createHash("sha256");
for (const asset of assets) {
  digest.update(asset);
  digest.update(await readFile(join(out, asset.slice(2))));
}
const worker = await readFile(new URL("./solo-worker.js", import.meta.url), "utf8");
digest.update(worker);
const revision = digest.digest("hex").slice(0, 12);
const sw = `const CACHE='stillpoint-${revision}';
const ASSETS=${JSON.stringify(assets)};
${worker}`;
await writeFile(join(out, "sw.js"), sw);
console.log(`Packaged ${assets.length} offline assets; cache ${revision}`);
