/**
 * Builds public/data/book.json from the Lichess opening names (CC0).
 *
 * Usage: npm run build:book
 */
import { writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { positionKey, type BookData } from '../src/book.ts';

const SOURCE = 'https://raw.githubusercontent.com/lichess-org/chess-openings/master';

const names: string[] = [''];
const nameIndex = new Map<string, number>([['', 0]]);
const positions: BookData['positions'] = {};

for (const volume of ['a', 'b', 'c', 'd', 'e']) {
  const response = await fetch(`${SOURCE}/${volume}.tsv`);
  if (!response.ok) throw new Error(`${volume}.tsv: HTTP ${response.status}`);
  const rows = (await response.text()).trim().split('\n').slice(1);

  for (const row of rows) {
    const [, name, pgn] = row.trim().split('\t');
    if (!name || !pgn) throw new Error(`Unexpected row: ${row}`);
    if (!nameIndex.has(name)) nameIndex.set(name, names.push(name) - 1);

    const game = new Chess();
    const sans = pgn.split(' ').filter((token) => !token.endsWith('.'));
    sans.forEach((san, i) => {
      game.move(san);
      const entry = (positions[positionKey(game.fen())] ??= [0, 0]);
      entry[1]++;
      if (i === sans.length - 1) entry[0] = nameIndex.get(name)!;
    });
  }
}

writeFileSync(new URL('../public/data/book.json', import.meta.url), JSON.stringify({ names, positions } satisfies BookData));
console.log(`${names.length - 1} names, ${Object.keys(positions).length} positions`);
