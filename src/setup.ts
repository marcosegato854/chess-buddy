/** Building and checking positions set up by hand. */
import { validateFen } from 'chess.js';
import { inCheck, passTurn } from './analysis.ts';

export interface Setup {
  /** Piece placement, the first field of a FEN. */
  placement: string;
  turn: 'w' | 'b';
  /** Subset of KQkq. */
  castling: string;
}

export const START_PLACEMENT = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
export const EMPTY_PLACEMENT = '8/8/8/8/8/8/8/8';

const rows = (placement: string) =>
  placement.split('/').map((row) => row.replace(/\d/g, (n) => '.'.repeat(Number(n))));

/** Castling rights that make sense: king and rook still at home. */
export function possibleCastling(placement: string): string {
  const board = rows(placement);
  const black = board[0] ?? '';
  const white = board[7] ?? '';
  return [
    white[4] === 'K' && white[7] === 'R' && 'K',
    white[4] === 'K' && white[0] === 'R' && 'Q',
    black[4] === 'k' && black[7] === 'r' && 'k',
    black[4] === 'k' && black[0] === 'r' && 'q',
  ]
    .filter(Boolean)
    .join('');
}

export function composeFen({ placement, turn, castling }: Setup): string {
  const allowed = possibleCastling(placement);
  const rights = [...allowed].filter((right) => castling.includes(right)).join('');
  return `${placement} ${turn} ${rights || '-'} - 0 1`;
}

/** Reads a pasted FEN, even an incomplete one. Null when it makes no sense. */
export function parseSetup(text: string): Setup | null {
  const [placement = '', turn = 'w', castling = '-'] = text.trim().split(/\s+/);
  const board = rows(placement);
  if (board.length !== 8 || board.some((row) => row.length !== 8 || /[^.pnbrqk]/i.test(row))) return null;
  if (turn !== 'w' && turn !== 'b') return null;
  return { placement, turn, castling: castling.replace(/[^KQkq]/g, '') };
}

/** What prevents a position from being played, in plain words; null when it is fine. */
export function positionProblem(setup: Setup): string | null {
  const { placement, turn } = setup;
  const count = (piece: string) => placement.split(piece).length - 1;
  if (!count('K') || !count('k')) {
    const missing = !count('K') && !count('k') ? 'Mancano i due re' : `Manca il re ${count('K') ? 'nero' : 'bianco'}`;
    return `${missing}: senza re non si gioca.`;
  }
  if (count('K') > 1 || count('k') > 1) return 'C’è più di un re dello stesso colore.';
  const board = rows(placement);
  if (/p/i.test(board[0]! + board[7]!)) return 'Un pedone non può stare sulla prima o sull’ultima traversa.';
  if (count('P') > 8 || count('p') > 8) return 'Ci sono più di 8 pedoni dello stesso colore.';
  if (placement.replace(/[^A-Z]/g, '').length > 16 || placement.replace(/[^a-z]/g, '').length > 16) {
    return 'Ci sono più di 16 pezzi dello stesso colore.';
  }
  const fen = composeFen(setup);
  if (inCheck(passTurn(fen))) {
    const [mover, other] = turn === 'w' ? ['Bianco', 'nero'] : ['Nero', 'bianco'];
    return `Tocca al ${mover}, ma il re ${other} è già sotto scacco: cambia chi muove.`;
  }
  return validateFen(fen).ok ? null : 'Questa posizione non è valida.';
}
