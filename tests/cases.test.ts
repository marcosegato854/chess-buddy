import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { passTurn } from '../src/analysis.ts';
import { LEVEL_RANGE, type Case, type Level } from '../src/cases.ts';

const play = (fen: string, moves: string[]) => {
  const game = new Chess(fen);
  for (const uci of moves) game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? 'q' });
};

describe.each(Object.keys(LEVEL_RANGE) as Level[])('%s cases', (level) => {
  const cases = JSON.parse(readFileSync(`public/data/cases-${level}.json`, 'utf8')) as Case[];

  it('are unique and every stored move is legal', () => {
    expect(new Set(cases.map((c) => c.id)).size).toBe(cases.length);
    for (const c of cases) {
      play(c.fen, c.line);
      play(c.fen, c.blunder ?? []);
      play(passTurn(c.fen), c.threatLine);
      for (const move of Object.keys(c.good)) play(c.fen, [move]);
      for (const move of c.threats) play(passTurn(c.fen), [move]);
      expect(c.good, c.id).toHaveProperty(c.line[0]!);
      if (c.blunder) expect(c.good, c.id).not.toHaveProperty(c.blunder[0]!);
      expect(c.threatLine[0], c.id).toBe(c.threats[0]);
    }
  });
});
