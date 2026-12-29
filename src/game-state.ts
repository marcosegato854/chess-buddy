import { Chess } from 'chess.js';
import type { Ply } from './assessment.ts';
import type { Side } from './board.ts';
import { playUci } from './moves.ts';
import type { PgnInfo } from './pgn.ts';

export type BotLevel = 'calm' | 'medium' | 'tough' | 'max';

export interface Bot {
  label: string;
  text: string;
  depth: number;
  /** See pickMove: 0 always plays the best move found. */
  temperature: number;
}

export const BOTS: Record<BotLevel, Bot> = {
  calm: { label: 'Tranquillo', text: 'Sbaglia spesso: impara a punirlo', depth: 4, temperature: 150 },
  medium: { label: 'Medio', text: 'Qualche errore a partita', depth: 4, temperature: 90 },
  tough: { label: 'Tosto', text: 'Regala poco', depth: 5, temperature: 45 },
  max: { label: 'Stockfish', text: 'Non perdona nulla', depth: 14, temperature: 0 },
};

export interface GameState {
  level: BotLevel;
  side: Side;
  /** Stop after a mistake and offer to take it back. */
  coaching: boolean;
  /** Half-moves that come from an opening line: not graded. */
  bookPlies: number;
  plies: Ply[];
  /** Starting position, when it is not the usual one. */
  start?: string;
  resigned?: boolean;
  /** Set for games played elsewhere: they can only be reviewed. */
  imported?: PgnInfo;
}

export const START = new Chess().fen();

/** The game being played and the last one analysed are kept separately. */
const KEYS = { game: 'chess-buddy:game', analysis: 'chess-buddy:analysis' };
export type Slot = keyof typeof KEYS;

export function replay(state: GameState): Chess {
  const game = new Chess(state.start ?? START);
  for (const ply of state.plies) playUci(game, ply.uci);
  return game;
}

export function loadGame(slot: Slot): GameState | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEYS[slot]) ?? 'null') as GameState | null;
    if (!saved || !(saved.level in BOTS)) return null;
    replay(saved);
    return saved;
  } catch {
    return null;
  }
}

export function saveGame(slot: Slot, state: GameState | null) {
  try {
    if (state) localStorage.setItem(KEYS[slot], JSON.stringify(state));
    else localStorage.removeItem(KEYS[slot]);
  } catch {
    // Storage unavailable: the game lasts until the page is closed.
  }
}

/** A game left halfway on this device. */
export function hasOpenGame(): boolean {
  const state = loadGame('game');
  return state !== null && state.plies.length > 0 && !state.resigned && !replay(state).isGameOver();
}
