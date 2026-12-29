import '@fontsource-variable/nunito/wght.css';
import '@lichess-org/chessground/assets/chessground.base.css';
import '@lichess-org/chessground/assets/chessground.brown.css';
import '@lichess-org/chessground/assets/chessground.cburnett.css';
import './style.css';
import { LEVEL_RANGE, type Level } from './cases.ts';
import { actions, h, icon, page, type IconName } from './dom.ts';
import { gameScreen } from './game-view.ts';
import { dueLines, openingScreen, openingsScreen, trainUrl } from './openings-view.ts';
import { findOpening } from './openings.ts';
import { coach } from './panda.ts';
import { loadProgress } from './progress.ts';
import { puzzleHomeScreen, puzzleScreen } from './puzzle-view.ts';
import { trainScreen } from './trainer.ts';

const SECTIONS: { id: string; label: string; icon: IconName }[] = [
  { id: '', label: 'Home', icon: 'home' },
  { id: 'puzzle', label: 'Puzzle', icon: 'puzzle' },
  { id: 'aperture', label: 'Aperture', icon: 'book' },
  { id: 'partita', label: 'Partita', icon: 'board' },
];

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
  const suggestion = first
    ? {
        text: `Hai ${due.length === 1 ? 'una linea' : `${due.length} linee`} da ripassare. Bastano un paio di minuti: partiamo da lì?`,
        href: trainUrl(first.opening, first.line, 'memoria'),
        label: `Ripassa: ${first.opening.name}`,
      }
    : { text: 'Sono Bao, il tuo coach. Scaldiamoci con un puzzle?', href: '#/puzzle/easy', label: 'Inizia un puzzle' };

  const card = (id: string, name: IconName, title: string, text: string) =>
    h('a', { class: `card section-card ${id}`, href: `#/${id}` }, icon(name), h('div', {}, h('strong', {}, title), h('span', {}, text)), icon('next'));

  root.replaceChildren(
    page(
      h('h1', { class: 'brand' }, 'Chess Buddy'),
      h('div', { class: 'welcome' }, coach('happy', greeting(), h('p', {}, suggestion.text), actions(h('a', { class: 'button primary', href: suggestion.href }, suggestion.label)))),
      card('puzzle', 'puzzle', 'Puzzle', 'Allena l’occhio: pericoli, bersagli, minacce e colpi.'),
      card('aperture', 'book', 'Aperture', 'Il tuo repertorio, spiegato mossa per mossa.'),
      card('partita', 'board', 'Partita', 'Gioca contro Stockfish con un voto a ogni mossa.'),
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

function route() {
  cleanup?.();
  cleanup = undefined;
  window.scrollTo(0, 0);
  const [section = '', id = '', lineId, mode] = location.hash.replace(/^#\/?/, '').split('/');
  const known = SECTIONS.some((s) => s.id === section) ? section : '';
  tabs.forEach((tab, i) => {
    if (SECTIONS[i]!.id === known) tab.setAttribute('aria-current', 'page');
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
    cleanup = gameScreen(root, opening && line ? { opening, line } : undefined);
  } else {
    homeScreen();
  }
}

window.addEventListener('hashchange', route);
route();
