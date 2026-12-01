import test from 'node:test';import assert from 'node:assert/strict';
import {freshSrs,review,reviewAssisted,due} from '../../dist/assets/core/srs/scheduler.js';
import {shortestKnightPath,validateKnightPath,squareIsLight} from '../../dist/assets/core/eval/knight.js';
import {freshState,validateSave} from '../../dist/assets/core/storage/db.js';
import {search} from '../../dist/assets/core/engine/search.js';
import {Chess,INITIAL_FEN} from '../../dist/assets/core/chess/Chess.js';
test('independent reviews advance only at due dates and lapses enter relearning',()=>{let s=freshSrs(),now=0;for(const days of [1,3,7,14,30]){s=review(s,true,now);assert.equal(s.intervalDays,days);now=s.nextDueTimestamp}assert.equal(s.correctCount,5);assert.equal(due(s,now-1),false);s=review(s,false,now);assert.equal(s.intervalDays,1);assert.equal(s.lapseCount,1);assert.equal(s.relearning,true);assert.ok(s.easeFactor>=1.3)});
test('knight BFS exact path and square parity',()=>{const path=shortestKnightPath('b1','f6');assert.equal(path.length-1,3);assert.ok(validateKnightPath(path,'b1','f6'));assert.equal(shortestKnightPath('a1','a1').length-1,0);assert.equal(squareIsLight('a1'),false);assert.equal(squareIsLight('a2'),true);assert.equal(squareIsLight('h8'),false)});
test('backup validation accepts real schema and rejects invalid',()=>{const st=freshState();assert.deepEqual(validateSave(st),st);assert.throws(()=>validateSave({version:1,games:[]}));assert.throws(()=>validateSave({...st,version:99}));assert.throws(()=>validateSave({...st,blunders:[{id:'bad',fen:'invalid'}]}));assert.throws(()=>validateSave({...st,stats:{...st.stats,coordinateBest:-1}}))});
test('assisted review counts the attempt but never advances mastery',()=>{let s=review(review(freshSrs(),true,0),true,0);const mastery=s.masteryPercent,correct=s.correctCount;s=reviewAssisted(s,0);assert.equal(s.attempts,3);assert.equal(s.correctCount,correct);assert.equal(s.masteryPercent,mastery);assert.equal(s.intervalDays,1);assert.equal(due(s,0),false);assert.equal(due(s,86400000),true)});
test('game strength and blunder scheduling fields validate',()=>{const st=freshState();st.games=[{id:'g1',date:1,pgn:'1. e4 e5',result:'1-0',playerSide:'w',mode:'play',strength:4}];st.blunders=[{id:'b1',fen:'6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1',bad:'Re2',best:'Re8#',solved:1,starter:false,title:'t',intervalDays:3,nextDueTimestamp:999}];assert.equal(validateSave(st).games[0].strength,4);assert.equal(validateSave(st).blunders[0].intervalDays,3);assert.throws(()=>validateSave({...st,games:[{...st.games[0],strength:9}]}));assert.throws(()=>validateSave({...st,blunders:[{...st.blunders[0],intervalDays:-1}]}))});
test('offline minimax produces a legal chess move at depth 2',()=>{const a=search(INITIAL_FEN,2,2000);assert.equal(typeof a.bestMove,'string');const g=new Chess();assert.doesNotThrow(()=>g.move(a.bestMove));assert.ok(a.nodes>20)});


test('pin blunders and their provenance survive backup validation round trips',()=>{
  const st=freshState();
  st.blunders=[{id:'pin-own',fen:'r1bqkbnr/ppp2ppp/2np4/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4',bad:'Bb3',best:'Bb5',solved:1,starter:false,title:'Pin lesson',pattern:'pin',sourceGameId:'game-pin',moveNumber:4,occurrences:[{timestamp:123,bad:'Bb3',gameId:'game-pin',moveNumber:4,ply:7}]}];
  st.learning=[{id:'pin-attempt',area:'tactics',correct:true,outcome:'independent',key:'transfer:transfer-pin-1',timestamp:456,demonstratedPattern:'pin',novelty:'new',transferType:'cued-transfer'}];
  const restored=validateSave(JSON.parse(JSON.stringify(st)));
  assert.equal(restored.blunders[0].pattern,'pin');
  assert.equal(restored.blunders[0].sourceGameId,'game-pin');
  assert.deepEqual(restored.blunders[0].occurrences,st.blunders[0].occurrences);
  assert.deepEqual(restored.learning,st.learning);
  assert.throws(()=>validateSave({...st,blunders:[{...st.blunders[0],pattern:'skewer'}]}),/Invalid blunder/);
});
