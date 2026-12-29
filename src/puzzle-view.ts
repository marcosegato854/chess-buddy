import { Chess } from 'chess.js';
import { findWeaknesses, opposite, passTurn, sideToMove, type Weakness } from './analysis.ts';
import { arrow, badge, BoardView, lineViewer, type Mark } from './board.ts';
import { LEVEL_LABEL, LEVEL_RANGE, loadCases, pickCase, THEME_LABEL, THEME_MEANING, type Case, type Level } from './cases.ts';
import { actions, button, gameLayout, h, header, icon, onEnter, page, primary } from './dom.ts';
import { evaluate } from './engine.ts';
import { explainBad, explainGood, explainSquare, explainWeakness, moveFacts, points as pointsText, capitalise } from './explain.ts';
import { GRADES } from './grading.ts';
import { fenAfter, sanOf } from './moves.ts';
import { coach, type Mood } from './panda.ts';
import { gradeSquares } from './scoring.ts';
import { addTime, averageMs, formatTime, loadStats, saveStats, Stopwatch } from './timing.ts';

const STEPS = ['Pericolo', 'Bersagli', 'Minaccia', 'Colpo'];
const POINTS_PER_STEP = 25;
const SOLVED_SCORE = 75;

const LEVEL_TEXT: Record<Level, string> = {
  easy: 'Per prendere il ritmo',
  medium: 'Un gradino sopra il tuo Elo',
  hard: 'Quando ti senti in forma',
};

const tip = (title: string, text: string) => h('details', { class: 'tip' }, h('summary', {}, title), h('p', {}, text));

export function puzzleHomeScreen(root: HTMLElement) {
  root.replaceChildren(
    header('Puzzle'),
    page(
      coach('happy', 'Facciamo i detective!', h('p', {}, 'Ti mostro una posizione da una partita vera. Tu la indaghi in quattro passi, proprio come dovresti fare prima di ogni mossa.')),
      h(
        'ol',
        { class: 'recipe' },
        h('li', {}, h('strong', {}, 'Pericolo'), ' Quali tuoi pezzi sono in presa?'),
        h('li', {}, h('strong', {}, 'Bersagli'), ' Quali pezzi avversari puoi vincere?'),
        h('li', {}, h('strong', {}, 'Minaccia'), " Cosa vuole fare l'altro?"),
        h('li', {}, h('strong', {}, 'Colpo'), ' La mossa migliore.'),
      ),
      h('h2', {}, 'Scegli il livello'),
      h(
        'div',
        { class: 'cards' },
        ...(Object.keys(LEVEL_RANGE) as Level[]).map((level) => {
          const stats = loadStats(level);
          const average = averageMs(stats);
          return h(
            'a',
            { class: 'card level', href: `#/puzzle/${level}` },
            h('strong', {}, LEVEL_LABEL[level]),
            h('span', {}, LEVEL_TEXT[level]),
            h(
              'span',
              { class: 'muted' },
              average === null
                ? 'Ancora da provare'
                : `${stats.solved} ${stats.solved === 1 ? 'caso' : 'casi'} · media ${formatTime(average)}${stats.bestMs === null ? '' : ` · record ${formatTime(stats.bestMs)}`}`,
            ),
          );
        }),
      ),
    ),
  );
}

export function puzzleScreen(root: HTMLElement, level: Level): () => void {
  const clock = h('span', {}, '0:00');
  const clockChip = h('span', { class: 'clock', title: 'Si ferma mentre leggi le spiegazioni' }, icon('clock'), clock);
  const score = h('span', { class: 'score' });
  const { board: boardElement, panel } = gameLayout(root, `Puzzle · ${LEVEL_LABEL[level]}`, '#/puzzle', score, clockChip);
  const removeEnter = onEnter(root);
  const session = { points: 0, streak: 0 };
  let stopwatch: Stopwatch | null = null;
  let board: BoardView | null = null;
  let disposed = false;

  async function nextCase() {
    panel.replaceChildren(coach('think', 'Cerco un nuovo caso…'));
    try {
      const cases = await loadCases(level);
      if (!disposed) startCase(pickCase(cases, level));
    } catch {
      if (disposed) return;
      panel.replaceChildren(
        coach('oops', 'Non trovo le posizioni', h('p', {}, 'Controlla la connessione e riprova.')),
        actions(primary('Riprova', () => void nextCase())),
      );
    }
  }

  function startCase(current: Case) {
    const { fen } = current;
    const me = sideToMove(fen);
    const results: number[] = [];
    let answering = true;
    const passed = passTurn(fen);
    board?.destroy();
    board = new BoardView(boardElement, me === 'w' ? 'white' : 'black');
    const view = board;
    stopwatch?.destroy();
    const timer = new Stopwatch((ms, running) => {
      clock.textContent = formatTime(ms);
      clockChip.classList.toggle('paused', !running);
    });
    stopwatch = timer;

    function render(mood: Mood, title: string, bubble: (Node | string)[], body: (Node | string)[], buttons: Node[]) {
      const progress = STEPS.map((name, i) => {
        const result = results[i];
        const state = result === undefined ? '' : result === 1 ? 'good' : result > 0 ? 'partial' : 'bad';
        const active = i === (answering ? results.length : results.length - 1);
        return h('li', { class: `${state} ${active ? 'current' : ''}` }, name);
      });
      panel.replaceChildren(
        h('ol', { class: 'steps' }, ...progress),
        coach(mood, title, ...bubble),
        ...body,
        actions(...buttons),
      );
    }

    function reportCard(square: string, kind: 'found' | 'missed' | 'wrong') {
      const { title, detail, verdict } = explainSquare(fen, square);
      const label = { found: 'Trovato', missed: 'Sfuggito', wrong: 'Falso allarme' }[kind];
      return h(
        'li',
        { class: `report ${kind}` },
        h('div', { class: 'report-head' }, h('strong', {}, title), h('span', { class: 'pill' }, label)),
        detail && h('p', { class: 'muted' }, detail),
        h('p', {}, verdict),
      );
    }

    function squaresStep(side: 'w' | 'b', title: string, prompt: string, hint: string, next: () => void) {
      const weaknesses = findWeaknesses(fen, side);
      const tapped = new Set<string>();
      const position = new Chess(fen);
      const confirm = primary('Nessuno in presa', finish);
      answering = true;

      view.show(fen, current.lastMove);
      view.askSquares((square) => {
        const piece = position.get(square as never);
        if (!piece || piece.color !== side || piece.type === 'k') return;
        if (!tapped.delete(square)) tapped.add(square);
        view.mark(new Map([...tapped].map((s): [string, Mark] => [s, 'selected'])));
        confirm.textContent = tapped.size ? `Conferma (${tapped.size})` : 'Nessuno in presa';
      });
      render('think', title, [h('p', {}, prompt)], [tip('Come li trovo?', hint)], [confirm]);
      timer.start();

      function finish() {
        timer.lap();
        const { score: result, marks } = gradeSquares(weaknesses, tapped);
        results.push(result);
        answering = false;
        view.show(fen, current.lastMove);
        view.mark(marks);
        const hanging = weaknesses.filter((w) => w.kind === 'hanging');
        view.arrows(hanging.flatMap((w) => w.attackers.map((from) => arrow(from + w.square, 'red'))));

        const shown = [...marks].filter((entry): entry is [string, 'found' | 'missed' | 'wrong'] => ['found', 'missed', 'wrong'].includes(entry[1]));
        const missed = shown.some(([, mark]) => mark === 'missed');
        const others = weaknesses.filter((w) => w.kind !== 'hanging');
        const summaryText = hanging.length === 0
          ? 'Qui nessun pezzo è in presa: anche saperlo dire è importante.'
          : `${hanging.length === 1 ? 'Il pezzo in presa era uno' : `I pezzi in presa erano ${hanging.length}`}. Le frecce rosse mostrano chi può catturare.`;
        render(
          result === 1 ? 'cheer' : missed ? 'oops' : 'happy',
          result === 1 ? 'Visto tutto!' : missed ? 'Ti è sfuggito qualcosa' : 'Un falso allarme',
          [h('p', {}, summaryText)],
          [
            shown.length ? h('ul', { class: 'reports' }, ...shown.map(([square, mark]) => reportCard(square, mark))) : '',
            others.length ? othersList(others) : '',
          ],
          [primary('Avanti', next)],
        );
      }
    }

    const othersList = (others: Weakness[]) =>
      h('details', { class: 'tip' }, h('summary', {}, `Altri punti deboli da tenere d'occhio (${others.length})`), h('ul', {}, ...others.map((w) => h('li', {}, explainWeakness(w)))));

    function threatStep() {
      const answer = (uci: string | null) => {
        timer.lap();
        const [main] = current.threats;
        const right = uci ? current.threats.includes(uci) : !main;
        results.push(right ? 1 : 0);
        answering = false;
        view.show(passed);
        view.arrows(current.threats.map((move) => arrow(move, 'red')));

        const text: string[] = [];
        if (uci && !right) {
          const facts = moveFacts(passed, uci);
          text.push(`${sanOf(passed, uci)} ${facts[0] ? `${facts[0]}, ma ` : ''}non è il pericolo più serio.`);
        }
        if (main) text.push(`La minaccia è ${sanOf(passed, main)}. ${explainGood(passed, current.threatLine, true)}`);
        else text.push("L'avversario non ha colpi forti: puoi concentrarti sul tuo piano senza paura.");
        render(
          right ? 'cheer' : 'oops',
          right ? 'Esatto!' : 'Non proprio',
          text.map((t) => h('p', {}, t)),
          [main ? lineViewer(view, 'Come continuerebbe', passed, current.threatLine) : ''],
          [primary('Avanti', strikeStep)],
        );
      };
      answering = true;
      view.askMove(passed, answer);
      render(
        'think',
        'Cosa vuole fare?',
        [h('p', {}, "Mettiti nei panni dell'avversario: muovi tu un suo pezzo e gioca la mossa che temi di più.")],
        [tip('Come la trovo?', "Guarda nell'ordine: scacchi, catture, attacchi. La minaccia più seria di solito è una di queste. Se nessuna fa danni, non c'è una minaccia seria.")],
        [button('Nessuna minaccia seria', () => answer(null))],
      );
      timer.start();
    }

    function strikeStep() {
      let attempts = 0;
      answering = true;
      const giveUp = () => {
        timer.lap();
        finish(0, null);
      };
      const ask = () => {
        view.askMove(fen, (uci) => void answer(uci), current.lastMove);
        render(
          'think',
          'Tocca a te',
          [h('p', {}, 'Hai raccolto gli indizi: gioca la mossa migliore.')],
          [tip('Come la trovo?', 'Prima gli scacchi, poi le catture, poi le mosse che attaccano due cose insieme. Se non c’è un colpo, scegli una mossa che risolve il tuo problema più grande.')],
          [button('Mostra la soluzione', giveUp)],
        );
        timer.start();
      };

      async function answer(uci: string) {
        if (current.good[uci] !== undefined) {
          timer.lap();
          finish(attempts ? 0.5 : 1, uci);
          return;
        }
        timer.pause();
        attempts++;
        const after = fenAfter(fen, uci);
        const { symbol, colour } = GRADES.mistake;
        const mark = badge(uci.slice(2, 4), symbol, colour);
        view.show(after, uci);
        view.arrows([mark]);
        const explanation = h('p', {}, `Vediamo cosa succede dopo ${sanOf(fen, uci)}…`);
        render('oops', 'C’è di meglio', [explanation], [], [
          primary('Riprova', ask),
          button('Mostra la soluzione', giveUp),
        ]);
        const reply = await evaluate(after).catch(() => null);
        if (disposed || !explanation.isConnected) return;
        explanation.textContent = reply ? explainBad(fen, uci, reply.line) : 'Non è la mossa migliore in questa posizione.';
        if (reply) view.arrows([mark, arrow(reply.move, 'red')]);
      }
      ask();

      function finish(result: number, uci: string | null) {
        results.push(result);
        answering = false;
        summary(uci);
      }
    }

    function summary(played: string | null) {
      const points = Math.round(results.reduce((sum, r) => sum + r, 0) * POINTS_PER_STEP);
      const good = points >= SOLVED_SCORE;
      const before = loadStats(level);
      const stats = addTime(before, timer.total, good);
      saveStats(level, stats);
      session.points += points;
      session.streak = good ? session.streak + 1 : 0;
      score.textContent = session.streak > 1 ? `${session.points} pt · serie ${session.streak}` : `${session.points} pt`;

      const best = current.line[0]!;
      const shown = played ?? best;
      const { symbol, colour } = GRADES[(current.good[shown] ?? 0) <= 1 ? 'best' : 'good'];
      view.show(fenAfter(fen, shown), shown);
      view.arrows([badge(shown.slice(2, 4), symbol, colour)]);

      const precise = played !== null && current.good[played]! > 1;
      const bubble = [
        h('p', {}, h('strong', {}, sanOf(fen, best)), ` ${explainGood(fen, current.line) || 'È una mossa tranquilla: evita i problemi in cui cadono le altre.'}`),
        precise ? h('p', {}, `Anche la tua ${sanOf(fen, played)} andava bene${moveFacts(fen, played).length ? `: ${moveFacts(fen, played).join(', ')}` : ''}.`) : '',
        current.kind === 'quiet' ? h('p', {}, 'Qui non c’era un colpo vincente: contava scegliere una mossa solida.') : '',
      ];

      const average = averageMs(before);
      const record = good && (before.bestMs === null || timer.total < before.bestMs) && before.solved > 0;
      const comparison = record
        ? 'Nuovo record!'
        : average === null ? 'Primo tempo registrato' : `La tua media: ${formatTime(average)}`;
      const times = h(
        'div',
        { class: 'times' },
        h('div', { class: 'time-total' }, icon('clock'), h('strong', {}, formatTime(timer.total)), h('span', { class: 'muted' }, comparison)),
        h('ul', {}, ...STEPS.map((name, i) => h('li', {}, h('span', {}, name), h('strong', {}, formatTime(timer.laps[i] ?? 0))))),
      );

      const themes = current.themes.filter((theme) => theme in THEME_LABEL);
      const explained = themes.filter((theme) => theme in THEME_MEANING);
      render(
        good ? 'cheer' : points >= 50 ? 'happy' : 'oops',
        `${pointsText(points)} su 100`,
        bubble,
        [
          times,
          lineViewer(view, 'La soluzione', fen, current.line),
          explained.length
            ? h('div', { class: 'lesson' }, h('h3', {}, 'Da portare a casa'), h('ul', {}, ...explained.slice(0, 2).map((theme) => h('li', {}, h('strong', {}, THEME_LABEL[theme]!), `: ${THEME_MEANING[theme]}`))))
            : '',
          current.blunder
            ? h('div', { class: 'lesson' }, h('h3', {}, 'Cosa non fare'), h('p', {}, `Nella partita vera è stata giocata ${sanOf(fen, current.blunder[0]!)}. ${capitalise(explainBad(fen, current.blunder[0]!, current.blunder.slice(1)))}`), lineViewer(view, 'L’errore', fen, current.blunder))
            : '',
        ],
        [primary('Prossimo caso', () => void nextCase())],
      );
    }

    squaresStep(
      me,
      'I tuoi pezzi in presa',
      `Giochi col ${me === 'w' ? 'Bianco' : 'Nero'}. Tocca i tuoi pezzi che l'avversario può catturare guadagnandoci. I pedoni non contano.`,
      'Per ogni tuo pezzo chiediti: chi lo attacca? Chi lo difende? È in presa se nessuno lo difende, se lo attacca un pezzo che vale meno, o se gli attaccanti sono più dei difensori.',
      () => squaresStep(
        opposite(me),
        'I bersagli',
        'Ora il contrario: tocca i pezzi avversari che puoi catturare guadagnandoci.',
        'Parti dai pezzi avversari senza difensori, poi guarda quelli attaccati da un tuo pezzo che vale meno. Valori: pedone 1, cavallo e alfiere 3, torre 5, donna 9.',
        threatStep,
      ),
    );
  }

  void nextCase();
  return () => {
    disposed = true;
    removeEnter();
    stopwatch?.destroy();
    board?.destroy();
  };
}
