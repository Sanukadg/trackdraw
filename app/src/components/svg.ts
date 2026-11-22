import type { Pt } from '../scoring/geometry.ts';

export function pathD(points: Pt[], closed = false): string {
  if (points.length === 0) return '';
  let d = `M${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`;
  for (let i = 1; i < points.length; i++) d += `L${points[i][0].toFixed(1)} ${points[i][1].toFixed(1)}`;
  return closed ? `${d}Z` : d;
}
