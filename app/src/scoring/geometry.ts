/**
 * Small 2D geometry toolkit shared by the scoring engine and the offline
 * track build script. Pure functions, no DOM.
 *
 * Coordinates are screen-style (x right, y down). In this frame a positive
 * shoelace area means the loop runs clockwise on screen, and a positive cross
 * product between successive segments is a right-hand turn.
 */

export type Pt = [number, number];

export const TAU = Math.PI * 2;

export function dist(a: Pt, b: Pt): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/** Wrap an angle to [-π, π). */
export function wrapPi(a: number): number {
  let x = (a + Math.PI) % TAU;
  if (x < 0) x += TAU;
  return x - Math.PI;
}

/** Remove consecutive points closer than `minDist`. */
export function dedupe(points: Pt[], minDist = 1): Pt[] {
  if (points.length === 0) return [];
  const out: Pt[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    if (dist(points[i], out[out.length - 1]) >= minDist) out.push(points[i]);
  }
  return out;
}

/** If the last point duplicates the first, drop it (we keep loops "open-stored, closed-implied"). */
export function stripClosingPoint(points: Pt[], eps = 1e-9): Pt[] {
  if (points.length > 1 && dist(points[0], points[points.length - 1]) <= eps) {
    return points.slice(0, -1);
  }
  return points;
}

/** Total length; for closed loops includes the segment from last back to first. */
export function arcLength(points: Pt[], closed: boolean): number {
  let L = 0;
  for (let i = 1; i < points.length; i++) L += dist(points[i - 1], points[i]);
  if (closed && points.length > 1) L += dist(points[points.length - 1], points[0]);
  return L;
}

/**
 * Resample to `n` points equally spaced by arc length. For a closed loop the
 * points are spread over the full loop (the closing segment included) and the
 * first point is kept fixed.
 */
export function resample(points: Pt[], n: number, closed: boolean): Pt[] {
  if (points.length === 0) return [];
  const pts = closed ? [...points, points[0]] : points;
  const cum: number[] = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dist(pts[i - 1], pts[i]));
  const total = cum[cum.length - 1];
  if (total === 0) return Array.from({ length: n }, () => [pts[0][0], pts[0][1]] as Pt);
  const step = closed ? total / n : total / (n - 1);
  const out: Pt[] = [];
  let j = 1;
  for (let k = 0; k < n; k++) {
    const target = k * step;
    while (j < cum.length - 1 && cum[j] < target) j++;
    const seg = cum[j] - cum[j - 1];
    const t = seg > 0 ? (target - cum[j - 1]) / seg : 0;
    const a = pts[j - 1];
    const b = pts[j];
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}

/** Shoelace signed area (positive = clockwise on screen, y-down). */
export function signedArea(points: Pt[]): number {
  let A = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    A += a[0] * b[1] - b[0] * a[1];
  }
  return A / 2;
}

export function centroid(points: Pt[]): Pt {
  let x = 0;
  let y = 0;
  for (const p of points) {
    x += p[0];
    y += p[1];
  }
  return [x / points.length, y / points.length];
}

export interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  diag: number;
}

export function bbox(points: Pt[]): BBox {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  const width = maxX - minX;
  const height = maxY - minY;
  return { minX, minY, maxX, maxY, width, height, diag: Math.hypot(width, height) };
}

/** Rotate point order so that index `start` becomes index 0. */
export function rotateIndex<T>(points: T[], start: number): T[] {
  const n = points.length;
  const s = ((start % n) + n) % n;
  return [...points.slice(s), ...points.slice(0, s)];
}

/** Reverse a closed loop but keep point 0 at index 0. */
export function reverseLoop(points: Pt[]): Pt[] {
  return [points[0], ...points.slice(1).reverse()];
}

export function nearestIndex(points: Pt[], p: Pt): number {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < points.length; i++) {
    const d = (points[i][0] - p[0]) ** 2 + (points[i][1] - p[1]) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/** Moving-average smoothing with a centred window (wraps for closed loops). */
export function movingAverage(points: Pt[], window: number, closed: boolean): Pt[] {
  const n = points.length;
  const h = Math.floor(window / 2);
  if (h === 0 || n < 3) return points.map((p) => [p[0], p[1]] as Pt);
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    let x = 0;
    let y = 0;
    let c = 0;
    for (let k = -h; k <= h; k++) {
      let j = i + k;
      if (closed) j = ((j % n) + n) % n;
      else if (j < 0 || j >= n) continue;
      x += points[j][0];
      y += points[j][1];
      c++;
    }
    out.push([x / c, y / c]);
  }
  return out;
}

/** Chaikin corner cutting on a closed loop. */
export function chaikinClosed(points: Pt[], iterations = 1): Pt[] {
  let pts = points;
  for (let it = 0; it < iterations; it++) {
    const out: Pt[] = [];
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % n];
      out.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]]);
      out.push([0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]);
    }
    pts = out;
  }
  return pts;
}

/**
 * Signed turning angle at each vertex of a closed, uniformly-sampled loop
 * (positive = right turn on screen). Sum is ±2π for a simple loop.
 */
export function turningAngles(points: Pt[]): number[] {
  const n = points.length;
  const out: number[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const a = points[(i - 1 + n) % n];
    const b = points[i];
    const c = points[(i + 1) % n];
    const h1 = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const h2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
    out[i] = wrapPi(h2 - h1);
  }
  return out;
}

/** Circular moving average of a scalar sequence. */
export function smoothCircular(values: number[], window: number): number[] {
  const n = values.length;
  const h = Math.floor(window / 2);
  const out: number[] = new Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let k = -h; k <= h; k++) s += values[(((i + k) % n) + n) % n];
    out[i] = s / (2 * h + 1);
  }
  return out;
}

/** Andrew's monotone chain convex hull. Returns hull in screen-clockwise order. */
export function convexHull(points: Pt[]): Pt[] {
  const pts = [...points].sort((a, b) => (a[0] === b[0] ? a[1] - b[1] : a[0] - b[0]));
  if (pts.length < 3) return pts;
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Pt[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Pt[] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

/** Applies x' = s·R(θ)·(x − from) + to. */
export interface Similarity {
  scale: number;
  angle: number; // radians, positive = clockwise on screen
  from: Pt;
  to: Pt;
}

export function applySimilarity(points: Pt[], t: Similarity): Pt[] {
  const c = Math.cos(t.angle) * t.scale;
  const s = Math.sin(t.angle) * t.scale;
  return points.map(([x, y]) => {
    const dx = x - t.from[0];
    const dy = y - t.from[1];
    return [c * dx - s * dy + t.to[0], s * dx + c * dy + t.to[1]] as Pt;
  });
}

export function invertSimilarity(t: Similarity): Similarity {
  return { scale: 1 / t.scale, angle: -t.angle, from: t.to, to: t.from };
}

export function round(points: Pt[], decimals = 2): Pt[] {
  const f = 10 ** decimals;
  return points.map(([x, y]) => [Math.round(x * f) / f, Math.round(y * f) / f] as Pt);
}
