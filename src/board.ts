import { Chessground } from '@lichess-org/chessground';
import type { Api } from '@lichess-org/chessground/api';
import type { DrawShape } from '@lichess-org/chessground/draw';
import type { Key } from '@lichess-org/chessground/types';
import { Chess } from 'chess.js';
import { h } from './dom.ts';
import { describeMove } from './explain.ts';
import { playUci, uciOf } from './moves.ts';

export type Side = 'white' | 'black';
export type Mark = 'selected' | 'found' | 'missed' | 'wrong' | 'extra';
export type Brush = 'green' | 'red' | 'blue' | 'yellow';

const squaresOf = (uci: string) => [uci.slice(0, 2), uci.slice(2, 4)] as Key[];

export const arrow = (uci: string, brush: Brush): DrawShape => {
  const [orig, dest] = squaresOf(uci);
  return { orig: orig!, dest: dest!, brush };
};

export const circle = (square: string, brush: Brush): DrawShape => ({ orig: square as Key, brush });

/** Small coloured disc in the corner of a square. */
export const badge = (square: string, text: string, fill: string): DrawShape => ({ orig: square as Key, label: { text, fill } });

export class BoardView {
  private ground: Api;
  private onTap: ((square: string) => void) | null = null;

  constructor(element: HTMLElement, orientation: Side) {
    this.ground = Chessground(element, {
      orientation,
      animation: { duration: 200 },
      blockTouchScroll: true,
      drawable: { enabled: false },
      premovable: { enabled: false },
      draggable: { showGhost: true },
      movable: { free: false },
      events: { select: (key) => this.onTap?.(key) },
    });
  }

  /** Shows a position nobody can move in, clearing marks and arrows. */
  show(fen: string, lastMove?: string) {
    const game = new Chess(fen);
    this.onTap = null;
    this.ground.cancelMove();
    this.ground.set({
      fen,
      turnColor: game.turn() === 'w' ? 'white' : 'black',
      check: game.inCheck(),
      movable: { color: undefined, dests: new Map() },
      highlight: { custom: new Map() },
    });
    this.ground.set({ lastMove: lastMove ? squaresOf(lastMove) : undefined });
    this.arrows([]);
  }

  /** Lets the side to move play one legal move. Pawns always promote to a queen. */
  askMove(fen: string, onMove: (uci: string) => void, lastMove?: string) {
    this.show(fen, lastMove);
    const moves = new Chess(fen).moves({ verbose: true });
    const dests = new Map<Key, Key[]>();
    for (const { from, to } of moves) dests.set(from, [...(dests.get(from) ?? []), to]);
    this.ground.set({
      movable: {
        color: fen.split(' ')[1] === 'w' ? 'white' : 'black',
        dests,
        events: {
          after: (from, to) => {
            const move = moves.find((m) => m.from === from && m.to === to && (!m.promotion || m.promotion === 'q'));
            if (move) onMove(uciOf(move));
          },
        },
      },
    });
  }

  askSquares(onTap: (square: string) => void) {
    this.onTap = (square) => {
      this.ground.selectSquare(null);
      onTap(square);
    };
  }

  mark(marks: Map<string, Mark>) {
    const custom = new Map([...marks].map(([square, mark]) => [square as Key, `mark-${mark}`]));
    this.ground.set({ highlight: { custom } });
  }

  arrows(shapes: DrawShape[]) {
    this.ground.setAutoShapes(shapes);
  }

  destroy() {
    this.ground.destroy();
  }
}

/** A row of tappable moves: each one shows the position after it and says what the move does. */
export function lineViewer(board: BoardView, label: string, fen: string, ucis: string[]): HTMLElement {
  const game = new Chess(fen);
  const steps: { label: string; fen: string; move?: string; text: string }[] = [
    { label: 'Inizio', fen, text: 'La posizione di partenza.' },
  ];
  for (const uci of ucis) {
    const before = game.fen();
    const { san } = playUci(game, uci);
    steps.push({ label: san, fen: game.fen(), move: uci, text: describeMove(before, uci) || 'Mossa tranquilla.' });
  }
  const caption = h('p', { class: 'line-caption' }, 'Tocca le mosse per rivederle una alla volta.');
  const chips = steps.map((step, i) =>
    h(
      'button',
      {
        type: 'button',
        class: 'chip',
        onclick: () => {
          board.show(step.fen, step.move);
          caption.textContent = step.text;
          document.querySelectorAll('.chip.active').forEach((chip) => chip.classList.remove('active'));
          chips[i]!.classList.add('active');
        },
      },
      step.label,
    ),
  );
  return h('div', { class: 'line' }, h('span', { class: 'line-label' }, label), h('div', { class: 'chips' }, ...chips), caption);
}

const ROLE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' } as const;

/** Small static picture of a position. */
export function miniBoard(fen: string, orientation: Side): HTMLElement {
  const pieces = new Chess(fen).board().flatMap((row, r) =>
    row.flatMap((piece, c) => {
      if (!piece) return [];
      const [x, y] = orientation === 'white' ? [c, r] : [7 - c, 7 - r];
      const element = document.createElement('piece');
      element.className = `${ROLE[piece.type]} ${piece.color === 'w' ? 'white' : 'black'}`;
      element.style.left = `${x! * 12.5}%`;
      element.style.top = `${y! * 12.5}%`;
      return [element];
    }),
  );
  return h('div', { class: 'cg-wrap mini-board', 'aria-hidden': 'true' }, ...pieces);
}
