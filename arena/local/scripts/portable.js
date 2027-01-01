/** Run after npm run demo. Only the offline demo's import graph goes in the file.
 * Keep the JS readable and let the browser link it as ES modules, even on file://.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { posix } from "node:path";
import { fileURLToPath } from "node:url";

const root = new URL("../dist-demo/", import.meta.url);
const practice = process.argv.includes("--counterplay");
const pages = process.argv.includes("--pages");
const output = new URL(pages
  ? (practice ? "pages/practice/index.html" : "pages/index.html")
  : (practice ? "Counterplay.html" : "Stillpoint-Thousand.html"), root);
mkdirSync(new URL("./", output), {recursive:true});

// Both editions share the same chess code. Select the marked UI before following
// imports, so the local guide is never bundled into the Pages edition.
function read(path) {
  const text = readFileSync(new URL(path, root), "utf8");
  if (path.endsWith(".html")) {
    return text
      .replace(/<!-- local -->([\s\S]*?)<!-- end-local -->/g, pages ? "" : "$1")
      .replace(/<!-- pages ([\s\S]*?) -->/g, pages ? "$1" : "")
      .replaceAll('href="./Counterplay.html"', pages ? 'href="./practice/"' : 'href="./Counterplay.html"')
      .replaceAll('href="./Stillpoint-Thousand.html"', pages ? 'href="../"' : 'href="./Stillpoint-Thousand.html"');
  }
  if (path.endsWith(".js")) {
    return text.replace(/\/\* local \*\/([\s\S]*?)\/\* end-local \*\//g, pages ? "" : "$1");
  }
  return text;
}
function resolve(ref, from = "index.html") {
  const path = posix.join(posix.dirname(from), ref);
  if (!/^[\w./-]+$/.test(path) || path.startsWith("../") || path.startsWith("/")) {
    throw new Error(`Expected a local file in the demo, got ${ref} from ${from}`);
  }
  return path;
}

const types = { ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png",
  ".jpg": "image/jpeg", ".woff2": "font/woff2", ".ttf": "font/ttf" };
function embed(path) {
  const type = types[posix.extname(path)];
  if (!type) throw new Error(`Unknown asset type for ${path}`);
  return `data:${type};base64,${readFileSync(new URL(path, root)).toString("base64")}`;
}
function styles(path) {
  const css = read(path)
    .replace(/@import\s+["']([^"']+)["'];/g, (_, ref) => styles(resolve(ref, path)))
    .replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/g, (token, _, ref) =>
      /^(data:|#)/.test(ref) ? token : `url("${embed(resolve(ref, path))}")`);
  if (/<\/style|@import/i.test(css)) throw new Error(`Cannot inline ${path}`);
  return css;
}

// Relative specifiers don't resolve inside blobs. Mark each static import
// with its canonical ID, emitting dependencies first so each has one URL.
const files = new Map(), visiting = new Set();
function include(path) {
  if (files.has(path)) return path;
  if (visiting.has(path)) throw new Error(`Cyclic demo import at ${path}`);
  visiting.add(path);
  let js = read(path).replace(/^\/\/# sourceMappingURL=.*$/gm, "")
    .replace(/^(import\s+[^;]+?\s+from\s+)["']([^"']+)["']/gm, (_, prefix, ref) => {
      const dep = ref === "chess.js" ? "vendor/chess.js" : resolve(ref, path);
      return `${prefix}"arena:${include(dep)}"`;
    });
  if (path === "js/board.js") {
    const images = readdirSync(new URL("pieces/", root)).filter(x => /^[wb][KQRBNP]\.svg$/.test(x));
    if (images.length !== 12 || !js.includes("const pieceSrc =")) throw new Error("Check the board asset paths");
    const pieces = Object.fromEntries(images.map(x => [`./pieces/${x}`, embed(`pieces/${x}`)]));
    js = js.replace(/^const pieceSrc = \(p\) => (.+);$/m, (_, url) =>
      `const pieces = ${JSON.stringify(pieces)};\nconst pieceSrc = (p) => pieces[${url}];`);
    if (!js.includes("=> pieces[")) throw new Error("Update portable piece lookup");
  }
  if (path === "js/counterplay.js") {
    const images = readdirSync(new URL("pieces/", root)).filter(x => /^[wb][KQRBNP]\.svg$/.test(x));
    const pieces = Object.fromEntries(images.map(x => [x.slice(0,2), embed("pieces/"+x)]));
    js = "const icons="+JSON.stringify(pieces)+";\n"+js.replace('"./pieces/"+colour+m.piece.toUpperCase()+".svg"', 'icons[colour+m.piece.toUpperCase()]');
  }
  if (/<\/script|\bimport\s*\(/i.test(js)) throw new Error(`Cannot inline ${path}`);
  visiting.delete(path);
  files.set(path, js);
  return path;
}

async function boot(entry) {
  const urls = new Map();
  try {
    for (const el of document.querySelectorAll("script[data-module]")) {
      const code = el.textContent.replace(/"arena:([\w./-]+)"/g, (_, path) => JSON.stringify(urls.get(path)));
      urls.set(el.dataset.module, URL.createObjectURL(new Blob([code], { type: "text/javascript" })));
    }
    await import(urls.get(entry));
  } catch (error) {
    const message = document.createElement("p");
    message.textContent = "Unable to load the offline demo. Open the downloaded HTML in a current web browser.";
    document.body.prepend(message);
    throw error;
  } finally {
    for (const url of urls.values()) URL.revokeObjectURL(url);
  }
}

const notices = ["../THIRD_PARTY_NOTICES.md", "pieces/README.md", "fonts/OFL-Fraunces.txt",
  "fonts/OFL-SpaceMono.txt", "fonts/OFL-Anton.txt", "licenses/CHESS-JS-LICENSE.txt", "licenses/GPL-2.0.txt", "licenses/GPL-3.0.txt"];
const licenses = notices.map(name => `\n--- ${name} ---\n${read(name)}`).join("\n");
const page = read(practice ? "practice-shell.html" : "index.html")
  .replace('<script src="./js/first-paint.js"></script>', () => "<script>"+read("js/first-paint.js")+"</script>")
  .replace(/<script type="importmap">[\s\S]*?<\/script>/, "")
  .replace(/<link rel="stylesheet" href="([^"]+)"\s*\/?>/g, (_, ref) => `<style>\n${styles(resolve(ref))}\n</style>`)
  .replace(/(<link rel="icon" href=|<img\b[^>]*?\bsrc=)"([^"]+)"/g, (_, attr, ref) => attr + '"' + embed(resolve(ref)) + '"')
  .replace(/<script type="module" src="([^"]+)"><\/script>/, (_, ref) => {
    const entry = include(resolve(ref));
    return [
      '<script type="text/plain" id="arena-licenses">' + licenses + '</script>',
      ...Array.from(files, ([path, code]) => `<script type="text/plain" data-module="${path}">\n${code}\n</script>`),
      `<script type="module">(${boot})("${entry}");</script>`,
    ].join("\n");
  });
if (!files.has(practice?"js/counterplay.js":"js/demo.js") || /<script\b[^>]*\bsrc=|<link rel="stylesheet"/i.test(page)) {
  throw new Error("Unexpected demo entry or unbundled resources");
}
if (pages && (files.has("js/sidus.js") || /Sīdus|id="practice-guide"|href="[^"]+\.html"/i.test(page))) {
  throw new Error("Local-only content in Pages edition");
}
writeFileSync(output, page);
console.log(`Offline demo (${files.size} modules) saved to ${fileURLToPath(output)}`);
