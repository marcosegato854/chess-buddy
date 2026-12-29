import { createCollector, type ScoredMove } from './uci.ts';

const ENGINE_FILE = 'engine/stockfish-19-lite-single.js';

export interface SearchLimits {
  depth: number;
  /** Milliseconds: keeps slow phones responsive. */
  maxTime?: number;
  /** How many alternative moves to score. */
  moves?: number;
}

let worker: Worker | null = null;
let queue: Promise<unknown> = Promise.resolve();

function search(fen: string, { depth, maxTime = 1500, moves = 1 }: SearchLimits): Promise<ScoredMove[]> {
  return new Promise((resolve, reject) => {
    worker ??= new Worker(new URL(import.meta.env.BASE_URL + ENGINE_FILE, document.baseURI));
    const current = worker;
    const collect = createCollector();
    current.onmessage = ({ data }: MessageEvent<unknown>) => {
      const result = collect(String(data));
      if (result) resolve(result);
    };
    current.onerror = () => {
      current.terminate();
      worker = null;
      reject(new Error('Motore non disponibile'));
    };
    current.postMessage(`setoption name MultiPV value ${moves}`);
    current.postMessage(`position fen ${fen}`);
    current.postMessage(`go depth ${depth} movetime ${maxTime}`);
  });
}

/** Scored moves, best first; empty when the game is over. Requests run one at a time. */
export function analyse(fen: string, limits: SearchLimits): Promise<ScoredMove[]> {
  const result = queue.then(() => search(fen, limits));
  queue = result.catch(() => {});
  return result;
}

const evaluations = new Map<string, Promise<ScoredMove | null>>();

/** Best move and score of a position at full strength. Results are cached. */
export function evaluate(fen: string): Promise<ScoredMove | null> {
  let result = evaluations.get(fen);
  if (!result) {
    result = analyse(fen, { depth: 14 }).then((moves) => moves[0] ?? null);
    result.catch(() => evaluations.delete(fen));
    evaluations.set(fen, result);
  }
  return result;
}
