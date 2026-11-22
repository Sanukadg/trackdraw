import { CANVAS_SIZE, type Track } from '../data/types.ts';
import type { ScoreResult } from '../scoring/blend.ts';
import type { Pt } from '../scoring/geometry.ts';
import type { Level } from '../scoring/hints.ts';

const W = 1080;
const H = 1350;

function strokePath(ctx: CanvasRenderingContext2D, pts: Pt[], map: (p: Pt) => Pt) {
  ctx.beginPath();
  pts.forEach((p, i) => {
    const [x, y] = map(p);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.stroke();
}

/** Renders a shareable PNG score card: overlay + score + sub-scores. */
export async function renderScoreCard(track: Track, level: Level, result: ScoreResult, label?: string): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#101216';
  ctx.fillRect(0, 0, W, H);

  // Kerb stripe.
  for (let x = 0; x < W; x += 60) {
    ctx.fillStyle = (x / 60) % 2 ? '#f4f4f4' : '#e8402a';
    ctx.fillRect(x, 0, 60, 18);
  }

  ctx.fillStyle = '#f4f4f4';
  ctx.font = '700 54px system-ui, sans-serif';
  ctx.fillText(track.shortName, 64, 110);
  ctx.fillStyle = '#9aa1ab';
  ctx.font = '500 30px system-ui, sans-serif';
  ctx.fillText(`${label ? `${label} · ` : ''}${level[0].toUpperCase()}${level.slice(1)} · drawn from memory`, 64, 158);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffcc33';
  ctx.font = '800 130px system-ui, sans-serif';
  ctx.fillText(String(result.total), W - 64, 170);
  ctx.textAlign = 'left';

  // Overlay area.
  const box = { x: 90, y: 230, s: 900 };
  ctx.fillStyle = '#181b21';
  ctx.beginPath();
  ctx.roundRect(box.x - 30, box.y - 30, box.s + 60, box.s + 60, 36);
  ctx.fill();
  const map = ([x, y]: Pt): Pt => [box.x + (x / CANVAS_SIZE) * box.s, box.y + (y / CANVAS_SIZE) * box.s];
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#ffcc33';
  ctx.lineWidth = 12;
  strokePath(ctx, result.aligned, map);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 5;
  strokePath(ctx, track.points, map);

  // Sub-scores.
  const subs: [string, number | null][] = [
    ['Shape', result.shape],
    ['Corners', result.corners],
    ['AI', result.recog],
  ];
  const shown = subs.filter((s): s is [string, number] => s[1] !== null);
  const colW = (W - 128) / shown.length;
  shown.forEach(([name, v], i) => {
    const x = 64 + i * colW;
    ctx.fillStyle = '#9aa1ab';
    ctx.font = '500 28px system-ui, sans-serif';
    ctx.fillText(name, x, 1238);
    ctx.fillStyle = '#f4f4f4';
    ctx.font = '700 40px system-ui, sans-serif';
    ctx.fillText(String(v), x + ctx.measureText(name).width + 18, 1240);
    ctx.fillStyle = '#2a2e36';
    ctx.fillRect(x, 1262, colW - 40, 12);
    ctx.fillStyle = '#ffcc33';
    ctx.fillRect(x, 1262, ((colW - 40) * v) / 100, 12);
  });
  ctx.fillStyle = '#5d636d';
  ctx.font = '500 22px system-ui, sans-serif';
  ctx.fillText('Trackdraw: unofficial fan game', 64, 1320);

  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png'));
}

export async function shareScoreCard(blob: Blob, filename: string, text: string): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], filename, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text });
      return 'shared';
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return 'shared';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'downloaded';
}
