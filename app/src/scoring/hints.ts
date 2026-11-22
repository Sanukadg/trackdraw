import { type Pt, bbox, chaikinClosed, convexHull, resample } from './geometry.ts';

export type Level = 'easy' | 'medium' | 'hard';
export const LEVELS: Level[] = ['easy', 'medium', 'hard'];

const HINT_POINTS = 128;

/**
 * Low-pass a closed curve by keeping Fourier harmonics −h..h of the complex
 * signal z = x + iy sampled uniformly by arc length. With arc-length
 * parameterisation this is equivalent to elliptic Fourier truncation.
 */
export function fourierLowPass(points: Pt[], harmonics: number, outPoints = HINT_POINTS): Pt[] {
  const n = points.length;
  const coeffs: { k: number; re: number; im: number }[] = [];
  for (let k = -harmonics; k <= harmonics; k++) {
    let re = 0;
    let im = 0;
    for (let j = 0; j < n; j++) {
      const a = (-2 * Math.PI * k * j) / n;
      const c = Math.cos(a);
      const s = Math.sin(a);
      re += points[j][0] * c - points[j][1] * s;
      im += points[j][0] * s + points[j][1] * c;
    }
    coeffs.push({ k, re: re / n, im: im / n });
  }
  const out: Pt[] = [];
  for (let m = 0; m < outPoints; m++) {
    const t = m / outPoints;
    let x = 0;
    let y = 0;
    for (const { k, re, im } of coeffs) {
      const a = 2 * Math.PI * k * t;
      const c = Math.cos(a);
      const s = Math.sin(a);
      x += re * c - im * s;
      y += re * s + im * c;
    }
    out.push([x, y]);
  }
  return out;
}

export function smoothHull(points: Pt[]): Pt[] {
  const hull = convexHull(points);
  return resample(chaikinClosed(resample(hull, 64, true), 3), HINT_POINTS, true);
}

/** Rounded rectangle with the track's bounding box: gives away scale and aspect only. */
export function roundedBox(points: Pt[]): Pt[] {
  const b = bbox(points);
  const r = Math.min(b.width, b.height) * 0.3;
  const out: Pt[] = [];
  const cornersC: [number, number, number][] = [
    [b.maxX - r, b.minY + r, -Math.PI / 2],
    [b.maxX - r, b.maxY - r, 0],
    [b.minX + r, b.maxY - r, Math.PI / 2],
    [b.minX + r, b.minY + r, Math.PI],
  ];
  for (const [cx, cy, a0] of cornersC) {
    for (let k = 0; k <= 8; k++) {
      const a = a0 + (k / 8) * (Math.PI / 2);
      out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
  }
  return resample(out, HINT_POINTS, true);
}

/** The hint drawn faintly behind the canvas for a given level. Pure. */
export function makeHint(points: Pt[], level: Level): Pt[] {
  switch (level) {
    case 'easy':
      return fourierLowPass(points, 6);
    case 'medium':
      return smoothHull(points);
    case 'hard':
      return roundedBox(points);
  }
}
