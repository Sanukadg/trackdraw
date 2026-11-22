/** Prints every fixture's scores: `npx tsx tests/fixtures/calibrate.ts`. */
import { CANVAS_SIZE } from '../../src/data/types.ts';
import { scoreDrawing } from '../../src/scoring/blend.ts';
import { SCORING_CONFIG } from '../../src/scoring/config.ts';

const cfg = { ...SCORING_CONFIG, ...JSON.parse(process.env.CFG ?? '{}') };
import type { Pt } from '../../src/scoring/geometry.ts';
import { chicaneRemoved, exactTracing, genericOval, jitteredTracing, loadTracks, otherCircuit } from './fixtures.ts';

const tracks = loadTracks();
const rows: string[] = [];
for (const t of tracks) {
  const run = (label: string, raw: Pt[]) => {
    const t0 = performance.now();
    const r = scoreDrawing({ track: t, level: 'medium', raw, canvasSize: CANVAS_SIZE }, cfg);
    const ms = performance.now() - t0;
    const cm = r.cornerMatch;
    rows.push(
      `${t.id.padEnd(12)} ${label.padEnd(18)} total=${String(r.total).padStart(3)} shape=${String(r.shape).padStart(3)} corners=${String(r.corners).padStart(3)} ` +
        `fr=${r.frechet.toFixed(3)} dtw=${r.dtwSimilarity.toFixed(2)} f1=${cm.f1.toFixed(2)} m/x/f=${cm.missed.length}/${cm.extra.length}/${cm.flipped.length} ` +
        `rot=${r.rotationDeg.toFixed(0)} pen=${r.penalties.rotation + r.penalties.direction + r.penalties.gap} ${ms.toFixed(0)}ms`,
    );
  };
  run('exact', exactTracing(t));
  for (let s = 1; s <= 3; s++) run(`jitter#${s}`, jitteredTracing(t, s));
  run('chicane-removed', chicaneRemoved(t).points);
  run('oval', genericOval(t));
  for (const o of tracks) if (o.id !== t.id) run(`other:${o.id}`, otherCircuit(t, o));
}
console.log(rows.join('\n'));
if (process.env.SUMMARY) {
  const by: Record<string, number[]> = {};
  const cornerDrop: number[] = [];
  const ex: Record<string, number> = {};
  for (const line of rows) {
    const [id, label] = line.split(/\s+/);
    const tot = +line.match(/total=\s*(\d+)/)![1];
    const cor = +line.match(/corners=\s*(\d+)/)![1];
    const key = label.startsWith('other') ? 'other' : label.replace(/#\d/, '');
    (by[key] ??= []).push(tot);
    if (label === 'exact') ex[id] = cor;
    if (label === 'chicane-removed') cornerDrop.push(ex[id] - cor);
  }
  console.log(Object.entries(by).map(([k, v]) => `${k}: ${Math.min(...v)}..${Math.max(...v)}`).join(' | '), '| chicane corner drop:', cornerDrop.join(','));
}
