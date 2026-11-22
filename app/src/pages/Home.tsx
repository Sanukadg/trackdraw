import { useEffect, useState } from 'react';
import { type BestScores, bestFor, dailyIndex, readBest, todayKey } from '../data/storage.ts';
import { loadIndex } from '../data/tracks.ts';
import type { TrackIndexEntry } from '../data/types.ts';
import { LEVELS, type Level } from '../scoring/hints.ts';

const LEVEL_INFO: Record<Level, string> = {
  easy: 'Rough outline of the main bends, corner count shown',
  medium: 'Only the overall footprint',
  hard: 'Just the size and proportions',
};

interface Props {
  level: Level;
  onLevel: (l: Level) => void;
  onPlay: (id: string, level: Level, daily?: boolean) => void;
}

export function Home({ level, onLevel, onPlay }: Props) {
  const [tracks, setTracks] = useState<TrackIndexEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [best] = useState<BestScores>(() => readBest());

  useEffect(() => {
    loadIndex().then(setTracks, (e: Error) => setError(e.message));
  }, []);

  const daily = tracks?.length ? tracks[dailyIndex(todayKey(), tracks.length)] : null;

  return (
    <main className="mx-auto max-w-5xl px-4 pb-16 pt-8 sm:pt-12">
      <header className="mb-8">
        <h1 className="font-display text-4xl font-extrabold tracking-tight sm:text-6xl">
          Track<span className="text-[var(--accent)]">draw</span>
        </h1>
        <p className="mt-3 max-w-xl text-[var(--muted)]">
          Draw a famous circuit from memory, starting at the start/finish line. You get a score out of 100 for how close you came.
        </p>
      </header>

      <section aria-labelledby="level-h" className="mb-8">
        <h2 id="level-h" className="mb-2 text-xs font-semibold uppercase tracking-widest text-[var(--muted)]">
          Difficulty
        </h2>
        <div role="radiogroup" aria-labelledby="level-h" className="grid grid-cols-3 gap-2 sm:max-w-xl">
          {LEVELS.map((l) => (
            <button
              key={l}
              role="radio"
              aria-checked={level === l}
              onClick={() => onLevel(l)}
              className={`rounded-xl border px-3 py-2.5 text-left transition ${
                level === l ? 'border-[var(--accent)] bg-[var(--accent)]/10' : 'border-[var(--line)] hover:border-[var(--muted)]'
              }`}
            >
              <span className="block font-semibold capitalize">{l}</span>
              <span className="hidden text-xs text-[var(--muted)] sm:block">{LEVEL_INFO[l]}</span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-[var(--muted)] sm:hidden">{LEVEL_INFO[level]}</p>
      </section>

      {daily && (
        <button
          onClick={() => onPlay(daily.id, 'medium', true)}
          className="kerb-border mb-8 flex w-full items-center justify-between gap-4 rounded-2xl bg-[var(--panel)] p-5 text-left transition hover:bg-[var(--panel-hi)]"
          data-testid="daily"
        >
          <span>
            <span className="block text-xs font-semibold uppercase tracking-widest text-[var(--accent)]">Daily challenge · {todayKey()}</span>
            <span className="mt-1 block text-xl font-bold">{daily.shortName}</span>
            <span className="text-sm text-[var(--muted)]">Same circuit for everyone today · Medium</span>
          </span>
          <span className="text-3xl" aria-hidden>
            →
          </span>
        </button>
      )}

      <section aria-labelledby="circuits-h">
        <h2 id="circuits-h" className="mb-3 text-xs font-semibold uppercase tracking-widest text-[var(--muted)]">
          Circuits
        </h2>
        {error && <p className="text-[var(--bad)]">Couldn't load circuits: {error}</p>}
        {!tracks && !error && <p className="text-[var(--muted)]">Loading…</p>}
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {tracks?.map((t) => {
            const b = bestFor(best, t.id, level);
            return (
              <li key={t.id}>
                <button
                  onClick={() => onPlay(t.id, level)}
                  className="group flex h-full w-full flex-col rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-4 text-left transition hover:border-[var(--accent)]"
                  data-testid={`circuit-${t.id}`}
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className="text-lg font-bold leading-tight">{t.shortName}</span>
                    <span className={`diff-${t.difficulty} shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider`}>
                      {t.difficulty}
                    </span>
                  </span>
                  <span className="mt-0.5 text-sm text-[var(--muted)]">{t.name}</span>
                  <span className="mt-auto pt-3 text-sm">
                    {b === undefined ? (
                      <span className="text-[var(--muted)]">Not played on {level}</span>
                    ) : (
                      <span>
                        Best <strong className="text-[var(--accent)]">{b}</strong>
                        <span className="text-[var(--muted)]"> / 100</span>
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <footer className="mt-12 text-xs leading-relaxed text-[var(--muted)]">
        Unofficial fan project, not affiliated with any series, circuit or rights holder. Circuit geometry from{' '}
        <a className="underline" href="https://github.com/bacinger/f1-circuits" target="_blank" rel="noreferrer">
          bacinger/f1-circuits
        </a>{' '}
        (MIT).
      </footer>
    </main>
  );
}
