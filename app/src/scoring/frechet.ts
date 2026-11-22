import { type Pt, dist } from './geometry.ts';

/**
 * Discrete Fréchet distance between two polylines (Eiter & Mannila), O(n·m)
 * time and O(m) memory. For closed loops pass them with the first point
 * repeated at the end.
 */
export function discreteFrechet(p: Pt[], q: Pt[]): number {
  const m = q.length;
  let prev = new Float64Array(m);
  let cur = new Float64Array(m);
  for (let i = 0; i < p.length; i++) {
    for (let j = 0; j < m; j++) {
      const d = dist(p[i], q[j]);
      if (i === 0 && j === 0) cur[j] = d;
      else if (i === 0) cur[j] = Math.max(cur[j - 1], d);
      else if (j === 0) cur[j] = Math.max(prev[0], d);
      else cur[j] = Math.max(Math.min(prev[j], prev[j - 1], cur[j - 1]), d);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[m - 1];
}

export function closeLoop(points: Pt[]): Pt[] {
  return [...points, points[0]];
}

/**
 * Mean distance from each reference point to the nearest drawing point,
 * split into `sectors` equal arc-length sectors of the reference.
 */
export function sectorDeviation(reference: Pt[], drawing: Pt[], sectors = 3): number[] {
  const n = reference.length;
  const sums = new Array(sectors).fill(0);
  const counts = new Array(sectors).fill(0);
  for (let i = 0; i < n; i++) {
    let best = Infinity;
    for (const q of drawing) {
      const d = (reference[i][0] - q[0]) ** 2 + (reference[i][1] - q[1]) ** 2;
      if (d < best) best = d;
    }
    const s = Math.min(sectors - 1, Math.floor((i / n) * sectors));
    sums[s] += Math.sqrt(best);
    counts[s]++;
  }
  return sums.map((v, i) => v / Math.max(1, counts[i]));
}
