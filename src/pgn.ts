import { Chess } from 'chess.js';
import type { Side } from './board.ts';
import { uciOf } from './moves.ts';

export interface PgnInfo {
  white: string;
  black: string;
  /** Ratings, when known. */
  whiteElo: string;
  blackElo: string;
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  /** As written by the site, e.g. "marco won by checkmate". */
  termination: string;
  /** yyyy.mm.dd, or '' when unknown. */
  date: string;
  timeControl: string;
}

export interface PgnGame {
  info: PgnInfo;
  start: string;
  /** Moves in UCI. */
  moves: string[];
}

const RESULTS = ['1-0', '0-1', '1/2-1/2'] as const;

/** Reads the headers without replaying the game, which would be slow for long lists. */
export function pgnInfo(pgn: string): PgnInfo {
  const header = (name: string) => {
    const value = new RegExp(`^\\s*\\[${name}\\s+"([^"]*)"\\]`, 'm').exec(pgn)?.[1]?.trim() ?? '';
    return /^[?.\-*]*$/.test(value) ? '' : value;
  };
  const result = header('Result');
  return {
    white: header('White') || 'Bianco',
    black: header('Black') || 'Nero',
    whiteElo: header('WhiteElo'),
    blackElo: header('BlackElo'),
    result: RESULTS.find((r) => r === result) ?? '*',
    termination: header('Termination'),
    date: header('UTCDate') || header('Date'),
    timeControl: header('TimeControl'),
  };
}

/** Splits a file that contains several games. */
export function splitPgn(text: string): string[] {
  return text
    .replaceAll('\r\n', '\n')
    .replace(/^\uFEFF/, '')
    .split(/\n(?=\s*\[Event\s)/)
    .map((game) => game.trim())
    .filter(Boolean);
}

/** Reads one game. Throws when the text is not a playable game. */
export function readPgn(pgn: string): PgnGame {
  const game = new Chess();
  game.loadPgn(pgn);
  const history = game.history({ verbose: true });
  if (!history.length) throw new Error('Nessuna mossa');
  return { info: pgnInfo(pgn), start: history[0]!.before, moves: history.map(uciOf) };
}

const REASONS: [RegExp, string][] = [
  [/checkmate/i, 'per scacco matto'],
  [/resign/i, 'per abbandono'],
  [/on time|time forfeit|timeout/i, 'per il tempo'],
  [/abandon/i, 'per partita abbandonata'],
  [/repetition/i, 'per ripetizione'],
  [/agree/i, 'per accordo'],
  [/stalemate/i, 'per stallo'],
  [/insufficient/i, 'per materiale insufficiente'],
  [/50.?move/i, 'per la regola delle 50 mosse'],
];

export type Outcome = 'win' | 'loss' | 'draw' | 'unknown';

export function outcomeFor({ result }: PgnInfo, side: Side): Outcome {
  if (result === '*') return 'unknown';
  if (result === '1/2-1/2') return 'draw';
  return (result === '1-0') === (side === 'white') ? 'win' : 'loss';
}

/** "Hai vinto per scacco matto", from the point of view of one player. */
export function describeOutcome(info: PgnInfo, side: Side): string {
  const verb = { win: 'Hai vinto', loss: 'Hai perso', draw: 'Patta', unknown: 'Partita senza risultato' }[outcomeFor(info, side)];
  const reason = REASONS.find(([pattern]) => pattern.test(info.termination))?.[1];
  return reason ? `${verb} ${reason}` : verb;
}
