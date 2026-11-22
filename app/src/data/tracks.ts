import type { Track, TrackIndexEntry } from './types.ts';

const base = import.meta.env.BASE_URL;
const cache = new Map<string, Promise<Track>>();
let indexPromise: Promise<TrackIndexEntry[]> | null = null;

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${base}${path}`);
  if (!res.ok) throw new Error(`Failed to load ${path}: ${res.status}`);
  return (await res.json()) as T;
}

export function loadIndex(): Promise<TrackIndexEntry[]> {
  indexPromise ??= getJson<TrackIndexEntry[]>('tracks/index.json').catch((e) => {
    indexPromise = null;
    throw e;
  });
  return indexPromise;
}

export function loadTrack(id: string): Promise<Track> {
  let p = cache.get(id);
  if (!p) {
    p = getJson<Track>(`tracks/${encodeURIComponent(id)}.json`);
    p.catch(() => cache.delete(id));
    cache.set(id, p);
  }
  return p;
}
