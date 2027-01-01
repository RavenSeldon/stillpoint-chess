// Local sparring only. The bundled chess.js 1.4.0 provides a reversible
// 0x88 move generator. Keep its private API inside this isolated worker.
// Pass an integer per event for opening variety. No timers or global state
// survive the call. The caller's position and move history are never edited.
export function chooseMove(game, ms, variety = 0) {
  const spent = () => performance.now();
  const stop = spent() + Math.max(0, Math.min(3000, Number(ms) || 0) - 6);
  const fen = game.fen(), pos = new game.constructor(fen);
  const roots = pos._moves();
  if (!roots.length || game.isThreefoldRepetition() || game.isDrawByFiftyMoves() || game.isInsufficientMaterial()) return null;
  const coord = i => "abcdefgh"[i & 7] + (8 - (i >> 4));
  const uci = m => coord(m.from) + coord(m.to) + (m.promotion || "");
  if (roots.length === 1) return uci(roots[0]);

  // Exact starting positions only. Each suggestion must still be legal.
  const first = "rnbqkbnr/pppppppp/8/8/";
  const book = {
    "8/8/PPPPPPPP/RNBQKBNR w": ["e2e4","d2d4","c2c4","g1f3"],
    "4P3/8/PPPP1PPP/RNBQKBNR b": ["e7e5","c7c5","c7c6","e7e6"],
    "3P4/8/PPP1PPPP/RNBQKBNR b": ["d7d5","g8f6","e7e6","c7c6"],
    "2P5/8/PP1PPPPP/RNBQKBNR b": ["e7e5","g8f6","c7c5","e7e6"],
    "8/5N2/PPPPPPPP/RNBQKB1R b": ["d7d5","g8f6","c7c5","g7g6"]
  };
  if (fen.startsWith(first) && fen.endsWith(" 1") && fen.includes(" KQkq ")) {
    const options = book[fen.slice(first.length).split(" KQkq ")[0]];
    const line = options && options[(variety >>> 0) % options.length];
    if (line && roots.some(m => uci(m) === line)) return line;
  }
  const mate = 30000;
  const val = {p:100,n:322,b:335,r:505,q:925,k:0};
  const center = i => 7 - Math.abs((i & 7) - 3.5) - Math.abs((i >> 4) - 3.5);
  const sq = (p,i,w,end) => {
    const x = i & 7, y = w ? 7 - (i >> 4) : i >> 4, c = center(i);
    switch (p) {
      case 'p': return [0,0,3,9,17,35,70,0][y] + (x===3 || x===4 ? (y>=3 ? 20 : y===1 ? -12 : 4) : c);
      case 'n': return c * 8 - (y === 0 ? 12 : 0);
      case 'b': return c * 4 - (y === 0 ? 9 : 0);
      case 'r': return y === 6 ? 24 : c;
      case 'q': return c * 2 - (!end && y > 2 ? 12 : 0);
      case 'k': return end ? c * 8 : (y === 0 && (x === 6 || x === 2) ? 35 : -c * 6);
    }
  };
  function evaluate() {
    let white = 0, heavy = 0, bishops = 0, pawns = 0;
    const board = pos._board;
    for (let i=0;i<120;i++) {
      if (i & 8) { i+=7;continue; }
      const man = board[i]; if (!man || man.type==='k') continue;
      const w = man.color==='w', sign = w ? 1 : -1, p = man.type;
      white += sign * (val[p] + sq(p,i,w,false));
      if (p==='p') {
        const bit = 1 << ((i & 7) + (w ? 0 : 8));
        if (pawns & bit) white -= 15 * sign;
        pawns |= bit;
      } else {
        heavy += val[p];
        if (p==='b') {
          const bit = w ? 1 : 2;
          if (bishops & bit) white += sign * 26;
          bishops |= bit;
        }
      }
    }
    const wk=pos._kings.w, bk=pos._kings.b, end = heavy<=1450;
    white += sq('k',wk,true,end) - sq('k',bk,false,end);
    if (end && Math.abs(white)>375) {
      const dist = Math.abs((wk & 7)-(bk & 7)) + Math.abs((wk >> 4)-(bk >> 4));
      white += Math.sign(white) * (8 * (14-dist) - 9 * center(white>0 ? bk : wk));
    }
    return pos.turn() === 'w' ? white : -white;
  }

  const bestAt = new Map(), counts = new Map(game._positionCount);
  const timeout = {};
  const value = m => (m.promotion ? val[m.promotion] * 10 : 0) +
      (m.captured ? 1000 + 12*val[m.captured] - val[m.piece] : 0) +
      (m.piece==='k' && Math.abs(m.to-m.from)===2 ? 60 : 0) +
      sq(m.piece,m.to,m.color==='w',false)-sq(m.piece,m.from,m.color==='w',false);
  function order(list,hash) {
    const pv = bestAt.get(hash);
    for (const m of list) m.priority = pv && m.from===pv.from && m.to===pv.to && m.promotion===pv.promotion ? 50000 : value(m);
    return list.sort((a,b)=>b.priority-a.priority);
  }
  let nodes=0;
  function search(depth, ply, alpha, beta) {
    if ((++nodes & 15) === 0 && spent() >= stop) throw timeout;
    const hash=pos._hash, checked=pos.isCheck();
    const list = ply===0 ? roots : pos._moves();
    if (!list.length) return checked ? ply-mate : 0;
    if (ply && ((counts.get(hash)||0)>=3 || pos._halfMoves>=100 || pos.isInsufficientMaterial())) return 0;
    // Search captures, promotions and all check evasions beyond the
    // ordinary horizon. Bound the extra work even on perpetual checks.
    let best = -mate, moves = list;
    if (depth<=0) {
      if (depth<=-5) return evaluate();
      if (!checked) {
        best = evaluate();
        if (best>=beta) return best;
        alpha = Math.max(alpha,best);
        moves = list.filter(m=>m.captured||m.promotion);
      }
    }
    let chosen;
    for (const m of order(moves,hash)) {
      pos._makeMove(m);
      const child = pos._hash, prior = counts.get(child)||0;
      counts.set(child,prior+1);
      const score = -search(depth-1,ply+1,-beta,-alpha);
      if (prior) counts.set(child,prior); else counts.delete(child);
      pos._undoMove();
      if (score>best) { best=score; chosen=m; }
      if (score>alpha) alpha=score;
      if (alpha>=beta || best===mate-ply-1) break;
    }
    if (chosen && depth>0) bestAt.set(hash,chosen);
    return best;
  }
  const rootHash = pos._hash;
  let reply = order(roots,rootHash)[0];
  // A deadline discards the private search copy. Only return a completed
  // iteration, never an unexamined partial result from the next depth.
  try {
    for (let d=1; d<=8 && spent()<stop; d++) {
      const score = search(d,0,-mate,mate);
      reply = bestAt.get(rootHash) || reply;
      if (Math.abs(score)>mate-50) break;
    }
  } catch (e) { if (e!==timeout) throw e; }
  return uci(reply);
}
