import { Chess } from "../core/chess/Chess.js";
import type { LessonLanguage } from "../core/learning/languages.js";
import { pixyStudies } from "../data/pixy.js";
import { emblem } from "./redlight.js";
import { BoardView, boardKeys } from "./board.js";

const copy = {
  en: {
    white: "White to move", black: "Black to move", task: "Mate in one",
    back: "Previous", next: "Next", hint: "Hint", show: "Show move", reset: "Try again",
    mate: "Checkmate", answer: "Solution", reply: "One way out", draw: "Stalemate. The king isn’t in check.",
  },
  zh: {
    white: "白方走", black: "黑方走", task: "一步将死",
    back: "上一题", next: "下一题", hint: "提示", show: "演示走法", reset: "再试一次",
    mate: "将死", answer: "答案", reply: "一种解围走法", draw: "逼和。王没有被将军。",
  },
  fr: {
    white: "Aux Blancs", black: "Aux Noirs", task: "Mat en un coup",
    back: "Précédent", next: "Suivant", hint: "Indice", show: "Voir le coup", reset: "Réessayer",
    mate: "Échec et mat", answer: "Solution", reply: "Défense possible", draw: "Pat. Le roi n’est pas en échec.",
  },
  nl: {
    white: "Wit aan zet", black: "Zwart aan zet", task: "Mat in één",
    back: "Vorige", next: "Volgende", hint: "Hint", show: "Toon zet", reset: "Opnieuw",
    mate: "Schaakmat", answer: "Oplossing", reply: "Een uitweg", draw: "Pat. De koning staat niet schaak.",
  },
};

/** A self-contained, untimed visit. Hints and reveals never enter the learning record. */
export function mountPixy(root: HTMLElement, language: LessonLanguage, coords = true): void {
  const t = copy[language];
  root.innerHTML = `
    <div class="pixy-play">
      <div class="board-topline" translate="no"><span id="pixy-turn"></span><span>${t.task}</span></div>
      <div class="board-mount" id="pixy-board"></div>
      <p class="helper pixy-keys" translate="no">${boardKeys(language)}</p>
    </div>
    <section class="panel pixy-card" aria-labelledby="pixy-name" translate="no">
      <div class="pixy-track" aria-hidden="true">${pixyStudies.map(() => "<i></i>").join("")}</div>
      <div class="overline" id="pixy-step"></div>
      <h2 id="pixy-name"></h2>
      <div role="status" aria-atomic="true">
        <p id="pixy-message"></p>
        <p id="pixy-note"></p>
      </div>
      <div class="pixy-actions">
        <button type="button" class="btn" id="pixy-hint">${emblem("spark")}<span></span></button>
        <button type="button" class="btn" id="pixy-reset">${emblem("restart")}${t.reset}</button>
      </div>
      <div class="pixy-nav">
        <button type="button" class="btn" id="pixy-prev">← ${t.back}</button>
        <button type="button" class="btn" id="pixy-next">${t.next} →</button>
      </div>
    </section>`;

  const get = (id: string) => root.querySelector<HTMLElement>("#pixy-" + id)!;
  const host = get("board");
  const board = new BoardView(host);
  const stars = Array.from(root.querySelectorAll(".pixy-track i"));
  const message = get("message");
  const note = get("note");
  const hint = get("hint");
  const hintLabel = hint.querySelector("span")!;
  const reset = get("reset");
  let index = 0;
  let game: Chess;
  let helpful = false;
  let played = false;
  let cursor = "";

  function paint() {
    const last = game.history.at(-1)?.uci;
    board.render(game, {
      orientation: played ? (game.turn === "w" ? "b" : "w") : game.turn,
      entrySquare: last?.slice(2, 4) ?? cursor,
      interactive: !played, coords, lastMove: last, onMove: (uci) => move(uci, false),
    });
  }

  function visit(position: number) {
    index = (position + pixyStudies.length) % pixyStudies.length;
    const study = pixyStudies[index];
    const [title, , , context] = study.notes[language];
    game = new Chess(study.fen);
    played = helpful = false;
    board.clearSelection();
    cursor = game.moves()[0].uci.slice(0, 2);
    stars.forEach((star, i) => star.classList.toggle("current", index === i));
    get("step").textContent = `0${index + 1} / 0${pixyStudies.length}`;
    get("name").textContent = title;
    const turn = game.turn === "w" ? t.white : t.black;
    get("turn").textContent = turn;
    message.textContent = `${turn} · ${t.task}`;
    note.textContent = context ?? "";
    hintLabel.textContent = t.hint;
    hint.hidden = false;
    reset.hidden = true;
    paint();
  }

  function move(uci: string, shown: boolean) {
    if (played) return;
    const { san } = game.move(uci);
    const mate = uci === pixyStudies[index].mate;
    played = true;
    board.clearSelection();
    const reply = mate ? null : game.moves()[0];
    const outcome = shown ? t.answer : mate ? t.mate : "";
    get("turn").textContent = san;
    message.textContent = outcome ? `${outcome} · ${san}` : san;
    note.textContent = mate ? pixyStudies[index].notes[language][2]
      : reply ? `${t.reply} · ${reply.san}` : t.draw;
    hint.hidden = true;
    reset.hidden = false;
    paint();
    if (shown || document.activeElement === document.body) reset.focus({ preventScroll: true });
  }

  hint.onclick = () => {
    const study = pixyStudies[index];
    if (helpful) return move(study.mate, true);
    helpful = true;
    const [, clue, , context] = study.notes[language];
    note.textContent = context ? context + " " + clue : clue;
    hintLabel.textContent = t.show;
  };
  reset.onclick = () => {
    visit(index);
    host.querySelector<HTMLElement>('.square[tabindex="0"]')?.focus({ preventScroll: true });
  };
  get("prev").onclick = () => visit(index - 1);
  get("next").onclick = () => visit(index + 1);
  visit(0);
}
