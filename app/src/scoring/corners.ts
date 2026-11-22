import { type Pt, smoothCircular, turningAngles } from './geometry.ts';

export interface DetectedCorner {
  /** Index of the curvature peak in the (uniformly resampled) loop. */
  index: number;
  /** Normalised arc-length position of the peak, in [0, 1). */
  s: number;
  /** +1 = right-hander, -1 = left-hander (screen coordinates). */
  sign: 1 | -1;
  /** Total turning over the corner, in radians. */
  magnitude: number;
  /** Region of the loop covered by the corner (inclusive indices, may wrap). */
  from: number;
  to: number;
}

export interface CornerOptions {
  /** Smoothing window for the per-sample turning angle. */
  window: number;
  /** A sample is "in a corner" when |smoothed turning| exceeds this (rad/sample). */
  activeThreshold: number;
  /** Discard corners with less total turning than this (radians). */
  minMagnitude: number;
}

export const REFERENCE_CORNER_OPTIONS: CornerOptions = {
  window: 5,
  activeThreshold: 0.03,
  minMagnitude: 0.4,
};

/** Drawings are pre-smoothed; accept slightly smaller corners so near-misses still match (extras are filtered by size later). */
export const DRAWING_CORNER_OPTIONS: CornerOptions = {
  window: 5,
  activeThreshold: 0.03,
  minMagnitude: 0.3,
};

/**
 * Find corners as contiguous runs of same-signed curvature above a threshold.
 * Works on closed, uniformly-resampled loops so thresholds are scale-free.
 */
export function detectCorners(points: Pt[], opts: CornerOptions = REFERENCE_CORNER_OPTIONS): DetectedCorner[] {
  const n = points.length;
  const raw = turningAngles(points);
  const sm = smoothCircular(raw, opts.window);
  const state = sm.map((v) => (v > opts.activeThreshold ? 1 : v < -opts.activeThreshold ? -1 : 0));

  // Start scanning at a boundary so wrap-around runs aren't split.
  let start = state.findIndex((v, i) => v !== state[(i - 1 + n) % n]);
  if (start < 0) return []; // constant state: a circle or a line, no distinct corners

  const corners: DetectedCorner[] = [];
  let i = 0;
  while (i < n) {
    const idx = (start + i) % n;
    const sign = state[idx];
    let len = 1;
    while (len < n && state[(start + i + len) % n] === sign) len++;
    if (sign !== 0) {
      let total = 0;
      let peak = idx;
      for (let k = 0; k < len; k++) {
        const j = (idx + k) % n;
        total += raw[j];
        if (Math.abs(sm[j]) > Math.abs(sm[peak])) peak = j;
      }
      if (Math.abs(total) >= opts.minMagnitude) {
        corners.push({
          index: peak,
          s: peak / n,
          sign: sign as 1 | -1,
          magnitude: Math.abs(total),
          from: idx,
          to: (idx + len - 1) % n,
        });
      }
    }
    i += len;
  }
  return corners.sort((a, b) => a.index - b.index);
}

export interface RefCorner {
  index: number;
  sign: 1 | -1;
  magnitude: number;
  name?: string;
}

export interface CornerMatch<R extends RefCorner = RefCorner> {
  matched: { ref: R; drawn: DetectedCorner }[];
  /** Reference corners with no same-direction counterpart (includes flipped ones). */
  missed: R[];
  /** Reference corners drawn turning the wrong way. */
  flipped: R[];
  /** Significant drawn corners with no reference counterpart. */
  extra: DetectedCorner[];
  f1: number;
}

/**
 * Match drawn corners to reference corners along a DTW warping path given as
 * [refIndex, drawIndex] pairs. Same-direction matches are taken first
 * (closest first), then opposite-direction ones are recorded as flips.
 */
export function matchCorners<R extends RefCorner>(
  ref: R[],
  drawn: DetectedCorner[],
  path: [number, number][],
  n: number,
  window: number,
  extraMinMagnitude: number,
  /** A drawn corner must turn at least this fraction of the reference corner's angle to count. */
  minMagnitudeRatio = 0,
): CornerMatch<R> {
  // Map each drawing index to the mean reference index it was warped onto.
  const sum = new Array(n).fill(0);
  const cnt = new Array(n).fill(0);
  for (const [i, j] of path) {
    sum[j] += i;
    cnt[j]++;
  }
  const toRef = (j: number) => (cnt[j] ? sum[j] / cnt[j] : j);
  const circ = (a: number, b: number) => {
    const d = Math.abs(a - b) % n;
    return Math.min(d, n - d);
  };

  const pairs: { r: number; d: number; dist: number; same: boolean }[] = [];
  ref.forEach((rc, r) =>
    drawn.forEach((dc, d) => {
      const dd = circ(rc.index, toRef(dc.index));
      if (dd <= window && dc.magnitude >= minMagnitudeRatio * rc.magnitude) pairs.push({ r, d, dist: dd, same: rc.sign === dc.sign });
    }),
  );
  pairs.sort((a, b) => a.dist - b.dist);

  const refUsed = new Set<number>();
  const drawUsed = new Set<number>();
  const matched: CornerMatch<R>['matched'] = [];
  for (const p of pairs) {
    if (!p.same || refUsed.has(p.r) || drawUsed.has(p.d)) continue;
    refUsed.add(p.r);
    drawUsed.add(p.d);
    matched.push({ ref: ref[p.r], drawn: drawn[p.d] });
  }
  const flipped: R[] = [];
  for (const p of pairs) {
    if (p.same || refUsed.has(p.r) || drawUsed.has(p.d)) continue;
    if (drawn[p.d].magnitude < extraMinMagnitude) continue;
    refUsed.add(p.r);
    drawUsed.add(p.d);
    flipped.push(ref[p.r]);
  }

  const missed = ref.filter((_, r) => !refUsed.has(r) || flipped.includes(ref[r]));
  const extra = drawn.filter((dc, d) => !drawUsed.has(d) && dc.magnitude >= extraMinMagnitude);
  const tp = matched.length;
  const f1 = tp === 0 ? 0 : (2 * tp) / (2 * tp + missed.length + extra.length);
  matched.sort((a, b) => a.ref.index - b.ref.index);
  return { matched, missed, flipped, extra, f1 };
}
