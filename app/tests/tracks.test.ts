import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { N_POINTS, type TrackIndexEntry } from '../src/data/types.ts';
import { dist, signedArea } from '../src/scoring/geometry.ts';
import { LEVELS } from '../src/scoring/hints.ts';
import { TRACK_DIR, loadTracks } from './fixtures/fixtures.ts';

const tracks = loadTracks();

describe('track files', () => {
  it('index lists every track file', () => {
    const index: TrackIndexEntry[] = JSON.parse(readFileSync(join(TRACK_DIR, 'index.json'), 'utf8'));
    expect(index.map((t) => t.id).sort()).toEqual(tracks.map((t) => t.id).sort());
    expect(tracks.length).toBeGreaterThanOrEqual(6);
  });

  describe.each(tracks.map((t) => [t.id, t] as const))('%s', (_id, t) => {
    it(`has ${N_POINTS} points forming a closed, evenly spaced loop`, () => {
      expect(t.points).toHaveLength(N_POINTS);
      const steps = t.points.map((p, i) => dist(p, t.points[(i + 1) % N_POINTS]));
      const mean = steps.reduce((a, b) => a + b, 0) / steps.length;
      // Closing segment is no longer than a regular step: the loop is closed.
      expect(steps[N_POINTS - 1]).toBeLessThan(mean * 1.05);
      // Chords are never longer than the arc-length step, and only shrink a little across sharp vertices.
      for (const s of steps) {
        expect(s).toBeLessThan(mean * 1.05);
        expect(s).toBeGreaterThan(mean * 0.75);
      }
    });

    it('starts on the start/finish line, heading along its tangent', () => {
      expect(dist(t.points[0], t.startFinish.point)).toBeLessThan(1e-6 + 0.01);
      const [tx, ty] = t.startFinish.tangent;
      const h: [number, number] = [t.points[2][0] - t.points[0][0], t.points[2][1] - t.points[0][1]];
      expect((h[0] * tx + h[1] * ty) / Math.hypot(...h)).toBeGreaterThan(0.8);
    });

    it('signed area matches the declared direction (figure-8 tracks excepted)', () => {
      if (t.selfIntersecting) return;
      expect(signedArea(t.points) > 0).toBe(t.direction === 'clockwise');
    });

    it('fits inside the canvas', () => {
      for (const [x, y] of t.points) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(1000);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(1000);
      }
    });

    it('has corners and a hint for every level', () => {
      expect(t.corners.length).toBeGreaterThanOrEqual(5);
      for (const c of t.corners) {
        expect(c.s).toBeGreaterThanOrEqual(0);
        expect(c.s).toBeLessThan(1);
        expect(Math.abs(c.sign)).toBe(1);
      }
      for (const l of LEVELS) expect(t.hints[l].length).toBeGreaterThan(32);
    });
  });
});
