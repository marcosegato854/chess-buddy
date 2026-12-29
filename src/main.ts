import '@fontsource-variable/nunito/wght.css';
import '@lichess-org/chessground/assets/chessground.base.css';
import '@lichess-org/chessground/assets/chessground.brown.css';
import '@lichess-org/chessground/assets/chessground.cburnett.css';
import './style.css';
import { Chess } from 'chess.js';
import { LEVEL_RANGE, type Level } from './cases.ts';
import { actions, h, icon, page, type IconName } from './dom.ts';
import { exploreScreen } from './explore-view.ts';
import { editorScreen } from './editor-view.ts';
import { gameSetupScreen } from './game-setup.ts';
import { hasOpenGame } from './game-state.ts';
import { gameScreen } from './game-view.ts';
import { importScreen } from './import-view.ts';
import { uciOf } from './moves.ts';
import { dueLines, openingScreen, openingsScreen, trainUrl } from './openings-view.ts';
import { findOpening, lineMoves, type Line, type Opening } from './openings.ts';
import { coach } from './panda.ts';
import { loadProgress } from './progress.ts';
import { puzzleHomeScreen, puzzleScreen } from './puzzle-view.ts';
import { trainScreen } from './trainer.ts';

const SECTIONS: { id: string; label: string; icon: IconName }[] = [
  { id: '', label: 'Home', icon: 'home' },
  { id: 'puzzle', label: 'Puzzle', icon: 'puzzle' },
  { id: 'aperture', label: 'Aperture', icon: 'book' },
  { id: 'partita', label: 'Partita', icon: 'board' },
  { id: 'esplora', label: 'Esplora', icon: 'explore' },
];

/** Every section of the address, with the tab it belongs to. */
const PARENT_TAB: Record<string, string> = {
  '': '',
  puzzle: 'puzzle',
  aperture: 'aperture',
  partita: 'partita',
  analisi: 'partita',
  esplora: 'esplora',
  componi: 'esplora',
};

const app = document.querySelector<HTMLElement>('#app')!;
const root = h('div', { class: 'screen' });
const tabs = SECTIONS.map(({ id, label, icon: name }) => h('a', { href: `#/${id}`, class: 'tab' }, icon(name), h('span', {}, label)));
app.replaceChildren(h('nav', { class: 'tabs', 'aria-label': 'Sezioni' }, ...tabs), root);

let cleanup: (() => void) | void;

function greeting() {
  const hour = new Date().getHours();
  if (hour < 5) return 'Ancora sveglio?';
  if (hour < 13) return 'Buongiorno!';
  return hour < 18 ? 'Buon pomeriggio!' : 'Buonasera!';
}

function homeScreen() {
  const due = dueLines(loadProgress());
  const [first] = due;
  let suggestion = { text: 'Sono Bao, il tuo coach. Scaldiamoci con un puzzle?', href: '#/puzzle/easy', label: 'Inizia un puzzle' };
  if (hasOpenGame()) {
    suggestion = { text: 'Hai una partita in sospeso. La finiamo?', href: '#/partita/gioca', label: 'Riprendi la partita' };
  } else if (first) {
    suggestion = {
      text: `Hai ${due.length === 1 ? 'una linea' : `${due.length} linee`} da ripassare: bastano un paio di minuti.`,
      href: trainUrl(first.opening, first.line, 'memoria'),
      label: `Ripassa: ${first.opening.name}`,
    };
  }

  const tile = (id: string, name: IconName, title: string, text: string) =>
    h('a', { class: `card tile ${id}`, href: `#/${id}` }, icon(name), h('strong', {}, title), h('span', {}, text));

  root.replaceChildren(
    page(
      h('h1', { class: 'brand' }, 'Chess Buddy'),
      h('div', { class: 'welcome' }, coach('happy', greeting(), h('p', {}, suggestion.text), actions(h('a', { class: 'button primary', href: suggestion.href }, suggestion.label)))),
      h(
        'div',
        { class: 'tiles' },
        tile('puzzle', 'puzzle', 'Puzzle', 'Pericoli, minacce e colpi'),
        tile('aperture', 'book', 'Aperture', 'Il tuo repertorio, spiegato'),
        tile('partita', 'board', 'Partita', 'Un voto a ogni mossa'),
        tile('analisi', 'graph', 'Analizza', 'Le tue partite di Chess.com'),
        tile('esplora', 'explore', 'Esplora', 'Muovi tu entrambi i colori'),
        tile('componi', 'edit', 'Componi', 'Crea la tua posizione'),
      ),
      h(
        'footer',
        { class: 'muted' },
        'Posizioni da ',
        h('a', { href: 'https://database.lichess.org/' }, 'Lichess'),
        ' (CC0), motore ',
        h('a', { href: 'https://github.com/nmrugg/stockfish.js' }, 'Stockfish.js'),
        ' (GPL-3).',
      ),
    ),
  );
}

/** A position from the address bar; null when it is not valid. */
function decodeFen(encoded: string): string | null {
  try {
    return new Chess(decodeURIComponent(encoded)).fen();
  } catch {
    return null;
  }
}

/** The free board: on its own, from an opening, along a line, or from a position. */
function openExplore(opening: Opening | undefined, line: Line | undefined, id: string, encodedFen = '', played?: string) {
  if (opening) {
    const game = new Chess();
    for (const san of line ? lineMoves(line) : lineMoves(opening.lines[0]!).slice(0, opening.signature)) game.move(san);
    return exploreScreen(root, {
      title: opening.name,
      back: `#/aperture/${opening.id}`,
      side: opening.side,
      moves: game.history({ verbose: true }).map(uciOf),
      ...(line && played ? { at: Number(played) } : {}),
    });
  }
  // "posizione" comes from the editor and is kept on the device, "fen" is a passing look.
  const fen = id === 'posizione' || id === 'fen' ? decodeFen(encodedFen) : null;
  if (fen) {
    const kept = id === 'posizione';
    return exploreScreen(root, {
      title: 'La tua posizione',
      back: kept ? '#/componi' : '#/puzzle',
      side: fen.split(' ')[1] === 'b' ? 'black' : 'white',
      fen,
      persistent: kept,
    });
  }
  return exploreScreen(root, { title: 'Esplora', back: '#/', side: 'white', persistent: true });
}

function route() {
  cleanup?.();
  cleanup = undefined;
  window.scrollTo(0, 0);
  const [section = '', id = '', lineId, mode] = location.hash.replace(/^#\/?/, '').split('/');
  const known = section in PARENT_TAB ? section : '';
  tabs.forEach((tab, i) => {
    if (SECTIONS[i]!.id === PARENT_TAB[known]) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  });

  const opening = findOpening(id);
  const line = opening?.lines.find((l) => l.id === lineId);
  if (known === 'puzzle') {
    if (Object.hasOwn(LEVEL_RANGE, id)) cleanup = puzzleScreen(root, id as Level);
    else puzzleHomeScreen(root);
  } else if (known === 'aperture') {
    if (opening && line && (mode === 'impara' || mode === 'memoria')) cleanup = trainScreen(root, opening, line, mode);
    else if (!openingScreen(root, id)) openingsScreen(root);
  } else if (known === 'partita') {
    if (opening && line) cleanup = gameScreen(root, { opening, line }) ?? undefined;
    else if (id === 'gioca') cleanup = gameScreen(root, 'game') ?? gameSetupScreen(root);
    else gameSetupScreen(root, (id === 'posizione' && decodeFen(lineId ?? '')) || undefined);
  } else if (known === 'analisi') {
    cleanup = (id === 'vedi' && gameScreen(root, 'analysis')) || importScreen(root);
  } else if (known === 'componi') {
    cleanup = editorScreen(root, decodeFen(id) ?? undefined);
  } else if (known === 'esplora') {
    cleanup = openExplore(opening, line, id, lineId, mode);
  } else {
    homeScreen();
  }
}

/** Looks for new versions and switches to them, but never in the middle of a game or a puzzle. */
function followUpdates() {
  if (!('serviceWorker' in navigator)) return;
  let outdated = false;
  const refresh = () => {
    if (outdated && !document.querySelector('.game')) location.reload();
  };
  if (navigator.serviceWorker.controller) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      outdated = true;
      refresh();
    });
  }
  window.addEventListener('hashchange', refresh);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void navigator.serviceWorker.getRegistration().then((registration) => registration?.update()).catch(() => {});
  });
}

window.addEventListener('hashchange', route);
route();
followUpdates();
