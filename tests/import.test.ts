import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChessComError, listMonths, loadMonth, readMonth } from '../src/chesscom.ts';
import { arrowShape } from '../src/drawing.ts';
import { describeOutcome, outcomeFor, pgnInfo, readPgn, splitPgn } from '../src/pgn.ts';
import { composeFen, EMPTY_PLACEMENT, parseSetup, positionProblem, possibleCastling, START_PLACEMENT } from '../src/setup.ts';

const PGN = `[Event "Live Chess"]
[Site "Chess.com"]
[Date "2026.12.20"]
[Round "-"]
[White "Marco"]
[Black "rival_99"]
[Result "1-0"]
[WhiteElo "702"]
[BlackElo "698"]
[TimeControl "600"]
[Termination "Marco won by checkmate"]

1. e4 {[%clk 0:09:58.1]} 1... e5 {[%clk 0:09:55]} 2. Qh5 {[%clk 0:09:50]} 2... Nc6 {[%clk 0:09:40]} 3. Bc4 {[%clk 0:09:45]} 3... Nf6 {[%clk 0:09:30]} 4. Qxf7# {[%clk 0:09:40]} 1-0
`;

describe('PGN', () => {
  it('reads a Chess.com game with clocks', () => {
    const { moves, info, start } = readPgn(PGN);
    expect(moves).toEqual(['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7']);
    expect(info).toMatchObject({ white: 'Marco', black: 'rival_99', whiteElo: '702', result: '1-0', date: '2026.12.20' });
    expect(start).toContain('rnbqkbnr/pppppppp');
  });

  it('accepts bare moves and custom starting positions', () => {
    expect(readPgn('1. e4 e5 2. Nf3 *').info).toMatchObject({ white: 'Bianco', black: 'Nero', result: '*', date: '' });
    expect(readPgn('[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n\n1. e4 Kd7 *').start).toBe('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1');
  });

  it('rejects what is not a game', () => {
    expect(() => readPgn('ciao come va')).toThrow();
    expect(() => readPgn('')).toThrow();
  });

  it('splits files with several games', () => {
    expect(splitPgn(`${PGN}\n${PGN}`.replaceAll('\n', '\r\n')).map((game) => readPgn(game).moves.length)).toEqual([7, 7]);
  });

  it('tells the result from the point of view of the player', () => {
    const info = pgnInfo(PGN);
    expect(describeOutcome(info, 'white')).toBe('Hai vinto per scacco matto');
    expect(describeOutcome(info, 'black')).toBe('Hai perso per scacco matto');
    expect(outcomeFor({ ...info, result: '1/2-1/2' }, 'black')).toBe('draw');
  });
});

describe('Chess.com', () => {
  afterEach(() => vi.unstubAllGlobals());
  const answer = (status: number, body: unknown) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })));

  it('lists the months from the most recent, asking for the lowercase name', async () => {
    const url = 'https://api.chess.com/pub/player/marco/games';
    answer(200, { archives: [`${url}/2026/11`, `${url}/2026/12`, 'https://evil.example/x'] });
    expect(await listMonths(' Marco ')).toEqual([`${url}/2026/12`, `${url}/2026/11`]);
    expect(fetch).toHaveBeenCalledWith(`${url}/archives`);
  });

  it('keeps standard games, recent first, on the right side', () => {
    const game = { pgn: PGN, rules: 'chess', time_class: 'rapid', white: { username: 'Marco' } };
    const list = readMonth({ games: [{ ...game, end_time: 1 }, { ...game, end_time: 2, white: { username: 'other' }, time_class: 'blitz' }, { ...game, rules: 'chess960' }, { rules: 'chess' }] }, 'MARCO');
    expect(list.map(({ side, speed }) => [side, speed])).toEqual([['black', 'blitz'], ['white', 'rapid']]);
  });

  it('distinguishes the possible failures', async () => {
    const problem = (promise: Promise<unknown>) => promise.then(() => null, (error: unknown) => (error as ChessComError).problem);
    answer(404, {});
    expect(await problem(listMonths('nobody'))).toBe('unknown-player');
    answer(429, {});
    expect(await problem(listMonths('marco'))).toBe('busy');
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    expect(await problem(listMonths('marco'))).toBe('unreachable');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<!DOCTYPE html>', { status: 200 })));
    expect(await problem(loadMonth('x', 'marco'))).toBe('unreachable');
  });
});

describe('custom positions', () => {
  const problem = (fen: string) => positionProblem(parseSetup(fen)!);

  it('accepts playable positions', () => {
    expect(problem(`${START_PLACEMENT} w KQkq`)).toBeNull();
    expect(problem('4k3/8/8/8/8/8/8/K3R3 b')).toBeNull();
  });

  it('explains what is wrong', () => {
    expect(problem(EMPTY_PLACEMENT)).toContain('Mancano i due re');
    expect(problem('8/8/8/8/8/8/8/K7 w')).toContain('Manca il re nero');
    expect(problem('4k3/8/8/8/8/8/8/K3R3 w')).toContain('cambia chi muove');
    expect(problem('P3k3/8/8/8/8/8/8/K7 w')).toContain('pedone');
    expect(problem('k7/K7/8/8/8/8/8/8 w')).not.toBeNull();
    expect(problem('4k3/pppppppp/p7/8/8/8/8/4K3 w')).toContain('8 pedoni');
  });

  it('keeps only the castling rights that make sense', () => {
    expect(possibleCastling('r3k3/8/8/8/8/8/8/4K2R')).toBe('Kq');
    expect(composeFen({ placement: 'r3k3/8/8/8/8/8/8/4K2R', turn: 'b', castling: 'KQkq' })).toBe('r3k3/8/8/8/8/8/8/4K2R b Kq - 0 1');
    expect(composeFen({ placement: '4k3/8/8/8/8/8/8/4K3', turn: 'w', castling: 'KQkq' })).toBe('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
  });

  it('refuses text that is not a FEN', () => {
    expect(parseSetup('ciao')).toBeNull();
    expect(parseSetup('9/8/8/8/8/8/8/8 w')).toBeNull();
    expect(parseSetup(`${START_PLACEMENT} x`)).toBeNull();
  });
});

describe('arrowShape', () => {
  it('goes straight, and turns for knight moves', () => {
    expect(arrowShape('a1', 'a4', 'white').shaft).toHaveLength(2);
    expect(arrowShape('g1', 'f3', 'white').shaft[1]).toEqual([6.5, 5.5]);
    expect(arrowShape('b1', 'd2', 'white').shaft[1]).toEqual([3.5, 7.5]);
  });

  it('points at the same square when the board is turned', () => {
    expect(arrowShape('a1', 'a4', 'white').head[0]).toEqual([0.5, 4.5]);
    expect(arrowShape('a1', 'a4', 'black').head[0]).toEqual([7.5, 3.5]);
  });
});
