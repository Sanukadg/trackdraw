import type { Pt } from '../scoring/geometry.ts';
import type { Level } from '../scoring/hints.ts';

export interface TrackCorner {
  /** Normalised arc-length position (0 = start/finish line). */
  s: number;
  /** Index into `points`. */
  index: number;
  sign: 1 | -1;
  magnitude: number;
  name?: string;
}

/** Contents of public/tracks/<id>.json, produced by scripts/build-tracks.ts. */
export interface Track {
  id: string;
  name: string;
  shortName: string;
  country: string;
  difficulty: 'easy' | 'medium' | 'hard';
  lengthM: number;
  direction: 'clockwise' | 'anticlockwise';
  /** 256 points in canvas units (viewBox 0..1000), index 0 at the start/finish line, in race direction. */
  points: Pt[];
  startFinish: { point: Pt; tangent: Pt };
  corners: TrackCorner[];
  hints: Record<Level, Pt[]>;
  selfIntersecting: boolean;
  /** Display rotation applied to north-up geometry, and canvas units per metre. */
  fit: { rotationDeg: number; unitsPerMetre: number };
}

export interface TrackIndexEntry {
  id: string;
  name: string;
  shortName: string;
  country: string;
  difficulty: Track['difficulty'];
}

export const CANVAS_SIZE = 1000;
export const N_POINTS = 256;
