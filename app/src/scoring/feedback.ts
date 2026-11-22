import type { Track, TrackCorner } from '../data/types.ts';
import type { ScoreResult } from './blend.ts';
import type { Level } from './hints.ts';
import { SCORING_CONFIG } from './config.ts';

function describeCorner(c: TrackCorner): string {
  if (c.name) return c.name;
  const pct = Math.round(c.s * 100);
  return `the ${c.sign > 0 ? 'right' : 'left'}-hander ${pct}% round the lap`;
}

/** Unique names, in lap order; unnamed corners are described by position. */
function listCorners(corners: TrackCorner[], max: number): string {
  const names = [...new Set([...corners].sort((a, b) => a.s - b.s).map(describeCorner))];
  const shown = names.slice(0, max);
  const rest = names.length - shown.length;
  if (rest > 0) return `${shown.join(', ')} and ${rest} more`;
  if (shown.length <= 1) return shown.join('');
  return `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}`;
}

const SECTOR_NAMES = ['the first third of the lap', 'the middle sector', 'the final third of the lap'];

/** 2–4 short, plain-language sentences built from the scoring details. No LLM. */
export function generateFeedback(track: Track, level: Level, r: ScoreResult): string[] {
  const lines: { priority: number; text: string }[] = [];
  const { matched, missed, flipped, extra } = r.cornerMatch;
  const total = track.corners.length;

  if (r.directionMismatch) {
    lines.push({ priority: 100, text: `You drew it the wrong way round: ${track.shortName} runs ${track.direction}.` });
  }

  if (missed.length === 0) {
    lines.push({ priority: 80, text: `You got all ${total} corners. Nice.` });
  } else {
    const notFlipped = missed.filter((c) => !flipped.includes(c));
    const missedText = notFlipped.length ? `; missed ${listCorners(notFlipped, 2)}` : '';
    lines.push({ priority: 80, text: `${matched.length} of ${total} corners${missedText}.` });
  }

  if (flipped.length) {
    lines.push({ priority: 70, text: `You turned the wrong way at ${listCorners(flipped, 2)}.` });
  }

  if (r.recognizer && r.recognizer.top3[0] && r.recognizer.top3[0].id !== track.id) {
    const guess = r.recognizer.top3[0];
    lines.push({ priority: 65, text: `The AI mistook this for ${guess.name} (${Math.round(guess.p * 100)}%).` });
  }

  if (extra.length >= 2) {
    lines.push({ priority: 50, text: `You added ${extra.length} corners that aren't there.` });
  }

  const worst = r.sectorDeviation.indexOf(Math.max(...r.sectorDeviation));
  if (r.sectorDeviation[worst] > 0.025) {
    lines.push({ priority: 40, text: `Your biggest deviation was in ${SECTOR_NAMES[worst] ?? `sector ${worst + 1}`}.` });
  }

  if (r.penalties.rotation > 0) {
    const free = SCORING_CONFIG.rotation[level].freeDeg;
    lines.push({
      priority: 60,
      text: `Your layout was rotated ${Math.round(Math.abs(r.rotationDeg))}° (±${free}° is free on ${level}). Match the orientation of the start line.`,
    });
  }

  if (r.forcedClose && r.penalties.gap >= 1) {
    lines.push({ priority: 30, text: 'Finish your line back at the start to close the loop.' });
  }

  if (r.shape >= 85) lines.push({ priority: 20, text: 'The overall shape is spot on.' });
  else if (r.shape < 40) lines.push({ priority: 20, text: 'The overall shape is quite far off; watch the proportions.' });

  lines.sort((a, b) => b.priority - a.priority);
  const out = lines.slice(0, 4).map((l) => l.text);
  if (out.length < 2) out.push('Try again to beat your best!');
  return out;
}
