import type { Mark } from './board.ts';
import type { Weakness } from './analysis.ts';

/**
 * Grades the squares tapped by the player. Only hanging pieces are required; a wrong tap costs half a piece;
 * tapping a lesser weakness is never punished. The score goes from 0 to 1.
 */
export function gradeSquares(weaknesses: Weakness[], tapped: Set<string>): { score: number; marks: Map<string, Mark> } {
  const marks = new Map<string, Mark>();
  const required = weaknesses.filter((w) => w.kind === 'hanging').map((w) => w.square);
  const known = new Set(weaknesses.map((w) => w.square));

  for (const square of required) marks.set(square, tapped.has(square) ? 'found' : 'missed');
  for (const square of tapped) {
    if (!marks.has(square)) marks.set(square, known.has(square) ? 'extra' : 'wrong');
  }

  const count = (mark: Mark) => [...marks.values()].filter((m) => m === mark).length;
  const wrong = count('wrong');
  if (required.length === 0) return { score: wrong ? 0 : 1, marks };
  return { score: Math.max(0, (count('found') - wrong / 2) / required.length), marks };
}
