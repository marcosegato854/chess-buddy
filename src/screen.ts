import { BoardView, type Side } from './board.ts';
import { h, header, type Child } from './dom.ts';
import { GRADES, type Grade } from './grading.ts';

export interface StripItem {
  label: string;
  grade?: Grade | undefined;
}

/** Move labels with their numbers: "1. e4", "e5", "2. Nf3"… */
export function numbered(fen: string, sans: string[]): string[] {
  const fields = fen.split(' ');
  const offset = fields[1] === 'b' ? 1 : 0;
  const first = Number(fields[5] ?? 1);
  return sans.map((san, i) => {
    const ply = i + offset;
    if (ply % 2 === 0) return `${first + ply / 2}. ${san}`;
    return i === 0 ? `${first}… ${san}` : san;
  });
}

/**
 * Every screen with a board: texts, board, moves and commands are separate areas,
 * so that the board and the controls never move when the texts change.
 */
export class BoardScreen {
  readonly board: BoardView;
  readonly above = h('div', { class: 'above-board' });
  private readonly panel = h('section', { class: 'panel', 'aria-live': 'polite' });
  private readonly stripArea = h('div', { class: 'strip' });
  private readonly actionArea = h('div', { class: 'dock' });
  private readonly root: HTMLElement;
  private step: ((delta: number) => void) | null = null;

  constructor(root: HTMLElement, options: { title: string; back: string | (() => void); side: Side; status?: Child[] }) {
    this.root = root;
    const board = h('div', { class: 'board' });
    root.replaceChildren(
      header(options.title, options.back, ...(options.status ?? [])),
      h('main', { class: 'game' }, this.panel, this.above, board, this.stripArea, this.actionArea),
    );
    this.board = new BoardView(board, options.side);
    document.addEventListener('keydown', this.onKey);
  }

  /** Updates the header while the screen stays open. */
  heading(title: string, ...status: Child[]) {
    this.root.querySelector('.topbar h1')!.textContent = title;
    this.root.querySelector('.topbar .status')!.replaceChildren(...status.filter((child): child is Node | string => !!child));
  }

  say(...children: Child[]) {
    this.panel.replaceChildren(...children.filter((child): child is Node | string => !!child));
    this.panel.scrollTop = 0;
  }

  actions(...children: Child[]) {
    this.actionArea.replaceChildren(...children.filter((child): child is Node | string => !!child));
  }

  /** Variant of the arrangement, as a class of the main area. */
  layout(name: string, on = true) {
    this.root.querySelector('.game')!.classList.toggle(name, on);
  }

  /** Puts other controls in the place of the moves. */
  custom(content: Node) {
    this.step = null;
    this.stripArea.replaceChildren(content);
  }

  /** Shows a short text instead of the moves. */
  note(...children: Child[]) {
    this.step = null;
    this.stripArea.replaceChildren(h('p', { class: 'strip-note' }, ...children));
  }

  /**
   * Shows the moves; the arrow keys walk through them. `active` is the index of the
   * move on the board, -1 for the starting position.
   */
  strip(items: StripItem[], active: number, select: (index: number) => void) {
    if (!items.length) return this.note('Le mosse compariranno qui');
    this.step = (delta) => {
      const target = Math.max(-1, Math.min(items.length - 1, active + delta));
      if (target !== active) select(target);
    };
    const list = h(
      'div',
      { class: 'moves', role: 'group', 'aria-label': 'Mosse' },
      ...items.map(({ label, grade }, i) =>
        h(
          'button',
          { type: 'button', class: `chip ${i === active ? 'active' : ''} ${i > active ? 'ahead' : ''}`, 'aria-current': i === active && 'step', onclick: () => select(i) },
          label,
          grade && h('b', { style: `--grade: ${GRADES[grade].colour}`, title: GRADES[grade].label }, GRADES[grade].symbol),
        ),
      ),
    );
    this.stripArea.replaceChildren(list);
    const current = list.children[Math.max(0, active)] as HTMLElement;
    list.scrollLeft = current.offsetLeft - (list.clientWidth - current.offsetWidth) / 2;
    list.scrollTop = current.offsetTop - (list.clientHeight - current.offsetHeight) / 2;
  }

  destroy() {
    document.removeEventListener('keydown', this.onKey);
    this.board.destroy();
  }

  private onKey = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target as HTMLElement;
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, Home: -Infinity, End: Infinity };
    const delta = steps[event.key];
    if (delta !== undefined && this.step && !target.closest('input')) {
      event.preventDefault();
      this.step(delta);
    } else if (event.key === 'Enter' && !target.closest('button, a, input, summary')) {
      this.actionArea.querySelector<HTMLElement>('.primary')?.click();
    }
  };
}
