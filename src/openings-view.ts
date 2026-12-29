import { Chess } from 'chess.js';
import { miniBoard } from './board.ts';
import { actions, button, h, header, page } from './dom.ts';
import { findOpening, lineMoves, OPENINGS, type Line, type Opening } from './openings.ts';
import { coach } from './panda.ts';
import { exportProgress, importProgress, lineKey, loadProgress, MAX_LEVEL, saveProgress, type Progress } from './progress.ts';

export type TrainMode = 'impara' | 'memoria';

export const trainUrl = (opening: Opening, line: Line, mode: TrainMode) => `#/aperture/${opening.id}/${line.id}/${mode}`;
/** Free board from the opening, or from a line after the given number of half-moves. */
export const exploreUrl = (opening: Opening, line?: Line, played?: number) =>
  `#/esplora/${opening.id}${line ? `/${line.id}/${played ?? lineMoves(line).length}` : ''}`;
export const practiceUrl = (opening: Opening, line: Line) => `#/partita/${opening.id}/${line.id}`;

export function dueLines(progress: Progress, now = Date.now()): { opening: Opening; line: Line }[] {
  return OPENINGS.flatMap((opening) =>
    opening.lines
      .filter((line) => (progress[lineKey(opening.id, line.id)]?.due ?? Infinity) <= now)
      .map((line) => ({ opening, line })),
  );
}

/** What to do next in an opening: review what is due, then learn something new. */
export function nextStep(opening: Opening, progress: Progress, now = Date.now()): { line: Line; mode: TrainMode; label: string } {
  const entry = (line: Line) => progress[lineKey(opening.id, line.id)];
  const due = opening.lines.find((line) => (entry(line)?.due ?? Infinity) <= now);
  if (due) return { line: due, mode: 'memoria', label: `Ripassa: ${due.name}` };
  const fresh = opening.lines.find((line) => !entry(line));
  if (fresh) return { line: fresh, mode: 'impara', label: `Impara: ${fresh.name}` };
  const weakest = [...opening.lines].sort((a, b) => entry(a)!.level - entry(b)!.level)[0]!;
  return { line: weakest, mode: 'memoria', label: `Allenati: ${weakest.name}` };
}

function fenOf(moves: string[]) {
  const game = new Chess();
  for (const san of moves) game.move(san);
  return game.fen();
}

const preview = (opening: Opening) => miniBoard(fenOf(lineMoves(opening.lines[0]!).slice(0, opening.signature)), opening.side);

const GROUPS: { title: string; text: string; includes: (opening: Opening) => boolean }[] = [
  { title: 'Col Bianco', text: 'Muovi per primo: scegli tu la strada.', includes: (o) => o.side === 'white' },
  { title: 'Col Nero, contro 1.e4', text: 'La prima mossa che incontrerai più spesso.', includes: (o) => o.side === 'black' && o.lines[0]!.moves.startsWith('e4') },
  { title: 'Col Nero, contro 1.d4', text: 'Vale anche contro la Londra.', includes: (o) => o.side === 'black' && o.lines[0]!.moves.startsWith('d4') },
];

export function openingsScreen(root: HTMLElement) {
  const progress = loadProgress();
  const message = h('p', { class: 'muted', role: 'status' });

  const card = (opening: Opening) => {
    const studied = opening.lines.filter((line) => lineKey(opening.id, line.id) in progress).length;
    return h(
      'a',
      { class: 'card opening-card', href: `#/aperture/${opening.id}` },
      preview(opening),
      h(
        'div',
        {},
        h('strong', {}, opening.name),
        h('span', {}, opening.tagline),
        h('span', { class: 'muted' }, studied ? `${studied} di ${opening.lines.length} linee studiate` : 'Da iniziare'),
      ),
    );
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([exportProgress(progress)], { type: 'application/json' }));
    h('a', { href: url, download: 'chess-buddy-aperture.json' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
  file.addEventListener('change', async () => {
    const chosen = file.files?.[0];
    if (!chosen) return;
    try {
      const imported = importProgress(await chosen.text());
      if (Object.keys(progress).length && !confirm('Sostituire i progressi di questo dispositivo con quelli del file?')) return;
      saveProgress(imported);
      openingsScreen(root);
    } catch {
      message.textContent = 'Questo file non contiene progressi di Chess Buddy.';
    } finally {
      file.value = '';
    }
  });

  const [due] = dueLines(progress);
  root.replaceChildren(
    header('Aperture'),
    page(
      due
        ? coach('happy', 'È ora di un ripasso', h('p', {}, `${due.opening.name}, linea "${due.line.name}": vediamo se la ricordi ancora.`), actions(h('a', { class: 'button primary', href: trainUrl(due.opening, due.line, 'memoria') }, 'Ripassa ora')))
        : coach('happy', 'Scegli cosa giocare', h('p', {}, 'Una alla volta! Ti consiglio di iniziare da un’apertura col Bianco e una col Nero.')),
      ...GROUPS.map(({ title, text, includes }) =>
        h('section', { class: 'group' }, h('h2', {}, title), h('p', { class: 'muted' }, text), h('div', { class: 'cards' }, ...OPENINGS.filter(includes).map(card))),
      ),
      h(
        'details',
        { class: 'tip' },
        h('summary', {}, 'Sposta i progressi su un altro dispositivo'),
        h('p', {}, 'I progressi restano su questo dispositivo. Esporta il file e importalo sull’altro.'),
        actions(button('Esporta', download), button('Importa', () => file.click())),
        file,
        message,
      ),
    ),
  );
}

export function openingScreen(root: HTMLElement, id: string): boolean {
  const opening = findOpening(id);
  if (!opening) return false;
  const progress = loadProgress();
  const now = Date.now();
  const next = nextStep(opening, progress, now);

  const lineCard = (line: Line, index: number) => {
    const entry = progress[lineKey(opening.id, line.id)];
    const isDue = entry !== undefined && entry.due <= now;
    const state = !entry ? 'Nuova' : isDue ? 'Da ripassare' : entry.level === MAX_LEVEL ? 'La sai!' : 'In corso';
    const dots = Array.from({ length: MAX_LEVEL }, (_, i) => h('i', { class: entry && i < entry.level ? 'full' : '' }));
    return h(
      'li',
      { class: `card path-step ${entry ? 'started' : ''} ${line === next.line ? 'next' : ''}` },
      h('span', { class: 'path-number' }, String(index + 1)),
      h(
        'div',
        { class: 'path-body' },
        h('strong', {}, line.name),
        h('span', { class: 'muted' }, line.trap ? `Trappola · ${state}` : state),
        h('span', { class: 'dots', role: 'img', 'aria-label': `Livello ${entry?.level ?? 0} di ${MAX_LEVEL}` }, ...dots),
      ),
      actions(
        h('a', { class: 'button small', href: trainUrl(opening, line, 'impara') }, entry ? 'Rivedi' : 'Impara'),
        entry && h('a', { class: 'button small', href: trainUrl(opening, line, 'memoria') }, 'A memoria'),
      ),
    );
  };

  root.replaceChildren(
    header(opening.name, '#/aperture'),
    page(
      h('div', { class: 'opening-hero' }, preview(opening), h('div', {}, h('p', { class: 'lead' }, opening.tagline), actions(h('a', { class: 'button primary', href: trainUrl(opening, next.line, next.mode) }, next.label), h('a', { class: 'button', href: exploreUrl(opening) }, 'Esplora liberamente')))),
      coach('happy', 'Le idee da ricordare', h('ul', {}, ...opening.plan.map((idea) => h('li', {}, idea)))),
      h('h2', {}, 'Le linee, una alla volta'),
      h('ol', { class: 'path' }, ...opening.lines.map(lineCard)),
    ),
  );
  return true;
}
