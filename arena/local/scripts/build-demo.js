// Overlay only the files that differ. Shared pieces, licences and fonts are read
// from Arena, never copied back into either the trainer or the original game.
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("../",import.meta.url)));
const require=createRequire(import.meta.url);
const chess=join(dirname(require.resolve("chess.js")), "../esm/chess.js");
function put(to,from=to){
  const target="dist-demo/"+to;
  mkdirSync(dirname(target),{recursive:true});
  cpSync(existsSync(from)?from:"../"+from,target,{recursive:true});
}
put("vendor/chess.js",chess);
put("licenses/GPL-3.0.txt","LICENSE");
put("index.html","demo/index.html");
for(const name of ["fonts","pieces","licenses","icon.svg","counterplay.html",
  ...["app","arena","field","payoff","path","thread","counterplay","grove","blitz","dojo"].map(x=>x+".css")])
  put(name==="counterplay.html"?"practice-shell.html":name,"public/"+name);
for(const name of ["arena","arena-redlight","arena-hours","arena-palace","players","dusk","doors","dojo","blitz"])
  put("art/"+name+".webp","public/art/"+name+".webp");
for(const name of ["arena","bracket","chess","crowd","recap","sha256","story","studies","views"])put("core/"+name+".js");
for(const name of ["first-paint","counterplay","payoff","thread","field","ui","board","duel","ring","play","path","arena-ui"])
  put("js/"+name+".js","public/js/"+name+".js");
for(const name of ["demo","comeback","show","roster","blitz","dojo","sidus","spar"])put("js/"+name+".js","demo/"+name+".js");
