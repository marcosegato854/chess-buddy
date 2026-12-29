export type Color = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

interface Piece {
  color: Color;
  type: PieceType;
}

/** 64 squares, index 0 = a8, index 63 = h1. */
type Board = (Piece | null)[];

export type WeaknessKind = 'hanging' | 'pawn' | 'pinned' | 'loose';

export interface Weakness {
  square: string;
  piece: PieceType;
  kind: WeaknessKind;
  /** Material lost, in pawns, if the opponent starts the exchange. */
  loss: number;
  attackers: string[];
  defended: boolean;
}

export interface Exchange {
  piece: PieceType;
  /** Enemy pieces that can legally capture here, cheapest first. */
  attackers: string[];
  defenders: string[];
  /** Material lost, in pawns, if the opponent starts capturing. */
  loss: number;
}

export const PIECE_VALUE: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

const ORTHOGONAL = [[0, 1], [0, -1], [1, 0], [-1, 0]] as const;
const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
const KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]] as const;

export const opposite = (color: Color): Color => (color === 'w' ? 'b' : 'w');
export const sideToMove = (fen: string): Color => (fen.split(' ')[1] === 'b' ? 'b' : 'w');

const toSquare = (index: number) => 'abcdefgh'[index % 8]! + (8 - Math.floor(index / 8));

function parseBoard(fen: string): Board {
  const board: Board = [];
  for (const char of fen.split(' ')[0]!.replaceAll('/', '')) {
    if (/\d/.test(char)) {
      for (let i = 0; i < Number(char); i++) board.push(null);
    } else {
      const type = char.toLowerCase() as PieceType;
      board.push({ type, color: char === type ? 'b' : 'w' });
    }
  }
  return board;
}

function attackersOf(board: Board, target: number, by: Color): number[] {
  const row = Math.floor(target / 8);
  const col = target % 8;
  const found: number[] = [];

  const at = (r: number, c: number) => (r >= 0 && r < 8 && c >= 0 && c < 8 ? r * 8 + c : -1);
  const check = (index: number, ...types: PieceType[]) => {
    const piece = index >= 0 ? board[index] : null;
    if (piece && piece.color === by && types.includes(piece.type)) found.push(index);
  };

  const pawnRow = by === 'w' ? row + 1 : row - 1;
  check(at(pawnRow, col - 1), 'p');
  check(at(pawnRow, col + 1), 'p');
  for (const [dr, dc] of KNIGHT) check(at(row + dr, col + dc), 'n');

  for (const [directions, slider] of [[ORTHOGONAL, 'r'], [DIAGONAL, 'b']] as const) {
    for (const [dr, dc] of directions) {
      check(at(row + dr, col + dc), 'k');
      let r = row + dr;
      let c = col + dc;
      while (at(r, c) >= 0 && !board[at(r, c)]) {
        r += dr;
        c += dc;
      }
      check(at(r, c), slider, 'q');
    }
  }
  return found;
}

function kingAttacked(board: Board, color: Color): boolean {
  const king = board.findIndex((p) => p?.type === 'k' && p.color === color);
  return king >= 0 && attackersOf(board, king, opposite(color)).length > 0;
}

const captureOrder = (piece: Piece) => (piece.type === 'k' ? 100 : PIECE_VALUE[piece.type]);

/** Captures on `target` that do not leave the capturing side's king in check, cheapest first. */
function legalCaptures(board: Board, target: number, by: Color): { from: number; after: Board }[] {
  return attackersOf(board, target, by)
    .sort((a, b) => captureOrder(board[a]!) - captureOrder(board[b]!))
    .map((from) => {
      const after = board.slice();
      after[target] = board[from]!;
      after[from] = null;
      return { from, after };
    })
    .filter(({ after }) => !kingAttacked(after, by));
}

/** Static exchange evaluation: what `by` wins on `target` if both sides capture sensibly. */
function exchangeGain(board: Board, target: number, by: Color): number {
  const victim = board[target];
  const capture = legalCaptures(board, target, by)[0];
  if (!victim || !capture) return 0;
  return Math.max(0, PIECE_VALUE[victim.type] - exchangeGain(capture.after, target, opposite(by)));
}

function isPinned(board: Board, index: number): boolean {
  const { color } = board[index]!;
  if (kingAttacked(board, color)) return false;
  const without = board.slice();
  without[index] = null;
  return kingAttacked(without, color);
}

/** Weak points of `side`, as they would stand if the opponent were to move. */
export function findWeaknesses(fen: string, side: Color): Weakness[] {
  const board = parseBoard(fen);
  const enemy = opposite(side);
  const result: Weakness[] = [];

  board.forEach((piece, index) => {
    if (!piece || piece.color !== side || piece.type === 'k') return;
    const loss = exchangeGain(board, index, enemy);
    const defended = attackersOf(board, index, side).length > 0;

    let kind: WeaknessKind;
    if (loss > 0) kind = piece.type === 'p' ? 'pawn' : 'hanging';
    else if (piece.type !== 'p' && isPinned(board, index)) kind = 'pinned';
    else if (piece.type !== 'p' && !defended) kind = 'loose';
    else return;

    result.push({
      square: toSquare(index),
      piece: piece.type,
      kind,
      loss,
      defended,
      attackers: legalCaptures(board, index, enemy).map(({ from }) => toSquare(from)),
    });
  });
  return result;
}

/** Who attacks and who defends the piece on `square`, and what an exchange there costs. */
export function exchangeAt(fen: string, square: string): Exchange | null {
  const board = parseBoard(fen);
  const index = 'abcdefgh'.indexOf(square[0]!) + (8 - Number(square[1])) * 8;
  const piece = board[index];
  if (!piece) return null;
  const enemy = opposite(piece.color);
  return {
    piece: piece.type,
    attackers: legalCaptures(board, index, enemy).map(({ from }) => toSquare(from)),
    defenders: attackersOf(board, index, piece.color).map(toSquare),
    loss: piece.type === 'k' ? 0 : exchangeGain(board, index, enemy),
  };
}

export function inCheck(fen: string): boolean {
  return kingAttacked(parseBoard(fen), sideToMove(fen));
}

/** Same position with the other side to move. Only meaningful when nobody is in check. */
export function passTurn(fen: string): string {
  const [board, turn, castling] = fen.split(' ');
  return `${board} ${turn === 'w' ? 'b' : 'w'} ${castling} - 0 1`;
}

/** Lichess win-probability curve, 0-100 from the point of view of the evaluated side. */
export function winChance(centipawns: number): number {
  const cp = Math.max(-1500, Math.min(1500, centipawns));
  return 100 / (1 + Math.exp(-0.00368208 * cp));
}
