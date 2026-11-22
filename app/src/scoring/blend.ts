import type { Track, TrackCorner } from '../data/types.ts';
import { DRAWING_CORNER_OPTIONS, type CornerMatch, type DetectedCorner, detectCorners, matchCorners } from './corners.ts';
import { SCORING_CONFIG, type ScoringConfig } from './config.ts';
import { dtw } from './dtw.ts';
import { closeLoop, discreteFrechet, sectorDeviation } from './frechet.ts';
import { type Pt, type Similarity, bbox, movingAverage } from './geometry.ts';
import type { Level } from './hints.ts';
import { preprocessDrawing } from './preprocess.ts';
import { alignToReference } from './procrustes.ts';
import { alignBranch, turningFunction } from './turning.ts';

/** Output of the (optional) learned recognizer, see src/ml. */
export interface RecognizerOutput {
  pCorrect: number;
  /** Cosine similarity to the true circuit's prototype embedding, already rescaled to 0..1. */
  cosRescaled: number;
  top3: { id: string; name: string; p: number }[];
}

export interface ScoreInput {
  track: Track;
  level: Level;
  /** Concatenated pointer samples of the drawing, canvas units. */
  raw: Pt[];
  canvasSize: number;
  recognizer?: RecognizerOutput | null;
}

export interface ScoreResult {
  total: number;
  shape: number;
  corners: number;
  recog: number | null;
  penalties: { rotation: number; direction: number; gap: number };
  /** Drawing mapped onto the reference (canvas) frame, closed loop. */
  aligned: Pt[];
  /** Maps drawing → reference frame. */
  transform: Similarity;
  rotationDeg: number;
  frechet: number;
  dtwSimilarity: number;
  cornerMatch: CornerMatch<TrackCorner>;
  drawnCorners: DetectedCorner[];
  /** Mean deviation per third of the lap, as a fraction of the reference diagonal. */
  sectorDeviation: number[];
  directionMismatch: boolean;
  forcedClose: boolean;
  recognizer: RecognizerOutput | null;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function rotationPenalty(rotationDeg: number, level: Level, cfg: ScoringConfig = SCORING_CONFIG): number {
  const { freeDeg, perTenDeg } = cfg.rotation[level];
  const over = Math.max(0, Math.abs(rotationDeg) - freeDeg);
  return Math.min(cfg.penalties.rotationCap, (over / 10) * perTenDeg);
}

export function scoreDrawing(input: ScoreInput, cfg: ScoringConfig = SCORING_CONFIG): ScoreResult {
  const { track } = input;
  const n = cfg.nPoints;
  const ref = track.points;
  const diag = bbox(ref).diag;

  // 1. Preprocess.
  const pre = preprocessDrawing({
    raw: input.raw,
    startFinish: track.startFinish,
    direction: track.direction,
    selfIntersecting: track.selfIntersecting,
    nPoints: n,
    snapRadius: cfg.snapRadiusFrac * input.canvasSize,
  });

  // 2. Shape: similarity Procrustes, then Fréchet.
  const al = alignToReference(pre.points, ref, Math.round(cfg.startShiftFrac * n), (cfg.maxRotationDeg * Math.PI) / 180);
  const rotationDeg = (al.transform.angle * 180) / Math.PI;
  const frechet = discreteFrechet(closeLoop(al.aligned), closeLoop(ref)) / diag;
  const shape = 100 * Math.exp(-cfg.kShape * Math.max(0, frechet - cfg.shapeFreeDist));
  const sectors = sectorDeviation(ref, al.aligned).map((d) => d / diag);

  // 3. Corners: turning function + DTW, then corner matching along the warp path.
  // Both curves get the same light smoothing so hand tremor doesn't read as turning.
  const refSmooth = movingAverage(ref, cfg.turningSmoothWindow, true);
  const drawSmooth = movingAverage(al.aligned, cfg.turningSmoothWindow, true);
  const thRef = turningFunction(refSmooth);
  const thDraw = alignBranch(turningFunction(drawSmooth), thRef);
  const warp = dtw(thRef, thDraw, cfg.dtwBandFrac);
  const dtwSimilarity = Math.exp(-Math.max(0, warp.meanCost - cfg.dtwFreeCost) / cfg.dtwTau);
  const drawnCorners = detectCorners(cfg.cornersOnSmoothed ? drawSmooth : al.aligned, DRAWING_CORNER_OPTIONS);
  const cornerMatch = matchCorners(
    track.corners,
    drawnCorners,
    warp.path,
    n,
    cfg.cornerMatchWindow * n,
    cfg.extraCornerMinMagnitude,
    cfg.cornerMinMagnitudeRatio,
  );
  const corners = 100 * (cfg.dtwMix * dtwSimilarity + (1 - cfg.dtwMix) * cornerMatch.f1);

  // 4. Recognizability (optional).
  const recognizer = input.recognizer ?? null;
  const recog = recognizer ? 100 * (0.5 * recognizer.pCorrect + 0.5 * recognizer.cosRescaled) : null;

  // 5. Blend and penalties.
  const base =
    recog === null
      ? cfg.fallbackWeights.shape * shape + cfg.fallbackWeights.corners * corners
      : cfg.weights.shape * shape + cfg.weights.corners * corners + cfg.weights.recog * recog;
  const penalties = {
    rotation: rotationPenalty(rotationDeg, input.level, cfg),
    direction: pre.directionMismatch ? cfg.penalties.direction : 0,
    gap: pre.forcedClose ? Math.min(cfg.penalties.gapCap, (pre.gap / diag) * cfg.penalties.gapFactor) : 0,
  };
  const total = Math.round(clamp(base - penalties.rotation - penalties.direction - penalties.gap, 0, 100));

  return {
    total,
    shape: Math.round(shape),
    corners: Math.round(corners),
    recog: recog === null ? null : Math.round(recog),
    penalties: {
      rotation: Math.round(penalties.rotation * 10) / 10,
      direction: penalties.direction,
      gap: Math.round(penalties.gap * 10) / 10,
    },
    aligned: al.aligned,
    transform: al.transform,
    rotationDeg,
    frechet,
    dtwSimilarity,
    cornerMatch,
    drawnCorners,
    sectorDeviation: sectors,
    directionMismatch: pre.directionMismatch,
    forcedClose: pre.forcedClose,
    recognizer,
  };
}
