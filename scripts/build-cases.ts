/**
 * Builds public/data/cases-*.json from the Lichess puzzle database (CC0),
 * read from its official Hugging Face mirror, and annotates it with Stockfish.
 *
 * Usage: npm run build:cases [-- <cases per level>]
 */
import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Chess } from 'chess.js';
import { asyncBufferFromUrl, parquetMetadataAsync, parquetReadObjects } from 'hyparquet';
import { compressors } from 'hyparquet-compressors';
import { findWeaknesses, inCheck, opposite, passTurn, PIECE_VALUE, sideToMove, winChance } from '../src/analysis.ts';
import { LEVEL_RANGE, THEME_LABEL, type Case, type Level } from '../src/cases.ts';
import type { ScoredMove } from '../src/uci.ts';
import { NodeEngine } from './node-engine.ts';

const SOURCE = 'https://huggingface.co/datasets/Lichess/chess-puzzles/resolve/main/data';
const FILES = [0, 1, 2].map((n) => `${SOURCE}/train-0000${n}-of-00003.parquet`);
const ROWS_PER_FILE = 60_000;
const MOVE_DEPTH = 12;
const MOVES_COMPARED = 8;
const THREAT_DEPTH = 9;
const QUIET_SHARE = 0.4;
/** Quiet cases where "no serious threat" is the right answer. Tactics almost always contain one. */
const NO_THREAT_SHARE = 0.5;
const perLevel = Number(process.argv[2] ?? 600);

const EXCLUDED_THEMES = ['underPromotion', 'enPassant', 'veryLong'];
/** Good moves give up less than this many points of win probability. */
const MAX_LOSS = 8;

interface PuzzleRow {
  PuzzleId: string;
  FEN: string;
  Moves: string;
  Rating: number;
  Popularity: number;
  NbPlays: number;
  Themes: string[];
}

async function download(): Promise<PuzzleRow[]> {
  const rows: PuzzleRow[] = [];
  for (const url of FILES) {
    const file = await asyncBufferFromUrl({ url });
    const metadata = await parquetMetadataAsync(file);
    const chunk = await parquetReadObjects({
      file,
      metadata,
      compressors,
      columns: ['PuzzleId', 'FEN', 'Moves', 'Rating', 'Popularity', 'NbPlays', 'Themes'],
      rowStart: 0,
      rowEnd: ROWS_PER_FILE,
    });
    for (const row of chunk as unknown as PuzzleRow[]) rows.push(row);
    console.log(`${rows.length} puzzles downloaded`);
  }
  return rows;
}

const pieceCount = (fen: string) => fen.split(' ')[0]!.replace(/[^a-z]/gi, '').length;
const toMove = (uci: string) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? 'q' });
const isUnderPromotion = (uci: string) => uci.length === 5 && !uci.endsWith('q');

function goodMoves(scored: ScoredMove[]): Record<string, number> {
  const best = winChance(scored[0]!.cp);
  const good: Record<string, number> = {};
  for (const { move, cp } of scored) {
    const loss = Math.round(best - winChance(cp));
    if (loss < MAX_LOSS && !isUnderPromotion(move)) good[move] = loss;
  }
  return good;
}

function materialBalance(fen: string, side: 'w' | 'b'): number {
  let total = 0;
  for (const char of fen.split(' ')[0]!.replace(/[^a-z]/gi, '')) {
    const type = char.toLowerCase() as keyof typeof PIECE_VALUE;
    total += PIECE_VALUE[type] * ((char === type ? 'b' : 'w') === side ? 1 : -1);
  }
  return total;
}

/**
 * What the opponent would do with a free move. Returns null when the answer is debatable,
 * so that the player is never marked wrong on an unclear question.
 */
async function findThreats(engine: NodeEngine, fen: string): Promise<{ threats: string[]; threatLine: string[] } | null> {
  const passed = passTurn(fen);
  const scored = await engine.analyse(passed, THREAT_DEPTH);
  if (scored.length < 5) return null;
  const chances = scored.map(({ cp }) => winChance(cp));
  const ordinary = chances[Math.floor(chances.length / 2)]!;
  const gain = chances[0]! - ordinary;
  const isForcing = (move: string) => {
    const played = new Chess(passed).move(toMove(move));
    return played.isCapture() || played.isPromotion() || /[+#]/.test(played.san);
  };
  const directThreat = scored.some(({ move }, i) => chances[i]! - ordinary >= 10 && isForcing(move));
  if (!directThreat) return { threats: [], threatLine: [] };
  if (gain < 20) return null;

  const forcing = scored.filter(
    ({ move }, i) => chances[i]! - ordinary >= gain * 0.7 && !isUnderPromotion(move) && isForcing(move),
  );
  if (forcing[0]?.move !== scored[0]!.move) return null;

  const best = forcing[0]!;
  const threatLine = best.line.slice(0, 3);
  if (best.cp < 9000) {
    const game = new Chess(passed);
    const side = game.turn();
    const before = materialBalance(passed, side);
    for (const uci of threatLine) game.move(toMove(uci));
    if (materialBalance(game.fen(), side) - before < 1) return null;
  }
  return { threats: forcing.map(({ move }) => move), threatLine };
}

async function buildCase(engine: NodeEngine, row: PuzzleRow, kind: Case['kind']): Promise<Case | null> {
  const moves = row.Moves.split(' ');
  const game = new Chess(row.FEN);
  if (kind === 'tactic') game.move(toMove(moves[0]!));
  const fen = game.fen();
  if (inCheck(fen)) return null;

  const scored = await engine.analyse(fen, MOVE_DEPTH, MOVES_COMPARED);
  if (scored.length < MOVES_COMPARED) return null;
  const good = goodMoves(scored);
  const base = { id: `${row.PuzzleId}${kind === 'quiet' ? 'q' : ''}`, fen, kind, rating: row.Rating };

  let details: Pick<Case, 'themes' | 'line' | 'lastMove' | 'blunder'>;
  if (kind === 'tactic') {
    if (!(moves[1]! in good) || Object.keys(good).length > 4) return null;
    const themes = row.Themes.filter((theme) => theme in THEME_LABEL);
    details = { themes, line: moves.slice(1), lastMove: moves[0]! };
  } else {
    const chance = winChance(scored[0]!.cp);
    if (chance < 30 || chance > 75 || Object.keys(good).length < 2 || moves[0]! in good) return null;
    details = { themes: [], line: scored[0]!.line.slice(0, 3), blunder: moves.slice(0, 4) };
  }

  const threat = await findThreats(engine, fen);
  if (!threat) return null;

  const side = sideToMove(fen);
  const hanging = [side, opposite(side)].flatMap((s) => findWeaknesses(fen, s)).filter((w) => w.kind === 'hanging');
  if (kind === 'tactic' && hanging.length + threat.threats.length === 0) return null;
  return { ...base, ...details, good, ...threat };
}

const rows = (await download()).filter(
  (row) =>
    row.Popularity >= 85 &&
    row.NbPlays >= 300 &&
    pieceCount(row.FEN) >= 12 &&
    !row.Themes.some((theme) => EXCLUDED_THEMES.includes(theme)),
);
console.log(`${rows.length} candidates after filtering`);

const engines = Array.from({ length: Math.max(1, availableParallelism() - 2) }, () => new NodeEngine());

for (const level of Object.keys(LEVEL_RANGE) as Level[]) {
  const [min, max] = LEVEL_RANGE[level];
  const queue = rows.filter((row) => row.Rating >= min && row.Rating < max);
  const wanted = { quiet: Math.round(perLevel * QUIET_SHARE), tactic: Math.round(perLevel * (1 - QUIET_SHARE)) };
  const found: Record<Case['kind'], Case[]> = { quiet: [], tactic: [] };
  const hasRoom = (candidate: Case) => {
    const same = found[candidate.kind];
    const threatened = same.filter((c) => c.threats.length > 0).length;
    const maxThreatened = candidate.kind === 'tactic' ? wanted.tactic : Math.round(wanted.quiet * (1 - NO_THREAT_SHARE));
    return same.length < wanted[candidate.kind] && (candidate.threats.length === 0 || threatened < maxThreatened);
  };
  let examined = 0;

  await Promise.all(
    engines.map(async (engine) => {
      for (;;) {
        const kind = found.tactic.length < wanted.tactic ? 'tactic' : 'quiet';
        if (found[kind].length >= wanted[kind]) return;
        const row = queue.pop();
        if (!row) return;
        const built = await buildCase(engine, row, kind);
        if (built && hasRoom(built)) found[kind].push(built);
        if (++examined % 1000 === 0) {
          console.log(`  ${level}: ${examined} examined, ${found.tactic.length} tactic, ${found.quiet.length} quiet`);
        }
      }
    }),
  );

  const cases = [...found.tactic, ...found.quiet].sort((a, b) => a.id.localeCompare(b.id));
  writeFileSync(new URL(`../public/data/cases-${level}.json`, import.meta.url), JSON.stringify(cases));
  const withThreat = cases.filter((c) => c.threats.length > 0).length;
  console.log(`${level}: ${found.tactic.length} tactic, ${found.quiet.length} quiet, ${withThreat} with a threat`);
}
engines.forEach((engine) => engine.quit());
