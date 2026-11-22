import type { Level } from '../scoring/hints.ts';

const KEY = 'trackdraw:best:v1';

export type BestScores = Record<string, number>; // `${trackId}:${level}` → best total

export function readBest(): BestScores {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? (parsed as BestScores) : {};
  } catch {
    return {};
  }
}

export function bestFor(best: BestScores, id: string, level: Level): number | undefined {
  return best[`${id}:${level}`];
}

/** Records a score; returns true if it is a new best. */
export function recordScore(id: string, level: Level, total: number): boolean {
  const best = readBest();
  const k = `${id}:${level}`;
  const prev = best[k];
  if (prev !== undefined && prev >= total) return false;
  best[k] = total;
  try {
    localStorage.setItem(KEY, JSON.stringify(best));
  } catch {
    // Storage unavailable (private mode, quota): the best score just isn't kept.
  }
  return true;
}

/** Local calendar date as YYYY-MM-DD. */
export function todayKey(d = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/** Deterministic pick from the date so every player gets the same daily circuit. */
export function dailyIndex(dateKey: string, count: number): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % count;
}
