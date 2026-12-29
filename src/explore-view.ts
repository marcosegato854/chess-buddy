/** Free board: both sides move, every variation is kept, theory and engine comment on it. */
import { Chess } from 'chess.js';
import { assess, betterMove, EvalBar, explainPly, formatCp, gradeShapes, moodFor, plyOf, type Ply } from './assessment.ts';
import { arrow, type Side } from './board.ts';
import { loadBook, type Book } from './book.ts';
import { button, h, primary, tool } from './dom.ts';
import { candidates } from './engine.ts';
import { describeMove } from './explain.ts';
import { GRADES, isError } from './grading.ts';
import { playUci, sanOf } from './moves.ts';
import { coach } from './panda.ts';
import { BoardScreen, numbered } from './screen.ts';
import type { ScoredMove } from './uci.ts';

const START = new Chess().fen();
const SAVE_KEY = 'chess-buddy:explore';
const MAX_THEORY = 4;
/** Waits this long before asking the engine, so that skimming moves stays smooth. */
const SETTLE_MS = 120;

interface Position {
  fen: string;
  ply: Ply | null;
  parent: Position | null;
  children: Position[];
  /** The child visited last: the one the forward arrow follows. */
  next: Position | null;
}

type SavedTree = [uci: string, children: SavedTree[]];

interface Saved {
  fen?: string;
  side: Side;
  tree: SavedTree;
  path: string[];
}

function loadSaved(): Saved | null {
  try {
    return JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as Saved | null;
  } catch {
    return null;
  }
}

export interface ExploreOptions {
  title: string;
  back: string | (() => void);
  side: Side;
  fen?: string;
  /** Moves already on the board, in UCI. */
  moves?: string[];
  /** How many of them are played at the start; all by default. */
  at?: number;
  /** A first move to try from there. */
  attempt?: string | undefined;
  /** Text of the main button that leaves the board, when it was opened from a game. */
  exitLabel?: string;
  /** Keep the variations on the device. */
  persistent?: boolean;
}

let showHelp = true;

export function exploreScreen(root: HTMLElement, options: ExploreOptions): () => void {
  const screen = new BoardScreen(root, options);
  const evalBar = new EvalBar();
  screen.above.append(evalBar.element);
  const saved = options.persistent ? loadSaved() : null;
  /** A new position replaces the variations kept from another one. */
  const kept = saved && (!options.fen || options.fen === saved.fen) ? saved : null;
  const start: Position = { fen: options.fen ?? kept?.fen ?? START, ply: null, parent: null, children: [], next: null };
  let current = start;
  let side = options.side;
  let book: Book | null = null;
  let timer = 0;
  let disposed = false;

  function add(parent: Position, uci: string): Position {
    let child = parent.children.find((c) => c.ply!.uci === uci);
    if (!child) {
      const ply = plyOf(playUci(new Chess(parent.fen), uci));
      child = { fen: ply.after, ply, parent, children: [], next: null };
      parent.children.push(child);
    }
    parent.next = child;
    return child;
  }

  const pathTo = (position: Position): Position[] => {
    const path: Position[] = [];
    for (let p: Position | null = position; p?.parent; p = p.parent) path.unshift(p);
    return path;
  };

  const gameTo = (position: Position) => {
    const game = new Chess(start.fen);
    for (const { ply } of pathTo(position)) playUci(game, ply!.uci);
    return game;
  };

  /** The last known name along the path, since not every position has its own. */
  const openingName = (position: Position) => {
    if (!book || start.fen !== START) return '';
    for (let p: Position | null = position; p; p = p.parent) {
      const name = book.name(p.fen);
      if (name) return name;
    }
    return '';
  };

  function save() {
    if (!options.persistent) return;
    const pack = (position: Position): SavedTree => [position.ply?.uci ?? '', position.children.map(pack)];
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ fen: start.fen, side, tree: pack(start), path: pathTo(current).map((p) => p.ply!.uci) } satisfies Saved));
    } catch {
      // Storage unavailable: the variations last until the page is closed.
    }
  }

  function restore() {
    if (!kept) return;
    try {
      const unpack = (parent: Position, children: SavedTree[]) => children.forEach(([uci, rest]) => unpack(add(parent, uci), rest));
      unpack(start, kept.tree[1]);
      current = kept.path.reduce(add, start);
      side = kept.side === 'black' ? 'black' : 'white';
      screen.board.orient(side);
      evalBar.turn(side);
    } catch {
      start.children = [];
      start.next = null;
      current = start;
    }
  }

  function go(position: Position) {
    current = position;
    if (position.parent) position.parent.next = position;
    save();
    render();
  }

  const play = (uci: string) => go(add(current, uci));

  function option(uci: string, name: string, cp?: number, best = false) {
    return h(
      'button',
      { type: 'button', class: `option ${best ? 'best' : ''}`, onclick: () => play(uci) },
      h('span', { class: 'option-head' }, h('strong', {}, sanOf(current.fen, uci)), h('span', { class: 'option-cp' }, cp === undefined ? 'teoria' : formatCp(cp))),
      h('span', { class: 'option-text' }, name && h('b', {}, name), h('span', {}, describeMove(current.fen, uci) || 'Mossa tranquilla.')),
    );
  }

  /** The best moves for the engine, then the other known ones. */
  function ideas(engine: ScoredMove[] | null) {
    const white = current.fen.split(' ')[1] === 'w';
    const theory = book && start.fen === START ? book.moves(current.fen) : [];
    const known = openingName(current);
    const nameOf = (uci: string) => {
      const name = theory.find((move) => move.uci === uci)?.name ?? '';
      if (name.endsWith('Normal Variation')) return '';
      const family = `${known.split(': ')[0]}: `;
      return name === known ? '' : known && name.startsWith(family) ? name.slice(family.length) : name;
    };
    const others = theory.filter((move) => !engine?.some((e) => e.move === move.uci)).slice(0, MAX_THEORY);
    return h(
      'section',
      { class: 'ideas' },
      h(
        'div',
        { class: 'ideas-head' },
        h('h3', {}, !showHelp ? 'Idee nascoste: prova a trovarle tu' : engine ? `Le idee migliori per il ${white ? 'Bianco' : 'Nero'}` : 'Stockfish sta guardando…'),
        h('button', { type: 'button', class: 'text-button', onclick: toggleHelp }, showHelp ? 'Nascondi' : 'Mostra'),
      ),
      showHelp && h(
        'div',
        { class: 'options' },
        ...(engine ?? []).map(({ move, cp }, i) => option(move, nameOf(move), white ? cp : -cp, i === 0)),
        ...(engine ? others.map((move) => option(move.uci, nameOf(move.uci))) : []),
      ),
    );
  }

  function draw(engine: ScoredMove[] | null) {
    const { ply } = current;
    const game = gameTo(current);
    const name = openingName(current) || options.title;
    const grade = ply?.grade && GRADES[ply.grade];

    const bubble: (Node | string)[] = [];
    if (!ply && start.fen !== START) bubble.push(h('p', {}, 'Questa è la posizione di partenza. Muovi entrambi i colori e guarda come cambia la barra.'));
    else if (!ply) bubble.push(h('p', {}, 'Muovi sia il Bianco sia il Nero. Torna indietro e prova un’altra mossa: le varianti restano tutte qui.'));
    else if (ply.grade) {
      const text = explainPly(ply, game);
      bubble.push(h('p', {}, text.startsWith(ply.san) ? '' : h('strong', {}, `${ply.san} `), text));
      const better = betterMove(ply);
      if (better && ply.grade !== 'great') bubble.push(h('p', { class: 'better' }, better));
    }

    const over = game.isCheckmate() ? 'Scacco matto.' : game.isGameOver() ? 'La partita finisce patta.' : '';
    const variants = current.children.length > 1
      ? h('section', { class: 'variants' }, h('h3', {}, 'Varianti già provate da qui'), h('div', { class: 'moves' }, ...current.children.map((child) => h('button', { type: 'button', class: 'chip', onclick: () => go(child) }, child.ply!.san))))
      : '';
    screen.heading(name, grade && h('span', { class: 'pill graded', style: `--grade: ${grade.colour}` }, `${ply!.san} · ${grade.label}`));
    screen.say(
      over ? h('p', {}, over) : ideas(engine),
      variants,
      bubble.length ? coach(moodFor(ply ? ply.grade : 'good'), '', ...bubble) : '',
    );

    const best = engine?.[0]?.move;
    const refutation = ply?.grade && isError(ply.grade);
    screen.board.arrows([
      ...(ply ? gradeShapes(ply) : []),
      ...(showHelp && best ? [arrow(best, refutation ? 'red' : 'green')] : []),
    ]);
  }

  function render() {
    const position = current;
    screen.board.askMove(position.fen, play, position.ply?.uci);

    drawStrip();
    screen.actions(
      options.exitLabel && typeof options.back === 'function' ? primary(options.exitLabel, options.back) : '',
      tool('back', 'Indietro', () => go(position.parent!), !position.parent),
      tool('next', 'Avanti', () => go(position.next!), !position.next),
      options.exitLabel ? '' : tool('edit', 'Componi', `#/componi/${encodeURIComponent(position.fen)}`),
      options.exitLabel ? '' : tool('flip', 'Gira', () => {
        side = side === 'white' ? 'black' : 'white';
        screen.board.orient(side);
        evalBar.turn(side);
        save();
      }),
      options.exitLabel ? '' : tool('restart', 'Da capo', askReset, !start.children.length && start.fen === START),
    );
    draw(null);

    clearTimeout(timer);
    timer = window.setTimeout(() => void study(position), SETTLE_MS);
  }

  async function study(position: Position) {
    try {
      const engine = new Chess(position.fen).isGameOver() ? [] : await candidates(position.fen);
      const known = position.ply?.grade;
      if (position.ply) await assess(position.ply);
      if (disposed || position !== current) return;
      const white = position.fen.split(' ')[1] === 'w';
      evalBar.show(position.ply?.cp ?? (engine[0] && (white ? engine[0].cp : -engine[0].cp)));
      if (position.ply && !known) drawStrip();
      draw(engine);
    } catch {
      if (!disposed && position === current) screen.say(coach('oops', 'Stockfish non risponde', h('p', {}, 'Puoi continuare a muovere i pezzi, ma senza consigli.')));
    }
  }

  function drawStrip() {
    const line = pathTo(current);
    const active = line.length - 1;
    for (let p = current.next; p; p = p.next) line.push(p);
    const labels = numbered(start.fen, line.map((p) => p.ply!.san));
    screen.strip(labels.map((label, i) => ({ label, grade: line[i]!.ply!.grade })), active, (i) => go(line[i] ?? start));
  }

  function toggleHelp() {
    showHelp = !showHelp;
    render();
  }

  function reset(fen: string) {
    start.fen = fen;
    start.children = [];
    start.next = null;
    go(start);
  }

  function askReset() {
    const custom = start.fen !== START;
    screen.say(coach('think', 'Ricominciamo?', h('p', {}, custom ? 'Cancello le varianti. Vuoi tenere questa posizione o tornare a quella iniziale?' : 'Cancello tutte le varianti provate su questa scacchiera.')));
    screen.actions(
      primary(custom ? 'Tienila' : 'Sì, da capo', () => reset(start.fen)),
      custom && button('Iniziale', () => {
        history.replaceState(null, '', '#/esplora');
        reset(START);
      }),
      button('No', render),
    );
  }

  evalBar.turn(side);
  restore();
  if (options.moves) {
    const positions = [start];
    for (const uci of options.moves) positions.push(add(positions.at(-1)!, uci));
    current = positions[options.at ?? options.moves.length] ?? start;
  }
  if (options.attempt) current = add(current, options.attempt);
  render();
  void loadBook().then((loaded) => {
    book = loaded;
    if (!disposed) render();
  }, () => {});

  return () => {
    disposed = true;
    clearTimeout(timer);
    screen.destroy();
  };
}
