import { CANVAS_SIZE, type Track } from '../data/types.ts';
import type { ScoreResult } from '../scoring/blend.ts';
import { StartFinish } from './HintLayer.tsx';
import { pathD } from './svg.ts';

/**
 * Reveal animation: the player's (Procrustes-aligned) line draws in, then the
 * real layout traces over it, then corner markers appear.
 */
export function Overlay({ track, result }: { track: Track; result: ScoreResult }) {
  const missed = new Set(result.cornerMatch.missed.map((c) => c.index));
  // Label each missed name once (a chicane is several detected corners sharing one name).
  const labelled = new Set<string>();
  const labelFor = (name: string | undefined) => {
    if (!name || labelled.has(name)) return null;
    labelled.add(name);
    return name;
  };
  return (
    <svg
      viewBox={`0 0 ${CANVAS_SIZE} ${CANVAS_SIZE}`}
      className="block w-full aspect-square rounded-2xl bg-[var(--canvas)] border border-[var(--line)]"
      role="img"
      aria-label={`Your drawing overlaid on the real ${track.name} layout`}
      data-testid="overlay"
    >
      <path d={pathD(result.aligned, true)} pathLength={1} className="reveal-player" />
      <path d={pathD(track.points, true)} pathLength={1} className="reveal-ref" />
      <g className="reveal-markers">
        {track.corners.map((c) => {
          const [x, y] = track.points[c.index];
          const isMissed = missed.has(c.index);
          const label = isMissed ? labelFor(c.name) : null;
          return (
            <g key={c.index}>
              <circle cx={x} cy={y} r={isMissed ? 13 : 8} fill={isMissed ? 'var(--bad)' : 'var(--good)'} stroke="var(--canvas)" strokeWidth="3" />
              {label && (
                <text x={x + 18} y={y - 14} className="marker-label">
                  {label}
                </text>
              )}
            </g>
          );
        })}
        <StartFinish track={track} />
      </g>
    </svg>
  );
}

export function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--muted)]">
      <span className="flex items-center gap-1.5">
        <span className="inline-block h-1 w-5 rounded bg-[var(--ink)]" /> Your line
      </span>
      <span className="flex items-center gap-1.5">
        <span className="inline-block h-1 w-5 rounded bg-[var(--ref)]" /> Real layout
      </span>
      <span className="flex items-center gap-1.5">
        <span className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--good)]" /> Corner hit
      </span>
      <span className="flex items-center gap-1.5">
        <span className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--bad)]" /> Missed
      </span>
    </div>
  );
}
