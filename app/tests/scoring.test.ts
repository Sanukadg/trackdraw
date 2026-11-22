import { describe, expect, it } from 'vitest';
import { detectCorners } from '../src/scoring/corners.ts';
import { dtw } from '../src/scoring/dtw.ts';
import { closeLoop, discreteFrechet } from '../src/scoring/frechet.ts';
import { type Pt, applySimilarity, invertSimilarity, resample, signedArea, wrapPi } from '../src/scoring/geometry.ts';
import { fourierLowPass, makeHint } from '../src/scoring/hints.ts';
import { DrawingTooShortError, preprocessDrawing } from '../src/scoring/preprocess.ts';
import { fitSimilarity } from '../src/scoring/procrustes.ts';
import { turningFunction } from '../src/scoring/turning.ts';

const circle = (n: number, r = 100, cx = 500, cy = 500): Pt[] =>
  Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * 2 * Math.PI), cy + r * Math.sin((i / n) * 2 * Math.PI)] as Pt);

const square = (s = 200): Pt[] =>
  resample(
    [
      [0, 0],
      [s, 0],
      [s, s],
      [0, s],
    ],
    256,
    true,
  );

describe('geometry', () => {
  it('wrapPi keeps angles in [−π, π)', () => {
    expect(Math.abs(wrapPi(3 * Math.PI))).toBeCloseTo(Math.PI);
    expect(wrapPi(-0.5)).toBeCloseTo(-0.5);
    expect(wrapPi(2 * Math.PI + 0.1)).toBeCloseTo(0.1);
  });

  it('resample spaces points evenly', () => {
    const r = resample(square(), 64, true);
    expect(r).toHaveLength(64);
    expect(r[0]).toEqual([0, 0]);
    expect(r[16][0]).toBeCloseTo(200);
  });

  it('signed area is positive for screen-clockwise loops', () => {
    expect(signedArea(square())).toBeGreaterThan(0); // (0,0)→(s,0)→(s,s): right then down = clockwise on screen
  });
});

describe('procrustes', () => {
  it('recovers a known similarity transform', () => {
    const src = square();
    const t = { scale: 0.5, angle: 0.4, from: [100, 100] as Pt, to: [600, 300] as Pt };
    const dst = applySimilarity(src, t);
    const fit = fitSimilarity(src, dst);
    expect(fit.transform.scale).toBeCloseTo(0.5, 6);
    expect(fit.transform.angle).toBeCloseTo(0.4, 6);
    expect(fit.rms).toBeLessThan(1e-6);
    const back = applySimilarity(dst, invertSimilarity(fit.transform));
    expect(back[10][0]).toBeCloseTo(src[10][0], 6);
  });

  it('clamps rotation to the allowed range', () => {
    const src = square();
    const dst = applySimilarity(src, { scale: 1, angle: 2.5, from: [0, 0], to: [0, 0] });
    expect(fitSimilarity(src, dst, Math.PI / 2).transform.angle).toBeCloseTo(Math.PI / 2);
  });
});

describe('fréchet', () => {
  it('is zero for identical curves and the offset for translated ones', () => {
    const c = circle(64);
    expect(discreteFrechet(closeLoop(c), closeLoop(c))).toBe(0);
    const moved = c.map(([x, y]) => [x + 7, y] as Pt);
    expect(discreteFrechet(closeLoop(c), closeLoop(moved))).toBeCloseTo(7);
  });
});

describe('turning function and DTW', () => {
  it('a circle turns through 2π', () => {
    const th = turningFunction(circle(128));
    expect(th[127] - th[0]).toBeCloseTo(2 * Math.PI * (127 / 128), 1);
  });

  it('DTW absorbs a time shift that plain differencing does not', () => {
    const a = Array.from({ length: 100 }, (_, i) => (i > 40 ? 1 : 0));
    const b = Array.from({ length: 100 }, (_, i) => (i > 50 ? 1 : 0));
    expect(dtw(a, b, 0.15).meanCost).toBe(0);
    expect(dtw(a, b, 0.05).meanCost).toBeGreaterThan(0);
  });
});

describe('corners', () => {
  it('finds four right-handers on a clockwise square', () => {
    const c = detectCorners(square());
    expect(c).toHaveLength(4);
    expect(c.every((k) => k.sign === 1)).toBe(true);
    for (const k of c) expect(k.magnitude).toBeCloseTo(Math.PI / 2, 1);
  });

  it('finds none on a circle', () => {
    expect(detectCorners(circle(256))).toHaveLength(0);
  });
});

describe('preprocess', () => {
  const sf = { point: [0, 0] as Pt, tangent: [1, 0] as Pt };
  const base = { startFinish: sf, direction: 'clockwise' as const, selfIntersecting: false, nPoints: 256, snapRadius: 40 };

  it('rotates to the start line and keeps race direction', () => {
    const raw = resample(square(), 300, true);
    const p = preprocessDrawing({ ...base, raw: [...raw.slice(100), ...raw.slice(0, 100)] });
    expect(p.points).toHaveLength(256);
    expect(Math.hypot(...p.points[0])).toBeLessThan(2);
    expect(p.directionMismatch).toBe(false);
  });

  it('reverses and flags a drawing made the wrong way', () => {
    const raw = resample(square(), 300, true).reverse();
    const p = preprocessDrawing({ ...base, raw });
    expect(p.directionMismatch).toBe(true);
    expect(p.points[4][0]).toBeGreaterThan(0); // heading +x after reversal
  });

  it('flags a forced close when the stroke ends far from the start', () => {
    const raw = resample(square(), 300, true).slice(0, 220);
    const p = preprocessDrawing({ ...base, raw });
    expect(p.forcedClose).toBe(true);
    expect(p.gap).toBeGreaterThan(40);
  });

  it('rejects scribbles that are too short', () => {
    expect(() => preprocessDrawing({ ...base, raw: [[0, 0], [5, 5]] })).toThrow(DrawingTooShortError);
  });
});

describe('hints', () => {
  it('Fourier low-pass with many harmonics reproduces the curve', () => {
    const sq = square();
    const rec = fourierLowPass(sq, 60, 256);
    expect(discreteFrechet(closeLoop(sq), closeLoop(rec))).toBeLessThan(8);
  });

  it('every level produces a closed hint', () => {
    for (const l of ['easy', 'medium', 'hard'] as const) expect(makeHint(square(), l).length).toBe(128);
  });
});
