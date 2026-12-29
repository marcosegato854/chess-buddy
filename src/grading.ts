import { winChance } from './analysis.ts';
import type { ScoredMove } from './uci.ts';

export type Grade = 'best' | 'great' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

export const GRADES: Record<Grade, { label: string; symbol: string; colour: string }> = {
  best: { label: 'Migliore', symbol: '★', colour: '#2f9e5b' },
  great: { label: 'Ottima', symbol: '!', colour: '#4caf7a' },
  good: { label: 'Buona', symbol: '✓', colour: '#7da453' },
  inaccuracy: { label: 'Imprecisa', symbol: '?!', colour: '#d9a020' },
  mistake: { label: 'Errore', symbol: '?', colour: '#e07b39' },
  blunder: { label: 'Errore grave', symbol: '??', colour: '#cf4a3c' },
};

/** Win probability given up, in points. The last three limits are the ones Lichess uses. */
const LIMITS: [Grade, number][] = [['great', 2], ['good', 5], ['inaccuracy', 10], ['mistake', 15]];

export const isError = (grade: Grade) => grade === 'mistake' || grade === 'blunder';

/** Both scores are in centipawns from the point of view of the player who moved. */
export function gradeMove(bestCp: number, playedCp: number, isBest: boolean): { grade: Grade; loss: number } {
  if (isBest) return { grade: 'best', loss: 0 };
  const loss = Math.max(0, winChance(bestCp) - winChance(playedCp));
  return { grade: LIMITS.find(([, limit]) => loss < limit)?.[0] ?? 'blunder', loss };
}

/** Average accuracy, 0-100, with the per-move curve published by Lichess. */
export function accuracy(losses: number[]): number {
  if (!losses.length) return 100;
  const each = losses.map((loss) => Math.min(100, Math.max(0, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669)));
  return Math.round(each.reduce((sum, a) => sum + a, 0) / each.length);
}

/**
 * Picks a human-like move: the worse it is, the less likely, and a higher
 * temperature (in centipawns) makes mistakes more frequent.
 */
export function pickMove(moves: ScoredMove[], temperature: number, random = Math.random()): string {
  const best = moves[0]!;
  if (temperature <= 0) return best.move;
  const weights = moves.map(({ cp }) => Math.exp((cp - best.cp) / temperature));
  let remaining = random * weights.reduce((sum, w) => sum + w, 0);
  for (const [i, weight] of weights.entries()) {
    remaining -= weight;
    if (remaining <= 0) return moves[i]!.move;
  }
  return best.move;
}

/** Who stands better, from White's score. */
export function describeWhiteEval(cp: number): string {
  const size = Math.abs(cp);
  if (size < 60) return 'In equilibrio';
  const who = cp > 0 ? 'il Bianco' : 'il Nero';
  return size < 150 ? `Un po’ meglio ${who}` : size < 400 ? `Meglio ${who}` : `Vince ${who}`;
}

/** The same, from the point of view of the player. */
export function describeEval(cp: number): string {
  const size = Math.abs(cp);
  if (size < 60) return 'In equilibrio';
  if (size < 150) return cp > 0 ? 'Stai un po’ meglio' : 'Sta un po’ meglio lui';
  if (size < 400) return cp > 0 ? 'Sei in vantaggio' : 'È in vantaggio lui';
  return cp > 0 ? 'Stai vincendo' : 'Sta vincendo lui';
}
