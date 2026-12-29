import { Chess } from 'chess.js';
import { assess, betterMove, EvalBar, explainPly, gradeShapes, gradeTitle, moodFor, plyOf, type Ply } from './assessment.ts';
import { arrow, circle } from './board.ts';
import { loadBook } from './book.ts';
import { button, h, primary, tool } from './dom.ts';
import { analyse, evaluate } from './engine.ts';
import { describeMove, explainGood } from './explain.ts';
import { exploreScreen } from './explore-view.ts';
import { BOTS, loadGame, replay, saveGame, START, type GameState, type Slot } from './game-state.ts';
import { isError, pickMove } from './grading.ts';
import { playUci, sanOf } from './moves.ts';
import { lineMoves, type Line, type Opening } from './openings.ts';
import { coach, type Mood } from './panda.ts';
import { describeOutcome, outcomeFor } from './pgn.ts';
import { gameReport, turningPoints, type ReportOptions } from './report.ts';
import { BoardScreen, numbered } from './screen.ts';

const MIN_BOT_DELAY = 600;

export type GameSource = Slot | { opening: Opening; line: Line };

/**
 * Plays the saved game, reviews the imported one, or plays on from an opening line
 * (which is not saved). Returns null when there is nothing to show.
 */
export function gameScreen(root: HTMLElement, source: GameSource): (() => void) | null {
  const slot = typeof source === 'string' ? source : null;
  const state = typeof source === 'string' ? loadGame(source) : fromLine(source.opening, source.line);
  if (!state) return null;

  let cleanup = () => {};
  const back = typeof source === 'string' ? (source === 'analysis' ? '#/analisi' : '#/partita') : `#/aperture/${source.opening.id}`;
  const open = (current: GameState) => {
    cleanup();
    cleanup = playGame(root, current, {
      back,
      slot,
      restart: () => {
        if (typeof source !== 'string') open(fromLine(source.opening, source.line));
        else {
          if (source === 'game') saveGame('game', null);
          location.hash = back;
        }
      },
      explore: (at, attempt) => {
        cleanup();
        cleanup = exploreScreen(root, {
          title: 'Prova mosse',
          back: () => open(current),
          exitLabel: current.imported ? 'All’analisi' : 'Alla partita',
          side: current.side,
          fen: current.start ?? START,
          moves: current.plies.map((ply) => ply.uci),
          at,
          attempt,
        });
      },
    });
  };
  open(state);
  return () => cleanup();
}

function fromLine(opening: Opening, line: Line): GameState {
  const game = new Chess();
  for (const san of lineMoves(line)) game.move(san);
  const plies = game.history({ verbose: true }).map(plyOf);
  return { level: 'medium', side: opening.side, coaching: true, bookPlies: plies.length, plies };
}

interface GameLinks {
  back: string;
  /** Where the game is saved; null when it is not. */
  slot: Slot | null;
  restart: () => void;
  /** Opens the free board after `at` half-moves, optionally trying a move. */
  explore: (at: number, attempt?: string) => void;
}

function playGame(root: HTMLElement, state: GameState, links: GameLinks): () => void {
  const { plies, imported } = state;
  const bot = BOTS[state.level];
  const start = state.start ?? START;
  const me = state.side === 'white' ? 'w' : 'b';
  const screen = new BoardScreen(root, {
    title: imported ? `${imported.white} – ${imported.black}` : `Partita · ${bot.label}`,
    back: links.back,
    side: state.side,
  });
  const { board } = screen;
  const evalBar = new EvalBar();
  evalBar.turn(state.side);
  screen.above.append(evalBar.element);
  const game = replay(state);

  /** Changes whenever the position does, so that late engine answers are dropped. */
  let token = 0;
  let disposed = false;
  /** On phones the summary covers the board: at the end of a game it waits to be asked. */
  let reportOpen = imported !== undefined;
  /** Goes back to the live game after looking at an earlier move. */
  let resume = next;

  const isMine = (index: number) => plies[index]?.before.split(' ')[1] === me;
  const isOver = () => imported !== undefined || state.resigned === true || game.isGameOver();
  const save = () => links.slot && saveGame(links.slot, state);
  const report: ReportOptions = {
    plies,
    isMine,
    names: imported
      ? { mine: state.side === 'white' ? imported.white : imported.black, theirs: state.side === 'white' ? imported.black : imported.white }
      : { mine: 'Tu', theirs: bot.label },
    select: showReview,
  };

  async function grade(ply: Ply) {
    const known = ply.grade;
    await assess(ply);
    if (!known) save();
    return ply;
  }

  function drawStrip(active = plies.length - 1) {
    const labels = numbered(start, plies.map((ply) => ply.san));
    screen.strip(
      plies.map((ply, i) => ({ label: labels[i]!, grade: ply.grade })),
      active,
      (i) => (i === plies.length - 1 && !isOver() ? resume() : showReview(i)),
    );
  }

  const speak = (ply: Ply, ...more: (Node | string)[]) => {
    const theirs = !isMine(plies.indexOf(ply));
    const mood = theirs && ply.grade ? (isError(ply.grade) ? 'cheer' : 'think') : moodFor(ply.grade);
    const speech = coach(mood, '', h('p', {}, explainPly(ply, game, theirs)), ...more);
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
        if (!more.length) {
          let tip = 'Occupa il centro, sviluppa i pezzi e arrocca presto.';
          if (plies.length) tip = 'L’apertura è finita: ora tocca alle tue idee.';
          else if (start !== START) tip = 'Guarda prima scacchi, catture e minacce.';
          more.push(h('p', {}, tip));
        }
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
    const current = ++token;
    screen.layout('report', false);
    const ply = plies[index];
    board.askMove(ply?.after ?? start, (uci) => links.explore(index + 1, uci), ply?.uci);

    const describe = () => {
      if (!ply) {
        screen.say(coach('happy', 'La posizione iniziale', h('p', {}, 'Vai avanti per rivedere la partita mossa per mossa.')));
      } else {
        const best = ply.best?.[0];
        board.arrows([...gradeShapes(ply), ...(best && ply.grade !== 'best' ? [arrow(best, 'green')] : [])]);
        evalBar.show(ply.cp, me);
        const better = betterMove(ply, !isMine(index));
        screen.say(speak(ply, better ? h('p', { class: 'better' }, better) : ''), h('p', { class: 'muted' }, 'Muovi un pezzo per provare una variante da qui.'));
      }
      drawStrip(index);
    };
    describe();
    if (ply && !ply.grade && index >= state.bookPlies) {
      void grade(ply).then(() => {
        if (current === token && !disposed) describe();
      }, () => {});
    }
    screen.actions(
      primary(isOver() ? 'Riepilogo' : 'Alla partita', () => resume()),
      tool('back', 'Indietro', () => showReview(index - 1), index < 0),
      tool('next', 'Avanti', () => showReview(index + 1), index >= plies.length - 1),
      tool('explore', 'Prova', () => links.explore(index + 1)),
    );
  }

  function resultText(): { title: string; mood: Mood } {
    if (imported) {
      const outcome = outcomeFor(imported, state.side);
      const ending = imported.termination || (game.isCheckmate() ? 'checkmate' : '');
      return { title: describeOutcome({ ...imported, termination: ending }, state.side), mood: outcome === 'win' ? 'cheer' : outcome === 'loss' ? 'oops' : 'happy' };
    }
    if (state.resigned) return { title: 'Hai abbandonato', mood: 'happy' };
    if (game.isCheckmate()) return game.turn() === me ? { title: 'Scacco matto: questa volta ha vinto lui', mood: 'oops' } : { title: 'Scacco matto, hai vinto!', mood: 'cheer' };
    return { title: game.isStalemate() ? 'Patta per stallo' : 'Patta', mood: 'happy' };
  }

  /** The last named position of the game. */
  async function openingName(): Promise<string> {
    if (start !== START) return '';
    const book = await loadBook().catch(() => null);
    return plies.map((ply) => book?.name(ply.after) ?? '').findLast(Boolean) ?? '';
  }

  async function finish() {
    resume = () => {
      reportOpen = true;
      void finish();
    };
    const current = ++token;
    const { title, mood } = resultText();
    const toGrade = plies.slice(state.bookPlies);
    const isCurrent = () => current === token && !disposed;
    board.show(game.fen(), plies.at(-1)?.uci);
    drawStrip();

    if (toGrade.some((ply) => !ply.grade)) {
      const bar = h('i', {});
      const counter = h('p', {}, '');
      screen.say(coach('think', imported ? 'Studio la partita…' : title, counter, h('div', { class: 'progress' }, bar)));
      screen.actions(h('p', { class: 'waiting' }, 'Intanto puoi già scorrere le mosse'));
      try {
        for (const [i, ply] of toGrade.entries()) {
          if (disposed) return;
          const known = ply.grade;
          await grade(ply);
          if (!isCurrent() || known) continue;
          counter.textContent = `Do un voto a ogni mossa: ${i + 1} di ${toGrade.length}`;
          bar.style.width = `${((i + 1) / toGrade.length) * 100}%`;
          drawStrip();
        }
      } catch {
        // Without the engine the summary shows only the moves already graded.
      }
    }
    const opening = await openingName();
    if (!isCurrent()) return;
    evalBar.show(plies.at(-1)?.cp, me);

    let comment = 'Partita troppo breve per un giudizio.';
    if (turningPoints(report).length) comment = 'Ecco i momenti in cui la partita poteva cambiare: toccali per rivederli.';
    else if (plies.some((ply, i) => ply.grade && isMine(i))) comment = state.resigned ? 'Fin qui non avevi fatto errori seri.' : 'Nessun errore serio: gran bella partita!';

    screen.say(coach(mood, title, h('p', {}, comment), opening && h('p', { class: 'muted' }, opening)), ...gameReport(report));
    drawStrip();
    screen.layout('report', reportOpen);
    const summary = button('Riepilogo', resume, 'phone-only');
    screen.actions(
      imported ? primary('Rivedi le mosse', () => showReview(0)) : primary('Nuova partita', links.restart),
      imported ? button('Altra partita', links.restart) : '',
      !imported && !reportOpen && summary,
      !imported && plies.length > 0 && button('Rivedi', () => showReview(0)),
    );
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
