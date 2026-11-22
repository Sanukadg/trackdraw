import { type Pt, TAU, wrapPi } from './geometry.ts';

/**
 * Turning function θ(s): cumulative heading at each (uniformly spaced) sample
 * of a closed loop. θ[i] is the heading of segment i → i+1, unwrapped.
 */
export function turningFunction(points: Pt[]): number[] {
  const n = points.length;
  const out: number[] = new Array(n);
  let prevHeading = 0;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    const h = Math.atan2(b[1] - a[1], b[0] - a[0]);
    out[i] = i === 0 ? h : out[i - 1] + wrapPi(h - prevHeading);
    prevHeading = h;
  }
  return out;
}

/** Shift `theta` by a multiple of 2π so its start sits on the same branch as `ref`. */
export function alignBranch(theta: number[], ref: number[]): number[] {
  const k = Math.round((theta[0] - ref[0]) / TAU);
  return k === 0 ? theta : theta.map((v) => v - k * TAU);
}
