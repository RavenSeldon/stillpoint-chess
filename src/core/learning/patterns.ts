import { Chess, idx, coord, type Color } from "../chess/Chess.js";

/**
 * A small set of tactical patterns that can be verified from the rules alone.
 * Anything we cannot verify stays unclassified rather than being dressed up
 * as an explanation — conservative truth over confident invention.
 */
export const tacticPatterns = ["mate-one", "hanging-piece", "fork", "pin"] as const;
export type TacticPattern = typeof tacticPatterns[number];

export const patternLabels: Record<TacticPattern, string> = {
  "mate-one": "mate in one",
  "hanging-piece": "loose material",
  fork: "fork",
  pin: "absolute pin",
};

type Step = { file: number; rank: number };

function slidingStep(from: number, to: number, type: string): Step | null {
  const file = to % 8 - from % 8;
  const rank = Math.floor(to / 8) - Math.floor(from / 8);
  const straight = (file === 0) !== (rank === 0);
  const diagonal = file !== 0 && Math.abs(file) === Math.abs(rank);
  if (!((type === "r" && straight) || (type === "b" && diagonal) || (type === "q" && (straight || diagonal)))) return null;
  return { file: Math.sign(file), rank: Math.sign(rank) };
}

function clearRay(board: (unknown | null)[], from: number, to: number, step: Step) {
  let cursor = from + step.file + step.rank * 8;
  while (cursor !== to) {
    if (board[cursor]) return false;
    cursor += step.file + step.rank * 8;
  }
  return true;
}

export function demonstratesPattern(
  demonstrated: TacticPattern | null | undefined,
  target: TacticPattern | undefined,
): boolean {
  return target !== undefined && demonstrated === target;
}

/** Return only absolute king pins established by one line piece at `from`. */
function absolutePinTargets(game: Chess, from: number, enemy: Color): Set<number> {
  const pinned = new Set<number>();
  const moved = game.board[from];
  const king = game.board.findIndex((piece) => piece?.color === enemy && piece.type === "k");
  if (!moved || king < 0) return pinned;
  for (const [target, piece] of game.board.entries()) {
    if (!piece || piece.color !== enemy || piece.type === "k") continue;
    const step = slidingStep(from, target, moved.type);
    if (!step || !clearRay(game.board, from, target, step)) continue;
    let file = target % 8 + step.file;
    let rank = Math.floor(target / 8) + step.rank;
    while (file >= 0 && file < 8 && rank >= 0 && rank < 8) {
      const cursor = rank * 8 + file;
      if (cursor === king) {
        pinned.add(target);
        break;
      }
      if (game.board[cursor]) break;
      file += step.file;
      rank += step.rank;
    }
  }
  return pinned;
}

/**
 * Classify the verified tactical idea behind the best move (SAN or UCI) in a
 * position. Returns null when no reliably identifiable pattern exists.
 */
export function classifyPattern(fen: string, bestMove: string): TacticPattern | null {
  try {
    const before = new Chess(fen);
    const mover = before.turn;
    const enemy: Color = mover === "w" ? "b" : "w";
    const game = new Chess(fen);
    const record = game.move(bestMove);
    const to = record.uci.slice(2, 4);
    const captured = before.board[idx(to)];

    // Mate in one: verified by the rules, not by evaluation.
    if (record.san.includes("#")) return "mate-one";

    // Fork: after the move, the moved piece alone attacks at least two enemy
    // pieces of at least minor-piece value (the king counts: a check fork).
    const targets = game.board.filter((piece, index) => {
      if (!piece || piece.color !== enemy || piece.type === "p") return false;
      return game.attackersOf(coord(index), mover).includes(to);
    });
    if (targets.length >= 2) return "fork";

    const beforePins = absolutePinTargets(before, idx(record.uci.slice(0, 2)), enemy);
    const afterPins = absolutePinTargets(game, idx(to), enemy);
    if ([...afterPins].some((target) => !beforePins.has(target))) return "pin";

    // Loose material: the best move captures something no enemy piece defended.
    // A king alone counts only when the capturing piece is itself protected;
    // otherwise the "tactic" would simply lose the piece to the king.
    if (captured && record.san.includes("x")) {
      const allDefenders = before.attackersOf(to, enemy);
      const defenders = allDefenders.filter((square) => before.board[idx(square)]?.type !== "k");
      if (!defenders.length) {
        if (!allDefenders.length) return "hanging-piece";
        if (game.attackersOf(to, mover).length > 0) return "hanging-piece";
      }
    }
    return null;
  } catch {
    return null;
  }
}
