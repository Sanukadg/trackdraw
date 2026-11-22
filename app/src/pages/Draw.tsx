import { useEffect, useRef, useState } from 'react';
import { DrawCanvas, type DrawingState, EMPTY_DRAWING } from '../components/DrawCanvas.tsx';
import { loadTrack } from '../data/tracks.ts';
import { CANVAS_SIZE, type Track } from '../data/types.ts';
import { type ScoreResult, scoreDrawing } from '../scoring/blend.ts';
import type { Level } from '../scoring/hints.ts';
import { DrawingTooShortError } from '../scoring/preprocess.ts';

export interface RoundResult {
  track: Track;
  level: Level;
  result: ScoreResult;
  timeMs: number;
}

interface Props {
  trackId: string;
  level: Level;
  daily: boolean;
  onBack: () => void;
  onScored: (r: RoundResult) => void;
}

export function Draw({ trackId, level, daily, onBack, onScored }: Props) {
  const [track, setTrack] = useState<Track | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drawing, setDrawing] = useState<DrawingState>(EMPTY_DRAWING);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const startedAt = useRef<number | null>(null);

  useEffect(() => {
    let live = true;
    loadTrack(trackId).then(
      (t) => live && setTrack(t),
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [trackId]);

  const submit = () => {
    if (!track) return;
    const raw = drawing.segments.flatMap((s, i) => (i === 0 ? s : s.slice(1)));
    try {
      const result = scoreDrawing({ track, level, raw, canvasSize: CANVAS_SIZE });
      onScored({ track, level, result, timeMs: startedAt.current ? performance.now() - startedAt.current : 0 });
    } catch (e) {
      if (e instanceof DrawingTooShortError) setSubmitError('Draw a bit more of the lap before submitting.');
      else throw e;
    }
  };

  const undo = () => {
    setSubmitError(null);
    setDrawing((d) => ({ segments: d.segments.slice(0, -1), closed: false }));
  };
  const clear = () => {
    setSubmitError(null);
    setDrawing(EMPTY_DRAWING);
    startedAt.current = null;
  };

  const hasInk = drawing.segments.length > 0;

  return (
    <main className="mx-auto flex max-w-3xl flex-col px-4 pb-8 pt-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <button onClick={onBack} className="btn-ghost" aria-label="Back to circuits">
          ← Circuits
        </button>
        <span className="rounded-full border border-[var(--line)] px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
          {daily ? 'Daily · ' : ''}
          {level}
        </span>
      </div>

      {error && <p className="text-[var(--bad)]">Couldn't load the circuit: {error}</p>}
      {track && (
        <>
          <h1 className="text-2xl font-extrabold leading-tight sm:text-3xl" data-testid="track-name">
            {track.name}
          </h1>
          <p className="mb-3 mt-1 text-sm text-[var(--muted)]">
            {track.country} · {(track.lengthM / 1000).toFixed(3)} km · runs {track.direction}
            {level === 'easy' && <> · {track.corners.length} corners</>}
          </p>
          <p className="mb-3 text-sm">
            {drawing.closed
              ? 'Loop closed. Submit when ready.'
              : hasInk
                ? 'Keep going and finish back at the start line. Lift and continue from the glowing dot anytime.'
                : 'Start at the chequered line and follow the arrow.'}
          </p>

          <div className="mx-auto w-full max-w-[min(100%,calc(100dvh-260px))] min-w-[280px]">
            <DrawCanvas
              track={track}
              level={level}
              drawing={drawing}
              onChange={(d) => {
                setSubmitError(null);
                setDrawing(d);
              }}
              onFirstStroke={() => {
                startedAt.current ??= performance.now();
              }}
            />
          </div>

          {submitError && (
            <p role="alert" className="mt-2 text-center text-sm text-[var(--bad)]">
              {submitError}
            </p>
          )}

          <div className="mt-4 grid grid-cols-3 gap-2">
            <button className="btn-secondary" onClick={undo} disabled={!hasInk} data-testid="undo">
              Undo
            </button>
            <button className="btn-secondary" onClick={clear} disabled={!hasInk}>
              Clear
            </button>
            <button className="btn-primary" onClick={submit} disabled={!hasInk} data-testid="submit" data-closed={drawing.closed}>
              Submit
            </button>
          </div>
        </>
      )}
    </main>
  );
}
