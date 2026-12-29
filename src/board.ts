import { Chessground } from '@lichess-org/chessground';
import type { Api } from '@lichess-org/chessground/api';
import type { DrawShape } from '@lichess-org/chessground/draw';
import type { Key, Piece } from '@lichess-org/chessground/types';
import { Chess } from 'chess.js';
import { h } from './dom.ts';
import { DrawLayer, type Ink } from './drawing.ts';
import { inCheck, passTurn } from './analysis.ts';
import { uciOf } from './moves.ts';

export type Side = 'white' | 'black';
export type Mark = 'selected' | 'found' | 'missed' | 'wrong' | 'extra';
export type Brush = 'green' | 'red' | 'blue' | 'yellow';
export interface PieceTool {
  type: keyof typeof ROLE;
  color: 'w' | 'b';
}
/** What tapping a square does while setting up a position. */
export type EditTool = 'move' | 'erase' | PieceTool;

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
  private shapes: DrawShape[] = [];
  private readonly drawings: DrawLayer;
  private marks = new Map<string, Mark>();
  private inked = new Map<string, Ink>();
  private fen = '';
  private onEdit: () => void = () => {};

  constructor(element: HTMLElement, orientation: Side) {
    this.ground = Chessground(element, {
      orientation,
      animation: { duration: 200 },
      blockTouchScroll: true,
      drawable: { enabled: false },
      disableContextMenu: true,
      premovable: { enabled: false },
      draggable: { showGhost: true },
      movable: { free: false },
      events: { select: (key) => this.onTap?.(key) },
    });
    this.drawings = new DrawLayer(element, orientation, (squares) => {
      this.inked = squares;
      this.paintSquares();
    });
  }

  /** Shows a position nobody can move in, clearing marks and arrows. */
  show(fen: string, lastMove?: string) {
    const game = new Chess(fen);
    this.onTap = null;
    if (fen !== this.fen) this.drawings.clear();
    this.fen = fen;
    this.marks = new Map();
    this.ground.cancelMove();
    this.ground.set({
      fen,
      turnColor: game.turn() === 'w' ? 'white' : 'black',
      check: game.inCheck(),
      movable: { color: undefined, dests: new Map() },
    });
    this.paintSquares();
    this.ground.set({ lastMove: lastMove ? squaresOf(lastMove) : undefined });
    this.arrows([]);
  }

  /** Lets the side to move play one legal move. Pawns always promote to a queen. */
  askMove(fen: string, onMove: (uci: string) => void, lastMove?: string) {
    this.show(fen, lastMove);
    const moves = new Chess(fen).moves({ verbose: true });
    const dests = new Map<Key, Key[]>();
    for (const { from, to } of moves) dests.set(from, [...(dests.get(from) ?? []), to]);
    this.onTap = (square) => this.showReach(fen, square, dests);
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
    this.marks = marks;
    this.paintSquares();
  }

  private paintSquares() {
    const custom = new Map<Key, string>();
    const add = (square: string, name: string) => custom.set(square as Key, `${custom.get(square as Key) ?? ''} ${name}`.trim());
    for (const [square, mark] of this.marks) add(square, `mark-${mark}`);
    for (const [square, ink] of this.inked) add(square, `ink-${ink}`);
    this.ground.set({ highlight: { custom } });
  }

  /** Free set-up: pieces move anywhere, and disappear when dropped off the board. */
  edit(placement: string, onChange: () => void) {
    this.onEdit = onChange;
    this.ground.set({
      fen: placement,
      autoCastle: false,
      highlight: { lastMove: false },
      draggable: { deleteOnDropOff: true },
      movable: { free: true, color: 'both' },
      events: { change: onChange },
    });
  }

  place(placement: string) {
    this.drawings.clear();
    this.ground.set({ fen: placement });
  }

  placement(): string {
    return this.ground.getFen();
  }

  useTool(tool: EditTool) {
    this.ground.selectSquare(null);
    this.ground.set({ movable: { color: tool === 'move' ? 'both' : undefined } });
    this.onTap = tool === 'move' ? null : (square) => {
      const key = square as Key;
      const piece: Piece | undefined = tool === 'erase' ? undefined : { role: ROLE[tool.type], color: COLOUR[tool.color] };
      const old = this.ground.state.pieces.get(key);
      const same = piece && old?.role === piece.role && old.color === piece.color;
      this.ground.setPieces(new Map([[key, same ? undefined : piece]]));
      this.onEdit();
    };
  }

  /** Drags a new piece in from outside the board. */
  dragNew({ type, color }: PieceTool, event: MouseEvent | TouchEvent) {
    this.ground.dragNewPiece({ role: ROLE[type], color: COLOUR[color] }, event, true);
  }

  arrows(shapes: DrawShape[]) {
    this.shapes = shapes;
    this.ground.setAutoShapes(shapes);
  }

  orient(side: Side) {
    this.ground.set({ orientation: side });
    this.drawings.turn(side);
  }

  /** Tapping a piece of the side that is not to move shows where it could go. */
  private showReach(fen: string, square: string, dests: Map<Key, Key[]>) {
    const { selected } = this.ground.state;
    if (selected && dests.get(selected)?.includes(square as Key)) return;
    const piece = new Chess(fen).get(square as never);
    const theirs = piece && piece.color !== fen.split(' ')[1] && !inCheck(fen);
    const reach = theirs ? new Chess(passTurn(fen)).moves({ square: square as never, verbose: true }) : [];
    this.ground.setAutoShapes(theirs ? [circle(square, 'red'), ...reach.map((move) => circle(move.to, 'red'))] : this.shapes);
  }

  destroy() {
    this.drawings.destroy();
    this.ground.destroy();
  }
}

const ROLE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' } as const;
const COLOUR = { w: 'white', b: 'black' } as const;

export function pieceElement(type: keyof typeof ROLE, color: 'w' | 'b'): HTMLElement {
  const element = document.createElement('piece');
  element.className = `${ROLE[type]} ${COLOUR[color]}`;
  return element;
}

/** Small static picture of a position. */
export function miniBoard(fen: string, orientation: Side): HTMLElement {
  const pieces = new Chess(fen).board().flatMap((row, r) =>
    row.flatMap((piece, c) => {
      if (!piece) return [];
      const [x, y] = orientation === 'white' ? [c, r] : [7 - c, 7 - r];
      const element = pieceElement(piece.type, piece.color);
      element.style.left = `${x! * 12.5}%`;
      element.style.top = `${y! * 12.5}%`;
      return [element];
    }),
  );
  return h('div', { class: 'cg-wrap mini-board', 'aria-hidden': 'true' }, ...pieces);
}
