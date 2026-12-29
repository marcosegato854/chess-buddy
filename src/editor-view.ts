/** Free set-up of a position, with a live evaluation. */
import { EvalBar } from './assessment.ts';
import { pieceElement, type EditTool, type Side } from './board.ts';
import { h, icon, primary, tool } from './dom.ts';
import { evaluate } from './engine.ts';
import { PIECE_NAME } from './explain.ts';
import { coach } from './panda.ts';
import { BoardScreen } from './screen.ts';
import { composeFen, EMPTY_PLACEMENT, parseSetup, positionProblem, possibleCastling, START_PLACEMENT, type Setup } from './setup.ts';

const SAVE_KEY = 'chess-buddy:setup';
const SETTLE_MS = 250;
const PIECES = ['k', 'q', 'r', 'b', 'n', 'p'] as const;
const colourName = (type: string, color: 'w' | 'b') => (color === 'w' ? 'bianc' : 'ner') + (type === 'q' || type === 'r' ? 'a' : 'o');
const CASTLING: Record<string, string> = { K: 'Bianco corto', Q: 'Bianco lungo', k: 'Nero corto', q: 'Nero lungo' };

const startSetup = (): Setup => ({ placement: START_PLACEMENT, turn: 'w', castling: 'KQkq' });

function savedSetup(): Setup | null {
  try {
    return parseSetup(localStorage.getItem(SAVE_KEY) ?? '');
  } catch {
    return null;
  }
}

export function editorScreen(root: HTMLElement, fen?: string): () => void {
  const setup = (fen ? parseSetup(fen) : null) ?? savedSetup() ?? startSetup();
  const screen = new BoardScreen(root, { title: 'Componi', back: '#/esplora', side: 'white' });
  screen.layout('editing');
  const { board } = screen;
  const evalBar = new EvalBar();
  let side: Side = 'white';
  let timer = 0;
  let disposed = false;

  const palette: { button: HTMLElement; tool: EditTool }[] = [];
  let active: EditTool = 'move';

  function choose(next: EditTool) {
    active = next === active ? 'move' : next;
    board.useTool(active);
    for (const entry of palette) entry.button.setAttribute('aria-pressed', String(entry.tool === active));
  }

  function paletteButton(value: EditTool, label: string, content: Node) {
    const element = h('button', { type: 'button', class: 'palette-item', 'aria-label': label, title: label, onclick: () => choose(value) }, content);
    if (typeof value === 'object') {
      const drag = (event: MouseEvent | TouchEvent) => {
        if (!('button' in event) || event.button === 0) board.dragNew(value, event);
      };
      element.addEventListener('mousedown', drag);
      element.addEventListener('touchstart', drag, { passive: true });
    }
    palette.push({ button: element, tool: value });
    return element;
  }

  const row = (color: 'w' | 'b', extra: Node) =>
    h(
      'div',
      { class: 'palette cg-wrap' },
      ...PIECES.map((type) => paletteButton({ type, color }, `${PIECE_NAME[type]} ${colourName(type, color)}`, pieceElement(type, color))),
      extra,
    );
  screen.above.append(row('b', paletteButton('move', 'Sposta i pezzi', icon('hand'))));
  screen.custom(row('w', paletteButton('erase', 'Cancella', icon('trash'))));

  const status = h('div', {});
  const turns = (['w', 'b'] as const).map((turn) =>
    h('button', { type: 'button', onclick: () => update({ turn }) }, turn === 'w' ? 'Bianco' : 'Nero'),
  );
  const castling = h('div', { class: 'toggles' });
  const fenInput = h('input', { type: 'text', 'aria-label': 'FEN', spellcheck: 'false', autocomplete: 'off', autocapitalize: 'none' });
  fenInput.addEventListener('change', () => {
    const parsed = parseSetup(fenInput.value);
    if (parsed) load(parsed);
    else status.replaceChildren(coach('oops', 'FEN non valida', h('p', {}, 'Controlla di averla copiata per intero.')));
  });

  screen.say(
    h('div', { class: 'live-eval' }, evalBar.element),
    h('div', { class: 'field' }, h('span', {}, 'Muove il'), h('div', { class: 'segmented', role: 'group', 'aria-label': 'Chi muove' }, ...turns)),
    status,
    castling,
    h('label', { class: 'field' }, h('span', {}, 'FEN'), fenInput),
  );

  const go = (path: string) => () => {
    location.hash = `#/${path}/${encodeURIComponent(composeFen(setup))}`;
  };
  const analyse = primary('Analizza', go('esplora/posizione'));
  const play = tool('board', 'Gioca', go('partita/posizione'));
  screen.actions(
    analyse,
    play,
    tool('trash', 'Svuota', () => load({ ...setup, placement: EMPTY_PLACEMENT })),
    tool('restart', 'Iniziale', () => load(startSetup())),
    tool('flip', 'Gira', () => {
      side = side === 'white' ? 'black' : 'white';
      board.orient(side);
      evalBar.turn(side);
    }),
  );

  function load(next: Setup) {
    Object.assign(setup, next);
    board.place(setup.placement);
    refresh();
  }

  function update(change: Partial<Setup>) {
    Object.assign(setup, change);
    refresh();
  }

  function refresh() {
    const current = composeFen(setup);
    const problem = positionProblem(setup);
    fenInput.value = current;
    turns.forEach((element, i) => element.setAttribute('aria-pressed', String(setup.turn === 'wb'[i])));

    const possible = possibleCastling(setup.placement);
    castling.replaceChildren(
      ...(possible ? [h('span', {}, 'Arrocchi')] : []),
      ...[...possible].map((right) => {
        const box = h('input', { type: 'checkbox', checked: setup.castling.includes(right) });
        box.addEventListener('change', () => update({ castling: box.checked ? setup.castling + right : setup.castling.replace(right, '') }));
        return h('label', {}, box, CASTLING[right]!);
      }),
    );

    for (const element of [analyse, play]) (element as HTMLButtonElement).disabled = problem !== null;
    status.replaceChildren(
      problem
        ? coach('oops', 'Ancora non ci siamo', h('p', {}, problem))
        : coach('happy', 'Posizione pronta', h('p', {}, 'Trascina i pezzi, oppure scegline uno e tocca le case.')),
    );
    evalBar.element.classList.toggle('unknown', problem !== null);

    clearTimeout(timer);
    if (problem) return;
    try {
      localStorage.setItem(SAVE_KEY, current);
    } catch {
      // Storage unavailable: the position lasts until the page is closed.
    }
    timer = window.setTimeout(async () => {
      const best = await evaluate(current).catch(() => null);
      if (disposed || current !== composeFen(setup)) return;
      if (best) evalBar.show(setup.turn === 'w' ? best.cp : -best.cp);
      else evalBar.element.classList.add('unknown');
    }, SETTLE_MS);
  }

  board.edit(setup.placement, () => update({ placement: board.placement() }));
  choose('move');
  palette.find((entry) => entry.tool === 'move')!.button.setAttribute('aria-pressed', 'true');
  refresh();
  return () => {
    disposed = true;
    clearTimeout(timer);
    screen.destroy();
  };
}
