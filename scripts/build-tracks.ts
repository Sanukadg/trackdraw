/**
 * Offline track build: data/raw/*.geojson + data/circuits.meta.json → app/public/tracks/<id>.json
 *
 *   cd app && npm run build:tracks            # build all
 *   cd app && npm run build:tracks -- --debug <dir>   # also write labelled SVG previews to <dir>
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  type Pt,
  arcLength,
  bbox,
  centroid,
  dedupe,
  nearestIndex,
  resample,
  reverseLoop,
  rotateIndex,
  round,
  signedArea,
  stripClosingPoint,
  wrapPi,
} from '../app/src/scoring/geometry.ts';
import { REFERENCE_CORNER_OPTIONS, detectCorners } from '../app/src/scoring/corners.ts';
import { LEVELS, makeHint } from '../app/src/scoring/hints.ts';
import type { Track, TrackCorner, TrackIndexEntry } from '../app/src/data/types.ts';
import { CANVAS_SIZE, N_POINTS } from '../app/src/data/types.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const RAW = join(ROOT, 'data/raw');
const OUT = join(ROOT, 'app/public/tracks');
const FIT_FRACTION = 0.78; // track occupies this share of the canvas' longer side
const EARTH_R = 6371008.8;

interface MetaCorner {
  name: string;
  /** Approximate normalised arc-length position; nearest detected corner(s) within `tol` get the name. */
  s: number;
  tol?: number;
}

interface Meta {
  source: string;
  name: string;
  shortName: string;
  country: string;
  difficulty: Track['difficulty'];
  direction: Track['direction'];
  displayRotationDeg: number;
  /** [lon, lat] of the start/finish line. */
  start: [number, number];
  corners: MetaCorner[];
}

function loadLineString(file: string): [number, number][] {
  const gj = JSON.parse(readFileSync(file, 'utf8'));
  const feats = gj.type === 'FeatureCollection' ? gj.features : [gj];
  const geom = feats[0].geometry;
  if (geom.type === 'LineString') return geom.coordinates;
  if (geom.type === 'MultiLineString') {
    // Take the longest part: the main loop (pit lanes are shorter spurs).
    return geom.coordinates.reduce((a: number[][], b: number[][]) => (b.length > a.length ? b : a));
  }
  throw new Error(`${file}: unsupported geometry ${geom.type}`);
}

/** Equirectangular projection around a reference point to local metres, screen-oriented (y down = south). */
function project(lonlat: [number, number][], ref: [number, number]): Pt[] {
  const k = (Math.PI / 180) * EARTH_R;
  const cosLat = Math.cos((ref[1] * Math.PI) / 180);
  return lonlat.map(([lon, lat]) => [(lon - ref[0]) * k * cosLat, -(lat - ref[1]) * k] as Pt);
}

/** Drop near-reversal spikes (out-and-back digitising errors, pit-lane stubs). */
function removeSpikes(points: Pt[]): Pt[] {
  let pts = points;
  for (let pass = 0; pass < 3; pass++) {
    const n = pts.length;
    const keep = pts.filter((b, i) => {
      const a = pts[(i - 1 + n) % n];
      const c = pts[(i + 1) % n];
      const h1 = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const h2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
      return Math.abs(wrapPi(h2 - h1)) < (170 * Math.PI) / 180;
    });
    if (keep.length === pts.length) break;
    pts = keep;
  }
  return pts;
}

function segmentsIntersect(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const o = (p: Pt, q: Pt, r: Pt) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}

function isSelfIntersecting(points: Pt[]): boolean {
  const n = points.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segmentsIntersect(points[i], points[(i + 1) % n], points[j], points[(j + 1) % n])) return true;
    }
  }
  return false;
}

function rotateAbout(points: Pt[], deg: number, c: Pt): Pt[] {
  const a = (deg * Math.PI) / 180;
  const cs = Math.cos(a);
  const sn = Math.sin(a);
  return points.map(([x, y]) => {
    const dx = x - c[0];
    const dy = y - c[1];
    return [c[0] + cs * dx - sn * dy, c[1] + sn * dx + cs * dy] as Pt;
  });
}

function buildTrack(id: string, meta: Meta): Track {
  const lonlat = loadLineString(join(RAW, `${meta.source}.geojson`));
  const ref = lonlat[0];
  let pts = project(lonlat, ref);
  pts = stripClosingPoint(dedupe(pts, 0.5), 2);
  pts = removeSpikes(pts);

  // Index 0 = start/finish.
  const [startPt] = project([meta.start], ref);
  pts = rotateIndex(pts, nearestIndex(pts, startPt));
  pts[0] = startPt; // pin the exact line position

  // Race direction. Screen frame: positive area = clockwise.
  const cw = signedArea(pts) > 0;
  if (cw !== (meta.direction === 'clockwise')) pts = reverseLoop(pts);

  const lengthM = arcLength(pts, true);
  pts = resample(pts, N_POINTS, true);

  // Display orientation, then fit into the canvas.
  pts = rotateAbout(pts, meta.displayRotationDeg, centroid(pts));
  const b = bbox(pts);
  const scale = (CANVAS_SIZE * FIT_FRACTION) / Math.max(b.width, b.height);
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  pts = pts.map(([x, y]) => [(x - cx) * scale + CANVAS_SIZE / 2, (y - cy) * scale + CANVAS_SIZE / 2] as Pt);

  const detected = detectCorners(pts, REFERENCE_CORNER_OPTIONS);
  const corners: TrackCorner[] = detected.map((c) => {
    let name: string | undefined;
    let best = Infinity;
    for (const mc of meta.corners) {
      const d = Math.abs(wrapPi((c.s - mc.s) * 2 * Math.PI)) / (2 * Math.PI);
      if (d <= (mc.tol ?? 0.025) && d < best) {
        best = d;
        name = mc.name;
      }
    }
    return { s: +c.s.toFixed(4), index: c.index, sign: c.sign, magnitude: +c.magnitude.toFixed(3), ...(name ? { name } : {}) };
  });
  for (const mc of meta.corners) {
    if (!corners.some((c) => c.name === mc.name)) console.warn(`  ! ${id}: meta corner "${mc.name}" (s=${mc.s}) matched no detected corner`);
  }

  const t0 = pts[1];
  const tN = pts[N_POINTS - 1];
  const tl = Math.hypot(t0[0] - tN[0], t0[1] - tN[1]);
  const tangent: Pt = [(t0[0] - tN[0]) / tl, (t0[1] - tN[1]) / tl];

  const hints = Object.fromEntries(LEVELS.map((l) => [l, round(makeHint(pts, l), 1)])) as Track['hints'];

  return {
    id,
    name: meta.name,
    shortName: meta.shortName,
    country: meta.country,
    difficulty: meta.difficulty,
    lengthM: Math.round(lengthM),
    direction: meta.direction,
    points: round(pts, 2),
    startFinish: { point: round([pts[0]], 2)[0], tangent: round([tangent], 4)[0] },
    corners,
    hints,
    selfIntersecting: isSelfIntersecting(pts),
    fit: { rotationDeg: meta.displayRotationDeg, unitsPerMetre: +scale.toFixed(6) },
  };
}

function debugSvg(t: Track): string {
  const path = (p: Pt[]) => `M${p.map((q) => q.join(',')).join('L')}Z`;
  const labels = t.corners
    .map((c, i) => {
      const [x, y] = t.points[c.index];
      const col = c.sign > 0 ? '#d33' : '#36c';
      return `<circle cx="${x}" cy="${y}" r="7" fill="${col}"/><text x="${x + 9}" y="${y - 6}" font-size="18" fill="${col}">${i}:${c.s.toFixed(3)}${c.name ? ' ' + c.name : ''}</text>`;
    })
    .join('');
  const [sx, sy] = t.startFinish.point;
  const [tx, ty] = t.startFinish.tangent;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CANVAS_SIZE} ${CANVAS_SIZE}" width="1000" height="1000">
<rect width="100%" height="100%" fill="#fff"/>
<path d="${path(t.hints.easy)}" fill="none" stroke="#9c9" stroke-width="3"/>
<path d="${path(t.hints.medium)}" fill="none" stroke="#cc9" stroke-width="3"/>
<path d="${path(t.hints.hard)}" fill="none" stroke="#ccc" stroke-width="3"/>
<path d="${path(t.points)}" fill="none" stroke="#222" stroke-width="4"/>
<line x1="${sx}" y1="${sy}" x2="${sx + tx * 60}" y2="${sy + ty * 60}" stroke="#0a0" stroke-width="8"/>
<circle cx="${t.points[32][0]}" cy="${t.points[32][1]}" r="6" fill="#0a0"/>
${labels}
<text x="20" y="40" font-size="28">${t.id} — ${t.corners.length} corners, ${t.lengthM} m, selfX=${t.selfIntersecting}</text>
</svg>`;
}

function main() {
  const args = process.argv.slice(2);
  const dbgIdx = args.indexOf('--debug');
  const debugDir = dbgIdx >= 0 ? args[dbgIdx + 1] : undefined;
  const metas: Record<string, Meta> = JSON.parse(readFileSync(join(ROOT, 'data/circuits.meta.json'), 'utf8'));
  mkdirSync(OUT, { recursive: true });
  if (debugDir) mkdirSync(debugDir, { recursive: true });
  const index: TrackIndexEntry[] = [];
  for (const [id, meta] of Object.entries(metas)) {
    const t = buildTrack(id, meta);
    writeFileSync(join(OUT, `${id}.json`), JSON.stringify(t));
    index.push({ id, name: t.name, shortName: t.shortName, country: t.country, difficulty: t.difficulty });
    console.log(`✓ ${id}: ${t.lengthM} m, ${t.corners.length} corners${t.selfIntersecting ? ', self-intersecting' : ''}`);
    if (debugDir) writeFileSync(join(debugDir, `${id}.svg`), debugSvg(t));
  }
  writeFileSync(join(OUT, 'index.json'), JSON.stringify(index, null, 2));
}

main();
