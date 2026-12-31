import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const css = readFileSync(new URL("../public/app.css", import.meta.url), "utf8");
const ui = readFileSync(new URL("../public/js/ui.js", import.meta.url), "utf8");
const paint = readFileSync(new URL("../public/js/first-paint.js", import.meta.url), "utf8");
const names = [...ui.match(/THEMES = \{(.*?)\};/s)[1].matchAll(/(\w+): \[/g)].map((m) => m[1]);

/** Every custom property a theme sets, the way the browser would merge them. */
function palette(name) {
  const out = {};
  for (const [, head, body] of css.matchAll(/^([^\n{}]*\[data-palette=[^{}]*)\{([^{}]*)\}/gm)) {
    if (!head.includes(`=${name}]`)) continue;
    for (const [, key, value] of body.matchAll(/--([\w-]+): ([^;]+);/g)) out[key] = value;
  }
  return out;
}
const rgb = (hex) => (hex.length === 4 ? [...hex.slice(1)].map((x) => x + x) : hex.slice(1).match(/../g)).map((x) => parseInt(x, 16));
const light = (c) => c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const mix = (a, b, share) => a.map((v, i) => v * share + b[i] * (1 - share));

test("five themes, REDLIGHT first, and the first-paint script knows them all", () => {
  assert.equal(names.length, 5); assert.equal(names[0], "redlight");
  for (const n of names) assert.ok(paint.includes(`"${n}"`), n);
  assert.match(css, /^:root, \[data-palette=redlight\] \{/m, "redlight is also what a page without a choice gets");
});

for (const name of names) test(`${name}: text and seat colours can be read`, () => {
  const p = palette(name), c = Object.fromEntries(Object.entries(p).filter(([, v]) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(v)).map(([k, v]) => [k, rgb(v)]));
  const atLeast = (a, b, min, what) => { const r = ratio(a, b); assert.ok(r >= min, `${name} ${what}: ${r.toFixed(2)}, needs ${min}`); };
  for (const back of ["bg", "panel", "soft"]) for (const ink of ["text", "muted", "accent", "gold", "danger"]) atLeast(c[ink], c[back], 4.5, `--${ink} on --${back}`);
  for (const ink of ["accent", "text"]) atLeast(c[ink], c.deep, 4.5, `--${ink} on --deep`);
  atLeast(c.on, c.primary, 4.5, "button label"); atLeast(c.on, c.accent, 4.5, "label on --accent");
  atLeast(c["plate-on"], c["plate-go"], 4.5, "poster button"); atLeast(c["plate-eyebrow"], c.plate, 4.5, "poster eyebrow"); atLeast(c["plate-em"], c.plate, 3, "poster title");
  for (const s of ["two", "one"]) {
    atLeast(c[s + "-on"], c[s], 4.5, `number on a --${s} tile`); atLeast(c[s], c.bg, 3, `--${s} tile on the page`);
  }
  atLeast(c.two, mix(c.two, c.panel, 0.15), 4.5, "number on a tinted two-heart tile");
  atLeast(mix(c.one, c.text, 0.8), mix(c.one, c.panel, 0.13), 4.5, "number on a tinted last-heart tile");
  atLeast(c.two, c.one, 1.5, "two hearts against last heart, by brightness alone");
  atLeast(c.light, c.dark, 1.9, "board squares"); atLeast(c["sq-ink"] ?? rgb("#0a0a0b"), c.dark, 4.5, "rank number on a dark square");
});
