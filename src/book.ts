import { Chess } from 'chess.js';
import { fenAfter, uciOf } from './moves.ts';

/** Known opening positions, by hash: [index of the name (0 = none), number of book lines through it]. */
export interface BookData {
  names: string[];
  positions: Record<string, [name: number, lines: number]>;
}

export interface BookMove {
  uci: string;
  san: string;
  name: string;
  lines: number;
}

/** 53-bit hash (cyrb53) of pieces, side to move and castling rights, so transpositions match. */
export function positionKey(fen: string): string {
  const text = fen.split(' ').slice(0, 3).join(' ');
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

const FAMILIES: Record<string, string> = {
  'Alekhine Defense': 'Difesa Alekhine',
  'Benoni Defense': 'Difesa Benoni',
  "Bird Opening": 'Apertura Bird',
  "Bishop's Opening": 'Apertura di alfiere',
  'Caro-Kann Defense': 'Caro-Kann',
  'Catalan Opening': 'Catalana',
  'Dutch Defense': 'Difesa Olandese',
  'English Opening': 'Apertura Inglese',
  'Four Knights Game': 'Partita dei quattro cavalli',
  'French Defense': 'Difesa Francese',
  'Grünfeld Defense': 'Difesa Grünfeld',
  'Indian Defense': 'Difesa Indiana',
  'Italian Game': 'Italiana',
  "King's Gambit": 'Gambetto di re',
  "King's Gambit Accepted": 'Gambetto di re accettato',
  "King's Gambit Declined": 'Gambetto di re rifiutato',
  "King's Indian Defense": 'Est-Indiana',
  "King's Knight Opening": 'Apertura di cavallo di re',
  "King's Pawn Game": 'Apertura di pedone di re',
  'London System': 'Londra',
  'Modern Defense': 'Difesa Moderna',
  'Nimzo-Indian Defense': 'Nimzo-Indiana',
  'Petrov\'s Defense': 'Difesa Petrov',
  'Philidor Defense': 'Difesa Philidor',
  'Pirc Defense': 'Difesa Pirc',
  'Ponziani Opening': 'Apertura Ponziani',
  "Queen's Gambit": 'Gambetto di donna',
  "Queen's Gambit Accepted": 'Gambetto di donna accettato',
  "Queen's Gambit Declined": 'Gambetto di donna rifiutato',
  "Queen's Indian Defense": 'Ovest-Indiana',
  "Queen's Pawn Game": 'Apertura di pedone di donna',
  'Ruy Lopez': 'Spagnola',
  'Russian Game': 'Difesa Russa (Petrov)',
  'Scandinavian Defense': 'Difesa Scandinava',
  'Scotch Game': 'Scozzese',
  'Semi-Slav Defense': 'Semi-Slava',
  'Sicilian Defense': 'Siciliana',
  'Slav Defense': 'Slava',
  'Three Knights Opening': 'Partita dei tre cavalli',
  'Vienna Game': 'Vienna',
  'Zukertort Opening': 'Apertura Zukertort',
};

/** Italian name of the main opening; variations keep their international name. */
export function localName(name: string): string {
  const [family = '', ...rest] = name.split(': ');
  return [FAMILIES[family] ?? family, ...rest].join(': ');
}

export class Book {
  private readonly data: BookData;

  constructor(data: BookData) {
    this.data = data;
  }

  /** Name of the position itself, or '' when it has none. */
  name(fen: string): string {
    const entry = this.data.positions[positionKey(fen)];
    return entry ? localName(this.data.names[entry[0]]!) : '';
  }

  /** Moves that stay in known theory, the most branched first. */
  moves(fen: string): BookMove[] {
    return new Chess(fen)
      .moves({ verbose: true })
      .flatMap((move) => {
        const uci = uciOf(move);
        const entry = this.data.positions[positionKey(fenAfter(fen, uci))];
        return entry ? [{ uci, san: move.san, name: localName(this.data.names[entry[0]]!), lines: entry[1] }] : [];
      })
      .sort((a, b) => b.lines - a.lines);
  }
}

let loading: Promise<Book> | null = null;

export function loadBook(): Promise<Book> {
  loading ??= fetch(`${import.meta.env.BASE_URL}data/book.json`).then(async (response) => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return new Book((await response.json()) as BookData);
  });
  loading.catch(() => {
    loading = null;
  });
  return loading;
}
