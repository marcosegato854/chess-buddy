import { describe, expect, it } from 'vitest';
import type { Weakness } from '../src/analysis.ts';
import { exportProgress, importProgress, MAX_LEVEL, review } from '../src/progress.ts';
import { gradeSquares } from '../src/scoring.ts';

const DAY = 86_400_000;

describe('review', () => {
  it('spaces out clean reviews and brings mistakes back the next day', () => {
    const first = review(undefined, 'clean', 0);
    expect(first).toEqual({ level: 1, due: DAY });
    expect(review(first, 'clean', 0)).toEqual({ level: 2, due: 3 * DAY });
    expect(review({ level: 3, due: 0 }, 'mistakes', 0)).toEqual({ level: 2, due: DAY });
    expect(review({ level: MAX_LEVEL, due: 0 }, 'clean', 0).level).toBe(MAX_LEVEL);
  });

  it('studying a known line again does not touch its schedule', () => {
    expect(review({ level: 4, due: 99 }, 'studied', 0)).toEqual({ level: 4, due: 99 });
  });
});

describe('importProgress', () => {
  it('reads back an export', () => {
    const progress = { 'italiana/legal': { level: 2, due: 123 } };
    expect(importProgress(exportProgress(progress))).toEqual(progress);
  });

  it('rejects other files and drops invalid entries', () => {
    expect(() => importProgress('{"lines":{}}')).toThrow();
    expect(() => importProgress('null')).toThrow();
    const file = JSON.stringify({ format: 'chess-buddy-openings', lines: { a: { level: 99, due: 1 }, b: null, c: { level: 1, due: 1 } } });
    expect(importProgress(file)).toEqual({ c: { level: 1, due: 1 } });
  });
});

describe('gradeSquares', () => {
  const weakness = (square: string, kind: Weakness['kind']): Weakness => ({ square, kind, piece: 'n', loss: 3, attackers: [], defended: false });
  const grade = (weaknesses: Weakness[], ...tapped: string[]) => gradeSquares(weaknesses, new Set(tapped));

  it('gives partial credit and subtracts wrong taps', () => {
    const both = [weakness('a1', 'hanging'), weakness('b1', 'hanging')];
    expect(grade(both, 'a1', 'b1').score).toBe(1);
    expect(grade(both, 'a1').score).toBe(0.5);
    expect(grade(both, 'a1', 'h8').score).toBe(0.25);
  });

  it('accepts lesser weaknesses without requiring them', () => {
    const { score, marks } = grade([weakness('a1', 'hanging'), weakness('c1', 'loose')], 'a1', 'c1');
    expect(score).toBe(1);
    expect(marks.get('c1')).toBe('extra');
  });

  it('expects no wrong taps when nothing hangs', () => {
    expect(grade([]).score).toBe(1);
    expect(grade([], 'd4').score).toBe(0);
  });
});
