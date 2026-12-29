export type Child = Node | string | null | undefined | false;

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
  explore: '<path d="M9.5 3.5h5M10.5 3.5v6L5 18.500A1.500 1.500 0 0 0 6.300 20.500h11.400a1.500 1.500 0 0 0 1.300-2L13.500 9.500v-6M7.800 14.500h8.400"/>',
  hint: '<path d="M9 17.500h6M10 20.500h4M8.500 14.500a5.800 5.800 0 1 1 7 0c-.6.5-.9 1.200-.9 3H9.400c0-1.800-.3-2.500-.9-3z"/>',
  undo: '<path d="M8.500 5L4.500 9l4 4M4.500 9H14a5.500 5.500 0 0 1 0 11H9"/>',
  flag: '<path d="M6 21V4M6 4.500c4-2 7 2 12 0v9c-5 2-8-2-12 0"/>',
  flip: '<path d="M7.500 4v15M7.500 4L4 7.500M7.500 4L11 7.500M16.500 20V5M16.500 20L13 16.500M16.500 20l3.500-3.500"/>',
  restart: '<path d="M5 12a7 7 0 1 0 2.300-5.200M5 4v4h4"/>',
  graph: '<path d="M4 4v14.500A1.500 1.500 0 0 0 5.500 20H20M7.500 14.500l4-5 3.500 3 5-6.500"/>',
  edit: '<path d="M4 20l1-4.500L16 4.500a2 2 0 0 1 3 0l.5.5a2 2 0 0 1 0 3L8.500 19zM14 6.500l3.500 3.500"/>',
  hand: '<path d="M8 12.500V6a1.500 1.500 0 0 1 3 0v5-6.500a1.500 1.500 0 0 1 3 0V11 6a1.500 1.500 0 0 1 3 0v8.500a6 6 0 0 1-6 6c-2.500 0-4-1-5.200-3L4 14c-.8-1.500 1-2.700 2.200-1.500z"/>',
  trash: '<path d="M4.500 6.500h15M9.500 6V4h5v2M6.500 6.500l1 13h9l1-13M10 10v6M14 10v6"/>',
  eye: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>',
};
export type IconName = keyof typeof ICONS;

export const icon = (name: IconName) =>
  svg(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`, 'icon');

export const button = (label: string, onclick: () => void, className = '') =>
  h('button', { type: 'button', class: `button ${className}`, onclick }, label);

/** Compact command with an icon, for the bar under the board. */
export const tool = (name: IconName, label: string, onclick: (() => void) | string, disabled = false) => {
  const key = { back: '←', next: '→' }[name as string];
  const content = [icon(name), h('span', {}, label, key && h('kbd', {}, key))];
  if (typeof onclick === 'string') return h('a', { class: 'tool', href: onclick }, ...content);
  return h('button', { type: 'button', class: 'tool', onclick, disabled }, ...content);
};

export const primary = (label: string, onclick: () => void) => button(label, onclick, 'primary');

export const actions = (...children: Child[]) => h('div', { class: 'actions' }, ...children);

export const header = (title: string, back?: string | (() => void), ...extra: Child[]) =>
  h(
    'header',
    { class: 'topbar' },
    typeof back === 'string' && h('a', { href: back, class: 'back', 'aria-label': 'Indietro' }, icon('back')),
    typeof back === 'function' && h('button', { type: 'button', onclick: back, class: 'back', 'aria-label': 'Indietro' }, icon('back')),
    h('h1', {}, title),
    h('div', { class: 'status' }, ...extra),
  );

export const page = (...children: Child[]) => h('main', { class: 'page' }, ...children);
