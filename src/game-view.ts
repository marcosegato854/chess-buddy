import { Chess } from 'chess.js';
import { assess, betterMove, EvalBar, explainPly, gradeShapes, gradeTitle, moodFor, plyOf, type Ply } from './assessment.ts';
import { arrow, circle, type Side } from './board.ts';
import { actions, button, h, header, page, primary, tool } from './dom.ts';
import { analyse, evaluate } from './engine.ts';
import { describeMove, explainGood } from './explain.ts';
import { exploreScreen } from './explore-view.ts';
import { accuracy, GRADES, isError, pickMove, type Grade } from './grading.ts';
import { playUci, sanOf } from './moves.ts';
import { lineMoves, type Line, type Opening } from './openings.ts';
import { coach, type Mood } from './panda.ts';
import { BoardScreen, numbered } from './screen.ts';

type BotLevel = 'calm' | 'medium' | 'tough' | 'max';

interface Bot {
  label: string;
  text: string;
  depth: number;
  /** See pickMove: 0 always plays the best move found. */
  temperature: number;
}

const BOTS: Record<BotLevel, Bot> = {
  calm: { label: 'Tranquillo', text: 'Sbaglia spesso: impara a punirlo', depth: 4, temperature: 150 },
  medium: { label: 'Medio', text: 'Qualche errore a partita', depth: 4, temperature: 90 },
  tough: { label: 'Tosto', text: 'Regala poco', depth: 5, temperature: 45 },
  max: { label: 'Stockfish', text: 'Non perdona nulla', depth: 14, temperature: 0 },
};

interface GameState {
  level: BotLevel;
  side: Side;
  /** Stop after a mistake and offer to take it back. */
  coaching: boolean;
  /** Half-moves that come from an opening line: not graded. */
  bookPlies: number;
  plies: Ply[];
  resigned?: boolean;
}

const START = new Chess().fen();
const SAVE_KEY = 'chess-buddy:game';
const MIN_BOT_DELAY = 600;

function loadGame(): GameState | null {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as GameState | null;
    if (!saved || !(saved.level in BOTS)) return null;
    const game = new Chess();
    for (const ply of saved.plies) playUci(game, ply.uci);
    return saved;
  } catch {
    return null;
  }
}

/** A game left halfway on this device. */
export function hasOpenGame(): boolean {
  const state = loadGame();
  if (!state?.plies.length || state.resigned) return false;
  const game = new Chess();
  for (const ply of state.plies) playUci(game, ply.uci);
  return !game.isGameOver();
}

function saveGame(state: GameState | null) {
  try {
    if (state) localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    else localStorage.removeItem(SAVE_KEY);
  } catch {
    // Storage unavailable: the game lasts until the page is closed.
  }
}

/** Full game screen. With an opening line, the game starts from its final position and is not saved. */
export function gameScreen(root: HTMLElement, practice?: { opening: Opening; line: Line }): () => void {
  let cleanup = () => {};
  const back = practice ? `#/aperture/${practice.opening.id}` : '#/';

  const open = (state: GameState) => {
    cleanup();
    cleanup = playGame(root, state, {
      back,
      persistent: !practice,
      restart,
      explore: (at, attempt) => {
        cleanup();
        cleanup = exploreScreen(root, {
          title: 'Prova mosse',
          back: () => open(state),
          exitLabel: 'Alla partita',
          side: state.side,
          moves: state.plies.map((ply) => ply.uci),
          at,
          attempt,
        });
      },
    });
  };
  const restart = () => {
    if (practice) open(fromLine(practice.opening, practice.line));
    else {
      saveGame(null);
      cleanup();
      cleanup = () => {};
      setupScreen(root, open);
    }
  };

  const saved = practice ? null : loadGame();
  if (saved) open(saved);
  else restart();
  return () => cleanup();
}

function fromLine(opening: Opening, line: Line): GameState {
  const game = new Chess();
  for (const san of lineMoves(line)) game.move(san);
  const plies = game.history({ verbose: true }).map(plyOf);
  return { level: 'medium', side: opening.side, coaching: true, bookPlies: plies.length, plies };
}

function setupScreen(root: HTMLElement, start: (state: GameState) => void) {
  const radio = (name: string, value: string, label: string, text: string, checked: boolean) =>
    h('label', { class: 'card choice' }, h('input', { type: 'radio', name, value, checked }), h('strong', {}, label), text && h('span', { class: 'muted' }, text));

  const coaching = h('input', { type: 'checkbox', checked: true });
  const form = h(
    'form',
    { class: 'setup' },
    h('fieldset', {}, h('legend', {}, 'Avversario'), h('div', { class: 'cards' }, ...Object.entries(BOTS).map(([id, bot]) => radio('level', id, bot.label, bot.text, id === 'calm')))),
    h('fieldset', {}, h('legend', {}, 'Il tuo colore'), h('div', { class: 'cards thirds' }, radio('side', 'white', 'Bianco', '', true), radio('side', 'black', 'Nero', '', false), radio('side', 'random', 'A caso', '', false))),
    h('label', { class: 'card toggle' }, coaching, h('span', {}, h('strong', {}, 'Fermami quando sbaglio'), h('span', { class: 'muted' }, 'Ti spiego l’errore e puoi riprovare la mossa.'))),
    actions(h('button', { type: 'submit', class: 'button primary' }, 'Inizia la partita')),
  );
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const chosen = data.get('side') as string;
    const side = chosen === 'random' ? (Math.random() < 0.5 ? 'white' : 'black') : (chosen as Side);
    start({ level: data.get('level') as BotLevel, side, coaching: coaching.checked, bookPlies: 0, plies: [] });
  });

  root.replaceChildren(
    header('Partita'),
    page(coach('happy', 'Giochiamo una partita?', h('p', {}, 'Do un voto a ogni tua mossa e ti spiego il perché. Alla fine rivediamo insieme i momenti chiave.')), form),
  );
}

interface GameLinks {
  back: string;
  persistent: boolean;
  restart: () => void;
  /** Opens the free board after `at` half-moves, optionally trying a move. */
  explore: (at: number, attempt?: string) => void;
}

function playGame(root: HTMLElement, state: GameState, links: GameLinks): () => void {
  const bot = BOTS[state.level];
  const screen = new BoardScreen(root, { title: `Partita · ${bot.label}`, back: links.back, side: state.side });
  const { board } = screen;
  const evalBar = new EvalBar();
  screen.above.append(evalBar.element);
  const me = state.side === 'white' ? 'w' : 'b';
  const { plies } = state;
  const game = new Chess();
  for (const ply of plies) playUci(game, ply.uci);

  /** Changes whenever the position does, so that late engine answers are dropped. */
  let token = 0;
  let disposed = false;
  /** Goes back to the live game after looking at an earlier move. */
  let resume = next;

  const isMine = (index: number) => (index % 2 === 0) === (me === 'w');
  const isOver = () => state.resigned === true || game.isGameOver();
  const save = () => links.persistent && saveGame(state);

  async function grade(ply: Ply) {
    const done = await assess(ply);
    save();
    return done;
  }

  function drawStrip(active = plies.length - 1) {
    const labels = numbered(START, plies.map((ply) => ply.san));
    screen.strip(
      plies.map((ply, i) => ({ label: labels[i]!, grade: ply.grade })),
      active,
      (i) => (i === plies.length - 1 && !isOver() ? resume() : showReview(i)),
    );
  }

  const speak = (ply: Ply, ...more: (Node | string)[]) => {
    const speech = coach(moodFor(ply.grade), '', h('p', {}, explainPly(ply, game)), ...more);
    speech.querySelector('h2')!.append(gradeTitle(ply));
    return speech;
  };

  function push(uci: string) {
    plies.push(plyOf(playUci(game, uci)));
    token++;
    save();
  }

  function takeBack() {
    do {
      game.undo();
      plies.pop();
    } while (plies.length > state.bookPlies && game.turn() !== me);
    token++;
    save();
    next();
  }

  const canTakeBack = () => plies.some((_, i) => i >= state.bookPlies && isMine(i)) && !state.resigned;

  function next() {
    if (isOver()) void finish();
    else if (game.turn() === me) myTurn();
    else void botTurn();
  }

  function myTurn() {
    resume = myTurn;
    const current = ++token;
    const fen = game.fen();
    const theirs = plies.length - 1;
    const mine = theirs - 1;
    let hints = 0;

    const draw = () => {
      const last = mine >= state.bookPlies ? plies[mine] : undefined;
      const reply = theirs >= state.bookPlies ? plies[theirs] : undefined;
      const more: Node[] = [];
      if (last?.grade && last.grade !== 'great') {
        const better = betterMove(last);
        if (better) more.push(h('p', { class: 'better' }, better));
      }
      if (reply) {
        const facts = describeMove(reply.before, reply.uci);
        const slip = reply.grade && isError(reply.grade) ? ' È un errore: cerca come approfittarne!' : '';
        more.push(h('p', { class: 'their-move' }, 'L’avversario gioca ', h('strong', {}, reply.san), facts || slip ? `. ${facts}${slip}` : '.'));
      }
      if (last?.grade) screen.say(speak(last, ...more));
      else {
        if (!more.length) more.push(h('p', {}, plies.length ? 'L’apertura è finita: ora tocca alle tue idee.' : 'Occupa il centro, sviluppa i pezzi e arrocca presto.'));
        screen.say(coach('think', 'Tocca a te', ...more));
      }
      drawStrip();
    };

    async function hint() {
      const best = await evaluate(fen).catch(() => null);
      if (current !== token || disposed || !best) return;
      hints++;
      board.arrows([hints === 1 ? circle(best.move.slice(0, 2), 'blue') : arrow(best.move, 'blue')]);
      if (hints === 1) screen.say(coach('think', 'Muovi questo pezzo', h('p', {}, 'Riesci a trovare dove? Se vuoi la mossa intera, tocca ancora Aiuto.')));
      else screen.say(coach('think', `${sanOf(fen, best.move)} è la migliore`, h('p', {}, explainGood(fen, best.line) || 'È una mossa tranquilla, ma le alternative sono peggiori.')));
    }

    board.askMove(fen, (uci) => void afterMyMove(uci), plies.at(-1)?.uci);
    draw();
    screen.actions(
      tool('hint', 'Aiuto', () => void hint()),
      tool('explore', 'Prova', () => links.explore(plies.length)),
      tool('undo', 'Annulla', takeBack, !canTakeBack()),
      tool('flag', 'Abbandona', askResign, plies.length <= state.bookPlies),
    );

    const last = plies[theirs];
    if (last && theirs >= state.bookPlies) {
      void grade(last).then((ply) => {
        if (current !== token || disposed) return;
        evalBar.show(ply.cp, me);
        if (hints) drawStrip();
        else draw();
      }, () => {});
    } else {
      void evaluate(fen).then((best) => {
        if (current === token && !disposed && best) evalBar.show(me === 'w' ? best.cp : -best.cp, me);
      }, () => {});
    }
  }

  async function afterMyMove(uci: string) {
    push(uci);
    const current = token;
    const ply = plies.at(-1)!;
    resume = () => judge(ply);
    board.show(game.fen(), uci);
    screen.say(coach('think', 'Fammi guardare…'));
    screen.actions(h('p', { class: 'waiting' }, 'Valuto la tua mossa…'));
    drawStrip();
    await grade(ply).catch(() => {});
    if (current === token && !disposed) judge(ply);
  }

  /** Shows the verdict on my last move, stopping there if it was a mistake. */
  function judge(ply: Ply) {
    token++;
    evalBar.show(ply.cp, me);
    if (!state.coaching || !ply.grade || !isError(ply.grade) || game.isGameOver()) {
      next();
      return;
    }
    resume = () => judge(ply);
    board.show(ply.after, ply.uci);
    board.arrows([...gradeShapes(ply), ...(ply.reply?.[0] ? [arrow(ply.reply[0], 'red')] : [])]);
    screen.say(speak(ply));
    drawStrip();
    const reveal = button('La migliore', () => {
      board.show(ply.before, plies.at(-2)?.uci);
      board.arrows([arrow(ply.best![0]!, 'green')]);
      screen.say(speak(ply, h('p', { class: 'better' }, betterMove(ply))));
      reveal.remove();
    });
    screen.actions(primary('Riprova', takeBack), ply.best?.[0] ? reveal : '', button('Continua', next));
  }

  async function botTurn() {
    resume = () => void botTurn();
    const current = ++token;
    const mine = plies.at(-1);
    board.show(game.fen(), mine?.uci);
    if (mine) board.arrows(gradeShapes(mine));
    screen.say(mine?.grade ? speak(mine) : coach('think', 'L’avversario pensa…'));
    screen.actions(h('p', { class: 'waiting' }, 'L’avversario sta pensando…'));
    drawStrip();

    const wait = new Promise((resolve) => setTimeout(resolve, MIN_BOT_DELAY));
    try {
      const moves = await analyse(game.fen(), { depth: bot.depth, moves: bot.temperature ? 256 : 1 });
      await wait;
      if (current !== token || disposed) return;
      push(pickMove(moves, bot.temperature));
      next();
    } catch {
      if (current !== token || disposed) return;
      screen.say(coach('oops', 'Stockfish non risponde', h('p', {}, 'Non sono riuscito ad avviare il motore.')));
      screen.actions(primary('Riprova', next));
    }
  }

  function askResign() {
    screen.say(coach('think', 'Vuoi abbandonare?', h('p', {}, 'Ti mostro subito il riepilogo della partita.')));
    screen.actions(
      primary('Continua a giocare', next),
      button('Abbandona', () => {
        state.resigned = true;
        save();
        next();
      }),
    );
  }

  function showReview(index: number) {
    token++;
    const ply = plies[index];
    board.askMove(ply?.after ?? START, (uci) => links.explore(index + 1, uci), ply?.uci);
    if (ply) {
      const best = ply.best?.[0];
      board.arrows([...gradeShapes(ply), ...(best && ply.grade !== 'best' ? [arrow(best, 'green')] : [])]);
      evalBar.show(ply.cp, me);
      const better = betterMove(ply);
      screen.say(speak(ply, better ? h('p', { class: 'better' }, better) : ''), h('p', { class: 'muted' }, 'Muovi un pezzo per provare una variante da qui.'));
    } else {
      screen.say(coach('happy', 'La posizione iniziale', h('p', {}, 'Vai avanti per rivedere la partita mossa per mossa.')));
    }
    drawStrip(index);
    screen.actions(
      primary(isOver() ? 'Riepilogo' : 'Alla partita', () => resume()),
      tool('back', 'Indietro', () => showReview(index - 1), index < 0),
      tool('next', 'Avanti', () => showReview(index + 1), index >= plies.length - 1),
      tool('explore', 'Prova', () => links.explore(index + 1)),
    );
  }

  function resultText(): { title: string; mood: Mood } {
    if (state.resigned) return { title: 'Hai abbandonato', mood: 'happy' };
    if (game.isCheckmate()) return game.turn() === me ? { title: 'Scacco matto: questa volta ha vinto lui', mood: 'oops' } : { title: 'Scacco matto, hai vinto!', mood: 'cheer' };
    return { title: game.isStalemate() ? 'Patta per stallo' : 'Patta', mood: 'happy' };
  }

  async function finish() {
    resume = () => void finish();
    const current = ++token;
    board.show(game.fen(), plies.at(-1)?.uci);
    const { title, mood } = resultText();
    screen.say(coach(mood, title, h('p', {}, 'Preparo il riepilogo…')));
    screen.actions(h('p', { class: 'waiting' }, 'Do un voto alle ultime mosse…'));
    drawStrip();
    try {
      for (const ply of plies.slice(state.bookPlies)) await grade(ply);
    } catch {
      // Without the engine the summary shows only the moves already graded.
    }
    if (current !== token || disposed) return;
    evalBar.show(plies.at(-1)?.cp, me);

    const graded = plies.map((ply, index) => ({ ply, index })).filter(({ ply }) => ply.grade);
    const mine = graded.filter(({ index }) => isMine(index));
    const precision = (list: typeof graded) => `${accuracy(list.map(({ ply }) => ply.loss ?? 0))}%`;
    const worst = mine
      .filter(({ ply }) => isError(ply.grade!))
      .sort((a, b) => b.ply.loss! - a.ply.loss!)
      .slice(0, 3)
      .sort((a, b) => a.index - b.index);
    const counts = (Object.keys(GRADES) as Grade[]).map((id) => {
      const count = mine.filter(({ ply }) => ply.grade === id).length;
      return h('li', { style: `--grade: ${GRADES[id].colour}`, class: count ? '' : 'none' }, h('b', {}, GRADES[id].symbol), h('span', {}, GRADES[id].label), h('strong', {}, String(count)));
    });
    const moment = ({ ply, index }: (typeof graded)[number]) =>
      h(
        'button',
        { type: 'button', class: 'moment', onclick: () => showReview(index) },
        h('b', { style: `--grade: ${GRADES[ply.grade!].colour}` }, GRADES[ply.grade!].symbol),
        h('span', {}, `Mossa ${Math.floor(index / 2) + 1}: ${ply.san}`),
        ply.best?.[0] && h('span', { class: 'muted' }, `meglio ${sanOf(ply.before, ply.best[0])}`),
      );

    let comment = 'Partita troppo breve per un giudizio.';
    if (worst.length) comment = 'Ecco i momenti in cui la partita poteva cambiare. Toccali per rivederli.';
    else if (mine.length) comment = state.resigned ? 'Fin qui non avevi fatto errori seri.' : 'Nessun errore serio: gran bella partita!';

    screen.say(
      coach(mood, title, h('p', {}, comment)),
      mine.length
        ? h(
            'div',
            { class: 'accuracy' },
            h('div', {}, h('strong', {}, precision(mine)), h('span', { class: 'muted' }, 'La tua precisione')),
            h('div', {}, h('strong', {}, precision(graded.filter(({ index }) => !isMine(index)))), h('span', { class: 'muted' }, 'Avversario')),
          )
        : '',
      worst.length ? h('div', { class: 'moments' }, h('h3', {}, 'Momenti chiave'), ...worst.map(moment)) : '',
      mine.length ? h('ul', { class: 'counts' }, ...counts) : '',
    );
    drawStrip();
    screen.actions(primary('Nuova partita', links.restart), plies.length ? button('Rivedi', () => showReview(0)) : '');
  }

  evalBar.show(plies.at(-1)?.cp ?? 0, me);
  const last = plies.at(-1);
  if (last?.grade && plies.length > state.bookPlies && isMine(plies.length - 1) && !isOver()) judge(last);
  else next();
  return () => {
    disposed = true;
    screen.destroy();
  };
}
