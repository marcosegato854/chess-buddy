/** Import of games played elsewhere: from a Chess.com account or from PGN text. */
import { Chess } from 'chess.js';
import { plyOf } from './assessment.ts';
import type { Side } from './board.ts';
import { ChessComError, listMonths, loadMonth, type ChessComProblem, type ListedGame } from './chesscom.ts';
import { actions, button, h, header, page } from './dom.ts';
import { loadGame, saveGame } from './game-state.ts';
import { playUci } from './moves.ts';
import { coach } from './panda.ts';
import { outcomeFor, pgnInfo, readPgn, splitPgn, type Outcome } from './pgn.ts';

const PLAYER_KEY = 'chess-buddy:chesscom';

const PROBLEM: Record<ChessComProblem, string> = {
  'unknown-player': 'Non trovo questo giocatore su Chess.com. Controlla il nome utente.',
  busy: 'Chess.com chiede di rallentare: riprova tra un minuto.',
  unreachable: 'Non riesco a raggiungere Chess.com. Sei offline, oppure questa rete lo blocca (succede spesso in ufficio). Puoi sempre incollare il PGN qui sotto.',
};

const OUTCOME: Record<Outcome, string> = { win: 'Vinta', loss: 'Persa', draw: 'Patta', unknown: '–' };
const SPEED: Record<string, string> = { bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid', daily: 'Giornaliera' };

/** The last search, so that coming back from a game does not start over. */
let search: { player: string; months: string[]; games: ListedGame[] } | null = null;

function savedPlayer(): string {
  try {
    return localStorage.getItem(PLAYER_KEY) ?? '';
  } catch {
    return '';
  }
}

function openAnalysis(pgn: string, side: Side) {
  const { info, start, moves } = readPgn(pgn);
  const game = new Chess(start);
  const plies = moves.map((uci) => plyOf(playUci(game, uci)));
  saveGame('analysis', { level: 'max', side, coaching: false, bookPlies: 0, plies, start, imported: info });
  location.hash = '#/analisi/vedi';
}

const formatDate = (date: string) => date.split('.').reverse().join('/');

export function importScreen(root: HTMLElement): () => void {
  let disposed = false;
  const results = h('div', { class: 'game-list' });
  const message = h('p', { class: 'muted', role: 'status' });

  function rejectGame() {
    pasteMessage.textContent = 'Non riesco a leggere questa partita. Sono supportati solo gli scacchi classici.';
    paste.open = true;
    pasteMessage.scrollIntoView({ block: 'center' });
  }

  function attempt(pgn: string, side: Side) {
    try {
      openAnalysis(pgn, side);
    } catch {
      rejectGame();
    }
  }

  function gameCard({ pgn, info, side, speed }: ListedGame) {
    const outcome = outcomeFor(info, side);
    const [name, elo] = side === 'white' ? [info.black, info.blackElo] : [info.white, info.whiteElo];
    return h(
      'button',
      { type: 'button', class: 'card game-card', onclick: () => attempt(pgn, side) },
      h('span', { class: `pill outcome ${outcome}` }, OUTCOME[outcome]),
      h('span', { class: 'game-card-text' }, h('strong', {}, elo ? `${name} (${elo})` : name), h('span', { class: 'muted' }, [`Col ${side === 'white' ? 'Bianco' : 'Nero'}`, SPEED[speed] ?? speed, formatDate(info.date)].filter(Boolean).join(' · '))),
    );
  }

  function drawResults() {
    if (!search) return;
    const { games, months } = search;
    results.replaceChildren(
      ...games.map(gameCard),
      ...(months.length ? [button('Mostra le partite precedenti', () => void more())] : []),
    );
    if (!games.length && !months.length) message.textContent = 'Nessuna partita di scacchi classici trovata.';
  }

  /** Loads months until something shows up. */
  async function more() {
    const current = search!;
    message.textContent = 'Carico le partite…';
    try {
      let found: ListedGame[] = [];
      while (!found.length && current.months.length) {
        found = await loadMonth(current.months[0]!, current.player);
        current.months.shift();
      }
      current.games.push(...found);
      if (disposed || current !== search) return;
      message.textContent = '';
      paste.open = false;
      drawResults();
    } catch (error) {
      if (!disposed) report(error);
    }
  }

  function report(error: unknown) {
    const problem = error instanceof ChessComError ? error.problem : 'unreachable';
    message.textContent = PROBLEM[problem];
    if (problem === 'unreachable') paste.open = true;
  }

  const player = h('input', { type: 'text', name: 'player', value: savedPlayer(), placeholder: 'Il tuo nome utente', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', required: true, 'aria-label': 'Nome utente Chess.com' });
  const form = h('form', { class: 'inline-form' }, player, h('button', { type: 'submit', class: 'button primary' }, 'Cerca'));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = player.value.trim();
    if (!name) return;
    try {
      localStorage.setItem(PLAYER_KEY, name);
    } catch {
      // The name will have to be typed again next time.
    }
    results.replaceChildren();
    message.textContent = 'Cerco le tue partite…';
    try {
      const months = await listMonths(name);
      if (disposed) return;
      search = { player: name, months, games: [] };
      await more();
    } catch (error) {
      if (!disposed) report(error);
    }
  });

  const pasteMessage = h('p', { class: 'muted', role: 'status' });
  const choices = h('div', { class: 'game-list' });
  const text = h('textarea', { rows: '6', placeholder: '[Event "Live Chess"]\n…\n1. e4 e5 2. Nf3 Nc6', 'aria-label': 'Testo PGN', spellcheck: 'false' });

  /** Works out who the player is, asking only when it is not clear. */
  function readText(content: string) {
    pasteMessage.textContent = '';
    choices.replaceChildren();
    const me = player.value.trim().toLowerCase();
    const games = splitPgn(content);
    if (!games.length) {
      pasteMessage.textContent = 'Incolla prima il testo della partita.';
      return;
    }
    if (games.length === 1) {
      const pgn = games[0]!;
      try {
        readPgn(pgn);
      } catch {
        rejectGame();
        return;
      }
      const info = pgnInfo(pgn);
      if (me && info.white.toLowerCase() === me) attempt(pgn, 'white');
      else if (me && info.black.toLowerCase() === me) attempt(pgn, 'black');
      else {
        choices.replaceChildren(h('strong', {}, 'Con chi giocavi?'), actions(button(`Bianco: ${info.white}`, () => attempt(pgn, 'white')), button(`Nero: ${info.black}`, () => attempt(pgn, 'black'))));
        choices.scrollIntoView({ block: 'nearest' });
      }
      return;
    }
    choices.replaceChildren(
      h('strong', {}, `${games.length} partite trovate: scegline una`),
      ...games.map((pgn) => {
        const info = pgnInfo(pgn);
        return gameCard({ pgn, info, side: info.black.toLowerCase() === me ? 'black' : 'white', speed: '' });
      }),
    );
  }

  const file = h('input', { type: 'file', accept: '.pgn,text/plain,application/x-chess-pgn', hidden: true });
  file.addEventListener('change', async () => {
    const chosen = file.files?.[0];
    if (chosen) {
      text.value = await chosen.text();
      readText(text.value);
    }
    file.value = '';
  });

  const paste = h(
    'details',
    { class: 'tip' },
    h('summary', {}, 'Incolla un PGN o apri un file'),
    h('p', {}, 'Su Chess.com apri la partita, tocca Condividi e copia il PGN. Funziona anche con le partite di Lichess.'),
    text,
    actions(button('Analizza', () => readText(text.value), 'primary'), button('Apri un file', () => file.click())),
    file,
    pasteMessage,
    choices,
  );

  const last = loadGame('analysis');
  root.replaceChildren(
    header('Analizza', '#/partita'),
    page(
      coach('happy', 'Rivediamo una tua partita', h('p', {}, 'Scrivi il tuo nome utente di Chess.com e scegli una partita. Do un voto a ogni mossa e ti mostro i momenti in cui poteva cambiare.')),
      last?.imported && h('a', { class: 'button', href: '#/analisi/vedi' }, `Torna a ${last.imported.white} – ${last.imported.black}`),
      form,
      message,
      results,
      paste,
    ),
  );
  if (search) drawResults();
  return () => {
    disposed = true;
  };
}
