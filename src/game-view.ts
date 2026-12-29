import { Chess } from 'chess.js';
import { winChance } from './analysis.ts';
import { arrow, badge, BoardView, circle, type Side } from './board.ts';
import { actions, button, gameLayout, h, header, onEnter, page, primary } from './dom.ts';
import { analyse, evaluate } from './engine.ts';
import { describeMove, explainBad, explainGood, openingProblems } from './explain.ts';
import { accuracy, describeEval, gradeMove, GRADES, isError, pickMove, type Grade } from './grading.ts';
import { playUci, sanOf, uciOf } from './moves.ts';
import { lineMoves, type Line, type Opening } from './openings.ts';
import { coach, type Mood } from './panda.ts';
import { MATE_CP } from './uci.ts';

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

interface Ply {
  uci: string;
  san: string;
  before: string;
  after: string;
  grade?: Grade;
  loss?: number;
  /** Score after the move, in centipawns for White. */
  cp?: number;
  /** Best line in the position before the move. */
  best?: string[];
  /** Best reply line, used to explain mistakes. */
  reply?: string[];
}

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

const SAVE_KEY = 'chess-buddy:game';
const MIN_BOT_DELAY = 600;
/** Half-moves in which opening principles are worth mentioning. */
const OPENING_PLIES = 16;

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
  const open = (state: GameState) => {
    cleanup();
    cleanup = playGame(root, state, practice ? `#/aperture/${practice.opening.id}` : '#/', !practice, restart);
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
  const plies = game.history({ verbose: true }).map((m) => ({ uci: uciOf(m), san: m.san, before: m.before, after: m.after }));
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

function playGame(root: HTMLElement, state: GameState, back: string, persistent: boolean, restart: () => void): () => void {
  const bot = BOTS[state.level];
  const { board: boardElement, aboveBoard, panel } = gameLayout(root, `Partita · ${bot.label}`, back);
  panel.classList.add('one-row');
  const removeEnter = onEnter(root);
  const board = new BoardView(boardElement, state.side);
  const me = state.side === 'white' ? 'w' : 'b';
  const game = new Chess();
  for (const ply of state.plies) playUci(game, ply.uci);

  const evalFill = h('i', {});
  const evalText = h('span', {});
  const evalBar = h('div', { class: 'eval-bar' }, evalFill);
  aboveBoard.append(h('div', { class: 'eval' }, evalBar, evalText));

  /** Changes whenever the position does, so that late engine answers are dropped. */
  let token = 0;
  let disposed = false;
  const { plies } = state;

  const isMine = (index: number) => (index % 2 === 0) === (me === 'w');
  const isOver = () => state.resigned === true || game.isGameOver();
  const save = () => persistent && saveGame(state);
  const mineCp = (cp: number) => (me === 'w' ? cp : -cp);

  function showEval(cp: number | undefined) {
    if (cp === undefined) return;
    evalFill.style.width = `${winChance(cp)}%`;
    const winning = mineCp(cp) > 0;
    const movesToMate = MATE_CP - Math.abs(cp);
    if (movesToMate === 0) evalText.textContent = winning ? 'Scacco matto: hai vinto' : 'Scacco matto: hai perso';
    else if (movesToMate < 200) evalText.textContent = `Matto in ${movesToMate} · ${winning ? 'Stai per vincere' : 'Sei sotto attacco'}`;
    else evalText.textContent = `${cp > 0 ? '+' : ''}${(cp / 100).toFixed(1)} · ${describeEval(mineCp(cp))}`;
  }

  /** Grades a move by comparing the evaluations before and after it. */
  async function gradePly(index: number): Promise<Ply> {
    const ply = plies[index]!;
    if (ply.grade) return ply;
    const position = new Chess(ply.after);
    const [before, after] = await Promise.all([evaluate(ply.before), position.isGameOver() ? null : evaluate(ply.after)]);
    const sideCp = after ? -after.cp : position.isCheckmate() ? MATE_CP : 0;
    if (before) Object.assign(ply, gradeMove(before.cp, sideCp, before.move === ply.uci), { best: before.line.slice(0, 6) });
    ply.cp = index % 2 === 0 ? sideCp : -sideCp;
    if (after) ply.reply = after.line.slice(0, 6);
    save();
    return ply;
  }

  function gradeShape(ply: Ply) {
    if (!ply.grade) return [];
    const { symbol, colour } = GRADES[ply.grade];
    return [badge(ply.uci.slice(2, 4), symbol, colour)];
  }

  const gradeTitle = (ply: Ply) =>
    h('span', { class: 'grade', style: `--grade: ${ply.grade ? GRADES[ply.grade].colour : 'gray'}` }, ply.grade ? `${ply.san} · ${GRADES[ply.grade].label}` : ply.san);

  const betterMove = (ply: Ply) =>
    ply.best?.[0] && ply.grade !== 'best' ? `Meglio ${sanOf(ply.before, ply.best[0])}. ${explainGood(ply.before, ply.best)}`.trim() : '';

  function explainPly(ply: Ply): string {
    if (ply.grade === 'best') return explainGood(ply.before, ply.best ?? [ply.uci]) || 'È la prima scelta di Stockfish.';
    if (ply.grade === 'great' || ply.grade === 'good') return describeMove(ply.before, ply.uci) || 'Mossa solida.';
    const index = plies.indexOf(ply);
    const moves = game.history({ verbose: true }).slice(0, index + 1);
    const habits = index < OPENING_PLIES && moves[index] ? openingProblems(moves.slice(0, index), moves[index]) : [];
    const text = explainBad(ply.before, ply.uci, ply.reply ?? [], habits);
    return text || 'Non perdi materiale, ma la tua posizione peggiora.';
  }

  const moodFor = (grade?: Grade): Mood => (!grade ? 'think' : isError(grade) ? 'oops' : grade === 'best' || grade === 'great' ? 'cheer' : 'happy');

  function moveList(active?: number) {
    if (!plies.length) return '';
    const list = h(
      'div',
      { class: 'chips scroll', role: 'group', 'aria-label': 'Mosse giocate' },
      ...plies.map((ply, i) =>
        h(
          'button',
          { type: 'button', class: `chip small ${i === active ? 'active' : ''}`, onclick: () => showReview(i) },
          i % 2 ? ply.san : `${i / 2 + 1}. ${ply.san}`,
          ply.grade && h('b', { style: `--grade: ${GRADES[ply.grade].colour}` }, GRADES[ply.grade].symbol),
        ),
      ),
    );
    requestAnimationFrame(() => {
      const target = list.querySelector<HTMLElement>('.active');
      list.scrollLeft = target ? target.offsetLeft - list.clientWidth / 2 : list.scrollWidth;
    });
    return h('div', { class: 'line' }, h('span', { class: 'line-label' }, 'Mosse: toccale per rivederle'), list);
  }

  const render = (...children: (Node | string)[]) => panel.replaceChildren(...children.filter((c) => c !== ''));

  function push(uci: string) {
    const move = playUci(game, uci);
    plies.push({ uci, san: move.san, before: move.before, after: move.after });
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
    const current = token;
    const fen = game.fen();
    const theirs = plies.length - 1;
    const mine = theirs - 1;
    let hints = 0;

    const draw = () => {
      const last = plies[mine];
      const reply = plies[theirs];
      const graded = last && mine >= state.bookPlies ? last : undefined;
      const bubble: (Node | string)[] = [];
      if (graded?.grade) {
        bubble.push(h('p', {}, explainPly(graded)));
        const better = betterMove(graded);
        if (better && graded.grade !== 'great') bubble.push(h('p', { class: 'better' }, better));
      }
      if (reply && theirs >= state.bookPlies) {
        const facts = describeMove(reply.before, reply.uci);
        const slip = reply.grade && isError(reply.grade) ? ' È un errore: cerca come approfittarne!' : '';
        bubble.push(h('p', { class: 'their-move' }, 'L’avversario gioca ', h('strong', {}, reply.san), facts || slip ? `. ${facts}${slip}` : '.'));
      }
      if (!bubble.length) bubble.push(h('p', {}, plies.length ? 'L’apertura è finita: ora tocca alle tue idee.' : 'Occupa il centro, sviluppa i pezzi e arrocca presto.'));

      const title = graded?.grade ? '' : 'Tocca a te';
      const speech = coach(moodFor(graded?.grade), title, ...bubble);
      if (graded?.grade) speech.querySelector('h2')!.append(gradeTitle(graded));
      render(
        speech,
        moveList(),
        actions(
          button('Aiuto', () => void hint()),
          canTakeBack() && button('Annulla', takeBack),
          !state.resigned && plies.length > state.bookPlies && button('Abbandona', resign, 'quiet'),
        ),
      );
    };

    async function hint() {
      const best = await evaluate(fen).catch(() => null);
      if (current !== token || disposed || !best) return;
      hints++;
      board.arrows([hints === 1 ? circle(best.move.slice(0, 2), 'blue') : arrow(best.move, 'blue')]);
      render(
        coach('think', hints === 1 ? 'Muovi questo pezzo' : `${sanOf(fen, best.move)} è la migliore`, h('p', {}, hints === 1 ? 'Riesci a trovare dove?' : explainGood(fen, best.line) || 'È una mossa tranquilla, ma le alternative sono peggiori.')),
        moveList(),
        actions(hints === 1 && button('Mostrami la mossa', () => void hint()), canTakeBack() && button('Annulla', takeBack)),
      );
    }

    board.askMove(fen, (uci) => void afterMyMove(uci), plies.at(-1)?.uci);
    draw();
    if (theirs >= state.bookPlies) {
      void gradePly(theirs).then((ply) => {
        if (current !== token || disposed) return;
        showEval(ply.cp);
        if (!hints) draw();
      }, () => {});
    } else {
      void evaluate(fen).then((best) => {
        if (current === token && !disposed && best) showEval(me === 'w' ? best.cp : -best.cp);
      }, () => {});
    }
  }

  async function afterMyMove(uci: string) {
    push(uci);
    const current = token;
    const index = plies.length - 1;
    board.show(game.fen(), uci);
    render(coach('think', 'Fammi guardare…'), moveList());

    const ply = await gradePly(index).catch(() => plies[index]!);
    if (current !== token || disposed) return;
    board.arrows(gradeShape(ply));
    showEval(ply.cp);

    if (state.coaching && ply.grade && isError(ply.grade) && !game.isGameOver()) {
      const speech = coach('oops', '', h('p', {}, explainPly(ply)));
      speech.querySelector('h2')!.append(gradeTitle(ply));
      board.arrows([...gradeShape(ply), ...(ply.reply?.[0] ? [arrow(ply.reply[0], 'red')] : [])]);
      const reveal = button('La migliore', () => {
        board.show(ply.before, plies[index - 1]?.uci);
        board.arrows([arrow(ply.best![0]!, 'green')]);
        speech.querySelector('.bubble')!.append(h('p', { class: 'better' }, betterMove(ply)));
        reveal.remove();
      });
      render(speech, moveList(), actions(primary('Riprova', takeBack), ply.best?.[0] && reveal, button('Continua', next)));
      return;
    }
    next();
  }

  async function botTurn() {
    const current = token;
    const mine = plies.at(-1);
    board.show(game.fen(), mine?.uci);
    if (mine) board.arrows(gradeShape(mine));
    const speech = coach(moodFor(mine?.grade), mine?.grade ? '' : 'L’avversario pensa…', mine?.grade ? h('p', {}, explainPly(mine)) : '');
    if (mine?.grade) speech.querySelector('h2')!.append(gradeTitle(mine));
    render(speech, moveList());

    const wait = new Promise((resolve) => setTimeout(resolve, MIN_BOT_DELAY));
    try {
      const moves = await analyse(game.fen(), { depth: bot.depth, moves: bot.temperature ? 256 : 1 });
      await wait;
      if (current !== token || disposed) return;
      push(pickMove(moves, bot.temperature));
      next();
    } catch {
      if (current !== token || disposed) return;
      render(coach('oops', 'Stockfish non risponde', h('p', {}, 'Non sono riuscito ad avviare il motore.')), actions(primary('Riprova', next)));
    }
  }

  function resign() {
    if (!confirm('Vuoi abbandonare la partita?')) return;
    state.resigned = true;
    token++;
    save();
    next();
  }

  function showReview(index: number) {
    token++;
    const ply = plies[index]!;
    const best = ply.best?.[0];
    board.show(ply.after, ply.uci);
    board.arrows([...gradeShape(ply), ...(best && ply.grade !== 'best' ? [arrow(best, 'green')] : [])]);
    showEval(ply.cp);

    const title = coach(moodFor(ply.grade), '', h('p', {}, ply.grade ? (isMine(index) ? explainPly(ply) : describeMove(ply.before, ply.uci) || 'Mossa dell’avversario.') : index < state.bookPlies ? 'Mossa dell’apertura.' : describeMove(ply.before, ply.uci)));
    title.querySelector('h2')!.append(gradeTitle(ply));
    const better = betterMove(ply);
    if (better) title.querySelector('.bubble')!.append(h('p', { class: 'better' }, better));
    render(
      title,
      moveList(index),
      actions(
        index > 0 && button('‹ Prima', () => showReview(index - 1)),
        index < plies.length - 1 && button('Dopo ›', () => showReview(index + 1)),
        primary(isOver() ? 'Riepilogo' : 'Alla partita', next),
      ),
    );
  }

  function resultText(): { title: string; mood: Mood } {
    if (state.resigned) return { title: 'Hai abbandonato', mood: 'happy' };
    if (game.isCheckmate()) return game.turn() === me ? { title: 'Scacco matto: questa volta ha vinto lui', mood: 'oops' } : { title: 'Scacco matto, hai vinto!', mood: 'cheer' };
    if (game.isStalemate()) return { title: 'Patta per stallo', mood: 'happy' };
    return { title: 'Patta', mood: 'happy' };
  }

  async function finish() {
    const current = token;
    board.show(game.fen(), plies.at(-1)?.uci);
    const { title, mood } = resultText();
    render(coach(mood, title, h('p', {}, 'Preparo il riepilogo…')));
    try {
      for (let i = state.bookPlies; i < plies.length; i++) await gradePly(i);
    } catch {
      // Without the engine the summary shows only the moves already graded.
    }
    if (current !== token || disposed) return;
    showEval(plies.at(-1)?.cp);

    const graded = plies.map((ply, index) => ({ ply, index })).filter(({ ply }) => ply.grade);
    const mine = graded.filter(({ index }) => isMine(index));
    const lossesOf = (list: typeof graded) => list.map(({ ply }) => ply.loss ?? 0);
    const worst = mine.filter(({ ply }) => isError(ply.grade!)).sort((a, b) => b.ply.loss! - a.ply.loss!).slice(0, 3).sort((a, b) => a.index - b.index);
    const counts = (Object.keys(GRADES) as Grade[]).map((grade) => {
      const count = mine.filter(({ ply }) => ply.grade === grade).length;
      return h('li', { style: `--grade: ${GRADES[grade].colour}`, class: count ? '' : 'none' }, h('b', {}, GRADES[grade].symbol), h('span', {}, GRADES[grade].label), h('strong', {}, String(count)));
    });

    render(
      coach(mood, title, h('p', {}, worst.length ? 'Ecco i momenti in cui la partita poteva cambiare. Toccali per rivederli.' : mine.length ? 
        state.resigned ? 'Fin qui non avevi fatto errori seri.' : 'Nessun errore serio: gran bella partita!' : 'Partita troppo breve per un giudizio.')),
      mine.length
        ? h('div', { class: 'accuracy' }, h('div', {}, h('strong', {}, `${accuracy(lossesOf(mine))}%`), h('span', { class: 'muted' }, 'La tua precisione')), h('div', {}, h('strong', {}, `${accuracy(lossesOf(graded.filter(({ index }) => !isMine(index))))}%`), h('span', { class: 'muted' }, 'Avversario')))
        : '',
      worst.length
        ? h('div', { class: 'moments' }, h('h3', {}, 'Momenti chiave'), ...worst.map(({ ply, index }) => h('button', { type: 'button', class: 'moment', onclick: () => showReview(index) }, h('b', { style: `--grade: ${GRADES[ply.grade!].colour}` }, GRADES[ply.grade!].symbol), h('span', {}, `Mossa ${Math.floor(index / 2) + 1}: ${ply.san}`), ply.best?.[0] && h('span', { class: 'muted' }, `meglio ${sanOf(ply.before, ply.best[0])}`))))
        : '',
      mine.length ? h('ul', { class: 'counts' }, ...counts) : '',
      moveList(),
      actions(primary('Nuova partita', restart), plies.length > 0 && button('Rivedi', () => showReview(0))),
    );
  }

  showEval(plies.at(-1)?.cp ?? 0);
  next();
  return () => {
    disposed = true;
    removeEnter();
    board.destroy();
  };
}
