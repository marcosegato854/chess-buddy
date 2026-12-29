import type { Side } from './board.ts';
import { miniBoard } from './board.ts';
import { actions, h, header, icon, page } from './dom.ts';
import { BOTS, hasOpenGame, saveGame, type BotLevel } from './game-state.ts';
import { coach } from './panda.ts';

/** Start of the "Partita" section: resume, analyse, or set up a new game. */
export function gameSetupScreen(root: HTMLElement, start?: string) {
  const turn: Side = start?.split(' ')[1] === 'b' ? 'black' : 'white';
  const radio = (name: string, value: string, label: string, text: string, checked: boolean) =>
    h('label', { class: 'card choice' }, h('input', { type: 'radio', name, value, checked }), h('strong', {}, label), text && h('span', { class: 'muted' }, text));

  const coaching = h('input', { type: 'checkbox', checked: true });
  const form = h(
    'form',
    { class: 'setup' },
    h('fieldset', {}, h('legend', {}, 'Avversario'), h('div', { class: 'cards' }, ...Object.entries(BOTS).map(([id, bot]) => radio('level', id, bot.label, bot.text, id === 'calm')))),
    h('fieldset', {}, h('legend', {}, 'Il tuo colore'), h('div', { class: 'cards thirds' }, radio('side', 'white', 'Bianco', '', turn === 'white'), radio('side', 'black', 'Nero', '', turn === 'black'), radio('side', 'random', 'A caso', '', false))),
    h('label', { class: 'card toggle' }, coaching, h('span', {}, h('strong', {}, 'Fermami quando sbaglio'), h('span', { class: 'muted' }, 'Ti spiego l’errore e puoi riprovare la mossa.'))),
    actions(h('button', { type: 'submit', class: 'button primary' }, 'Inizia la partita')),
  );
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const chosen = data.get('side') as string;
    const side = chosen === 'random' ? (Math.random() < 0.5 ? 'white' : 'black') : (chosen as Side);
    saveGame('game', { level: data.get('level') as BotLevel, side, coaching: coaching.checked, bookPlies: 0, plies: [], ...(start ? { start } : {}) });
    location.hash = '#/partita/gioca';
  });

  const link = (href: string, name: 'board' | 'graph', title: string, text: string) =>
    h('a', { class: 'card link-card', href }, icon(name), h('div', {}, h('strong', {}, title), h('span', { class: 'muted' }, text)), icon('next'));

  root.replaceChildren(
    header('Partita', start ? '#/componi' : undefined),
    page(
      ...(start
        ? [h('div', { class: 'opening-hero' }, miniBoard(start, turn), h('p', { class: 'lead' }, `Giochi dalla tua posizione. Muove il ${turn === 'white' ? 'Bianco' : 'Nero'}.`))]
        : [
            coach('happy', 'Cosa facciamo?', h('p', {}, 'Giochiamo insieme, oppure guardiamo una partita che hai già giocato: ti dico dove potevi fare meglio.')),
            hasOpenGame() && link('#/partita/gioca', 'board', 'Riprendi la partita', 'Iniziandone una nuova, questa si perde'),
            link('#/analisi', 'graph', 'Analizza una tua partita', 'Da Chess.com o da un PGN'),
            h('h2', {}, 'Nuova partita'),
          ]),
      form,
    ),
  );
}
