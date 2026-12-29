/** Summary of a finished game: evaluation graph, accuracy, grades and turning points. */
import { winChance } from './analysis.ts';
import type { Ply } from './assessment.ts';
import { h, svg } from './dom.ts';
import { accuracy, GRADES, isError, type Grade } from './grading.ts';
import { sanOf } from './moves.ts';

const MAX_MOMENTS = 5;

export interface ReportOptions {
  plies: Ply[];
  isMine: (index: number) => boolean;
  names: { mine: string; theirs: string };
  select: (index: number) => void;
}

const symbol = (grade: Grade) => h('b', { style: `--grade: ${GRADES[grade].colour}` }, GRADES[grade].symbol);

/** White's winning chances move by move; tapping it opens the move. */
function evalGraph({ plies, isMine, select }: ReportOptions): HTMLElement {
  const last = Math.max(1, plies.length - 1);
  const chance = (ply: Ply) => winChance(ply.cp ?? 0);
  const line = plies.map((ply, i) => `${i},${(100 - chance(ply)).toFixed(1)}`).join(' ');
  const graph = h(
    'div',
    { class: 'graph', role: 'img', 'aria-label': 'Andamento della partita' },
    svg(
      `<svg viewBox="0 0 ${last} 100" preserveAspectRatio="none"><polygon points="0,100 ${line} ${last},100" fill="#fff"/><line x1="0" x2="${last}" y1="50" y2="50"/></svg>`,
      'graph-area',
    ),
    ...plies.map((ply, i) =>
      ply.grade && isError(ply.grade) && isMine(i)
        ? h('i', { style: `left: ${(i / last) * 100}%; top: clamp(8px, ${100 - chance(ply)}%, 100% - 8px); --grade: ${GRADES[ply.grade].colour}` })
        : null,
    ),
  );
  graph.addEventListener('click', (event) => {
    const box = graph.getBoundingClientRect();
    select(Math.round(((event.clientX - box.left) / box.width) * last));
  });
  return graph;
}

/** My worst moves, in the order they were played. */
export const turningPoints = ({ plies, isMine }: ReportOptions) =>
  plies
    .map((ply, index) => ({ ply, index }))
    .filter(({ ply, index }) => ply.grade && isError(ply.grade) && isMine(index))
    .sort((a, b) => b.ply.loss! - a.ply.loss!)
    .slice(0, MAX_MOMENTS)
    .sort((a, b) => a.index - b.index);

export function gameReport(options: ReportOptions): (Node | string)[] {
  const { plies, isMine, names, select } = options;
  const graded = plies.map((ply, index) => ({ ply, index })).filter(({ ply }) => ply.grade);
  const mine = graded.filter(({ index }) => isMine(index));
  const theirs = graded.filter(({ index }) => !isMine(index));
  if (!mine.length) return [];

  const precision = (list: typeof graded) => (list.length ? `${accuracy(list.map(({ ply }) => ply.loss ?? 0))}%` : '–');
  const count = (list: typeof graded, grade: Grade) => String(list.filter(({ ply }) => ply.grade === grade).length);
  const moments = turningPoints(options);
  const number = (ply: Ply) => `${ply.before.split(' ')[5]}${ply.before.split(' ')[1] === 'w' ? '.' : '…'}`;

  return [
    evalGraph(options),
    moments.length
      ? h(
          'div',
          { class: 'moments' },
          h('h3', {}, 'Momenti chiave'),
          ...moments.map(({ ply, index }) =>
            h(
              'button',
              { type: 'button', class: 'moment', onclick: () => select(index) },
              symbol(ply.grade!),
              h('span', {}, `${number(ply)} ${ply.san}`),
              ply.best?.[0] && h('span', { class: 'muted' }, `meglio ${sanOf(ply.before, ply.best[0])}`),
            ),
          ),
        )
      : '',
    h(
      'table',
      { class: 'counts' },
      h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, names.mine), h('th', {}, names.theirs))),
      h(
        'tbody',
        {},
        h('tr', { class: 'accuracy' }, h('th', {}, 'Precisione'), h('td', {}, precision(mine)), h('td', {}, precision(theirs))),
        ...(Object.keys(GRADES) as Grade[]).map((grade) =>
          h('tr', {}, h('th', {}, symbol(grade), GRADES[grade].label), h('td', {}, count(mine, grade)), h('td', {}, count(theirs, grade))),
        ),
      ),
    ),
  ];
}
