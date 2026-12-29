import { Chess, type Move } from 'chess.js';

/** Helpers for moves in UCI notation (e2e4). Pawns promote to a queen unless stated otherwise. */

export const uciOf = (move: Move) => move.from + move.to + (move.promotion ?? '');

export const playUci = (game: Chess, uci: string): Move =>
  game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? 'q' });

export const sanOf = (fen: string, uci: string) => playUci(new Chess(fen), uci).san;

export function fenAfter(fen: string, ...ucis: string[]): string {
  const game = new Chess(fen);
  for (const uci of ucis) playUci(game, uci);
  return game.fen();
}
