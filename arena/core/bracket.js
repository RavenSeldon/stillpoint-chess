/**
 * Two-heart brackets as plain data. W:X is the winner of match X, L:X its loser.
 * A slot resolves to a seat id, or to EMPTY when nobody can fill it.
 * EMPTY is an explicit value and is different from a feeder that has not finished (null).
 */
export const EMPTY = "empty";

const EIGHT = {
  size: 8,
  sessionBreakAfter: 3,
  final: "N", reset: "O",
  matches: [
    ["A", 1, "S:1", "S:2"], ["B", 1, "S:3", "S:4"], ["C", 1, "S:5", "S:6"], ["D", 1, "S:7", "S:8"],
    ["E", 2, "W:A", "W:B"], ["F", 2, "W:C", "W:D"], ["G", 2, "L:A", "L:B"], ["H", 2, "L:C", "L:D"],
    ["I", 3, "W:G", "L:F"], ["J", 3, "W:H", "L:E"],
    ["K", 4, "W:E", "W:F"], ["L", 4, "W:I", "W:J"],
    ["M", 5, "W:L", "L:K"],
    ["N", 6, "W:K", "W:M"],
    ["O", 7, "W:N", "L:N"],
  ],
};
const FOUR = {
  size: 4,
  sessionBreakAfter: null,
  final: "F", reset: "G",
  matches: [
    ["A", 1, "S:1", "S:2"], ["B", 1, "S:3", "S:4"],
    ["C", 2, "W:A", "W:B"], ["D", 2, "L:A", "L:B"],
    ["E", 3, "W:D", "L:C"],
    ["F", 4, "W:C", "W:E"],
    ["G", 5, "W:F", "L:F"],
  ],
};
/**
 * Two lanes, paired in parallel. Compile once, before any aliases are known.
 * A feeder remains in its lane if it rests. Every other feeder is consumed
 * exactly once. Losing an upper match feeds the next wave's one-heart lane.
 */
function field(size) {
  const matches = [], rests = {};
  let wave = 1, upper = Array.from({ length:size }, (_,i) => ({
    ref: "S:" + (i+1), pool: new Set([i]), breaks: 0
  })), lower = [];
  const add = (a,b) => {
    const node = "H" + String(matches.length+1).padStart(3,"0");
    matches.push([node, wave, a, b]);
    return node;
  };
  const overlap = (a,b) => {
    let count = 0;
    for (const x of a.pool) if (b.pool.has(x)) count++;
    return count;
  };
  function round(lane, drops) {
    const queue = lane.slice(), next = [];
    if (queue.length % 2) {
      // Prefer a path with fewer previous rests. A rest awards no result.
      const pick = queue.reduce((a,b) => a.breaks < b.breaks ? a : b);
      queue.splice(queue.indexOf(pick),1);
      (rests[wave] ??= []).push(pick.ref);
      next.push({ ...pick, breaks:pick.breaks+1 });
    }
    while (queue.length) {
      const a = queue.shift();
      // Cross the one-heart paths where possible to reduce early rematches.
      let at = 0, best = overlap(a,queue[0]);
      for (let i=1; i<queue.length && best; i++) {
        const cost = overlap(a,queue[i]);
        if (cost < best) { at=i; best=cost; }
      }
      const b = queue.splice(at,1)[0];
      const node = add(a.ref,b.ref);
      const path = { pool:new Set([...a.pool,...b.pool]), breaks:Math.max(a.breaks,b.breaks) };
      next.push({ ...path, ref:"W:"+node });
      if (drops) drops.push({ ...path, ref:"L:"+node });
    }
    return next;
  }
  while (upper.length + lower.length > 2) {
    const drops = [];
    upper = round(upper,drops);
    lower = round(lower,null).concat(drops);
    wave++;
  }
  const final = add(upper[0].ref,lower[0].ref);
  wave++;
  const reset = add("W:"+final,"L:"+final);
  return {size,matches,rests,final,reset,breaks:[3,6,9]};
}
export const BRACKETS = { 4: FOUR, 8: EIGHT, 100:field(100), 128:field(128) };

// Advertised capacities remain fixed. When the host explicitly closes a short
// field, compile a bracket for that exact count. Recreate it from size on restart.
export const MIN_FIELD = 9;
const shortFields = new Map();
export function getBracket(size) {
  if (Object.hasOwn(BRACKETS, size)) return BRACKETS[size];
  if (!Number.isInteger(size) || size < MIN_FIELD || size > 128) throw new RangeError("Unsupported draw size");
  if (!shortFields.has(size)) shortFields.set(size, field(size));
  return shortFields.get(size);
}
export const waveCount = (size) => getBracket(size).matches.at(-1)[1];
export const nodesInWave = (size, wave) => getBracket(size).matches.filter((m) => m[1] === wave).map((m) => m[0]);
export const nodeInfo = (size, node) => {
  const m = getBracket(size).matches.find((x) => x[0] === node);
  return { node: m[0], wave: m[1], from: [m[2], m[3]] };
};
