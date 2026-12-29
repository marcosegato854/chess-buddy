import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { explainBad, explainGood, explainSquare, lineOutcome, moveFacts, moveProblems, openingProblems } from '../src/explain.ts';
import { accuracy, gradeMove, pickMove } from '../src/grading.ts';
import { addTime, formatTime } from '../src/timing.ts';
import { createCollector } from '../src/uci.ts';

const facts = (fen: string, uci: string) => moveFacts(fen, uci).join(' | ');

describe('moveFacts', () => {
  it('recognises mate, captures, trades and sacrifices', () => {
    expect(facts('6k1/5ppp/8/8/8/8/8/K3R3 w - - 0 1', 'e1e8')).toBe('dà scacco matto');
    expect(facts('4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1', 'd1d5')).toContain('cattura il cavallo in d5');
    expect(facts('4k3/8/2p5/3n4/8/2N5/8/4K3 w - - 0 1', 'c3d5')).toContain('cambia il cavallo con il cavallo in d5');
    expect(facts('4k3/8/2p5/3n4/8/8/8/3RK3 w - - 0 1', 'd1d5')).toContain('sacrifica la torre');
  });

  it('recognises a fork of king and rook', () => {
    expect(facts('r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', 'd5c7')).toContain('attacca insieme il re e la torre in a8');
  });

  it('does not claim threats made by a piece that can be taken', () => {
    expect(facts('r2qk3/8/8/3N4/8/8/8/4K3 w - - 0 1', 'd5c7')).not.toContain('attacca insieme');
  });

  it('recognises defence, pins, development and castling', () => {
    const afterNf3 = new Chess();
    for (const san of ['e4', 'e5', 'Nf3']) afterNf3.move(san);
    expect(facts(afterNf3.fen(), 'b8c6')).toBe('difende il pedone in e5 | sviluppa il cavallo');
    expect(facts('4k3/4n3/8/8/8/8/8/R5K1 w - - 0 1', 'a1e1')).toContain('inchioda il cavallo in e7 al re');
    expect(facts('4k3/8/8/8/8/8/8/4K2R w K - 0 1', 'e1g1')).toContain('mette il re al sicuro');
  });
});

describe('explanations', () => {
  it('says what a blunder costs', () => {
    const fen = '4k3/8/8/3r4/8/8/3P4/3QK3 w - - 0 1';
    expect(moveProblems('3rk3/8/8/8/8/8/3N4/3QK3 w - - 0 1', 'd2f3')).toEqual(['lascia in presa la donna in d1']);
    expect(explainBad('3rk3/8/8/8/8/8/3N4/3QK3 w - - 0 1', 'd2f3', ['d8d1', 'e1d1'])).toBe(
      "Nf3 lascia in presa la donna in d1. L'avversario risponde Rxd1+: cattura la donna in d1 e dà scacco. Il conto finale: perdi 4 punti di materiale.",
    );
    expect(moveProblems(fen, 'd1b3')).toEqual([]);
  });

  it('counts a pending recapture at the end of a line', () => {
    expect(lineOutcome('4k3/8/2p5/3n4/8/8/8/3RK3 w - - 0 1', ['d1d5']).gain).toBe(-2);
    expect(explainGood('4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1', ['d1d5'])).toContain('guadagni 3 punti');
  });

  it('explains why a piece is or is not en prise', () => {
    expect(explainSquare('4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1', 'd5').verdict).toContain('3 punti regalati');
    expect(explainSquare('4k3/8/4p3/3n4/8/8/8/3RK3 w - - 0 1', 'd5').verdict).toContain('La difesa regge');
    expect(explainSquare('4k3/8/4p3/3r4/4P3/8/8/4K3 w - - 0 1', 'd5').verdict).toContain('vale meno (pedone 1, torre 5)');
  });

  it('spots opening mistakes', () => {
    const problem = (...sans: string[]) => {
      const game = new Chess();
      for (const san of sans) game.move(san);
      const history = game.history({ verbose: true });
      return openingProblems(history.slice(0, -1), history.at(-1)!)[0];
    };
    expect(problem('e4', 'e5', 'Qh5')).toContain('donna troppo presto');
    expect(problem('e4', 'e5', 'Ke2')).toContain("diritto all'arrocco");
    expect(problem('e4', 'e5', 'Nf3', 'Nc6', 'Ng1')).toContain('stesso pezzo');
    expect(problem('e4', 'e5', 'Nf3')).toBeUndefined();
  });
});

describe('grading', () => {
  it('depends on the winning chances, not only on material', () => {
    expect(gradeMove(30, 30, true).grade).toBe('best');
    expect(gradeMove(30, -20, false).grade).toBe('good');
    expect(gradeMove(30, -300, false).grade).toBe('blunder');
    expect(gradeMove(1500, 1200, false).grade).toBe('great');
  });

  it('accuracy goes from 100 to 0', () => {
    expect(accuracy([0, 0])).toBe(100);
    expect(accuracy([100])).toBe(0);
  });

  it('weaker opponents choose worse moves more often', () => {
    const moves = [0, -100, -400].map((cp, i) => ({ cp, move: `m${i}`, line: [] }));
    expect(pickMove(moves, 0, 0.99)).toBe('m0');
    expect(pickMove(moves, 20, 0.95)).toBe('m0');
    expect(pickMove(moves, 200, 0.95)).toBe('m2');
  });
});

it('createCollector returns the deepest complete result', () => {
  const collect = createCollector();
  const info = (depth: number, n: number, score: string, pv: string) =>
    collect(`info depth ${depth} seldepth 9 multipv ${n} score ${score} nodes 1 nps 1 time 1 pv ${pv}`);
  info(1, 1, 'cp 10', 'e2e4 e7e5');
  info(1, 2, 'cp 5', 'd2d4');
  info(2, 1, 'mate 2', 'd2d4');
  expect(collect('bestmove d2d4')).toEqual([
    { move: 'e2e4', cp: 10, line: ['e2e4', 'e7e5'] },
    { move: 'd2d4', cp: 5, line: ['d2d4'] },
  ]);
});

it('puzzle times keep the best only for good scores', () => {
  const first = addTime({ solved: 0, totalMs: 0, bestMs: null }, 40_000, false);
  expect(first).toEqual({ solved: 1, totalMs: 40_000, bestMs: null });
  expect(addTime(first, 65_000, true)).toEqual({ solved: 2, totalMs: 105_000, bestMs: 65_000 });
  expect(formatTime(65_400)).toBe('1:05');
});
