import { h, svg } from './dom.ts';

export type Mood = 'happy' | 'think' | 'cheer' | 'oops';

const INK = '#2b2f36';

const openEyes = (dx: number, dy: number) => `
  <g class="panda-eyes">
    ${[42, 78].map((x) => `
      <circle cx="${x}" cy="56" r="6.4" fill="#fff"/>
      <circle cx="${x + dx}" cy="${56 + dy}" r="4.4" fill="${INK}"/>
      <circle cx="${x + dx + 1.6}" cy="${56 + dy - 1.7}" r="1.6" fill="#fff"/>`).join('')}
  </g>`;

const stroke = `fill="none" stroke-linecap="round" stroke-linejoin="round"`;

const FACES: Record<Mood, string> = {
  happy: `${openEyes(0.6, 0.6)}
    <path d="M52 74q4 5 8 0q4 5 8 0" ${stroke} stroke="${INK}" stroke-width="2.6"/>`,
  think: `${openEyes(1.4, -1.6)}
    <path d="M54 76q6-3 11 0" ${stroke} stroke="${INK}" stroke-width="2.6"/>
    <path d="M33 39q6-4 12-1" ${stroke} stroke="${INK}" stroke-width="2.4"/>`,
  cheer: `
    <path d="M36 57q6-8 12 0M72 57q6-8 12 0" ${stroke} stroke="#fff" stroke-width="3.4"/>
    <path d="M51 73h18q-1 11-9 11t-9-11z" fill="#8d3b44"/>
    <path d="M55 81q5-4 10 0q-2 3-5 3t-5-3z" fill="#f59aa0"/>`,
  oops: `${openEyes(0, 1.4)}
    <ellipse cx="60" cy="78" rx="4" ry="4.6" fill="#8d3b44"/>
    <path d="M32 41l12-4M88 41l-12-4" ${stroke} stroke="${INK}" stroke-width="2.4"/>
    <path d="M99 36q7 9 0 13q-7-4 0-13z" fill="#7cc4ee"/>`,
};

const paw = (cx: number, cy: number, angle: number) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="10" ry="15" fill="${INK}" transform="rotate(${angle} ${cx} ${cy})"/>`;

const PAWS: Record<Mood, string> = {
  happy: paw(31, 108, 24) + paw(89, 108, -24),
  think: paw(31, 108, 24) + paw(76, 95, 38),
  cheer: `${paw(12, 82, -28)}${paw(108, 82, 28)}
    <path d="M8 24l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM110 14l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#f4b740"/>`,
  oops: paw(27, 88, 16) + paw(93, 88, -16),
};

const BAMBOO = `
  <g transform="rotate(18 98 92)">
    <rect x="94" y="58" width="8" height="60" rx="4" fill="#6fb36a"/>
    <path d="M94 78h8M94 98h8" stroke="#4d8f4a" stroke-width="2"/>
    <path d="M100 62q14-12 18-4q-6 9-18 4z" fill="#8ccf80"/>
  </g>`;

const markup = (mood: Mood) => `
<svg viewBox="0 0 120 124" role="img" aria-label="Bao, il panda coach">
  <ellipse cx="60" cy="116" rx="37" ry="26" fill="${INK}"/>
  <ellipse cx="60" cy="120" rx="25" ry="20" fill="#fff"/>
  ${mood === 'happy' ? BAMBOO : ''}
  <g class="panda-head">
    <circle cx="25" cy="26" r="15" fill="${INK}"/><circle cx="25" cy="27" r="7" fill="#59606b"/>
    <circle cx="95" cy="26" r="15" fill="${INK}"/><circle cx="95" cy="27" r="7" fill="#59606b"/>
    <ellipse cx="60" cy="57" rx="47" ry="41" fill="#fff" stroke="${INK}" stroke-width="2.6"/>
    <ellipse cx="41" cy="56" rx="12" ry="15" fill="${INK}" transform="rotate(28 41 56)"/>
    <ellipse cx="79" cy="56" rx="12" ry="15" fill="${INK}" transform="rotate(-28 79 56)"/>
    <ellipse cx="27" cy="73" rx="7" ry="4.6" fill="#ffb3b8"/>
    <ellipse cx="93" cy="73" rx="7" ry="4.6" fill="#ffb3b8"/>
    <path d="M54.5 66.5q5.500-3.500 11 0q-1 5-5.500 5t-5.500-5z" fill="${INK}"/>
    ${FACES[mood]}
  </g>
  ${PAWS[mood]}
</svg>`;

export const panda = (mood: Mood) => svg(markup(mood), `panda panda-${mood}`);

/** The coach and what he has to say. */
export const coach = (mood: Mood, title: string, ...body: Parameters<typeof h>[2][]) =>
  h('div', { class: `coach coach-${mood}` }, panda(mood), h('div', { class: 'bubble' }, h('h2', {}, title), ...body));
