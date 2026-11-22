export interface DtwResult {
  /** Mean per-step cost along the optimal path. */
  meanCost: number;
  /** Warping path as [i, j] pairs from (0,0) to (n−1,m−1). */
  path: [number, number][];
}

/**
 * Dynamic Time Warping of two scalar sequences with a Sakoe–Chiba band.
 * Both ends are anchored (sequences start at the start/finish line).
 */
export function dtw(a: number[], b: number[], bandFrac: number): DtwResult {
  const n = a.length;
  const m = b.length;
  const band = Math.max(Math.ceil(Math.max(n, m) * bandFrac), Math.abs(n - m));
  const INF = Number.POSITIVE_INFINITY;
  const D = new Float64Array(n * m).fill(INF);
  const at = (i: number, j: number) => D[i * m + j];
  for (let i = 0; i < n; i++) {
    const jc = Math.round((i * (m - 1)) / Math.max(1, n - 1));
    const j0 = Math.max(0, jc - band);
    const j1 = Math.min(m - 1, jc + band);
    for (let j = j0; j <= j1; j++) {
      const c = Math.abs(a[i] - b[j]);
      let best: number;
      if (i === 0 && j === 0) best = 0;
      else {
        best = INF;
        if (i > 0) best = Math.min(best, at(i - 1, j));
        if (j > 0) best = Math.min(best, at(i, j - 1));
        if (i > 0 && j > 0) best = Math.min(best, at(i - 1, j - 1));
      }
      D[i * m + j] = best + c;
    }
  }
  // Backtrack.
  const path: [number, number][] = [];
  let i = n - 1;
  let j = m - 1;
  path.push([i, j]);
  while (i > 0 || j > 0) {
    if (i === 0) j--;
    else if (j === 0) i--;
    else {
      const d = at(i - 1, j - 1);
      const u = at(i - 1, j);
      const l = at(i, j - 1);
      if (d <= u && d <= l) {
        i--;
        j--;
      } else if (u <= l) i--;
      else j--;
    }
    path.push([i, j]);
  }
  path.reverse();
  return { meanCost: at(n - 1, m - 1) / path.length, path };
}
