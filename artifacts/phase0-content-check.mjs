import assert from "node:assert/strict";
import { Chess } from "../dist/assets/core/chess/Chess.js";
import { classifyPattern } from "../dist/assets/core/learning/patterns.js";

const results = [];
function check(id, fen, move, expectedPattern, reply) {
  const game = new Chess(fen);
  const played = game.move(move);
  const pattern = classifyPattern(fen, move);
  assert.equal(pattern, expectedPattern, `${id}: pattern`);
  let replySan = null;
  if (reply) {
    replySan = game.move(reply).san;
    if (reply.endsWith("#")) assert.equal(game.result(), fen.split(" ")[1] === "w" ? "0-1" : "1-0", `${id}: mate result`);
  }
  results.push({ id, fen, move: played.san, pattern, reply: replySan, resultingFen: game.fen() });
}

// A defended lookalike: Nxd4 is legal, but ...exd4 recaptures.
{
  const fen = "r1bqkb1r/pppp1ppp/8/4p3/3nP3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 1";
  const game = new Chess(fen);
  game.move("Nxd4");
  game.move("exd4");
  results.push({ id: "slice-defended-contrast", fen, sequence: ["Nxd4", "exd4"], resultingFen: game.fen() });
}

// Geometry is real, but the fork permits a rule-verified mate in one.
check(
  "slice-fork-unsound",
  "8/3r2k1/8/7q/4N3/8/5PPP/6K1 w - - 0 1",
  "Nf6",
  "fork",
  "Qd1#",
);

// Relative pin from an ordinary Queen's Gambit sequence; moving the knight is legal.
{
  const game = new Chess();
  for (const move of ["d4", "d5", "c4", "e6", "Nc3", "Nf6", "Bg5"]) game.move(move);
  const fen = game.fen();
  game.move("Nh5");
  results.push({ id: "slice-relative-pin", fen, legalKnightMove: "Nh5", resultingFen: game.fen() });
}

// Creating an absolute pin is not inherently sound: ...Qd1# refutes it.
check(
  "slice-pin-unsound",
  "4k3/8/B1n5/7q/2P5/8/5PPP/6K1 w - - 0 1",
  "Bb5",
  "pin",
  "Qd1#",
);

// Held-out mixed-assessment candidates, never shown in the teaching path.
check("assess-loose-new", "6k1/8/8/8/Qb6/8/8/6K1 w - - 0 1", "Qxb4", "hanging-piece");
check("assess-fork-new", "6k1/4r3/7q/8/3NP3/8/8/6K1 w - - 0 1", "Nf5", "fork");
check("assess-pin-new", "4k3/1p6/B1n5/8/8/8/5PPP/6K1 w - - 0 1", "Bb5", "pin");

// The same capture is refuted by a defender in a no-profitable-capture contrast.
{
  const fen = "6k1/8/8/2p5/Qb6/8/8/6K1 w - - 0 1";
  const game = new Chess(fen);
  game.move("Qxb4");
  game.move("cxb4");
  results.push({ id: "assess-defended-new", fen, sequence: ["Qxb4", "cxb4"], resultingFen: game.fen() });
}

// A second disjoint held-out set prevents one observation becoming a broad claim.
check("assess-loose-new-2", "6k1/8/8/8/8/r7/8/Q5K1 w - - 0 1", "Qxa3", "hanging-piece");
check("assess-fork-new-2", "r5k1/7q/8/8/8/5P2/2B5/6K1 w - - 0 1", "Be4", "fork");
check("assess-pin-new-2", "k7/n7/8/8/8/8/4K3/7R w - - 0 1", "Ra1", "pin");
{
  const fen = "6k1/8/8/8/1p6/r7/8/Q5K1 w - - 0 1";
  const game = new Chess(fen);
  game.move("Qxa3");
  game.move("bxa3");
  results.push({ id: "assess-defended-new-2", fen, sequence: ["Qxa3", "bxa3"], resultingFen: game.fen() });
}

console.log(JSON.stringify(results, null, 2));
