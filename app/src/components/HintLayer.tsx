import type { Track } from '../data/types.ts';
import type { Level } from '../scoring/hints.ts';
import { pathD } from './svg.ts';

/** The faint, level-dependent hint shape behind the drawing area. */
export function HintLayer({ track, level }: { track: Track; level: Level }) {
  return (
    <path
      d={pathD(track.hints[level], true)}
      fill="var(--hint-fill)"
      stroke="var(--hint-stroke)"
      strokeWidth={level === 'easy' ? 34 : 10}
      strokeLinejoin="round"
      strokeDasharray={level === 'easy' ? undefined : '18 14'}
      data-testid="hint"
    />
  );
}

/** Start/finish line (chequered bar across the track) plus the race-direction arrow. */
export function StartFinish({ track, pulse = false }: { track: Track; pulse?: boolean }) {
  const [x, y] = track.startFinish.point;
  const [tx, ty] = track.startFinish.tangent;
  const angle = (Math.atan2(ty, tx) * 180) / Math.PI;
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`} pointerEvents="none">
      {pulse && (
        <circle r="40" fill="none" stroke="var(--accent)" strokeWidth="3" className="sf-pulse" />
      )}
      {/* chequered bar perpendicular to the direction of travel */}
      {[-3, -2, -1, 0, 1, 2].map((i) => (
        <g key={i}>
          <rect x={-6} y={i * 8} width={6} height={8} fill={i % 2 ? '#fff' : '#111'} />
          <rect x={0} y={i * 8} width={6} height={8} fill={i % 2 ? '#111' : '#fff'} />
        </g>
      ))}
      <rect x={-6} y={-24} width={12} height={48} fill="none" stroke="#fff" strokeWidth="1.5" />
      {/* direction arrow */}
      <path d="M14 0 H52" stroke="var(--accent)" strokeWidth="6" strokeLinecap="round" />
      <path d="M46 -11 L62 0 L46 11 Z" fill="var(--accent)" />
    </g>
  );
}
