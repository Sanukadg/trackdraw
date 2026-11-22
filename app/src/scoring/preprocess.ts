import {
  type Pt,
  arcLength,
  dedupe,
  dist,
  movingAverage,
  nearestIndex,
  resample,
  reverseLoop,
  rotateIndex,
  signedArea,
} from './geometry.ts';

export interface PreprocessInput {
  /** Pointer samples of the whole path (all pen-down segments concatenated), canvas units. */
  raw: Pt[];
  startFinish: { point: Pt; tangent: Pt };
  direction: 'clockwise' | 'anticlockwise';
  selfIntersecting: boolean;
  nPoints: number;
  snapRadius: number;
}

export interface PreprocessedDrawing {
  /** nPoints, closed loop, index 0 nearest the start/finish line, in race direction. */
  points: Pt[];
  directionMismatch: boolean;
  /** Distance between the stroke's last and first point before closing. */
  gap: number;
  /** True when the gap was larger than the snap radius and had to be bridged on submit. */
  forcedClose: boolean;
}

export class DrawingTooShortError extends Error {
  constructor() {
    super('Drawing is too short to score');
  }
}

export function preprocessDrawing(input: PreprocessInput): PreprocessedDrawing {
  let pts = dedupe(input.raw, 1);
  if (pts.length < 8 || arcLength(pts, false) < input.snapRadius * 2) throw new DrawingTooShortError();
  pts = movingAverage(pts, 3, false);

  const gap = dist(pts[0], pts[pts.length - 1]);
  const forcedClose = gap > input.snapRadius;

  // Work on a dense uniform loop first so the start search and direction test are sampling-independent.
  let loop = resample(pts, input.nPoints * 2, true);
  loop = rotateIndex(loop, nearestIndex(loop, input.startFinish.point));

  // Direction from the travel near the start line; signed area as fallback.
  const n = loop.length;
  const k = Math.max(2, Math.round(n * 0.03));
  const fwd: Pt = [loop[k][0] - loop[n - k][0], loop[k][1] - loop[n - k][1]];
  const fwdLen = Math.hypot(fwd[0], fwd[1]);
  const [tx, ty] = input.startFinish.tangent;
  const cosine = fwdLen > 0 ? (fwd[0] * tx + fwd[1] * ty) / fwdLen : 0;
  let reversed: boolean;
  if (Math.abs(cosine) > 0.3 || input.selfIntersecting) {
    reversed = cosine < 0;
  } else {
    const clockwise = signedArea(loop) > 0;
    reversed = clockwise !== (input.direction === 'clockwise');
  }
  if (reversed) loop = reverseLoop(loop);

  return {
    points: resample(loop, input.nPoints, true),
    directionMismatch: reversed,
    gap,
    forcedClose,
  };
}
