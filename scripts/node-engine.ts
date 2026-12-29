import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createRequire } from 'node:module';
import { createInterface } from 'node:readline';
import { createCollector, type ScoredMove } from '../src/uci.ts';

const enginePath: string = createRequire(import.meta.url)('stockfish').findEngine('lite-single');

export class NodeEngine {
  private process: ChildProcessWithoutNullStreams;
  private onLine: (line: string) => void = () => {};

  constructor() {
    this.process = spawn(process.execPath, [enginePath], { stdio: 'pipe' });
    createInterface({ input: this.process.stdout }).on('line', (line) => this.onLine(line));
    this.send('uci');
  }

  private send(command: string) {
    this.process.stdin.write(`${command}\n`);
  }

  /** Scores the best `count` legal moves (all of them by default), best first. */
  analyse(fen: string, depth: number, count = 256): Promise<ScoredMove[]> {
    return new Promise((resolve) => {
      const collect = createCollector();
      this.onLine = (line) => {
        const moves = collect(line);
        if (moves) resolve(moves);
      };
      this.send(`setoption name MultiPV value ${count}`);
      this.send('ucinewgame');
      this.send(`position fen ${fen}`);
      this.send(`go depth ${depth}`);
    });
  }

  quit() {
    this.process.kill();
  }
}
