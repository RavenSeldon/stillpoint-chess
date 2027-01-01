import { Chess } from "chess.js";
export { Chess };
export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
export const other = (c) => (c === "w" ? "b" : "w");
const uciOf = (m) => m.from + m.to + (m.promotion || "");

/** Always rebuild by ordered replay: repetition cannot be recovered from a FEN alone. */
export function replay(moves, fen = START_FEN) {
  const game = new Chess(fen);
  for (const uci of moves) game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return game;
}
export const legalUcis = (game) => game.moves({ verbose: true }).map(uciOf);

/** Friendly text (SAN or UCI) to one exact legal UCI, or null. Used by clients and chat, never by the authority. */
export function toUci(game, text) {
  const raw = String(text).trim();
  const wanted = raw.replace(/0/g, "O").replace(/[+#!?=]/g, "").toLowerCase();
  if (!wanted || wanted.length > 10) return null;
  const all = game.moves({ verbose: true });
  const exact = all.filter((m) => uciOf(m) === raw.toLowerCase());
  if (exact.length === 1) return uciOf(exact[0]);
  const clean = (m) => m.san.replace(/[+#=]/g, "");
  // Case matters first: bxc3 is a pawn, Bxc3 is a bishop.
  const cased = all.filter((m) => clean(m) === raw.replace(/0/g, "O").replace(/[+#!?=]/g, ""));
  if (cased.length === 1) return uciOf(cased[0]);
  const loose = all.filter((m) => clean(m).toLowerCase() === wanted);
  return loose.length === 1 ? uciOf(loose[0]) : null;
}

const key = (game) => game.fen().split(" ").slice(0, 4).join(" ");

/** Mate, then stalemate, then material, then third occurrence, then fifty moves. */
export function boardOutcome(moves, fen = START_FEN) {
  return evaluate(moves, fen);
}

// Validate the submitted suffix in the same replay that counts repetitions.
// Reject a spurious promotion suffix even if chess.js accepts it on a normal move.
// Never hydrate repetition from FEN. Reuse the validated board only when
// its entire ordered history matches the committed moves for this game.
// A refusal, restart, retry, branch or failed write therefore falls back to replay.
const boards = new Map();
export function checkedMove(moves, uci, boardId) {
  if (typeof uci !== "string" || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return false;
  return evaluate(moves, START_FEN, uci, boardId);
}

function evaluate(moves, fen, submitted, boardId) {
  const cached = boardId && boards.get(boardId);
  if (cached) boards.delete(boardId);
  const hit = cached && moves.length === cached.line.length && moves.every((m,i)=>m===cached.line[i]);
  const game = hit ? cached.game : new Chess(fen);
  const seen = hit ? cached.seen : new Map([[key(game), 1]]);
  if (!hit) for (const uci of moves) {
    game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    seen.set(key(game), (seen.get(key(game)) || 0) + 1);
  }
  if (submitted) {
    let move;
    try { move = game.move({from:submitted.slice(0,2), to:submitted.slice(2,4), promotion:submitted[4]}); }
    catch { return false; }
    if (uciOf(move) !== submitted) return false;
    const k = key(game);
    seen.set(k, (seen.get(k) || 0) + 1);
    if (boardId) {
      if (boards.size >= 512) boards.delete(boards.keys().next().value);
      boards.set(boardId,{game,seen,line:[...moves,submitted]});
    }
  }
  if (game.isCheckmate()) return { winner: other(game.turn()), reason: "checkmate" };
  if (game.isStalemate()) return { winner: null, reason: "stalemate" };
  if (game.isInsufficientMaterial()) return { winner: null, reason: "material" };
  if (seen.get(key(game)) >= 3) return { winner: null, reason: "repetition" };
  if (Number(game.fen().split(" ")[4]) >= 100) return { winner: null, reason: "fifty_moves" };
  return null;
}

/**
 * Arena house timeout rule v1 (not FIDE, not USCF): draw when the opponent has only a king,
 * king and exactly one knight, or king and bishops all on one square colour. Otherwise a loss.
 */
export function flagOutcome(game, flagged) {
  const winner = other(flagged);
  const men = game.board().flat().filter((p) => p && p.color === winner && p.type !== "k");
  const shade = (sq) => (sq.charCodeAt(0) + Number(sq[1])) % 2;
  const lone = men.length === 0;
  const oneKnight = men.length === 1 && men[0].type === "n";
  const oneShade = men.length > 0 && men.every((p) => p.type === "b") && new Set(men.map((p) => shade(p.square))).size === 1;
  return lone || oneKnight || oneShade
    ? { winner: null, reason: "timeout_material" }
    : { winner, reason: "timeout" };
}

/** PGN with the declared result preserved, including resignations and timeouts. */
export function toPgn({ moves, fen = START_FEN, white, black, outcome, event, round, date, tc }) {
  const game = replay(moves, fen);
  const result = !outcome ? "*" : outcome.winner === "w" ? "1-0" : outcome.winner === "b" ? "0-1" : "1/2-1/2";
  const why = { checkmate: "normal", stalemate: "normal", material: "normal", repetition: "normal", fifty_moves: "normal", resignation: "normal", timeout: "time forfeit", timeout_material: "time forfeit", arbiter: "adjudication", withdrawal: "abandoned" };
  const head = { Event: event, Site: "Stillpoint Arena", Date: date, Round: round, White: white, Black: black, Result: result, TimeControl: tc, Termination: why[outcome?.reason] || "unterminated" };
  for (const [k, v] of Object.entries(head)) if (v) game.setHeader(k, String(v));
  return game.pgn().trim().replace(/\s(\*|1-0|0-1|1\/2-1\/2)$/, "") + " " + result + "\n";
}
