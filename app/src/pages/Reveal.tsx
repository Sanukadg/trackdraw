import { useMemo, useState } from 'react';
import { Legend, Overlay } from '../components/Overlay.tsx';
import { renderScoreCard, shareScoreCard } from '../components/ScoreCard.ts';
import { todayKey } from '../data/storage.ts';
import { generateFeedback } from '../scoring/feedback.ts';
import type { RoundResult } from './Draw.tsx';

interface Props {
  round: RoundResult;
  daily: boolean;
  newBest: boolean;
  onRetry: () => void;
  onNext: () => void;
  onHome: () => void;
}

function Bar({ label, value, delay }: { label: string; value: number; delay: number }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm">
        <span className="text-[var(--muted)]">{label}</span>
        <span className="font-semibold tabular-nums">{value}</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-[var(--line)]">
        <div className="bar-fill h-full rounded-full bg-[var(--accent)]" style={{ width: `${value}%`, animationDelay: `${delay}ms` }} />
      </div>
    </div>
  );
}

export function Reveal({ round, daily, newBest, onRetry, onNext, onHome }: Props) {
  const { track, level, result, timeMs } = round;
  const feedback = useMemo(() => generateFeedback(track, level, result), [track, level, result]);
  const [shareState, setShareState] = useState<string | null>(null);
  const penaltyTotal = result.penalties.rotation + result.penalties.direction + result.penalties.gap;

  const share = async () => {
    try {
      setShareState('Preparing…');
      const label = daily ? `Daily ${todayKey()}` : undefined;
      const blob = await renderScoreCard(track, level, result, label);
      const text = `Trackdraw${daily ? ` daily ${todayKey()}` : ''}: I drew ${track.shortName} from memory and scored ${result.total}/100 (${level}).`;
      const how = await shareScoreCard(blob, `trackdraw-${track.id}-${result.total}.png`, text);
      setShareState(how === 'downloaded' ? 'Score card saved' : null);
    } catch {
      setShareState('Sharing failed');
    }
  };

  return (
    <main className="mx-auto max-w-5xl px-4 pb-12 pt-4">
      <div className="mb-3 flex items-center justify-between">
        <button onClick={onHome} className="btn-ghost">
          ← Circuits
        </button>
        <span className="rounded-full border border-[var(--line)] px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
          {daily ? 'Daily · ' : ''}
          {level}
        </span>
      </div>

      <div className="grid gap-6 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:items-start">
        <div>
          <Overlay track={track} result={result} />
          <div className="mt-2">
            <Legend />
          </div>
        </div>

        <div className="flex flex-col gap-5">
          <div>
            <h1 className="text-xl font-bold leading-tight">{track.name}</h1>
            <div className="mt-2 flex items-end gap-3">
              <span className="score-pop font-display text-7xl font-extrabold leading-none text-[var(--accent)] tabular-nums" data-testid="score">
                {result.total}
              </span>
              <span className="pb-2 text-[var(--muted)]">/ 100</span>
              {newBest && <span className="mb-2 rounded-full bg-[var(--good)]/15 px-2.5 py-1 text-xs font-semibold text-[var(--good)]">New best!</span>}
            </div>
            {timeMs > 0 && <p className="mt-1 text-xs text-[var(--muted)]">Drawn in {(timeMs / 1000).toFixed(1)} s</p>}
          </div>

          <div className="flex flex-col gap-3">
            <Bar label="Shape" value={result.shape} delay={1800} />
            <Bar label="Corners" value={result.corners} delay={2000} />
            {result.recog !== null && <Bar label="Recognizability" value={result.recog} delay={2200} />}
            {penaltyTotal > 0 && (
              <p className="text-sm text-[var(--bad)]">
                Penalties −{Math.round(penaltyTotal)}
                <span className="text-[var(--muted)]">
                  {[
                    result.penalties.direction && 'wrong direction',
                    result.penalties.rotation && 'rotation',
                    result.penalties.gap && 'unclosed loop',
                  ]
                    .filter(Boolean)
                    .map((s) => ` · ${s}`)
                    .join('')}
                </span>
              </p>
            )}
          </div>

          <ul className="flex flex-col gap-2" data-testid="feedback">
            {feedback.map((f) => (
              <li key={f} className="rounded-xl bg-[var(--panel)] px-4 py-2.5 text-sm leading-snug">
                {f}
              </li>
            ))}
          </ul>

          {result.recognizer && (
            <div className="rounded-xl border border-[var(--line)] p-4">
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-widest text-[var(--muted)]">The AI read this as</h2>
              <ol className="flex flex-col gap-1 text-sm">
                {result.recognizer.top3.map((g) => (
                  <li key={g.id} className="flex justify-between">
                    <span className={g.id === track.id ? 'font-semibold text-[var(--good)]' : ''}>{g.name}</span>
                    <span className="tabular-nums">{Math.round(g.p * 100)}%</span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            <button className="btn-secondary" onClick={onRetry} data-testid="retry">
              Retry
            </button>
            <button className="btn-secondary" onClick={onNext}>
              Next
            </button>
            <button className="btn-primary" onClick={share}>
              Share
            </button>
          </div>
          {shareState && <p className="-mt-2 text-center text-xs text-[var(--muted)]">{shareState}</p>}
        </div>
      </div>
    </main>
  );
}
