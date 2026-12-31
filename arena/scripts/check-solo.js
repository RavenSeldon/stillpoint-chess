// Run inside the First Light repository after the root install. Work on two
// disposable copies so a user's dist, source and local progress stay untouched.
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const project = fileURLToPath(new URL("../../", import.meta.url));
assert.ok(existsSync(join(project, "node_modules/vite")), "Install First Light dependencies in the parent repository first.");
const sandbox = mkdtempSync(join(tmpdir(),"stillpoint-build-"));
const inputs = ["src","public","scripts","node_modules","index.html","package.json","package-lock.json","tsconfig.json","vite.config.ts"];
function build(name, sibling) {
  const cwd = join(sandbox,name);
  mkdirSync(cwd);
  for (const item of inputs) cpSync(join(project,item),join(cwd,item),{recursive:true});
  if (sibling) for (const item of ["core","public","scripts","server","demo","package.json","package-lock.json"]) {
    cpSync(join(project,"arena",item),join(cwd,"arena",item),{recursive:true});
  }
  execFileSync("npm",["run","build"],{cwd,stdio:"pipe"});
  const dist = join(cwd,"dist");
  return new Map(readdirSync(dist,{recursive:true,withFileTypes:true}).filter(e=>e.isFile()).map(e=>{
    const file=join(e.parentPath,e.name);
    return [file.slice(dist.length+1),file];
  }));
}
try {
  const solo=build("solo",false), together=build("together",true);
  assert.deepEqual([...solo.keys()].sort(),[...together.keys()].sort());
  assert.ok(solo.has("sw.js"));
  for (const [name,file] of solo) assert.ok(readFileSync(file).equals(readFileSync(together.get(name))), name+" changed");
  console.log(solo.size,"First Light files byte-identical, including sw.js.");
} finally { rmSync(sandbox,{recursive:true,force:true}); }
