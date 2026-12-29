/** Progress on opening lines, stored on the device and exportable as a JSON file. */

export interface LineProgress {
  /** 0 = studied but never recalled without mistakes, MAX_LEVEL = well known. */
  level: number;
  /** Timestamp from which the line should be reviewed again. */
  due: number;
}

export type Progress = Record<string, LineProgress>;

const STORAGE_KEY = 'chess-buddy:openings';
const FORMAT = 'chess-buddy-openings';
const DAY = 86_400_000;
const REVIEW_DAYS = [1, 3, 7, 14, 30];
export const MAX_LEVEL = REVIEW_DAYS.length;

export const lineKey = (openingId: string, lineId: string) => `${openingId}/${lineId}`;

/** Next state of a line after it was guided through ('studied') or played from memory. */
export function review(previous: LineProgress | undefined, outcome: 'studied' | 'clean' | 'mistakes', now: number): LineProgress {
  const level = previous?.level ?? 0;
  if (outcome === 'studied') return previous ?? { level: 0, due: now };
  if (outcome === 'mistakes') return { level: Math.max(0, level - 1), due: now + DAY };
  const next = Math.min(MAX_LEVEL, level + 1);
  return { level: next, due: now + REVIEW_DAYS[next - 1]! * DAY };
}

function parseEntries(value: unknown): Progress {
  const result: Progress = {};
  if (typeof value !== 'object' || value === null) return result;
  for (const [key, entry] of Object.entries(value)) {
    const { level, due } = (entry ?? {}) as Partial<LineProgress>;
    if (Number.isInteger(level) && level! >= 0 && level! <= MAX_LEVEL && Number.isFinite(due)) {
      result[key] = { level: level!, due: due! };
    }
  }
  return result;
}

export function loadProgress(): Progress {
  try {
    return parseEntries(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}'));
  } catch {
    return {};
  }
}

export function saveProgress(progress: Progress) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Storage unavailable (private browsing): progress lasts until the page is closed.
  }
}

export const exportProgress = (progress: Progress) => JSON.stringify({ format: FORMAT, version: 1, lines: progress }, null, 2);

/** Reads an exported file. Throws when it is not one of ours. */
export function importProgress(text: string): Progress {
  const data = JSON.parse(text) as { format?: unknown; lines?: unknown } | null;
  if (data?.format !== FORMAT) throw new Error('Formato non riconosciuto');
  return parseEntries(data.lines);
}
