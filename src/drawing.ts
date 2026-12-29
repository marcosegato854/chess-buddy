/**
 * Arrows and highlighted squares drawn with the right mouse button.
 * They have their own look, so they are never mistaken for the hints of the app.
 */
export type Ink = 'main' | 'green' | 'blue' | 'yellow';
type Side = 'white' | 'black';
type Point = readonly [x: number, y: number];

const SVG = 'http://www.w3.org/2000/svg';
const HEAD_LENGTH = 0.36;
const HEAD_WIDTH = 0.42;
/** The shaft starts a bit away from the centre, so the piece stays readable. */
const START_GAP = 0.3;

const centre = (square: string, side: Side): Point => {
  const file = 'abcdefgh'.indexOf(square[0]!);
  const rank = Number(square[1]) - 1;
  return side === 'white' ? [file + 0.5, 7.5 - rank] : [7.5 - file, rank + 0.5];
};

const towards = ([ax, ay]: Point, [bx, by]: Point, distance: number): Point => {
  const length = Math.hypot(bx - ax, by - ay);
  return [ax + ((bx - ax) / length) * distance, ay + ((by - ay) / length) * distance];
};

/** Points of the shaft and corners of the head, in squares. Knight moves turn, like the piece. */
export function arrowShape(from: string, to: string, side: Side): { shaft: Point[]; head: Point[] } {
  const start = centre(from, side);
  const end = centre(to, side);
  const dx = Math.abs(end[0] - start[0]);
  const dy = Math.abs(end[1] - start[1]);
  const corner: Point[] = dx === 1 && dy === 2 ? [[start[0], end[1]]] : dx === 2 && dy === 1 ? [[end[0], start[1]]] : [];

  const last = corner[0] ?? start;
  const neck = towards(end, last, HEAD_LENGTH);
  const [ux, uy] = [(end[0] - neck[0]) / HEAD_LENGTH, (end[1] - neck[1]) / HEAD_LENGTH];
  const half = HEAD_WIDTH / 2;
  return {
    shaft: [towards(start, corner[0] ?? end, START_GAP), ...corner, neck],
    head: [end, [neck[0] - uy * half, neck[1] + ux * half], [neck[0] + uy * half, neck[1] - ux * half]],
  };
}

const inkOf = (event: MouseEvent): Ink =>
  event.shiftKey ? 'green' : event.altKey ? 'blue' : event.ctrlKey || event.metaKey ? 'yellow' : 'main';

export class DrawLayer {
  private readonly host: HTMLElement;
  private readonly onSquares: (squares: Map<string, Ink>) => void;
  private readonly svg = document.createElementNS(SVG, 'svg');
  private readonly arrows = new Map<string, Ink>();
  private readonly squares = new Map<string, Ink>();
  private side: Side;
  private drag: { from: string; to: string | null; ink: Ink } | null = null;

  constructor(host: HTMLElement, side: Side, onSquares: (squares: Map<string, Ink>) => void) {
    this.host = host;
    this.side = side;
    this.onSquares = onSquares;
    this.svg.setAttribute('viewBox', '0 0 8 8');
    this.svg.setAttribute('class', 'drawings');
    this.attach();
    host.addEventListener('mousedown', this.onDown, true);
    host.addEventListener('contextmenu', this.onMenu);
    window.addEventListener('mousemove', this.onMove);
    window.addEventListener('mouseup', this.onUp);
  }

  /** The board rebuilds its content when it turns around. */
  turn(side: Side) {
    this.side = side;
    this.attach();
    this.render();
  }

  clear() {
    if (!this.arrows.size && !this.squares.size) return;
    this.arrows.clear();
    this.squares.clear();
    this.render();
    this.onSquares(this.squares);
  }

  destroy() {
    window.removeEventListener('mousemove', this.onMove);
    window.removeEventListener('mouseup', this.onUp);
  }

  private attach() {
    this.host.append(this.svg);
  }

  private squareAt(event: MouseEvent): string | null {
    const box = this.host.getBoundingClientRect();
    const x = Math.floor(((event.clientX - box.left) / box.width) * 8);
    const y = Math.floor(((event.clientY - box.top) / box.height) * 8);
    if (x < 0 || x > 7 || y < 0 || y > 7) return null;
    return this.side === 'white' ? `${'abcdefgh'[x]}${8 - y}` : `${'hgfedcba'[x]}${y + 1}`;
  }

  private onMenu = (event: Event) => event.preventDefault();

  private onDown = (event: MouseEvent) => {
    if (event.button === 0) this.clear();
    if (event.button !== 2) return;
    const from = this.squareAt(event);
    if (from) this.drag = { from, to: from, ink: inkOf(event) };
  };

  private onMove = (event: MouseEvent) => {
    if (!this.drag) return;
    const to = this.squareAt(event);
    if (to === this.drag.to) return;
    this.drag.to = to;
    this.render();
  };

  private onUp = (event: MouseEvent) => {
    if (event.button !== 2 || !this.drag) return;
    const { from, to, ink } = this.drag;
    this.drag = null;
    if (to === from) {
      this.toggle(this.squares, from, ink);
      this.onSquares(this.squares);
    } else if (to) {
      this.toggle(this.arrows, from + to, ink);
    }
    this.render();
  };

  /** Drawing the same thing again removes it; with another colour it changes. */
  private toggle(shapes: Map<string, Ink>, key: string, ink: Ink) {
    if (shapes.get(key) === ink) shapes.delete(key);
    else shapes.set(key, ink);
  }

  private render() {
    const shown = new Map(this.arrows);
    if (this.drag?.to && this.drag.to !== this.drag.from) shown.set(this.drag.from + this.drag.to, this.drag.ink);
    this.svg.replaceChildren(
      ...[...shown].map(([key, ink]) => {
        const { shaft, head } = arrowShape(key.slice(0, 2), key.slice(2), this.side);
        const group = document.createElementNS(SVG, 'g');
        group.setAttribute('class', `ink-${ink}`);
        const line = document.createElementNS(SVG, 'polyline');
        line.setAttribute('points', shaft.join(' '));
        const tip = document.createElementNS(SVG, 'polygon');
        tip.setAttribute('points', head.join(' '));
        group.append(line, tip);
        return group;
      }),
    );
  }
}
