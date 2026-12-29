type Child = Node | string | null | undefined | false;

interface Props {
  class?: string;
  onclick?: () => void;
  [attribute: string]: string | boolean | (() => void) | undefined;
}

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (typeof value === 'function') element.addEventListener(name.slice(2), value);
    else if (value === true) element.setAttribute(name, '');
    else if (typeof value === 'string') element.setAttribute(name, value);
  }
  element.append(...children.filter((child): child is Node | string => !!child));
  return element;
}

/** Wraps trusted, hard-coded SVG markup. */
export function svg(markup: string, className: string): HTMLElement {
  const wrapper = h('span', { class: className });
  wrapper.innerHTML = markup;
  return wrapper;
}

const ICONS = {
  home: '<path d="M4 11l8-7 8 7v8a1.500 1.500 0 0 1-1.500 1.500H15v-6H9v6H5.500A1.500 1.500 0 0 1 4 19z"/>',
  puzzle: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L21 21M8 10.500h5M10.500 8v5"/>',
  book: '<path d="M12 6c-2-1.700-5-2-8-1.500v13c3-.5 6-.2 8 1.500 2-1.700 5-2 8-1.500v-13C17 4 14 4.300 12 6zM12 6v13"/>',
  board: '<rect x="4" y="4" width="16" height="16" rx="2.500"/><path d="M12 4v16M4 12h16"/><path d="M12 4h5.500A2.500 2.500 0 0 1 20 6.500V12h-8zM4 12h8v8H6.500A2.500 2.500 0 0 1 4 17.500z" fill="currentColor"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  clock: '<circle cx="12" cy="13" r="7.500"/><path d="M12 9v4l2.500 2M9.500 2.500h5"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
};
export type IconName = keyof typeof ICONS;

export const icon = (name: IconName) =>
  svg(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`, 'icon');

export const button = (label: string, onclick: () => void, className = '') =>
  h('button', { type: 'button', class: `button ${className}`, onclick }, label);

export const primary = (label: string, onclick: () => void) => button(label, onclick, 'primary');

export const actions = (...children: Child[]) => h('div', { class: 'actions' }, ...children);

export const header = (title: string, back?: string, ...extra: Child[]) =>
  h(
    'header',
    { class: 'topbar' },
    back && h('a', { href: back, class: 'back', 'aria-label': 'Indietro' }, icon('back')),
    h('h1', {}, title),
    h('div', { class: 'status' }, ...extra),
  );

export const page = (...children: Child[]) => h('main', { class: 'page' }, ...children);

/** Header, board and side panel shared by every screen with a chessboard. */
export function gameLayout(root: HTMLElement, title: string, back: string, ...status: Child[]) {
  const board = h('div', { class: 'board' });
  const aboveBoard = h('div', { class: 'above-board' });
  const panel = h('section', { class: 'panel', 'aria-live': 'polite' });
  new MutationObserver(() => {
    panel.scrollTop = 0;
  }).observe(panel, { childList: true });
  root.replaceChildren(
    header(title, back, ...status),
    h('main', { class: 'game' }, h('div', { class: 'board-area' }, aboveBoard, board), panel),
  );
  return { board, aboveBoard, panel };
}

/** Enter triggers the main action of the screen, unless a control is already focused. */
export function onEnter(root: HTMLElement): () => void {
  const listener = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || (event.target as HTMLElement).closest('button, a, input, summary')) return;
    root.querySelector<HTMLButtonElement>('.panel .primary')?.click();
  };
  document.addEventListener('keydown', listener);
  return () => document.removeEventListener('keydown', listener);
}
