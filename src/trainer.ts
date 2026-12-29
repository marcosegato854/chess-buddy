import { Chess } from 'chess.js';
import { winChance } from './analysis.ts';
import { arrow, BoardView, circle } from './board.ts';
import { actions, button, gameLayout, h, onEnter, primary } from './dom.ts';
import { evaluate } from './engine.ts';
import { describeMove, moveProblems, openingProblems } from './explain.ts';
import { playUci, uciOf } from './moves.ts';
import { dueLines, nextStep, practiceUrl, trainUrl, type TrainMode } from './openings-view.ts';
import { alternativesAt, isPlayerMove, lineMoves, noteAt, type Line, type Opening } from './openings.ts';
import { coach, type Mood } from './panda.ts';
import { lineKey, loadProgress, review, saveProgress } from './progress.ts';

const REPLY_DELAY = 900;
/** Below this loss of win probability a different move is a matter of taste. */
const SMALL_LOSS = 4;

const link = (url: string, label: string, className = '') => h('a', { class: `button ${className}`, href: url }, label);

/** Walks through a line: guided ('impara') or from memory ('memoria'). */
export function trainScreen(root: HTMLElement, opening: Opening, line: Line, mode: TrainMode): () => void {
  const counter = h('span', { class: 'score' });
  const { board: boardElement, aboveBoard, panel } = gameLayout(root, opening.name, `#/aperture/${opening.id}`, counter);
  const bar = h('i', {});
  aboveBoard.append(h('div', { class: 'progress' }, bar));
  const removeEnter = onEnter(root);
  const board = new BoardView(boardElement, opening.side);
  const moves = lineMoves(line);
  const game = new Chess();
  const guided = mode === 'impara';
  const opponent = opening.side === 'white' ? 'Il Nero' : 'Il Bianco';
  let mistakes = 0;
  let timer = 0;
  let disposed = false;

  const history = () => game.history({ verbose: true });
  const lastMove = () => {
    const last = history().at(-1);
    return last && uciOf(last);
  };

  /** Explanation of the move number `index` of the line. */
  const explain = (index: number) => {
    const move = history()[index];
    return noteAt(opening, line, index + 1) ?? (move ? describeMove(move.before, uciOf(move)) : '');
  };

  function historyStrip(resume: () => void) {
    const played = history();
    if (!played.length) return '';
    return h(
      'div',
      { class: 'line' },
      h('span', { class: 'line-label' }, 'Le mosse fin qui: toccale per rivederle'),
      h(
        'div',
        { class: 'chips scroll' },
        ...played.map((move, i) =>
          h('button', {
            type: 'button',
            class: 'chip small',
            onclick: () => {
              board.show(move.after, uciOf(move));
              render('happy', move.san, [h('p', {}, explain(i) || 'Una mossa naturale di sviluppo.')], [], [primary('Torna alla linea', resume)]);
            },
          }, i % 2 ? move.san : `${i / 2 + 1}. ${move.san}`),
        ),
      ),
    );
  }

  function opponentNote() {
    const index = game.history().length - 1;
    if (index < 0 || isPlayerMove(opening, index)) return '';
    const text = explain(index);
    return h('p', { class: 'their-move' }, `${opponent} ha giocato `, h('strong', {}, moves[index]!), text ? `. ${text}` : '.');
  }

  function render(mood: Mood, title: string, bubble: (Node | string)[], body: (Node | string)[], buttons: Node[] = []) {
    const done = game.history().length;
    counter.textContent = `${line.name} · ${guided ? 'guidata' : 'a memoria'}`;
    bar.style.width = `${(done / moves.length) * 100}%`;
    panel.replaceChildren(coach(mood, title, ...bubble), ...body, actions(...buttons));
    const strip = panel.querySelector('.chips.scroll');
    if (strip) strip.scrollLeft = strip.scrollWidth;
  }

  function advance() {
    const index = game.history().length;
    if (index === moves.length) return finish();
    if (isPlayerMove(opening, index)) return ask(index);
    board.show(game.fen(), lastMove());
    if (index === 0) render('happy', `Giochi col ${opening.side === 'white' ? 'Bianco' : 'Nero'}`, [h('p', {}, 'Vediamo come inizia l’avversario…')], []);
    else render('cheer', `${moves[index - 1]}!`, [h('p', {}, explain(index - 1))], []);
    timer = window.setTimeout(() => {
      game.move(moves[index]!);
      advance();
    }, REPLY_DELAY);
  }

  function ask(index: number) {
    const expected = uciOf(new Chess(game.fen()).move(moves[index]!));
    const alternatives = alternativesAt(opening, moves.slice(0, index));
    let misses = 0;

    const listen = (mood: Mood, title: string, bubble: (Node | string)[]) => {
      board.askMove(game.fen(), (uci) => void answer(uci), lastMove());
      if (guided || misses > 1) board.arrows([arrow(expected, 'green')]);
      else if (misses === 1) board.arrows([circle(expected.slice(0, 2), 'yellow')]);
      const whyNot = guided && alternatives.length
        ? h('details', { class: 'tip' }, h('summary', {}, 'Perché non un’altra mossa?'), h('ul', {}, ...alternatives.map((a) => h('li', {}, h('strong', {}, a.move), ` ${a.why}`))))
        : '';
      render(mood, title, bubble, [whyNot, historyStrip(start)]);
    };

    const start = () => {
      if (guided) listen('happy', `Gioca ${moves[index]}`, [opponentNote(), h('p', {}, noteAt(opening, line, index + 1) ?? '')]);
      else listen('think', 'Cosa giochi?', [opponentNote()]);
    };

    async function answer(uci: string) {
      if (uci === expected) {
        playUci(game, uci);
        advance();
        return;
      }
      const attempt = new Chess(game.fen());
      const move = playUci(attempt, uci);
      const begin = [...moves.slice(0, index), move.san].join(' ');
      const sibling = opening.lines.find((other) => `${other.moves} `.startsWith(`${begin} `));
      if (sibling) {
        listen('happy', 'Bella, ma è un’altra linea', [h('p', {}, `${move.san} fa parte di "${sibling.name}". Qui cerchiamo l’altra strada.`)]);
        return;
      }
      misses++;
      mistakes++;
      const known = alternatives.find((a) => a.move === move.san);
      const problems = [...moveProblems(game.fen(), uci), ...openingProblems(history(), move)];
      const reason = known?.why ?? (problems[0] ? `${move.san} ${problems[0]}.` : `${move.san} non è la mossa di questa linea.`);
      const verdict = h('p', { class: 'muted' }, '');
      const nudge = misses > 1 || guided ? `La mossa è ${moves[index]}.` : 'Ti ho cerchiato il pezzo giusto: riprova!';
      listen('oops', 'Non questa', [h('p', {}, reason), h('p', {}, nudge), verdict]);
      if (known) return;

      const [best, reply] = await Promise.all([evaluate(game.fen()), evaluate(attempt.fen())]).catch(() => [null, null]);
      if (disposed || !verdict.isConnected || !best) return;
      const loss = winChance(best.cp) - winChance(reply ? -reply.cp : 0);
      verdict.textContent = loss < SMALL_LOSS
        ? 'Per Stockfish è comunque giocabile: semplicemente non è il piano che stiamo imparando.'
        : 'Anche per Stockfish è nettamente peggiore.';
    }
    start();
  }

  function finish() {
    const progress = loadProgress();
    const key = lineKey(opening.id, line.id);
    progress[key] = review(progress[key], guided ? 'studied' : mistakes ? 'mistakes' : 'clean', Date.now());
    saveProgress(progress);
    board.show(game.fen(), lastMove());

    const buttons: Node[] = [];
    if (guided) buttons.push(link(trainUrl(opening, line, 'memoria'), 'Ora a memoria', 'primary'));
    else if (mistakes) buttons.push(primary('Riprova la linea', restart));
    else {
      const due = dueLines(progress)[0];
      const next = nextStep(opening, progress);
      if (due) buttons.push(link(trainUrl(due.opening, due.line, 'memoria'), 'Prossimo ripasso', 'primary'));
      else if (next.mode === 'impara') buttons.push(link(trainUrl(opening, next.line, 'impara'), `Impara: ${next.line.name}`, 'primary'));
      else buttons.push(link(`#/aperture/${opening.id}`, 'Torna alle linee', 'primary'));
    }
    if (!game.isGameOver()) buttons.push(link(practiceUrl(opening, line), 'Continua la partita'));
    if (guided) buttons.push(button('Rivedi da capo', restart));

    const title = guided ? 'Linea completata!' : mistakes ? `${mistakes} ${mistakes === 1 ? 'errore' : 'errori'}: ci siamo quasi` : 'Perfetta, a memoria!';
    const outro = guided
      ? 'Ora prova a rigiocarla senza aiuti: è così che si fissa.'
      : mistakes ? 'La rivediamo domani. Se vuoi, riprovala subito.' : 'Te la riproporrò tra qualche giorno, per non dimenticarla.';
    const resume = () => summary();
    const summary = () => {
      board.show(game.fen(), lastMove());
      render(mistakes ? 'happy' : 'cheer', title, [h('p', {}, explain(moves.length - 1)), h('p', {}, outro)], [
        h('div', { class: 'lesson' }, h('h3', {}, 'E da qui in poi?'), h('ul', {}, ...opening.plan.map((idea) => h('li', {}, idea)))),
        historyStrip(resume),
      ], buttons);
    };
    summary();
  }

  function restart() {
    game.reset();
    mistakes = 0;
    advance();
  }

  advance();
  return () => {
    disposed = true;
    clearTimeout(timer);
    removeEnter();
    board.destroy();
  };
}
