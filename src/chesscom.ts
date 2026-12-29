/** Finished games of a player, from the public Chess.com API (no account or key needed). */
import { pgnInfo, type PgnInfo } from './pgn.ts';
import type { Side } from './board.ts';

const API = 'https://api.chess.com/pub/player';

export interface ListedGame {
  pgn: string;
  info: PgnInfo;
  side: Side;
  /** bullet, blitz, rapid or daily; '' when unknown. */
  speed: string;
}

export type ChessComProblem = 'unknown-player' | 'busy' | 'unreachable';

export class ChessComError extends Error {
  readonly problem: ChessComProblem;

  constructor(problem: ChessComProblem) {
    super(problem);
    this.problem = problem;
  }
}

async function get(url: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url);
  } catch {
    // Offline, or blocked by the network: the browser does not tell which.
    throw new ChessComError('unreachable');
  }
  if (response.status === 404 || response.status === 410) throw new ChessComError('unknown-player');
  if (response.status === 429) throw new ChessComError('busy');
  if (!response.ok) throw new ChessComError('unreachable');
  return response.json().catch(() => {
    throw new ChessComError('unreachable');
  });
}

/** Address of the monthly archives, most recent first. */
export async function listMonths(player: string): Promise<string[]> {
  const data = (await get(`${API}/${encodeURIComponent(player.trim().toLowerCase())}/games/archives`)) as { archives?: unknown };
  const archives = Array.isArray(data.archives) ? data.archives : [];
  return archives.filter((url): url is string => typeof url === 'string' && url.startsWith(`${API}/`)).reverse();
}

interface ApiGame {
  pgn?: string;
  rules?: string;
  time_class?: string;
  end_time?: number;
  white?: { username?: string };
}

/** Standard games of one month, most recent first. */
export function readMonth(data: unknown, player: string): ListedGame[] {
  const { games } = (data ?? {}) as { games?: ApiGame[] };
  return (Array.isArray(games) ? games : [])
    .filter((game) => game.pgn && (game.rules ?? 'chess') === 'chess')
    .sort((a, b) => (b.end_time ?? 0) - (a.end_time ?? 0))
    .map((game) => ({
      pgn: game.pgn!,
      info: pgnInfo(game.pgn!),
      side: game.white?.username?.toLowerCase() === player.trim().toLowerCase() ? 'white' : 'black',
      speed: game.time_class ?? '',
    }));
}

export const loadMonth = async (url: string, player: string) => readMonth(await get(url), player);
