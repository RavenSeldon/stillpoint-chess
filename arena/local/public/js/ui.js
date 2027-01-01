/** h("button.primary#id", {onclick, disabled}, ...children). Children are text or nodes, never markup. */
export function h(tag, props, ...kids) {
  if (props instanceof Node || typeof props !== "object" || props === null || Array.isArray(props)) { kids.unshift(props); props = {}; }
  const [, name, rest] = /^([\w-]*)(.*)$/.exec(tag);
  const el = document.createElement(name || "div");
  for (const [, mark, value] of rest.matchAll(/([.#])([\w-]+)/g)) mark === "#" ? (el.id = value) : el.classList.add(value);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k in el && !k.startsWith("aria") && k !== "list" && k !== "style") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids.flat(9).filter((x) => x != null && x !== false && x !== true));
  return el;
}
export const $ = (id) => document.getElementById(id);

/** Rebuild a region only when what it shows has changed. Keeps focus and typed text through a rebuild. */
export function region(el, key, build) {
  const sig = JSON.stringify(key);
  if (el.dataset.sig === sig) return false;
  el.dataset.sig = sig;
  const focus = el.contains(document.activeElement) ? document.activeElement : null, focusId = focus?.id;
  const typed = [...el.querySelectorAll("input[id],textarea[id],select[id]")].map((x) => [x.id, x.type === "checkbox" ? x.checked : x.value, x.selectionStart]);
  el.replaceChildren(...[build()].flat(9).filter(Boolean));
  for (const [id, value, caret] of typed) {
    const x = $(id); if (!x || !el.contains(x)) continue;
    if (x.type === "checkbox") x.checked = value; else x.value = value;
    if (id === focusId && caret != null) try { x.setSelectionRange(caret, caret); } catch { /* not a text field */ }
  }
  if (focusId) $(focusId)?.focus({ preventScroll: true });
  return true;
}

export const at = (ms) => new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
export const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
export function span(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return s < 60 ? plural(s, "second") : s % 60 === 0 || s >= 600 ? plural(Math.round(s / 60), "minute") : `${Math.floor(s / 60)} min ${s % 60} s`;
}
export function clock(ms) {
  const v = Math.max(0, ms);
  if (v < 10_000) return `0:0${(Math.floor(v / 100) / 10).toFixed(1)}`;
  const s = Math.ceil(v / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** One polite voice per page. It never reads a ticking clock. */
export function say(text) {
  let el = $("voice");
  if (!el) document.body.append((el = h("#voice.sr", { role: "status", "aria-live": "polite" })));
  el.textContent = ""; setTimeout(() => { el.textContent = text; }, 40);
}

// ---------- comfort settings, kept in this browser only ----------
export const THEMES = { grove: ["Pixy Grove", "光"], redlight: ["Redlight", "赤"], washi: ["Ink on Washi", "墨"], palace: ["Mind Palace", "星"], neon: ["Neon Dao", "道"], hours: ["After Hours", "夜"] };
// The first five palettes were replaced on 2026-12-31. A saved choice moves to its nearest new one.
// "indigo" was stored for everyone who changed any setting, so it was not a choice: it becomes the new base.
const RENAMED = { cosmos: "palace", paper: "washi", ember: "washi", forest: "neon" };
export const themeOf = (name) => (Object.hasOwn(THEMES, name) ? name : Object.hasOwn(RENAMED, name) ? RENAMED[name] : "grove");
const COMFORT = { theme: "grove", type: "serif", large: false, still: false, confirm: false, clocks: "always", cues: true, chime: false, coords: true, shield: true };
let comfort = { ...COMFORT };
try { comfort = { ...COMFORT, ...JSON.parse(localStorage.getItem("stillpoint.pixy.comfort.v1") || "{}") }; } catch { /* private mode */ }
comfort.theme = themeOf(comfort.theme);
const listeners = new Set();
export const prefs = () => comfort;
export const onPrefs = (fn) => listeners.add(fn);
function apply() {
  const d = document.documentElement.dataset;
  d.palette = comfort.theme; d.type = comfort.type; d.large = comfort.large; d.still = comfort.still;
}
export function setPref(k, v) {
  comfort = { ...comfort, [k]: v };
  try { localStorage.setItem("stillpoint.pixy.comfort.v1", JSON.stringify(comfort)); } catch { /* still applies to this visit */ }
  apply(); for (const fn of listeners) fn(comfort);
}
apply();

export function comfortPanel({ play = false } = {}) {
  const pick = (id, label, options) => h("label.field", { htmlFor: "c-" + id }, h("span", label),
    h("select", { id: "c-" + id, onchange: (e) => setPref(id, e.target.value) }, Object.entries(options).map(([v, t]) => h("option", { value: v, selected: comfort[id] === v }, t))));
  const tick = (id, label, hint) => h("label.tick", h("input", { type: "checkbox", id: "c-" + id, checked: comfort[id], onchange: (e) => setPref(id, e.target.checked) }), h("span", label, hint && h("small", hint)));
  const theme = ([id, [name, sign]]) => h("label.theme",
    h("input", { type: "radio", name: "c-theme", id: "c-theme-" + id, value: id, checked: comfort.theme === id, onchange: () => setPref("theme", id) }),
    h("span.swatch", { "data-palette": id, "aria-hidden": "true" }, h("span", h("b", { lang: "ja" }, sign), h("i"), h("i")), h("span.mini")), h("span", name));
  return h("details.comfort", h("summary", "Colours and comfort"),
    h("fieldset.themes", h("legend", "Colours"), h("div", Object.entries(THEMES).map(theme))), h(".comfort-grid",
    pick("type", "Reading type", { serif: "Fraunces", mono: "Space Mono", plain: "Plain sans" }),
    play && pick("clocks", "Clocks", { always: "Always shown", low: "Shown under one minute", ask: "Only when I ask" }),
    tick("large", "Larger text"), tick("still", "No motion"),
    play && tick("confirm", "Confirm each move", "You see the move first. Your clock keeps running until you send it."),
    play && tick("cues", "Tell me at 1 minute, 30 and 10 seconds"),
    play && tick("chime", "Soft chime for check-in, game start and my turn"),
    tick("coords", "Board letters and numbers"),
    play && tick("shield", "Focus Shield", "Hides everything except your game while you play.")),
    h("p.quiet", "Saved in this browser. Nobody else can see these."));
}

let audio;
export function chime(force = false) {
  if (!comfort.chime && !force) return;
  try {
    audio ??= new AudioContext(); const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = 528; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.06, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 1);
  } catch { /* silence is fine */ }
}

export const hearts = (n, playing = true) => h("span.hearts", { role: "img", "aria-label": playing ? plural(n, "heart") : "out" }, [1, 2].map((i) => h("i", { className: i <= n ? "full" : "" })));

export function dialog({ title, body, yes, no = "Go back", danger = false }) {
  return new Promise((done) => {
    const d = h("dialog", { "aria-labelledby": "dlg-t", onclose: () => { d.remove(); done(d.returnValue === "yes"); } },
      h("form", { onsubmit: (e) => { e.preventDefault(); d.close("yes"); } }, h("h2#dlg-t", title), [body].flat().map((x) => (typeof x === "string" ? h("p", x) : x)),
        h(".row", h("button", { type: "button", autofocus: true, onclick: () => d.close("no") }, no), h("button", { className: danger ? "danger" : "primary" }, yes))));
    document.body.append(d); d.showModal();
  });
}
export async function copy(text, button) {
  const was = button.textContent;
  try { await navigator.clipboard.writeText(text); button.textContent = "Copied"; } catch { button.textContent = "Couldn't copy"; }
  setTimeout(() => { button.textContent = was; }, 1600);
}
