/** Turns moves and positions into short Italian explanations. */
import { Chess, type Move } from 'chess.js';
import { exchangeAt, findWeaknesses, opposite, PIECE_VALUE, type Color, type PieceType, type Weakness } from './analysis.ts';
import { playUci, sanOf } from './moves.ts';

export const PIECE_NAME: Record<PieceType, string> = {
  p: 'pedone', n: 'cavallo', b: 'alfiere', r: 'torre', q: 'donna', k: 're',
};
const WITH_ARTICLE: Record<PieceType, string> = {
  p: 'il pedone', n: 'il cavallo', b: "l'alfiere", r: 'la torre', q: 'la donna', k: 'il re',
};
const CENTRE = ['d4', 'e4', 'd5', 'e5'];

export const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const points = (n: number) => `${n} ${n === 1 ? 'punto' : 'punti'}`;

const joinList = (items: string[]) =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} e ${items.at(-1)}`;
const sentence = (parts: string[]) => (parts.length ? `${capitalise(joinList(parts))}.` : '');
const at = (w: Pick<Weakness, 'piece' | 'square'>) => `${WITH_ARTICLE[w.piece]} in ${w.square}`;

const losing = (list: Weakness[]) => list.filter((w) => w.loss > 0);
const has = (list: Weakness[], square: string) => list.some((w) => w.square === square);

function captureFact(after: string, move: Move): string {
  const victim = `${WITH_ARTICLE[move.captured!]} in ${move.to}`;
  const recaptured = exchangeAt(after, move.to)?.loss ?? 0;
  const net = PIECE_VALUE[move.captured!] - recaptured;
  if (net < 0) return `sacrifica ${WITH_ARTICLE[move.piece]} per catturare ${victim}`;
  if (net === 0) return `cambia ${WITH_ARTICLE[move.piece]} con ${victim}`;
  return `cattura ${victim}`;
}

function threatFacts(game: Chess, move: Move, before: Weakness[], now: Weakness[]): string[] {
  const created = losing(now).filter((w) => !has(losing(before), w.square));
  const pieces = created.filter((w) => w.kind === 'hanging');
  const targets = pieces.filter((w) => w.attackers.includes(move.to)).map(at);
  if (game.inCheck()) {
    const king = game.findPiece({ type: 'k', color: game.turn() })[0]!;
    if (game.attackers(king, move.color).includes(move.to)) targets.unshift('il re');
  }
  const facts: string[] = [];
  if (targets.length > 1) facts.push(`attacca insieme ${joinList(targets)}`);
  else {
    if (game.inCheck()) facts.push('dà scacco');
    if (pieces.length) facts.push(`minaccia ${joinList(pieces.map(at))}`);
    else if (created[0]) facts.push(`attacca ${at(created[0])}`);
  }
  const pinned = now.filter((w) => w.kind === 'pinned' && !before.some((b) => b.square === w.square && b.kind === 'pinned'));
  if (pinned[0]) facts.push(`inchioda ${at(pinned[0])} al re`);
  return facts;
}

function rescueFacts(fen: string, move: Move, before: Weakness[], now: Weakness[]): string[] {
  const wasPiece = losing(before).find((w) => w.square === move.from);
  const facts: string[] = [];
  if (wasPiece && !has(losing(now), move.to) && !move.captured) facts.push(`mette al sicuro ${WITH_ARTICLE[move.piece]}`);
  const covered = losing(before).filter(
    (w) => w.square !== move.from && !has(losing(now), w.square) && exchangeAt(fen, w.square) !== null,
  );
  if (covered.length) facts.push(`difende ${joinList(covered.map(at))}`);
  return facts;
}

function positionalFacts(game: Chess, move: Move): string[] {
  const homeRank = move.color === 'w' ? '1' : '8';
  if (move.isKingsideCastle() || move.isQueensideCastle()) return ['mette il re al sicuro e porta in gioco la torre'];
  if ((move.piece === 'n' || move.piece === 'b') && move.from[1] === homeRank && move.to[1] !== homeRank) {
    return [`sviluppa ${WITH_ARTICLE[move.piece]}`];
  }
  if (move.piece === 'p' && CENTRE.includes(move.to)) return ['occupa il centro'];
  if (move.piece === 'r' && move.from[0] !== move.to[0]) {
    const blocked = game.findPiece({ type: 'p', color: move.color }).some((square) => square[0] === move.to[0]);
    if (!blocked) return [`porta la torre sulla colonna ${move.to[0]}, dove non ha pedoni davanti`];
  }
  return [];
}

/** What a move does, most important first. Empty when nothing stands out. */
export function moveFacts(fen: string, uci: string): string[] {
  const game = new Chess(fen);
  const escaping = game.inCheck();
  const move = playUci(game, uci);
  if (game.isCheckmate()) return ['dà scacco matto'];
  if (game.isStalemate()) return ['porta allo stallo, cioè alla patta'];

  const after = game.fen();
  const enemy = opposite(move.color);
  const facts: string[] = [];
  if (move.captured) facts.push(captureFact(after, move));
  if (move.promotion) facts.push('promuove il pedone');
  if (escaping) facts.push('para lo scacco');

  const mineNow = findWeaknesses(after, move.color);
  const canBeTaken = has(losing(mineNow), move.to);
  if (!canBeTaken) facts.push(...threatFacts(game, move, findWeaknesses(fen, enemy), findWeaknesses(after, enemy)));
  else if (game.inCheck()) facts.push('dà scacco');
  if (!escaping && !game.inCheck()) facts.push(...rescueFacts(after, move, findWeaknesses(fen, move.color), mineNow));
  facts.push(...positionalFacts(game, move));
  return facts.slice(0, 3);
}

export const describeMove = (fen: string, uci: string) => sentence(moveFacts(fen, uci));

/** Pieces that a move leaves or puts en prise. */
export function moveProblems(fen: string, uci: string): string[] {
  const game = new Chess(fen);
  const move = playUci(game, uci);
  if (game.isGameOver()) return [];
  const before = losing(findWeaknesses(fen, move.color));
  const gained = move.captured ? PIECE_VALUE[move.captured] : 0;
  return findWeaknesses(game.fen(), move.color)
    .filter((w) => w.kind === 'hanging' && !(w.square === move.to && w.loss <= gained))
    .sort((a, b) => b.loss - a.loss)
    .slice(0, 2)
    .map((w) => {
      if (w.square === move.to) return `mette in presa ${at(w)}`;
      return has(before, w.square) ? `lascia ancora in presa ${at(w)}` : `lascia in presa ${at(w)}`;
    });
}

/** Typical opening mistakes. `history` holds the moves played so far. */
export function openingProblems(history: Move[], move: Move): string[] {
  const mine = history.filter((m) => m.color === move.color);
  const developed = new Set(mine.filter((m) => m.piece === 'n' || m.piece === 'b').map((m) => m.from)).size;
  if (move.piece === 'k' && !move.isKingsideCastle() && !move.isQueensideCastle()) return ["fa perdere il diritto all'arrocco"];
  if (move.piece === 'q' && developed < 2) return ["espone la donna troppo presto: l'avversario si sviluppa attaccandola"];
  if (move.piece === 'n' && 'ah'.includes(move.to[0]!)) return ['porta il cavallo sul bordo, dove controlla poche case'];
  if (move.piece !== 'p' && !move.captured && mine.some((m) => m.to === move.from)) {
    return ['muove di nuovo lo stesso pezzo, mentre altri aspettano di entrare in gioco'];
  }
  if (move.piece === 'p' && 'abgh'.includes(move.to[0]!)) {
    return ['muove un pedone laterale, che non aiuta né il centro né lo sviluppo'];
  }
  return [];
}

function material(game: Chess, side: Color): number {
  let total = 0;
  for (const piece of game.board().flat()) {
    if (piece) total += PIECE_VALUE[piece.type] * (piece.color === side ? 1 : -1);
  }
  return total;
}

/** Material won by the side to move over a line, or 'mate' for the side that delivers it. */
export function lineOutcome(fen: string, line: string[]): { gain: number; mate: Color | null } {
  const game = new Chess(fen);
  const side = game.turn();
  const start = material(game, side);
  let last: Move | undefined;
  for (const uci of line) last = playUci(game, uci);
  if (game.isCheckmate()) return { gain: 0, mate: opposite(game.turn()) };
  const pending = last?.captured ? (exchangeAt(game.fen(), last.to)?.loss ?? 0) : 0;
  return { gain: material(game, side) - start - (last?.color === side ? pending : -pending), mate: null };
}

/** Why a good move works: what it does and what the line brings. `theirs`: the opponent is the one playing it. */
export function explainGood(fen: string, line: string[], theirs = false): string {
  const [first] = line;
  if (!first) return '';
  const side = new Chess(fen).turn();
  const { gain, mate } = lineOutcome(fen, line);
  const text = describeMove(fen, first);
  if (mate === side && line.length > 1) return `${text} Da qui il matto è forzato.`.trim();
  if (gain > 0) return `${text} Alla fine della variante ${theirs ? 'guadagna' : 'guadagni'} ${points(gain)} di materiale.`.trim();
  return text;
}

/** Why a move is bad, given the best reply. `habits`: see openingProblems; `theirs`: it was the opponent who played it. */
export function explainBad(fen: string, uci: string, reply: string[], habits: string[] = [], theirs = false): string {
  const game = new Chess(fen);
  const side = game.turn();
  const { san } = playUci(game, uci);
  const found = moveProblems(fen, uci);
  const problems = found.length ? found : habits;
  const parts = [problems.length ? `${san} ${joinList(problems)}.` : ''];
  const [answer] = reply;
  if (answer) {
    const facts = moveFacts(game.fen(), answer);
    parts.push(`${theirs ? 'La risposta giusta è' : "L'avversario risponde"} ${sanOf(game.fen(), answer)}${facts.length ? `: ${joinList(facts)}` : ''}.`);
    const { gain, mate } = lineOutcome(fen, [uci, ...reply.slice(0, 5)]);
    const mateNow = facts[0] === 'dà scacco matto';
    if (mate && mate !== side) parts.push(mateNow ? '' : 'E finisce in scacco matto.');
    else if (gain < 0) parts.push(`Il conto finale: ${theirs ? 'perde' : 'perdi'} ${points(-gain)} di materiale.`);
    else if (gain === 0) parts.push(theirs ? 'Non perde subito materiale, ma la sua posizione peggiora.' : 'Non perdi subito materiale, ma la tua posizione peggiora.');
    else parts.push(theirs ? 'Qualcosa guadagna, ma aveva molto di meglio.' : 'Qualcosa guadagni, ma avevi molto di meglio.');
  }
  return parts.filter(Boolean).join(' ');
}

const listAt = (fen: string, squares: string[]) => {
  const game = new Chess(fen);
  return squares.map((square) => `${PIECE_NAME[game.get(square as never)!.type]} ${square}`).join(', ');
};

export interface SquareReport {
  title: string;
  /** Attackers and defenders, when there are any. */
  detail: string;
  verdict: string;
}

/** Explains why the piece on a square is, or is not, en prise. */
export function explainSquare(fen: string, square: string): SquareReport {
  const { piece, attackers, defenders, loss } = exchangeAt(fen, square)!;
  const title = `${capitalise(PIECE_NAME[piece])} ${square}`;
  if (!attackers.length) return { title, detail: '', verdict: 'Nessuno può catturare qui: al sicuro.' };

  const detail = `Attacca: ${listAt(fen, attackers)}. Difende: ${defenders.length ? listAt(fen, defenders) : 'nessuno'}.`;
  if (loss === 0) return { title, detail, verdict: 'La difesa regge: a chi cattura lo scambio non conviene.' };
  if (!defenders.length) return { title, detail, verdict: `Nessuno può riprendere: ${points(loss)} regalati.` };

  const cheapest = exchangeAt(fen, attackers[0]!)!.piece;
  if (cheapest !== 'k' && PIECE_VALUE[cheapest] < PIECE_VALUE[piece]) {
    return {
      title,
      detail,
      verdict: `Chi attacca vale meno (${PIECE_NAME[cheapest]} ${PIECE_VALUE[cheapest]}, ${PIECE_NAME[piece]} ${PIECE_VALUE[piece]}): anche riprendendo si perdono ${points(loss)}.`,
    };
  }
  return { title, detail, verdict: `Gli attaccanti sono più dei difensori: lo scambio costa ${points(loss)}.` };
}

export function explainWeakness(w: Weakness): string {
  const name = capitalise(at(w));
  if (w.kind === 'pinned') return `${name}: se si sposta, scopre il re.`;
  if (w.kind === 'loose') return `${name}: senza difensori, può diventare un bersaglio.`;
  return `${name}: si può catturare.`;
}
