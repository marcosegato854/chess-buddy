import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { Book, localName, positionKey, type BookData } from '../src/book.ts';
import { numbered } from '../src/screen.ts';

const book = new Book(JSON.parse(readFileSync('public/data/book.json', 'utf8')) as BookData);

function fenAfterMoves(...sans: string[]) {
  const game = new Chess();
  for (const san of sans) game.move(san);
  return game.fen();
}

describe('opening book', () => {
  it('recognises an opening whatever the move order', () => {
    const direct = fenAfterMoves('d4', 'd5', 'c4', 'c6');
    const transposed = fenAfterMoves('c4', 'c6', 'd4', 'd5');
    expect(positionKey(transposed)).toBe(positionKey(direct));
    expect(book.name(transposed)).toBe('Slava');
  });

  it('suggests the replies that stay in theory, main ones first', () => {
    const replies = book.moves(fenAfterMoves('e4'));
    expect(replies.slice(0, 2).map((move) => move.san).sort()).toEqual(['c5', 'e5']);
    expect(replies.find((move) => move.san === 'c6')).toMatchObject({ uci: 'c7c6', name: 'Caro-Kann' });
  });

  it('has nothing to say out of theory', () => {
    const fen = '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1';
    expect(book.name(fen)).toBe('');
    expect(book.moves(fen)).toEqual([]);
  });

  it('translates only the family', () => {
    expect(localName('Sicilian Defense: Najdorf Variation')).toBe('Siciliana: Najdorf Variation');
    expect(localName('Grob Opening')).toBe('Grob Opening');
  });
});

it('numbered starts from the position, also with Black to move', () => {
  expect(numbered(new Chess().fen(), ['e4', 'e5', 'Nf3'])).toEqual(['1. e4', 'e5', '2. Nf3']);
  expect(numbered('4k3/8/8/8/8/8/4P3/4K3 b - - 0 12', ['Kd7', 'e4', 'Kd6'])).toEqual(['12… Kd7', '13. e4', 'Kd6']);
});
