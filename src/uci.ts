/** Parsing of the engine output, shared by the browser and the Node scripts. */

export interface ScoredMove {
  move: string;
  /** Centipawns for the side to move; forced mates are mapped near +/-10000. */
  cp: number;
  line: string[];
}

export const MATE_CP = 10_000;

const INFO = /^info depth (\d+) .*?score (cp|mate) (-?\d+) (?!lowerbound|upperbound).*? pv (.+)$/;

/** Feed it every line of a search; it returns the moves, best first, once the search is over. */
export function createCollector(): (line: string) => ScoredMove[] | null {
  const byDepth = new Map<number, ScoredMove[]>();
  return (line) => {
    if (line.startsWith('bestmove')) {
      const largest = Math.max(0, ...[...byDepth.values()].map((moves) => moves.length));
      const complete = [...byDepth].filter(([, moves]) => moves.length === largest).sort((a, b) => b[0] - a[0]);
      return (complete[0]?.[1] ?? []).sort((a, b) => b.cp - a.cp);
    }
    const match = INFO.exec(line);
    if (!match) return null;
    const value = Number(match[3]);
    const cp = match[2] === 'cp' ? value : value > 0 ? MATE_CP - value : -MATE_CP - value;
    const pv = match[4]!.trim().split(' ');
    const depth = Number(match[1]);
    const moves = (byDepth.get(depth) ?? []).filter((m) => m.move !== pv[0]);
    byDepth.set(depth, [...moves, { move: pv[0]!, cp, line: pv }]);
    return null;
  };
}
