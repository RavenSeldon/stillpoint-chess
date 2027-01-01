import test from 'node:test';import assert from 'node:assert/strict';
import {Chess} from '../../dist/assets/core/chess/Chess.js';
import {validateContent,masters,openings,endgames,calculations,starterBlunders,calculationStart,transferPuzzles} from '../../dist/assets/data/content.js';
test('6 openings, 12 historical full games, 5 drills, 8 calculations legally verified',()=>{assert.equal(openings.length,6);assert.equal(masters.length,12);assert.equal(endgames.length,5);assert.equal(calculations.length,8);assert.equal(validateContent(),39)});
test('every endgame drill declares a measurable success condition aligned with its goal',()=>{for(const e of endgames){assert.ok(['promote','mate','draw','win'].includes(e.success),e.id);if(e.success==='draw')assert.match(e.goal,/draw/i);if(e.success==='mate')assert.match(e.goal,/checkmate/i);if(e.success==='promote')assert.match(e.goal,/promot/i)}});
test('historical games complete scores and commentary attached to existing positions',()=>{const counts=[33,71,51,82,87,49,84,112,99,57,103,75];masters.forEach((m,i)=>{const g=new Chess().loadPgn(m.score);assert.equal(g.history.length,counts[i],m.id);assert.ok(m.notes.length>=4);for(const n of m.notes)assert.ok(n.ply<g.history.length)})});
test('three starter mate-in-one examples verified as legal mates with concrete lessons',()=>{const examples=starterBlunders();assert.equal(examples.length,3);for(const b of examples){const g=new Chess(b.fen);g.move(b.best);assert.ok(g.result());assert.ok(b.lesson.length>50)}});
test('every opening ply and calculation answer has an authored explanation',()=>{for(const opening of openings){assert.equal(opening.explanations.length,opening.moves.length,opening.id);for(const explanation of opening.explanations)assert.ok(explanation.trim().length>30,opening.id)}for(const calculation of calculations)assert.ok(calculation.explanation.trim().length>30,calculation.id)});
test('every calculate sequence comes from recorded opening path',()=>{for(const c of calculations){const g=calculationStart(c);for(const m of c.sequence)g.move(m);assert.doesNotThrow(()=>g.move(c.answer))}});


test('absolute-pin transfer positions replay from ordinary opening sequences',()=>{
  const sources={
    'transfer-pin-1':['e4','e5','Nf3','Nc6','Bc4','d6'],
    'transfer-pin-2':['d4','Nf6','c4','e6','Nc3'],
  };
  for(const [id,moves] of Object.entries(sources)){
    const puzzle=transferPuzzles.find((item)=>item.id===id);
    const game=new Chess();
    for(const move of moves)game.move(move);
    assert.equal(game.fen(),puzzle.fen,id);
    assert.doesNotThrow(()=>new Chess(puzzle.fen).move(puzzle.best),id);
  }
});

test('all 48 master decisions point at the intended move, before it is shown', () => {
  const decisions = {
    morphy: 'Qb3 Nxb5 Rxd7 Rd8#', capablanca: 'd5 Nxf2 Ke2 Bxf7+',
    tal: 'Nd6 Qh4 Nh6+ Rxa1', fischer: 'Na4 Be6 Bxc4+ Rc2#',
    kasparov: 'Rxd4 Ka4 Bf1 Rd7', kramnik: 'Qb3 Bxe6 Nb5 Nd8+',
    polgar: 'Nd4 Re6 Ke4 Rcc7', anand: 'f5 e4 Qe8 Rg2+',
    carlsen: 'c4 b4 Nd4 Qh6+', hou: 'Bb5 Bxc5 Nfxe5 Nd2',
    'carlsen-nakamura': 'Bxe6 Bb2 Rxf4 Ke7', 'dubov-karjakin': 'exd6 Qxg6 Be5 Rxg7+',
  };
  assert.deepEqual(masters.map(m => m.id), Object.keys(decisions));
  assert.equal(masters.filter(m => m.year === 2020).length, 2);
  for (const m of masters) {
    const { history } = new Chess().loadPgn(m.score);
    assert.equal(new URL(m.source).protocol, 'https:');
    assert.deepEqual(m.notes.map(note => history[note.ply].san), decisions[m.id].split(' '), m.id);
    assert.ok(m.notes.every((n, i) => !i || n.ply > m.notes[i - 1].ply));
  }
});

test('every new game title and decision has teaching copy in all supported languages', async () => {
  const { translateText } = await import('../../dist/assets/ui/localization.js');
  for (const m of masters.filter(m => m.year >= 2000)) {
    for (const text of [m.title, ...m.notes.map(n => n.text)]) {
      for (const language of ['fr', 'nl', 'zh']) {
        assert.notEqual(translateText(text, language), text, language + ' ' + m.id);
      }
    }
  }
});
