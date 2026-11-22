import { type Pt, type Similarity, applySimilarity, centroid, rotateIndex } from './geometry.ts';

export interface ProcrustesResult {
  transform: Similarity;
  /** Drawing mapped into the reference frame (after any start shift). */
  aligned: Pt[];
  /** Start-index shift applied to the drawing. */
  shift: number;
  /** RMS residual in reference units. */
  rms: number;
}

/**
 * Closed-form 2D similarity Procrustes for index-corresponded point sets:
 * find s, θ, t minimising Σ‖s·R(θ)(xᵢ − x̄) + ȳ − yᵢ‖². In 2D this needs no SVD:
 * θ = atan2(Σ x×y, Σ x·y). The angle is clamped to ±maxAngle.
 */
export function fitSimilarity(src: Pt[], dst: Pt[], maxAngle = Math.PI / 2): { transform: Similarity; rms: number } {
  const cs = centroid(src);
  const cd = centroid(dst);
  let a = 0;
  let b = 0;
  let ss = 0;
  for (let i = 0; i < src.length; i++) {
    const x0 = src[i][0] - cs[0];
    const x1 = src[i][1] - cs[1];
    const y0 = dst[i][0] - cd[0];
    const y1 = dst[i][1] - cd[1];
    a += x0 * y0 + x1 * y1;
    b += x0 * y1 - x1 * y0;
    ss += x0 * x0 + x1 * x1;
  }
  let angle = Math.atan2(b, a);
  if (angle > maxAngle) angle = maxAngle;
  if (angle < -maxAngle) angle = -maxAngle;
  const scale = ss > 0 ? Math.max(1e-9, (a * Math.cos(angle) + b * Math.sin(angle)) / ss) : 1;
  const transform: Similarity = { scale, angle, from: cs, to: cd };
  const mapped = applySimilarity(src, transform);
  let err = 0;
  for (let i = 0; i < mapped.length; i++) err += (mapped[i][0] - dst[i][0]) ** 2 + (mapped[i][1] - dst[i][1]) ** 2;
  return { transform, rms: Math.sqrt(err / src.length) };
}

/** Procrustes with a small search over the drawing's start index (players rarely start exactly on the line). */
export function alignToReference(drawing: Pt[], reference: Pt[], maxShift: number, maxAngle: number): ProcrustesResult {
  let best: ProcrustesResult | null = null;
  for (let shift = -maxShift; shift <= maxShift; shift++) {
    const d = rotateIndex(drawing, shift);
    const { transform, rms } = fitSimilarity(d, reference, maxAngle);
    if (!best || rms < best.rms) best = { transform, rms, shift, aligned: applySimilarity(d, transform) };
  }
  return best!;
}
