import { useCallback, useRef, useState } from 'react';
import { CANVAS_SIZE, type Track } from '../data/types.ts';
import { SCORING_CONFIG } from '../scoring/config.ts';
import { type Pt, dist } from '../scoring/geometry.ts';
import type { Level } from '../scoring/hints.ts';
import { HintLayer, StartFinish } from './HintLayer.tsx';
import { pathD } from './svg.ts';

export interface DrawingState {
  /** Pen-down segments; each continues from the end of the previous one. */
  segments: Pt[][];
  closed: boolean;
}

export const EMPTY_DRAWING: DrawingState = { segments: [], closed: false };

const SNAP = SCORING_CONFIG.snapRadiusFrac * CANVAS_SIZE;
/** How close to the start line (or to the last point when continuing) a stroke must begin. */
const GRAB_RADIUS = SNAP * 1.6;
/** Path must be at least this long before it can auto-close on the start. */
const MIN_LOOP_LENGTH = CANVAS_SIZE * 0.6;

function pathLength(segments: Pt[][]): number {
  let L = 0;
  for (const s of segments) for (let i = 1; i < s.length; i++) L += dist(s[i - 1], s[i]);
  return L;
}

interface Props {
  track: Track;
  level: Level;
  drawing: DrawingState;
  onChange: (d: DrawingState) => void;
  onFirstStroke?: () => void;
}

export function DrawCanvas({ track, level, drawing, onChange, onFirstStroke }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const liveRef = useRef<SVGPathElement>(null);
  const active = useRef<{ pts: Pt[]; pointerId: number; baseLength: number } | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const toCanvas = useCallback((e: { clientX: number; clientY: number }): Pt => {
    const svg = svgRef.current!;
    const r = svg.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * CANVAS_SIZE, ((e.clientY - r.top) / r.height) * CANVAS_SIZE];
  }, []);

  const start = drawing.segments[0]?.[0];
  const lastSeg = drawing.segments[drawing.segments.length - 1];
  const last = lastSeg?.[lastSeg.length - 1];

  const finish = (pts: Pt[], closed: boolean) => {
    active.current = null;
    liveRef.current?.setAttribute('d', '');
    if (pts.length < 2) return;
    onChange({ segments: [...drawing.segments, pts], closed });
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (drawing.closed || active.current) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const p = toCanvas(e);
    let first: Pt;
    if (drawing.segments.length === 0) {
      if (dist(p, track.startFinish.point) > GRAB_RADIUS) {
        setMessage('Start your line at the start/finish line.');
        return;
      }
      first = track.startFinish.point;
      onFirstStroke?.();
    } else {
      if (dist(p, last!) > GRAB_RADIUS) {
        setMessage('Continue from the end of your line (the glowing dot).');
        return;
      }
      first = last!;
    }
    setMessage(null);
    e.currentTarget.setPointerCapture(e.pointerId);
    active.current = { pts: [first, p], pointerId: e.pointerId, baseLength: pathLength(drawing.segments) };
    liveRef.current?.setAttribute('d', pathD(active.current.pts));
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const a = active.current;
    if (!a || e.pointerId !== a.pointerId) return;
    const events = e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent];
    const loopStart = start ?? a.pts[0];
    for (const ev of events.length ? events : [e.nativeEvent]) {
      const p = toCanvas(ev);
      const prev = a.pts[a.pts.length - 1];
      const step = dist(p, prev);
      if (step < 1) continue;
      a.pts.push(p);
      a.baseLength += step;
      // Auto-close as soon as the line comes back to the start after a real lap.
      if (a.baseLength > MIN_LOOP_LENGTH && dist(p, loopStart) <= SNAP) {
        a.pts.push(loopStart);
        finish(a.pts, true);
        return;
      }
    }
    liveRef.current?.setAttribute('d', pathD(a.pts));
  };

  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const a = active.current;
    if (!a || e.pointerId !== a.pointerId) return;
    finish(a.pts, false);
  };

  return (
    <div className="relative">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${CANVAS_SIZE} ${CANVAS_SIZE}`}
        className="block w-full aspect-square rounded-2xl bg-[var(--canvas)] border border-[var(--line)] touch-none select-none cursor-crosshair"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        data-testid="draw-canvas"
        role="img"
        aria-label={`Drawing area for ${track.name}`}
      >
        <defs>
          <pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse">
            <path d="M50 0H0V50" fill="none" stroke="var(--grid)" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width={CANVAS_SIZE} height={CANVAS_SIZE} fill="url(#grid)" />
        <HintLayer track={track} level={level} />
        {drawing.segments.map((s, i) => (
          <path key={i} d={pathD(s)} className="ink" />
        ))}
        <path ref={liveRef} className="ink" />
        <StartFinish track={track} pulse={drawing.segments.length === 0} />
        {last && !drawing.closed && <circle cx={last[0]} cy={last[1]} r="11" className="pen-dot" />}
        {start && !drawing.closed && drawing.segments.length > 0 && (
          <circle cx={start[0]} cy={start[1]} r={SNAP} fill="none" stroke="var(--accent)" strokeOpacity="0.5" strokeDasharray="6 6" strokeWidth="2" />
        )}
      </svg>
      {message && (
        <div role="status" className="absolute left-1/2 top-3 -translate-x-1/2 rounded-full bg-black/80 px-4 py-1.5 text-sm text-white">
          {message}
        </div>
      )}
    </div>
  );
}
