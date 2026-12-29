import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { ALTERNATIVES, isPlayerMove, lineMoves, OPENINGS } from '../src/openings.ts';

describe.each(OPENINGS)('$name', (opening) => {
  const prefixes = new Set<string>();

  it.each(opening.lines)('$name is legal and explains every move of the player', (line) => {
    const game = new Chess();
    const moves = lineMoves(line);
    moves.forEach((san, index) => {
      expect(game.move(san).san).toBe(san);
      const prefix = moves.slice(0, index + 1).join(' ');
      prefixes.add(prefix);
      if (isPlayerMove(opening, index)) expect(opening.notes, prefix).toHaveProperty([prefix]);
    });
    expect(isPlayerMove(opening, moves.length - 1)).toBe(true);
  });

  it('offers legal alternatives where the player is to move', () => {
    for (const [prefix, alternatives] of Object.entries(ALTERNATIVES[opening.id] ?? {})) {
      const played = prefix.split(' ');
      const following = opening.lines.filter((l) => `${l.moves} `.startsWith(`${prefix} `)).map((l) => lineMoves(l)[played.length]);
      expect(following.length, prefix).toBeGreaterThan(0);
      expect(isPlayerMove(opening, played.length), prefix).toBe(true);
      for (const { move } of alternatives) {
        const game = new Chess();
        for (const san of played) game.move(san);
        expect(game.move(move).san).toBe(move);
        expect(following, prefix).not.toContain(move);
      }
    }
  });

  it('has no notes for positions that never occur', () => {
    expect(Object.keys(opening.notes).filter((key) => !prefixes.has(key))).toEqual([]);
  });
});
