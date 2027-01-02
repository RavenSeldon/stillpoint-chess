import { Chess, coord, idx, type Color } from "../core/chess/Chess.js";
import type { LessonLanguage } from "../core/learning/languages.js";
import { pieceImage } from "./pieces.js";

// Play can replace its entire board mount when flipping. Keep each named board's
// last position on its stable app shell. Independent embeds use their own root.
type Path = { to: string; dx: number; dy: number; lift?: boolean };
type Glide = {
  after: string;
  orientation: Color;
  blind: BlindTier | undefined;
  paths: Path[];
  duration: number;
  start: number;
};
const lastPositions = new WeakMap<HTMLElement, Map<string, { key: string; glide?: Glide }>>();

export type BlindTier = "standard" | "ghost" | "discs" | "blindfold";
const boardCopy = {
  en: {
    move: "Use arrow keys to explore the board.", select: "Enter or Space selects a square.",
    cancel: "Esc cancels.", tab: "After selecting a piece, Tab visits legal destinations.",
    target: "Legal destination", capture: "Legal capture", occupied: "occupied",
  },
  fr: {
    move: "Parcourez l’échiquier avec les flèches.", select: "Entrée ou Espace sélectionne une case.",
    cancel: "Échap annule.", tab: "Après avoir choisi une pièce, utilisez Tab pour parcourir les cases possibles.",
    target: "Case accessible", capture: "Prise possible", occupied: "occupée",
  },
  nl: {
    move: "Verken het bord met de pijltjestoetsen.", select: "Kies een veld met Enter of de spatiebalk.",
    cancel: "Annuleer met Esc.", tab: "Kies een stuk en ga met Tab langs de mogelijke zetten.",
    target: "Mogelijke zet", capture: "Slagzet mogelijk", occupied: "bezet",
  },
  zh: {
    move: "用方向键浏览棋盘。", select: "用回车键或空格键选择棋格。",
    cancel: "按 Esc 取消。", tab: "选中棋子后，按 Tab 浏览可走的格子。",
    target: "可走到此格", capture: "可在此吃子", occupied: "有棋子",
  },
};

export function boardKeys(language: LessonLanguage, blind: BlindTier = "standard") {
  const copy = boardCopy[language];
  const lines = [copy.move, copy.select, copy.cancel];
  if (blind === "standard" || blind === "ghost") lines.push(copy.tab);
  return lines.join(language === "zh" ? "" : " ");
}

export type BoardOptions = {
  orientation?: Color;
  entrySquare?: string;
  interactive?: boolean;
  blind?: BlindTier;
  coords?: boolean;
  lastMove?: string;
  tempo?: "practice" | "master";
  arrow?: { uci: string; color: "green" | "red" } | null;
  path?: string[];
  target?: string;
  highlights?: string[];
  onMove?: (uci: string) => void;
  onSquare?: (square: string) => void;
};

export class BoardView {
  private settleAt = 0;

  /** Untimed automatic replies can leave a beat after the glide. No input lock. */
  get replyDelay() {
    return Math.max(0, this.settleAt - performance.now());
  }

  // The selected square followed by its visible destinations, in Tab order.
  private stops: HTMLButtonElement[] = [];
  private fromDrag: string | null = null;
  private pendingPromotion: { from: string; to: string; moves: { uci: string; san: string }[] } | null = null;

  constructor(private root: HTMLElement) {}

  clearSelection() {
    const [origin, ...targets] = this.stops;
    if (origin) {
      origin.classList.remove("selected");
      origin.setAttribute("aria-pressed", "false");
      for (const target of targets) {
        target.classList.remove("legal-target", "capture-target");
        target.removeAttribute("aria-description");
      }
      this.stops = [];
    }
    this.fromDrag = null;
    this.pendingPromotion = null;
  }

  render(game: Chess, options: BoardOptions = {}) {
    const active = this.root.ownerDocument.activeElement as HTMLElement | null;
    const focusedSquare = this.root.contains(active) ? active?.dataset.square : undefined;
    const selected = this.stops[0]?.dataset.square;
    this.stops = [];
    this.root.replaceChildren();
    const orientation = options.orientation || "w";
    const grid = document.createElement("div");
    grid.className = "board-grid";
    grid.setAttribute("role", "group");
    grid.setAttribute("aria-label", "Chessboard");
    const lang = document.documentElement.lang.split("-")[0];
    const language = lang === "fr" || lang === "nl" || lang === "zh" ? lang : "en";
    const copy = boardCopy[language];
    const blind = options.blind === "blindfold";
    const discs = options.blind === "discs";
    const showMoves = !blind && !discs;
    const playable = options.interactive && options.onMove && !options.onSquare;
    grid.setAttribute("aria-description", playable ? boardKeys(language, options.blind)
      : options.onSquare ? `${copy.move} ${copy.select}` : copy.move);
    const legal = playable ? game.moves() : [];
    const squares: string[] = [];
    for (let row = 0; row < 8; row++)
      for (let column = 0; column < 8; column++)
        squares.push(coord((orientation === "w" ? 7 - row : row) * 8 + (orientation === "w" ? column : 7 - column)));

    const buttons: HTMLButtonElement[] = [];
    // A tap changes only the selection. Keep the position's legal moves, DOM,
    // decoded images and any in-flight move animation until the next render.
    const select = (origin: HTMLButtonElement) => {
      this.stops = [origin];
      origin.classList.add("selected");
      origin.setAttribute("aria-pressed", "true");
      if (!showMoves) return;
      const from = origin.dataset.square!;
      const targets = new Map<string, boolean>();
      for (const { uci, san } of legal) {
        // En passant captures on an empty square. Promotions share one stop.
        if (uci.startsWith(from)) targets.set(uci.slice(2, 4), san.includes("x"));
      }
      for (const target of buttons) {
        const capture = targets.get(target.dataset.square!);
        if (capture === undefined) continue;
        this.stops.push(target);
        target.classList.add("legal-target");
        if (capture) target.classList.add("capture-target");
        target.setAttribute("aria-description", capture ? copy.capture : copy.target);
      }
    };
    const tryMove = (from: string, to: string) => {
      const route = from + to;
      const matches = legal.filter(move => move.uci.slice(0, 4) === route);
      if (!matches.length) return false;
      this.clearSelection();
      if (matches.length > 1) {
        this.pendingPromotion = { from, to, moves: matches };
        this.renderPromotionChooser(grid, game, options);
      } else {
        options.onMove!(matches[0].uci);
      }
      return true;
    };
    for (const square of squares) {
      const index = idx(square);
      const piece = game.board[index];
      const light = (Math.floor(index / 8) + (index % 8)) % 2 === 1;
      const button = document.createElement("button");
      button.type = "button";
      button.className = `square ${light ? "light" : "dark-square"}`;
      if (options.target === square) button.classList.add("target");
      if (options.path?.includes(square)) button.classList.add("path-square");
      if (options.highlights?.includes(square)) button.classList.add("hint-highlight");
      if (!blind && options.lastMove && (options.lastMove.slice(0, 2) === square || options.lastMove.slice(2, 4) === square))
        button.classList.add("recent");
      button.dataset.square = square;
      button.title = square;
      if (playable) button.setAttribute("aria-pressed", "false");
      button.tabIndex = -1;
      const pieceName = piece
        ? discs ? copy.occupied : (piece.color === "w" ? "White " : "Black ") +
          { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" }[piece.type]
        : "empty";
      button.setAttribute("aria-label", blind ? square : `${square}, ${pieceName}`);

      if (piece && options.blind !== "blindfold") {
        if (discs) {
          const disc = document.createElement("span");
          disc.className = "piece disc";
          disc.textContent = "●";
          button.append(disc);
        } else {
          const image = pieceImage(piece.color, piece.type);
          image.className = `piece piece-image ${options.blind === "ghost" ? "ghost" : ""}`;
          button.append(image);
        }
      }

      if (options.coords) {
        if (square[0] === (orientation === "w" ? "a" : "h")) {
          const tag = document.createElement("span");
          tag.className = "rank-label";
          tag.textContent = square[1];
          button.append(tag);
        }
        if (square[1] === (orientation === "w" ? "1" : "8")) {
          const tag = document.createElement("span");
          tag.className = "file-label";
          tag.textContent = square[0];
          button.append(tag);
        }
      }

      // Blindfold hides occupancy. Neutral discs show occupancy but hide sides.
      const selectable = blind || (discs ? Boolean(piece) : piece?.color === game.turn);
      button.onclick = () => {
        if (options.onSquare) {
          options.onSquare(square);
          return;
        }
        if (!options.interactive || !options.onMove) return;
        const from = this.stops[0]?.dataset.square;
        if (from && tryMove(from, square)) return;
        this.clearSelection();
        // Blindfold accepts any starting square, including empty squares, so
        // probing the board cannot identify pieces by their selectability.
        if (selectable && (showMoves ? from !== square : !from)) {
          select(button);
          setCursor(button);
        }
      };
      if (playable && selectable) {
        button.draggable = true;
        button.ondragstart = (event) => {
          this.fromDrag = square;
          event.dataTransfer?.setData("text/plain", square);
        };
        button.ondragend = () => { this.fromDrag = null; };
      }
      button.ondragover = (event) => event.preventDefault();
      button.ondrop = (event) => {
        event.preventDefault();
        const from = this.fromDrag || event.dataTransfer?.getData("text/plain");
        this.fromDrag = null;
        if (from && playable) tryMove(from, square);
      };
      buttons.push(button);
      grid.append(button);
    }
    this.root.append(grid);
    if (selected && playable) select(buttons.find(button => button.dataset.square === selected)!);
    const setCursor = this.wireKeys(grid, buttons, focusedSquare, options);
    this.animateMove(grid, game, orientation, options);
    if (this.pendingPromotion && options.interactive && options.onMove)
      this.renderPromotionChooser(grid, game, options);

    if (!blind && options.arrow && /^[a-h][1-8][a-h][1-8]/.test(options.arrow.uci)) {
      const from = idx(options.arrow.uci.slice(0, 2));
      const to = idx(options.arrow.uci.slice(2, 4));
      const xy = (index: number) =>
        orientation === "w"
          ? [(index % 8 + 0.5) * 100, (7 - Math.floor(index / 8) + 0.5) * 100]
          : [(7 - (index % 8) + 0.5) * 100, (Math.floor(index / 8) + 0.5) * 100];
      const a = xy(from);
      const b = xy(to);
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 800 800");
      svg.setAttribute("class", "board-arrow");
      svg.setAttribute("aria-hidden", "true");
      const defs = document.createElementNS(svg.namespaceURI, "defs");
      const marker = document.createElementNS(svg.namespaceURI, "marker");
      marker.setAttribute("id", "arrow-head");
      marker.setAttribute("markerWidth", "5");
      marker.setAttribute("markerHeight", "5");
      marker.setAttribute("refX", "3");
      marker.setAttribute("refY", "2.5");
      marker.setAttribute("orient", "auto");
      const path = document.createElementNS(svg.namespaceURI, "path");
      path.setAttribute("d", "M0,0 L5,2.5 L0,5 Z");
      path.setAttribute("fill", options.arrow.color === "green" ? "#45e5dd" : "#fb4fa3");
      marker.append(path);
      defs.append(marker);
      svg.append(defs);
      const line = document.createElementNS(svg.namespaceURI, "line");
      line.setAttribute("x1", String(a[0]));
      line.setAttribute("y1", String(a[1]));
      line.setAttribute("x2", String(b[0] - Math.sign(b[0] - a[0]) * 22));
      line.setAttribute("y2", String(b[1] - Math.sign(b[1] - a[1]) * 22));
      line.setAttribute("stroke", options.arrow.color === "green" ? "#45e5dd" : "#fb4fa3");
      line.setAttribute("stroke-width", "14");
      line.setAttribute("stroke-linecap", "round");
      line.setAttribute("stroke-opacity", ".82");
      line.setAttribute("marker-end", "url(#arrow-head)");
      svg.append(line);
      this.root.append(svg);
    }
  }

  /** One Tab stop for the board. DOM order already accounts for orientation. */
  private wireKeys(grid: HTMLElement, buttons: HTMLButtonElement[], focused: string | undefined,
    options: BoardOptions) {
    grid.inert = !!this.pendingPromotion;
    const start = focused ?? this.stops[0]?.dataset.square ?? options.entrySquare;
    let cursor = buttons.find(b => b.dataset.square === start) ?? buttons[0];
    cursor.tabIndex = 0;
    const setCursor = (button: HTMLButtonElement) => {
      if (cursor === button) return;
      cursor.tabIndex = -1;
      cursor = button;
      cursor.tabIndex = 0;
    };
    grid.addEventListener("focusin", event => setCursor(event.target as HTMLButtonElement));
    if (focused && !grid.inert) cursor.focus({ preventScroll: true });

    grid.onkeydown = event => {
      if (event.ctrlKey || event.metaKey || event.defaultPrevented) return;
      const stops = this.stops;
      const origin = stops[0];
      if (event.key === "Tab") {
        // Stop at each legal destination once. At the ends native Tab leaves
        // the board, with no positive tabindex values to reorder the page.
        const i = stops.indexOf(cursor);
        const next = i >= 0 && stops[i + (event.shiftKey ? -1 : 1)];
        if (next) {
          event.preventDefault();
          next.focus();
        }
        return;
      }
      if (event.altKey) return;
      if (event.key === "Escape" && origin) {
        event.preventDefault();
        this.clearSelection();
        origin.focus();
        return;
      }
      const i = buttons.indexOf(cursor);
      let next: number;
      switch (event.key) {
        case "ArrowUp": next = i - 8; break;
        case "ArrowDown": next = i + 8; break;
        case "ArrowLeft": next = i % 8 === 0 ? i : i - 1; break;
        case "ArrowRight": next = i % 8 === 7 ? i : i + 1; break;
        default: return; // Native buttons handle Enter and Space.
      }
      event.preventDefault();
      buttons[next]?.focus();
    };
    return setCursor;
  }

  private focusSquare(square: string) {
    // Play can replace the entire mount when accepting a move.
    const mount = this.root.isConnected ? this.root : this.root.ownerDocument.getElementById(this.root.id);
    mount?.querySelector<HTMLElement>(`[data-square="${square}"]`)?.focus();
  }

  /** Underpromotion is real chess: always ask, never silently default to a queen. */
  private renderPromotionChooser(grid: HTMLElement, game: Chess, options: BoardOptions) {
    const pending = this.pendingPromotion!;
    grid.inert = true;
    const names: Record<string, string> = { q: "queen", r: "rook", b: "bishop", n: "knight" };
    const overlay = document.createElement("div");
    overlay.className = "promotion-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-label", `Choose the piece to promote to on ${pending.to}`);
    const title = document.createElement("p");
    title.className = "promotion-title";
    title.textContent = `Promote on ${pending.to}`;
    overlay.append(title);
    const row = document.createElement("div");
    row.className = "promotion-choices";
    const finish = (uci: string | null) => {
      const owner = overlay.ownerDocument;
      const hadFocus = overlay.contains(owner.activeElement);
      this.pendingPromotion = null;
      overlay.remove();
      grid.inert = false;
      if (!uci) {
        this.focusSquare(pending.from);
        return;
      }
      options.onMove!(uci);
      // Recover lost keyboard focus without overriding a study's next action.
      if (hadFocus && owner.activeElement === owner.body)
        this.focusSquare(pending.to);
    };
    for (const piece of ["q", "r", "b", "n"] as const) {
      const move = pending.moves.find((candidate) => candidate.uci.endsWith(piece));
      if (!move) continue;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "promotion-choice";
      button.setAttribute("aria-label", `Promote to ${names[piece]}`);
      button.append(pieceImage(game.turn, piece));
      button.onclick = () => finish(move.uci);
      row.append(button);
    }
    overlay.append(row);
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "promotion-cancel";
    cancel.textContent = "Cancel";
    cancel.onclick = () => finish(null);
    overlay.append(cancel);
    overlay.onkeydown = (event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        finish(null);
      }
    };
    this.root.append(overlay);
    overlay.querySelector<HTMLElement>(".promotion-choice")?.focus();
  }

  private animateMove(grid: HTMLDivElement, game: Chess, orientation: Color, options: BoardOptions) {
    this.settleAt = 0;
    const owner = this.root.id ? this.root.closest<HTMLElement>("#app") ?? this.root : this.root;
    const slot = this.root.id + ":" + (this.root.closest<HTMLElement>("[data-room]")?.dataset.room ?? "");
    let positions = lastPositions.get(owner);
    if (!positions) lastPositions.set(owner, positions = new Map());
    const { lastMove } = options;
    if (!lastMove || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(lastMove)) {
      positions.delete(slot);
      return;
    }
    const ply = game.history.at(-1);
    const after = ply?.after ?? game.fen();
    const key = `${after}|${lastMove}`;
    const previous = positions.get(slot);
    positions.set(slot, { key });
    if (previous?.key === key) return;
    if (options.blind === "blindfold" || !grid.isConnected || document.hidden ||
        document.body.dataset.motion === "reduce" || window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        typeof grid.animate !== "function") return;

    const direction = orientation === "w" ? 1 : -1;
    const path = (from: string, to: string): Path => {
      const a = idx(from), b = idx(to);
      return { to, dx: direction * (a % 8 - b % 8), dy: direction * (Math.floor(b / 8) - Math.floor(a / 8)) };
    };
    const destination = lastMove.slice(2, 4);
    const move = path(lastMove.slice(0, 2), destination);
    const paths = [move];
    if (game.board[idx(destination)]?.type === "k" && /^e([18])[cg]\1$/.test(lastMove)) {
      const short = destination[0] === "g", rank = destination[1];
      move.lift = true;
      paths.push(path((short ? "h" : "a") + rank, (short ? "f" : "d") + rank));
    }

    const master = options.tempo === "master";
    const distance = Math.hypot(move.dx, move.dy);
    const duration = master
      ? Math.min(158, Math.round(76 + 26 * Math.sqrt(distance)))
      : Math.min(420, Math.round(250 + 30 * distance));
    const easing = master ? "cubic-bezier(.2, .55, .3, 1)" : "cubic-bezier(.32, .08, .26, 1)";
    const requested = performance.now();
    const glide: Glide = { after, orientation, blind: options.blind, paths, duration, start: requested };
    if (!master) {
      this.settleAt = requested + duration + 60;
      positions.set(slot, { key, glide });
    }

    // A fast reply can replace the grid before the preceding move lands.
    // Continue only surviving pieces from the immediately preceding position.
    const prior = previous?.glide;
    const continuing = !master && prior && prior.after === ply?.before &&
      prior.orientation === orientation && prior.blind === options.blind &&
      requested - prior.start < prior.duration ? prior : undefined;
    const survivors = continuing?.paths.filter(p =>
      game.board[idx(p.to)] && !paths.some(next => next.to === p.to));

    // Only one layout read, even for castling. The browser interpolates the
    // transforms, while squares and keyboard targets stay at the new position.
    requestAnimationFrame(() => {
      if (!grid.isConnected || document.hidden || performance.now() - requested > duration) return;
      const { width, height } = grid.getBoundingClientRect();
      if (!width || !height) return;
      glide.start = performance.now();
      const slidePiece = ({ to, dx, dy, lift: king }: Path, ms: number, elapsed = 0) => {
        const piece = grid.querySelector<HTMLElement>(`[data-square="${to}"] .piece`);
        if (!piece?.animate || (!dx && !dy)) return;
        const square = piece.parentElement!;
        // Keep the moving piece above hovered squares. When castling, the
        // king lifts slightly into the board as the rook slips underneath.
        const x = dx * width / 8, y = dy * height / 8;
        const frames = [{ transform: `translate(${x}px, ${y}px)` }];
        if (king) {
          const lift = height / 30 * (to[1] === "1" ? -direction : direction);
          frames.push({ transform: `translate(${x / 2}px, ${lift}px) scale(1.05)` });
        }
        frames.push({ transform: "translate(0, 0)" });
        const slide = piece.animate(frames, { duration: ms, easing, delay: -elapsed });
        square.classList.add("travelling");
        if (king) square.classList.add("travelling-king");
        slide.onfinish = slide.oncancel = () => square.classList.remove("travelling", "travelling-king");
      };
      if (continuing && survivors) {
        const elapsed = glide.start - continuing.start;
        if (elapsed < continuing.duration)
          for (const p of survivors) slidePiece(p, continuing.duration, elapsed);
      }
      for (const p of paths) slidePiece(p, duration);
    });
  }
}
