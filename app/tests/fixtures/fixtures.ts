/**
 * Calibration fixtures: synthetic drawings of each launch circuit with known
 * expected score ranges. They set the constants in src/scoring/config.ts and
 * guard against regressions.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Track } from '../../src/data/types.ts';
import { detectCorners } from '../../src/scoring/corners.ts';
import { type Pt, bbox, centroid, nearestIndex, resample, rotateIndex, signedArea } from '../../src/scoring/geometry.ts';

export const TRACK_DIR = join(import.meta.dirname, '../../public/tracks');

export function loadTracks(): Track[] {
  return readdirSync(TRACK_DIR)
    .filter((f) => f.endsWith('.json') && f !== 'index.json')
    .sort()
    .map((f) => JSON.parse(readFileSync(join(TRACK_DIR, f), 'utf8')) as Track);
}

/** Mulberry32: small deterministic PRNG. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(r: () => number) {
  return Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
}

/** Exact tracing, densely sampled like real pointer input. */
export function exactTracing(t: Track): Pt[] {
  return resample(t.points, 700, true).concat([t.points[0]]);
}

/** A careful but human tracing: smooth wobble, hand tremor, slight scale/rotation, small closing gap. */
export function jitteredTracing(t: Track, seed = 1): Pt[] {
  const r = rng(seed);
  const diag = bbox(t.points).diag;
  const pts = resample(t.points, 700, true);
  const n = pts.length;
  // Low-frequency wobble from a few random sinusoids.
  const waves = Array.from({ length: 4 }, () => ({
    f: 2 + Math.floor(r() * 6),
    ph: r() * Math.PI * 2,
    ax: (r() - 0.5) * 0.02 * diag,
    ay: (r() - 0.5) * 0.02 * diag,
  }));
  const c = centroid(pts);
  const rot = (3 * Math.PI) / 180;
  const sc = 0.95;
  const out = pts.map(([x, y], i) => {
    const u = i / n;
    let dx = 0;
    let dy = 0;
    for (const w of waves) {
      dx += w.ax * Math.sin(2 * Math.PI * w.f * u + w.ph);
      dy += w.ay * Math.cos(2 * Math.PI * w.f * u + w.ph);
    }
    dx += gaussian(r) * 0.002 * diag;
    dy += gaussian(r) * 0.002 * diag;
    const px = x + dx - c[0];
    const py = y + dy - c[1];
    return [c[0] + sc * (Math.cos(rot) * px - Math.sin(rot) * py), c[1] + sc * (Math.sin(rot) * px + Math.cos(rot) * py)] as Pt;
  });
  return out.slice(0, n - 4); // stop just short of the start: small gap, within snap radius
}

/**
 * Tracing with the tightest chicane (adjacent opposite-direction corners)
 * straightened out. Falls back to the sharpest corner if there is no chicane.
 */
export function chicaneRemoved(t: Track): { points: Pt[]; removed: number[] } {
  const det = detectCorners(t.points);
  const n = t.points.length;
  let best: [number, number] | null = null;
  let bestGap = Infinity;
  for (let i = 0; i < det.length; i++) {
    const a = det[i];
    const b = det[(i + 1) % det.length];
    const gap = (b.index - a.index + n) % n;
    if (a.sign !== b.sign && gap < bestGap && gap <= 16 && b.index > a.index) {
      bestGap = gap;
      best = [i, i + 1];
    }
  }
  if (!best) {
    let k = 0;
    det.forEach((c, i) => {
      if (c.magnitude > det[k].magnitude && c.index > 6 && c.index < n - 6) k = i;
    });
    best = [k, k];
  }
  const from = Math.max(1, det[best[0]].from - 3);
  const to = Math.min(n - 1, det[best[1]].to + 3);
  const pts = t.points.map((p) => [p[0], p[1]] as Pt);
  for (let i = from + 1; i < to; i++) {
    const u = (i - from) / (to - from);
    pts[i] = [pts[from][0] + (pts[to][0] - pts[from][0]) * u, pts[from][1] + (pts[to][1] - pts[from][1]) * u];
  }
  return { points: resample(pts, 700, true).concat([pts[0]]), removed: [det[best[0]].index, det[best[1]].index] };
}

/** An ellipse filling the track's bounding box, drawn in race direction from the start line. */
export function genericOval(t: Track): Pt[] {
  const b = bbox(t.points);
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  let pts: Pt[] = Array.from({ length: 400 }, (_, i) => {
    const a = (i / 400) * Math.PI * 2;
    return [cx + (b.width / 2) * Math.cos(a), cy + (b.height / 2) * Math.sin(a)] as Pt;
  });
  if (signedArea(pts) > 0 !== (t.direction === 'clockwise')) pts.reverse();
  pts = rotateIndex(pts, nearestIndex(pts, t.startFinish.point));
  return pts.concat([pts[0]]);
}

/** Another circuit's layout, started at this circuit's start line. */
export function otherCircuit(t: Track, other: Track): Pt[] {
  const pts = rotateIndex(other.points, nearestIndex(other.points, t.startFinish.point));
  return resample(pts, 700, true).concat([pts[0]]);
}
