import { describe, expect, it } from 'vitest';
import { CANVAS_SIZE } from '../src/data/types.ts';
import { type ScoreResult, scoreDrawing } from '../src/scoring/blend.ts';
import { generateFeedback } from '../src/scoring/feedback.ts';
import type { Pt } from '../src/scoring/geometry.ts';
import type { Level } from '../src/scoring/hints.ts';
import { chicaneRemoved, exactTracing, genericOval, jitteredTracing, loadTracks, otherCircuit } from './fixtures/fixtures.ts';

const tracks = loadTracks();
const score = (t: (typeof tracks)[number], raw: Pt[], level: Level = 'medium'): ScoreResult =>
  scoreDrawing({ track: t, level, raw, canvasSize: CANVAS_SIZE });

describe.each(tracks.map((t) => [t.id, t] as const))('calibration fixtures: %s', (_id, t) => {
  const exact = score(t, exactTracing(t));

  it('exact tracing scores ≥ 95', () => {
    expect(exact.total).toBeGreaterThanOrEqual(95);
    expect(exact.directionMismatch).toBe(false);
  });

  it.each([1, 2, 3])('jittered tracing #%i scores ≥ 85', (seed) => {
    expect(score(t, jitteredTracing(t, seed)).total).toBeGreaterThanOrEqual(85);
  });

  it('removing one chicane clearly lowers Corners and is reported', () => {
    const { points, removed } = chicaneRemoved(t);
    const r = score(t, points);
    expect(r.corners).toBeLessThanOrEqual(exact.corners - 5);
    const missedIdx = r.cornerMatch.missed.map((c) => c.index);
    expect(removed.some((i) => missedIdx.includes(i))).toBe(true);
  });

  it('a generic oval scores ≤ 25', () => {
    expect(score(t, genericOval(t)).total).toBeLessThanOrEqual(25);
  });

  it.each(tracks.filter((o) => o.id !== t.id).map((o) => [o.id, o] as const))('the layout of %s scores ≤ 30', (_oid, o) => {
    expect(score(t, otherCircuit(t, o)).total).toBeLessThanOrEqual(30);
  });

  it('drawing in the wrong direction is detected and penalised', () => {
    const raw = exactTracing(t);
    const reversed = [raw[0], ...raw.slice(1).reverse()];
    const r = score(t, reversed);
    expect(r.directionMismatch).toBe(true);
    expect(r.penalties.direction).toBe(10);
    expect(r.total).toBeLessThanOrEqual(exact.total - 10);
  });

  it('feedback has 2–4 lines', () => {
    for (const r of [exact, score(t, genericOval(t))]) {
      const fb = generateFeedback(t, 'medium', r);
      expect(fb.length).toBeGreaterThanOrEqual(2);
      expect(fb.length).toBeLessThanOrEqual(4);
    }
  });
});

describe('level-dependent rotation tolerance', () => {
  const t = tracks.find((x) => x.id === 'silverstone')!;
  // Players always start at the start/finish line, so rotate about it.
  const [ox, oy] = t.startFinish.point;
  const rotated = (deg: number): Pt[] => {
    const a = (deg * Math.PI) / 180;
    return exactTracing(t).map(([x, y]) => {
      const dx = x - ox;
      const dy = y - oy;
      return [ox + Math.cos(a) * dx - Math.sin(a) * dy, oy + Math.sin(a) * dx + Math.cos(a) * dy] as Pt;
    });
  };

  it('30° is free on Easy but penalised on Medium and Hard', () => {
    const raw = rotated(30);
    const easy = score(t, raw, 'easy');
    const med = score(t, raw, 'medium');
    const hard = score(t, raw, 'hard');
    expect(Math.abs(easy.rotationDeg)).toBeCloseTo(30, 0);
    expect(easy.penalties.rotation).toBe(0);
    expect(med.penalties.rotation).toBeCloseTo(4.5, 0);
    expect(hard.penalties.rotation).toBeCloseTo(12.5, 0);
    expect(easy.total).toBeGreaterThan(med.total);
    expect(med.total).toBeGreaterThan(hard.total);
  });

  it('rotation penalty is capped at 15', () => {
    expect(score(t, rotated(80), 'hard').penalties.rotation).toBe(15);
  });
});

describe('scoring performance', () => {
  it('scores a dense drawing well under the 2 s budget', () => {
    const t = tracks[0];
    const raw = jitteredTracing(t, 9);
    const t0 = performance.now();
    score(t, raw);
    expect(performance.now() - t0).toBeLessThan(250);
  });
});
