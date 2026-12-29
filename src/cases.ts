export type Level = 'easy' | 'medium' | 'hard';

/** A position for the Detective mode. Moves are in UCI notation (e2e4). */
export interface Case {
  id: string;
  fen: string;
  /** `tactic`: there is a winning shot. `quiet`: no shot, but a real player blundered here. */
  kind: 'tactic' | 'quiet';
  rating: number;
  themes: string[];
  lastMove?: string;
  /** Acceptable moves and the win probability (in points) each one gives up. */
  good: Record<string, number>;
  /** Best continuation, starting with the best move. */
  line: string[];
  /** Moves the opponent is threatening; empty when there is no serious threat. */
  threats: string[];
  threatLine: string[];
  /** Quiet cases only: the blunder played in the real game, followed by its punishment. */
  blunder?: string[];
}

export const LEVEL_RANGE: Record<Level, [min: number, max: number]> = {
  easy: [400, 850],
  medium: [850, 1150],
  hard: [1150, 1500],
};

/** Lichess themes worth naming to the player. */
export const THEME_LABEL: Record<string, string> = {
  fork: 'Forchetta',
  pin: 'Inchiodatura',
  skewer: 'Infilata',
  hangingPiece: 'Pezzo in presa',
  discoveredAttack: 'Attacco di scoperta',
  doubleCheck: 'Scacco doppio',
  sacrifice: 'Sacrificio',
  deflection: 'Deviazione',
  attraction: 'Adescamento',
  capturingDefender: 'Eliminare il difensore',
  trappedPiece: 'Pezzo intrappolato',
  intermezzo: 'Mossa intermedia',
  interference: 'Interferenza',
  xRayAttack: 'Attacco ai raggi X',
  quietMove: 'Mossa tranquilla',
  defensiveMove: 'Mossa difensiva',
  exposedKing: 'Re esposto',
  attackingF2F7: 'Attacco su f2/f7',
  kingsideAttack: 'Attacco sul lato di re',
  queensideAttack: 'Attacco sul lato di donna',
  backRankMate: "Matto dell'ultima traversa",
  smotheredMate: 'Matto affogato',
  mateIn1: 'Matto in 1',
  mateIn2: 'Matto in 2',
  mateIn3: 'Matto in 3',
  promotion: 'Promozione',
  advancedPawn: 'Pedone avanzato',
};

export const LEVEL_LABEL: Record<Level, string> = { easy: 'Facile', medium: 'Medio', hard: 'Difficile' };

/** One-line definitions, shown next to the solution. */
export const THEME_MEANING: Record<string, string> = {
  fork: 'un solo pezzo attacca due bersagli insieme: l’avversario ne salva uno solo.',
  pin: 'un pezzo non può muoversi perché dietro ne ha uno più importante.',
  skewer: 'attacchi un pezzo importante che, spostandosi, scopre quello dietro.',
  hangingPiece: 'un pezzo senza difesa sufficiente: basta prenderlo.',
  discoveredAttack: 'muovendo un pezzo apri la linea di quello dietro.',
  doubleCheck: 'due pezzi danno scacco insieme: il re può solo muoversi.',
  sacrifice: 'dai materiale per ottenere qualcosa che vale di più.',
  deflection: 'costringi un difensore ad abbandonare il suo compito.',
  attraction: 'attiri un pezzo su una casa dove diventa un bersaglio.',
  capturingDefender: 'elimini il pezzo che teneva insieme la difesa.',
  trappedPiece: 'un pezzo non ha più case sicure.',
  intermezzo: 'prima di riprendere, inserisci una mossa ancora più urgente.',
  interference: 'interrompi il collegamento tra due pezzi avversari.',
  xRayAttack: 'un pezzo agisce attraverso un altro, sulla stessa linea.',
  quietMove: 'nessuno scacco né cattura, ma crea una minaccia imparabile.',
  defensiveMove: 'la mossa giusta è quella che ferma il pericolo.',
  exposedKing: 'il re ha pochi difensori intorno: cerca gli scacchi.',
  attackingF2F7: 'f2 e f7 all’inizio sono difese solo dal re.',
  kingsideAttack: 'l’attacco punta al re arroccato corto.',
  queensideAttack: 'l’attacco punta al lato di donna.',
  backRankMate: 'il re è chiuso dai suoi pedoni e una torre o la donna entra in fondo.',
  smotheredMate: 'il cavallo dà matto a un re circondato dai propri pezzi.',
  promotion: 'un pedone arriva in fondo e diventa donna.',
  advancedPawn: 'un pedone vicino alla promozione vale molto più di 1.',
};

const cache = new Map<Level, Promise<Case[]>>();

export function loadCases(level: Level): Promise<Case[]> {
  let cases = cache.get(level);
  if (!cases) {
    cases = fetch(`${import.meta.env.BASE_URL}data/cases-${level}.json`).then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json() as Promise<Case[]>;
    });
    cases.catch(() => cache.delete(level));
    cache.set(level, cases);
  }
  return cases;
}

const seenKey = (level: Level) => `chess-buddy:seen:${level}`;

/** Picks a random case not seen yet on this device; starts over once all have been seen. */
export function pickCase(cases: Case[], level: Level): Case {
  let seen: string[] = [];
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(seenKey(level)) ?? '[]');
    if (Array.isArray(stored)) seen = stored;
  } catch {
    // Storage unavailable or corrupted: repeats are possible, the game still works.
  }
  const seenIds = new Set(seen);
  let pool = cases.filter((c) => !seenIds.has(c.id));
  if (pool.length === 0) {
    pool = cases;
    seen = [];
  }
  const chosen = pool[Math.floor(Math.random() * pool.length)]!;
  try {
    localStorage.setItem(seenKey(level), JSON.stringify([...seen, chosen.id]));
  } catch {
    // See above.
  }
  return chosen;
}
