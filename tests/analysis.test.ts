import { describe, expect, it } from 'vitest';
import { findWeaknesses, inCheck, passTurn } from '../src/analysis.ts';

const kinds = (fen: string, side: 'w' | 'b') =>
  Object.fromEntries(findWeaknesses(fen, side).map((w) => [w.square, w.kind]));

describe('findWeaknesses', () => {
  it('reports an attacked, undefended piece as hanging', () => {
    expect(kinds('4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1', 'b')).toEqual({ d5: 'hanging' });
  });

  it('does not report a defended piece attacked by a more valuable one', () => {
    expect(kinds('4k3/8/4p3/3n4/8/8/8/3RK3 w - - 0 1', 'b')).toEqual({});
  });

  it('reports a defended piece attacked by a cheaper one, with the net loss', () => {
    const [weakness] = findWeaknesses('4k3/8/4p3/3r4/4P3/8/8/4K3 w - - 0 1', 'b');
    expect(weakness).toMatchObject({ square: 'd5', kind: 'hanging', loss: 4, attackers: ['e4'], defended: true });
  });

  it('counts attackers lined up behind each other', () => {
    expect(kinds('4k3/8/4p3/3n4/8/8/3R4/3RK3 w - - 0 1', 'b')).toEqual({});
    expect(kinds('3rk3/8/8/3n4/8/8/3R4/3RK3 w - - 0 1', 'b')).toMatchObject({ d5: 'hanging' });
  });

  it('ignores attackers that are pinned to their king', () => {
    expect(kinds('4r1k1/8/8/8/8/2n5/4B3/4K3 b - - 0 1', 'w')).toMatchObject({ e2: 'hanging' });
    expect(kinds('4r1k1/8/8/1n6/8/8/4B3/4K3 w - - 0 1', 'b')).not.toHaveProperty('b5', 'hanging');
  });

  it('does not let the king capture a protected piece', () => {
    expect(kinds('6k1/8/8/8/8/8/3r4/3rK3 w - - 0 1', 'b')).not.toHaveProperty('d2', 'hanging');
  });

  it('separates pinned, loose and pawn weaknesses', () => {
    expect(kinds('4k3/4n3/8/8/b7/8/8/K3R3 w - - 0 1', 'b')).toEqual({ e7: 'pinned', a4: 'loose' });
    expect(kinds('4k3/8/8/3p4/8/8/8/3RK3 w - - 0 1', 'b')).toEqual({ d5: 'pawn' });
  });
});

it('passTurn flips the side and clears en passant', () => {
  expect(passTurn('4k3/8/8/3pP3/8/8/8/4K3 w - d6 3 20')).toBe('4k3/8/8/3pP3/8/8/8/4K3 b - - 0 1');
});

it('inCheck looks at the side to move', () => {
  expect(inCheck('4k3/8/8/8/8/8/8/K3R3 b - - 0 1')).toBe(true);
  expect(inCheck('4k3/8/8/8/8/8/8/K3R3 w - - 0 1')).toBe(false);
});
