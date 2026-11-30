import type { Analysis } from "./adapter.js";

export const MIN_COMPARABLE_DEPTH = 4;

/** A bestmove alone is not enough: grading needs completed, achieved evidence. */
export function usableAnalysis(analysis: Analysis | null | undefined, minimumDepth = MIN_COMPARABLE_DEPTH) {
  return Boolean(analysis?.complete && analysis.depth >= minimumDepth && analysis.nodes > 0);
}

export function comparableAnalysisSet(analyses: (Analysis | null | undefined)[], minimumDepth = MIN_COMPARABLE_DEPTH) {
  if (!analyses.length || analyses.some((analysis) => !usableAnalysis(analysis, minimumDepth))) return false;
  const engine = analyses[0]!.engine;
  return analyses.every((analysis) => analysis!.engine === engine);
}
