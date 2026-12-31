/**
 * A still board: 64 squares that are created once and never replaced. All selection, drag and promotion
 * state belongs to the instance. Tap-tap, drag, arrow keys and typed moves all lead to the same place.
 */
import { h } from "./ui.js";
import { Chess, START_FEN } from "../core/chess.js";

const NAMES = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
const MARKS = { p: "", n: "N", b: "B", r: "R", q: "Q", k: "K" };
const ALL = Array.from({ length: 64 }, (_, i) => "abcdefgh"[i % 8] + (8 - Math.floor(i / 8)));
const pieceSrc = (p) => `./pieces/${p.color}${MARKS[p.type] || "P"}.svg`;
export const spoken = (san) => san.replace("O-O-O", "castles long").replace("O-O", "castles short").replace(/^([NBRQK])/, (m) => NAMES[m.toLowerCase()] + " ").replace("x", " takes ").replace(/=([NBRQ])/, (_, m) => " promotes to " + NAMES[m.toLowerCase()]).replace("+", ", check").replace("#", ", checkmate");

export class Board {
  constructor(root, { label = "Chessboard", onMove = null, small = false } = {}) {
    this.root = root; this.onMove = onMove; this.side = "w"; this.seat = null; this.fen = null; this.from = null; this.cursor = "e2"; this.legal = [];
    this.squares = new Map(); this.drag = null;
    this.grid = h(".board" + (small ? ".small" : ""), onMove ? { role: "group", "aria-label": label + ". Arrow keys move between squares, Enter chooses." } : { role: "img", "aria-label": label });
    for (const name of ALL) {
      const dark = (name.charCodeAt(0) + Number(name[1])) % 2 === 0;
      const sq = h(onMove ? "button" : "div", { className: "sq" + (dark ? " dark" : ""), ...(onMove ? { type: "button", tabIndex: -1 } : {}) });
      sq.dataset.sq = name; this.squares.set(name, sq);
    }
    root.classList.add("board-box"); root.append(this.grid);
    this.#order();
    if (onMove) {
      this.grid.addEventListener("click", (e) => { const s = e.target.closest(".sq"); if (s && !this.justDragged) this.#tap(s.dataset.sq); this.justDragged = false; });
      this.grid.addEventListener("keydown", (e) => this.#key(e));
      this.grid.addEventListener("focusin", (e) => { const s = e.target.closest?.(".sq"); if (s) this.#point(s.dataset.sq); });
      this.grid.addEventListener("pointerdown", (e) => this.#down(e));
      this.grid.addEventListener("pointermove", (e) => this.#moveDrag(e));
      this.grid.addEventListener("pointerup", (e) => this.#up(e));
      this.grid.addEventListener("pointercancel", () => this.#endDrag());
    }
  }
  #order() {
    const names = this.side === "w" ? ALL : ALL.slice().reverse();
    this.grid.append(...names.map((n) => this.squares.get(n)));
    names.forEach((n, i) => { const s = this.squares.get(n); s.dataset.file = i >= 56 ? n[0] : ""; s.dataset.rank = i % 8 === 0 ? n[1] : ""; });
  }
  /** seat is the colour this person may move, or null for a board nobody can move. */
  set({ fen = START_FEN, side = this.side, seat = null, last = null, preview = null }) {
    if (side !== this.side) { this.side = side; this.#order(); }
    const changed = fen !== this.fen || seat !== this.seat;
    if (changed) this.cancel();
    this.seat = seat;
    if (fen !== this.fen) {
      this.fen = fen; this.game = new Chess(fen);
      this.legal = this.game.moves({ verbose: true });
      const men = new Map(this.game.board().flat().filter(Boolean).map((p) => [p.square, p]));
      const check = this.game.isCheck() ? [...men.values()].find((p) => p.type === "k" && p.color === this.game.turn())?.square : null;
      for (const [name, sq] of this.squares) {
        const p = men.get(name), key = p ? p.color + p.type : "";
        if (sq.dataset.man !== key) { sq.dataset.man = key; sq.replaceChildren(...(p ? [h("img", { src: pieceSrc(p), alt: "", draggable: false })] : [])); }
        sq.classList.toggle("check", name === check);
        if (this.onMove) sq.setAttribute("aria-label", `${name}, ${p ? (p.color === "w" ? "white " : "black ") + NAMES[p.type] : "empty"}${name === check ? ", in check" : ""}`);
      }
    }
    for (const [name, sq] of this.squares) {
      sq.classList.toggle("last", !!last && (last.slice(0, 2) === name || last.slice(2, 4) === name));
      sq.classList.toggle("preview", !!preview && (preview.slice(0, 2) === name || preview.slice(2, 4) === name));
      if (this.onMove) sq.tabIndex = name === this.cursor ? 0 : -1;
    }
  }
  cancel() { this.from = null; this.#endDrag(); this.chooser?.remove(); this.chooser = null; this.#paint(); }
  #mine(name) { const m = this.squares.get(name).dataset.man; return !!m && m[0] === this.seat && this.game.turn() === this.seat; }
  #paint() {
    const to = new Set(this.from ? this.legal.filter((m) => m.from === this.from).map((m) => m.to) : []);
    for (const [name, sq] of this.squares) {
      sq.classList.toggle("from", name === this.from); sq.classList.toggle("to", to.has(name));
      if (this.onMove) sq.setAttribute("aria-pressed", String(name === this.from));
    }
  }
  #tap(name) {
    if (this.chooser) return;
    if (this.from && name !== this.from && this.#try(this.from, name)) return;
    this.from = this.#mine(name) && name !== this.from ? name : null; this.#paint();
  }
  #try(from, to) {
    const fits = this.legal.filter((m) => m.from === from && m.to === to);
    if (!fits.length || this.game.turn() !== this.seat) return false;
    if (fits.length > 1) this.#choose(fits); else { this.from = null; this.#paint(); this.onMove(from + to + (fits[0].promotion || "")); }
    return true;
  }
  #choose(fits) {
    const back = fits[0].from;
    const done = (uci) => { this.cancel(); uci ? this.onMove(uci) : this.squares.get(back).focus(); };
    this.chooser = h(".chooser", { role: "dialog", "aria-label": "Choose a piece for your pawn", onkeydown: (e) => { if (e.key === "Escape") done(null); } },
      h("p", "Promote to"), h(".row", ["q", "r", "b", "n"].map((t) => h("button", { type: "button", "aria-label": NAMES[t], onclick: () => done(fits[0].from + fits[0].to + t) }, h("img", { src: pieceSrc({ color: this.seat, type: t }), alt: "" })))),
      h("button", { type: "button", onclick: () => done(null) }, "Cancel"));
    this.root.append(this.chooser); this.chooser.querySelector("button").focus();
  }
  #point(name) { this.squares.get(this.cursor).tabIndex = -1; this.cursor = name; this.squares.get(name).tabIndex = 0; }
  #key(e) {
    const s = e.target.closest?.(".sq"); if (!s) return;
    if (e.key === "Escape") { this.cancel(); return; }
    const d = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]; if (!d) return;
    e.preventDefault();
    const flip = this.side === "w" ? 1 : -1, name = s.dataset.sq;
    const f = name.charCodeAt(0) - 97 + d[0] * flip, r = Number(name[1]) + d[1] * flip;
    if (f >= 0 && f < 8 && r >= 1 && r <= 8) this.squares.get("abcdefgh"[f] + r).focus();
  }
  #down(e) {
    const s = e.target.closest(".sq"); if (!s || e.button || this.chooser || !this.#mine(s.dataset.sq)) return;
    this.drag = { id: e.pointerId, from: s.dataset.sq, x: e.clientX, y: e.clientY, img: s.firstChild, on: false };
  }
  #moveDrag(e) {
    const d = this.drag; if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.on && Math.hypot(dx, dy) < 6) return;
    if (!d.on) { d.on = true; this.grid.setPointerCapture(d.id); this.from = d.from; this.#paint(); d.img.classList.add("lifted"); }
    d.img.style.transform = `translate(${dx}px, ${dy}px)`;
  }
  #up(e) {
    const d = this.drag; if (!d || e.pointerId !== d.id) return;
    this.#endDrag(); if (!d.on) return;
    this.justDragged = true; setTimeout(() => { this.justDragged = false; }, 0);
    const to = document.elementsFromPoint(e.clientX, e.clientY).find((x) => x.classList?.contains("sq") && this.grid.contains(x))?.dataset.sq;
    if (!to || to === d.from || !this.#try(d.from, to)) { this.from = null; this.#paint(); }
  }
  #endDrag() { const d = this.drag; this.drag = null; if (d?.img) { d.img.classList.remove("lifted"); d.img.style.transform = ""; } }
}
