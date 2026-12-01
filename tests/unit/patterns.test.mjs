import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyPattern } from '../../dist/assets/core/learning/patterns.js';
import { transferPuzzles } from '../../dist/assets/data/content.js';

test('rules-verified patterns classify honestly', () => {
  assert.equal(classifyPattern('rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 1', 'Qh4#'), 'mate-one');
  assert.equal(classifyPattern('r1bqkb1r/pppp1ppp/4p3/8/3nP3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 1', 'Nxd4'), 'hanging-piece');
  assert.equal(classifyPattern('r1bqk2r/pp1p1ppp/2n5/1N2p3/4P3/8/PPPP1PPP/R1BQKBNR w KQkq - 0 1', 'Nc7+'), 'fork');
  assert.equal(classifyPattern('r1bqk2r/pp2pppp/2nb1n2/2p5/4P3/2N2N2/PPPP1PPP/R1BQKB1R w KQkq - 0 1', 'e5'), 'fork');
  assert.equal(classifyPattern('r1bqkbnr/ppp2ppp/2np4/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4', 'Bb5'), 'pin');
  assert.equal(classifyPattern('rnbqkb1r/pppp1ppp/4pn2/8/2PP4/2N5/PP2PPPP/R1BQKBNR b KQkq - 1 3', 'Bb4'), 'pin');
  // A relative pin to a queen is not promoted to an absolute-pin claim.
  assert.equal(classifyPattern('rnbqkb1r/pp1ppppp/2p2n2/8/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 0 1', 'Bg5'), null);
  // Moving along an existing pin maintains it; it does not create a new one.
  assert.equal(classifyPattern('k7/8/8/8/8/n7/8/R6K w - - 0 1', 'Ra2'), null);
  // A second piece behind the target obstructs the ray to the king.
  assert.equal(classifyPattern('k7/8/8/8/r7/n7/8/1R5K w - - 0 1', 'Ra1'), null);
});

test('unverifiable or quiet positions stay unclassified', () => {
  assert.equal(classifyPattern('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'e4'), null);
  // A defended capture is not loose material.
  assert.equal(classifyPattern('rnbqkb1r/ppp2ppp/4pn2/3p4/3P4/2N5/PPP1PPPP/R1BQKBNR w KQkq - 0 1', 'Nxd5'), null);
  // A pawn nobody defends is loose material too, however small.
  assert.equal(classifyPattern('rnbqkb1r/pppp1ppp/5n2/4p3/4P3/2N2N2/PPPP1PPP/RNBQKB1R w KQkq - 0 1', 'Nxe5'), 'hanging-piece');
  assert.equal(classifyPattern('invalid fen', 'e4'), null);
});

test('every authored transfer puzzle verifies against its declared pattern', () => {
  assert.equal(transferPuzzles.length, 8);
  for (const puzzle of transferPuzzles)
    assert.equal(classifyPattern(puzzle.fen, puzzle.best), puzzle.pattern, puzzle.id);
});
