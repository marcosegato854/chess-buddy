import type { Level } from './cases.ts';

/** Solving times of the puzzles, stored on the device. */
export interface LevelStats {
  solved: number;
  totalMs: number;
  /** Fastest case solved with a good score. */
  bestMs: number | null;
}

const KEY = 'chess-buddy:times';
const EMPTY: LevelStats = { solved: 0, totalMs: 0, bestMs: null };

export const formatTime = (ms: number) => {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

export const averageMs = (stats: LevelStats) => (stats.solved ? stats.totalMs / stats.solved : null);

export function addTime(stats: LevelStats, ms: number, goodScore: boolean): LevelStats {
  return {
    solved: stats.solved + 1,
    totalMs: stats.totalMs + ms,
    bestMs: goodScore ? Math.min(ms, stats.bestMs ?? Infinity) : stats.bestMs,
  };
}

function loadAll(): Partial<Record<Level, LevelStats>> {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Record<Level, LevelStats>> | null) ?? {};
  } catch {
    return {};
  }
}

export const loadStats = (level: Level): LevelStats => ({ ...EMPTY, ...loadAll()[level] });

export function saveStats(level: Level, stats: LevelStats) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...loadAll(), [level]: stats }));
  } catch {
    // Storage unavailable: times last until the page is closed.
  }
}

/** Counts only the time spent thinking: it stops between steps and while the page is hidden. */
export class Stopwatch {
  readonly laps: number[] = [];
  private lapMs = 0;
  private startedAt: number | null = null;
  private wanted = false;
  private readonly interval: number;
  private readonly onTick: (ms: number, running: boolean) => void;

  constructor(onTick: (ms: number, running: boolean) => void) {
    this.onTick = onTick;
    this.interval = window.setInterval(() => this.tick(), 250);
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  get total() {
    return this.laps.reduce((sum, lap) => sum + lap, 0) + this.lapMs + this.elapsed();
  }

  start() {
    this.wanted = true;
    if (!document.hidden) this.startedAt ??= performance.now();
    this.tick();
  }

  pause() {
    this.wanted = false;
    this.hold();
    this.tick();
  }

  /** Ends the current step. */
  lap() {
    this.pause();
    this.laps.push(this.lapMs);
    this.lapMs = 0;
  }

  destroy() {
    clearInterval(this.interval);
    document.removeEventListener('visibilitychange', this.onVisibility);
  }

  private elapsed() {
    return this.startedAt === null ? 0 : performance.now() - this.startedAt;
  }

  private hold() {
    this.lapMs += this.elapsed();
    this.startedAt = null;
  }

  private tick() {
    this.onTick(this.total, this.wanted);
  }

  private onVisibility = () => {
    if (document.hidden) this.hold();
    else if (this.wanted) this.start();
  };
}
