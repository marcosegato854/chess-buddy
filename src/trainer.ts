import { Chess } from 'chess.js';
import { winChance } from './analysis.ts';
import { arrow, circle } from './board.ts';
import { h, primary, tool } from './dom.ts';
import { evaluate } from './engine.ts';
import { describeMove, moveProblems, openingProblems } from './explain.ts';
import { playUci, uciOf } from './moves.ts';
import { dueLines, exploreUrl, nextStep, practiceUrl, trainUrl, type TrainMode } from './openings-view.ts';
import { alternativesAt, isPlayerMove, lineMoves, noteAt, type Line, type Opening } from './openings.ts';
import { coach, type Mood } from './panda.ts';
import { lineKey, loadProgress, review, saveProgress } from './progress.ts';
import { BoardScreen, numbered } from './screen.ts';

const START = new Chess().fen();
const REPLY_DELAY = 900;
/** Below this loss of win probability a different move is a matter of taste. */
const SMALL_LOSS = 4;

const link = (url: string, label: string, className = '') => h('a', { class: `button ${className}`, href: url }, label);

/** Walks through a line: guided ('impara') or from memory ('memoria'). */
export function trainScreen(root: HTMLElement, opening: Opening, line: Line, mode: TrainMode): () => void {
  const guided = mode === 'impara';
  const screen = new BoardScreen(root, {
    title: line.name,
    back: `#/aperture/${opening.id}`,
    side: opening.side,
    status: [h('span', { class: 'score' }, guided ? 'Guidata' : 'A memoria')],
  });
  const { board } = screen;
  const bar = h('i', {});
  screen.above.append(h('div', { class: 'progress' }, bar));
  const moves = lineMoves(line);
  const game = new Chess();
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

  /**
   * Shows the moves so far and returns a function that looks at one of them:
   * the lesson stops there until `resume` is called.
   */
  function drawStrip(resume: () => void, active = game.history().length - 1): (index: number) => void {
    const played = history();
    const look = (index: number) => {
      clearTimeout(timer);
      if (index === played.length - 1) {
        resume();
        return;
      }
      const move = played[index];
      board.show(move?.after ?? START, move && uciOf(move));
      screen.say(coach('happy', move?.san ?? 'Si parte da qui', h('p', {}, move ? explain(index) || 'Una mossa naturale di sviluppo.' : 'La posizione iniziale.')));
      screen.actions(
        primary('Torna alla linea', resume),
        tool('back', 'Indietro', () => look(index - 1), index < 0),
        tool('next', 'Avanti', () => look(index + 1)),
      );
      drawStrip(resume, index);
    };
    screen.strip(numbered(START, played.map((move) => move.san)).map((label) => ({ label })), active, look);
    return look;
  }

  function opponentNote() {
    const index = game.history().length - 1;
    if (index < 0 || isPlayerMove(opening, index)) return '';
    const text = explain(index);
    return h('p', { class: 'their-move' }, `${opponent} ha giocato `, h('strong', {}, moves[index]!), text ? `. ${text}` : '.');
  }

  function advance() {
    const index = game.history().length;
    bar.style.width = `${(index / moves.length) * 100}%`;
    if (index === moves.length) return finish();
    if (isPlayerMove(opening, index)) return ask(index);
    board.show(game.fen(), lastMove());
    if (index === 0) screen.say(coach('happy', `Giochi col ${opening.side === 'white' ? 'Bianco' : 'Nero'}`, h('p', {}, 'Vediamo come inizia l’avversario…')));
    else screen.say(coach('cheer', `${moves[index - 1]}!`, h('p', {}, explain(index - 1))));
    screen.actions(h('p', { class: 'waiting' }, `${opponent} risponde…`));
    drawStrip(advance);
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
      screen.say(coach(mood, title, ...bubble), whyNot);
      const look = drawStrip(start);
      screen.actions(
        tool('back', 'Indietro', () => look(index - 2), index === 0),
        guided ? '' : tool('hint', 'Aiuto', help),
        tool('explore', 'Esplora', exploreUrl(opening, line, index)),
        tool('restart', 'Da capo', restart, index === 0),
      );
    };

    const start = () => {
      if (guided) listen('happy', `Gioca ${moves[index]}`, [h('p', {}, noteAt(opening, line, index + 1) ?? ''), opponentNote()]);
      else listen('think', 'Cosa giochi?', [opponentNote() || h('p', {}, 'Ricordi la prima mossa? Se sei in dubbio, tocca Aiuto.')]);
    };

    function help() {
      misses++;
      mistakes++;
      if (misses > 1) listen('think', `La mossa è ${moves[index]}`, [h('p', {}, noteAt(opening, line, index + 1) ?? '')]);
      else listen('think', 'Muovi questo pezzo', [h('p', {}, 'Ora ti ricordi dove va?')]);
    }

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

    const buttons: Node[] = [];
    if (guided) buttons.push(link(trainUrl(opening, line, 'memoria'), 'Ora a memoria', 'primary'));
    else if (mistakes) buttons.push(primary('Riprova', restart));
    else {
      const due = dueLines(progress)[0];
      const next = nextStep(opening, progress);
      if (due) buttons.push(link(trainUrl(due.opening, due.line, 'memoria'), 'Altro ripasso', 'primary'));
      else if (next.mode === 'impara') buttons.push(link(trainUrl(opening, next.line, 'impara'), 'Prossima linea', 'primary'));
      else buttons.push(link(`#/aperture/${opening.id}`, 'Alle linee', 'primary'));
    }
    if (!game.isGameOver()) {
      buttons.push(tool('board', 'Gioca', practiceUrl(opening, line)));
      buttons.push(tool('explore', 'Esplora', exploreUrl(opening, line)));
    }
    buttons.push(tool('restart', 'Da capo', restart));

    const title = guided ? 'Linea completata!' : mistakes ? `${mistakes} ${mistakes === 1 ? 'errore' : 'errori'}: ci siamo quasi` : 'Perfetta, a memoria!';
    const outro = guided
      ? 'Ora prova a rigiocarla senza aiuti: è così che si fissa.'
      : mistakes ? 'La rivediamo domani. Se vuoi, riprovala subito.' : 'Te la riproporrò tra qualche giorno, per non dimenticarla.';
    const summary = () => {
      board.show(game.fen(), lastMove());
      screen.say(
        coach(mistakes ? 'happy' : 'cheer', title, h('p', {}, explain(moves.length - 1)), h('p', {}, outro)),
        h('div', { class: 'lesson' }, h('h3', {}, 'E da qui in poi?'), h('ul', {}, ...opening.plan.map((idea) => h('li', {}, idea)))),
      );
      drawStrip(summary);
      screen.actions(...buttons);
    };
    summary();
  }

  function restart() {
    clearTimeout(timer);
    game.reset();
    mistakes = 0;
    advance();
  }

  advance();
  return () => {
    disposed = true;
    clearTimeout(timer);
    screen.destroy();
  };
}
