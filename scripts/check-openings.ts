/** Reports every move of the repertoire that Stockfish considers a mistake. */
import { Chess } from 'chess.js';
import { isPlayerMove, lineMoves, OPENINGS } from '../src/openings.ts';
import { NodeEngine } from './node-engine.ts';

const DEPTH = 17;
const WARN_LOSS = 45;
const engine = new NodeEngine();
const checked = new Set<string>();

for (const opening of OPENINGS) {
  for (const line of opening.lines) {
    const game = new Chess();
    let finalEval = 0;
    for (const [index, san] of lineMoves(line).entries()) {
      const fen = game.fen();
      game.move(san);
      const key = `${fen}|${san}`;
      const isLast = index === lineMoves(line).length - 1;
      if (checked.has(key) && !isLast) continue;
      checked.add(key);

      const best = (await engine.analyse(fen, DEPTH, 1))[0]!;
      const reply = (await engine.analyse(game.fen(), DEPTH, 1))[0];
      const playedCp = reply ? -reply.cp : game.isCheckmate() ? 10000 : 0;
      finalEval = playedCp;
      const loss = best.cp - playedCp;
      if (loss >= WARN_LOSS) {
        const who = isPlayerMove(opening, index) ? 'PLAYER  ' : 'opponent';
        const number = `${Math.floor(index / 2) + 1}${index % 2 ? '...' : '.'}`;
        console.log(`${who} ${opening.id}/${line.id} ${number}${san} loses ${loss}cp (${best.cp} -> ${playedCp}), best ${best.move}`);
      }
    }
    console.log(`         ${opening.id}/${line.id}: final eval ${finalEval}cp for the player`);
  }
}
engine.quit();
