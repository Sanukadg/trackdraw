import type { Level } from './hints.ts';

/**
 * Every tunable constant in the scoring engine. The calibration fixtures in
 * tests/fixtures.test.ts were used to set these; change them together.
 */
export const SCORING_CONFIG = {
  nPoints: 256,
  /** Auto-close the loop when the stroke ends this close to its start (fraction of canvas size). */
  snapRadiusFrac: 0.04,

  weights: { shape: 0.35, corners: 0.35, recog: 0.3 },
  /** Used when the recognizer model is unavailable. */
  fallbackWeights: { shape: 0.5, corners: 0.5 },

  /** Shape = 100·exp(−kShape·max(0, d − shapeFreeDist)), d = Fréchet / reference diagonal. */
  kShape: 12,
  shapeFreeDist: 0.02,
  /** Procrustes rotation search limit (degrees). */
  maxRotationDeg: 90,
  /** Allow the drawing's start index to slide by this fraction of the loop when aligning. */
  startShiftFrac: 0.05,

  /** Corners = 100·(dtwMix·dtwSimilarity + (1 − dtwMix)·F1). */
  dtwMix: 0.6,
  /** Sakoe–Chiba band as a fraction of the sequence length. */
  dtwBandFrac: 0.15,
  /** dtwSimilarity = exp(−max(0, meanCost − dtwFreeCost) / dtwTau), cost in radians. */
  dtwTau: 0.18,
  dtwFreeCost: 0.025,
  /** Moving-average window applied to both curves before the turning function. */
  turningSmoothWindow: 3,
  /** Max arc-length distance (fraction of loop, after DTW warping) for a drawn corner to match a reference corner. */
  cornerMatchWindow: 0.05,
  /** Drawn corners smaller than this (radians) never count as "extra". */
  extraCornerMinMagnitude: 0.6,
  /** A drawn corner must turn at least this share of the reference corner's angle to match it. */
  cornerMinMagnitudeRatio: 0.5,
  /** Detect drawn corners on the tremor-smoothed curve (true) or the aligned drawing (false). */
  cornersOnSmoothed: true,

  penalties: {
    direction: 10,
    rotationCap: 15,
    gapFactor: 50,
    gapCap: 10,
  },

  rotation: {
    easy: { freeDeg: 45, perTenDeg: 1 },
    medium: { freeDeg: 15, perTenDeg: 3 },
    hard: { freeDeg: 5, perTenDeg: 5 },
  } satisfies Record<Level, { freeDeg: number; perTenDeg: number }>,
};

export type ScoringConfig = typeof SCORING_CONFIG;
