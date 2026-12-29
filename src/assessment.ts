/** A played move with its evaluation, and how to talk about it. */
import type { Chess, Move } from 'chess.js';
import { Chess as Game } from 'chess.js';
import { winChance } from './analysis.ts';
import { badge } from './board.ts';
import { h } from './dom.ts';
import { evaluate } from './engine.ts';
import { describeMove, explainBad, explainGood, openingProblems } from './explain.ts';
import { describeEval, describeWhiteEval, gradeMove, GRADES, isError, type Grade } from './grading.ts';
import { sanOf, uciOf } from './moves.ts';
import type { Mood } from './panda.ts';
import { MATE_CP } from './uci.ts';

export interface Ply {
  uci: string;
  san: string;
  before: string;
  after: string;
  grade?: Grade;
  loss?: number;
  /** Score after the move, in centipawns for White. */
  cp?: number;
  /** Best line in the position before the move. */
  best?: string[];
  /** Best reply line, used to explain mistakes. */
  reply?: string[];
}

const LINE_LENGTH = 6;
/** Half-moves in which opening principles are worth mentioning. */
const OPENING_PLIES = 16;

export const plyOf = (move: Move): Ply => ({ uci: uciOf(move), san: move.san, before: move.before, after: move.after });

/** Grades a move by comparing the evaluations before and after it. */
export async function assess(ply: Ply): Promise<Ply> {
  if (ply.grade) return ply;
  const position = new Game(ply.after);
  const [before, after] = await Promise.all([evaluate(ply.before), position.isGameOver() ? null : evaluate(ply.after)]);
  const moverCp = after ? -after.cp : position.isCheckmate() ? MATE_CP : 0;
  ply.cp = ply.before.split(' ')[1] === 'w' ? moverCp : -moverCp;
  if (after) ply.reply = after.line.slice(0, LINE_LENGTH);
  if (before) Object.assign(ply, gradeMove(before.cp, moverCp, before.move === ply.uci), { best: before.line.slice(0, LINE_LENGTH) });
  return ply;
}

export const gradeShapes = (ply: Ply) =>
  ply.grade ? [badge(ply.uci.slice(2, 4), GRADES[ply.grade].symbol, GRADES[ply.grade].colour)] : [];

export const gradeTitle = (ply: Ply) =>
  h('span', { class: 'grade', style: `--grade: ${ply.grade ? GRADES[ply.grade].colour : 'gray'}` }, ply.grade ? `${ply.san} · ${GRADES[ply.grade].label}` : ply.san);

export const betterMove = (ply: Ply, theirs = false): string =>
  ply.best?.[0] && ply.grade !== 'best' ? `Meglio ${sanOf(ply.before, ply.best[0])}. ${explainGood(ply.before, ply.best, theirs)}`.trim() : '';

/** Why the move got its grade. `game` holds the moves up to this one, for opening advice. */
export function explainPly(ply: Ply, game: Chess, theirs = false): string {
  if (ply.grade === 'best') return explainGood(ply.before, ply.best ?? [ply.uci], theirs) || 'È la prima scelta di Stockfish.';
  if (!ply.grade || ply.grade === 'great' || ply.grade === 'good') return describeMove(ply.before, ply.uci) || 'Mossa solida.';
  const moves = game.history({ verbose: true });
  const index = moves.findIndex((move) => move.after === ply.after);
  const habits = index >= 0 && index < OPENING_PLIES ? openingProblems(moves.slice(0, index), moves[index]!) : [];
  return explainBad(ply.before, ply.uci, ply.reply ?? [], habits, theirs);
}

export const moodFor = (grade?: Grade): Mood =>
  !grade ? 'think' : isError(grade) ? 'oops' : grade === 'best' || grade === 'great' ? 'cheer' : 'happy';

export const formatCp = (cp: number): string => {
  const moves = MATE_CP - Math.abs(cp);
  if (moves < 200) return moves ? `${cp > 0 ? '' : '-'}M${moves}` : '#';
  return `${cp > 0 ? '+' : ''}${(cp / 100).toFixed(1)}`;
};

/** Thin bar with White's share of the winning chances. */
export class EvalBar {
  private readonly fill = h('i', {});
  private readonly value = h('b', {});
  private readonly text = h('span', {});
  readonly element = h('div', { class: 'eval' }, h('div', { class: 'eval-bar' }, this.fill), this.value, this.text);

  /** Keeps White's share on White's side of the board. */
  turn(side: 'white' | 'black') {
    this.element.classList.toggle('turned', side === 'black');
  }

  /** `me`: whose point of view to use in words; without it the text is neutral. */
  show(cp: number | undefined, me?: 'w' | 'b') {
    if (cp === undefined) return;
    this.element.classList.remove('unknown');
    this.fill.style.setProperty('--white', `${winChance(cp)}%`);
    this.value.textContent = formatCp(cp);
    const mine = me === 'b' ? -cp : cp;
    const moves = MATE_CP - Math.abs(cp);
    const side = cp > 0 ? 'il Bianco' : 'il Nero';
    if (moves === 0) this.text.textContent = me ? `Matto: hai ${mine > 0 ? 'vinto' : 'perso'}` : `Matto: vince ${side}`;
    else if (moves < 200) this.text.textContent = `Matto in ${moves}${me ? '' : ` per ${side}`}`;
    else this.text.textContent = me ? describeEval(mine) : describeWhiteEval(cp);
    this.element.title = this.text.textContent;
  }
}
