# Trackdraw: Circuit Memory Challenge

Draw a famous racing circuit from memory and get a 0–100 score. See
[the build spec](./Circuit%20Memory%20Challenge%20—%20Build%20Spec.md) for the full design.

**Status: Phase 1 (playable core, geometry-only scoring).** The recognizer model (Phase 2) is
not built yet; until it is, the score uses the spec's fallback blend `0.5 · Shape + 0.5 · Corners`
and the AI panel is hidden.

## Run

```bash
cd app
npm install
npm run dev          # http://localhost:5173
npm test             # Vitest: scoring unit tests, track-file checks, calibration fixtures
npm run test:e2e     # Playwright smoke test (desktop mouse + mobile touch round), uses installed Chrome
npm run typecheck
npm run build        # static site in app/dist (vercel.json at the repo root)
```

Playwright uses the system Chrome (`channel: 'chrome'`). To use Playwright's bundled Chromium
instead: `npx playwright install chromium && PW_CHANNEL= npm run test:e2e`.

## Rebuild the tracks

```bash
cd app
npm run build:tracks                    # data/raw + data/circuits.meta.json → app/public/tracks/*.json
npm run build:tracks -- --debug /tmp/x  # also writes labelled SVG previews (corners, hints, start line)
```

`data/circuits.meta.json` is hand-curated per circuit:

| Field | Meaning |
| --- | --- |
| `source` | GeoJSON file in `data/raw/` |
| `start` | `[lon, lat]` of the start/finish line (snapped to the nearest track point) |
| `direction` | Race direction; the point order is reversed if the source disagrees |
| `displayRotationDeg` | Rotation applied to the north-up geometry so the canvas matches the TV/official map |
| `corners` | `{ name, s, tol? }`: names the detected corner(s) within `tol` (default 0.025) of arc-length position `s` |

To add a circuit: drop its GeoJSON into `data/raw/`, add a meta entry, run with `--debug`, read
the detected corners' `s` values off the preview to fill in names, rebuild, then run `npm test`
(every track file is checked automatically and gets its own calibration fixtures).

## Scoring

`app/src/scoring/` is a pure TypeScript module (no DOM):

| File | Role |
| --- | --- |
| `preprocess.ts` | Dedupe, smooth, close the loop, start at the start/finish line, detect and fix direction, resample to 256 |
| `procrustes.ts` | Closed-form 2D similarity alignment, rotation clamped to ±90°, small start-index search |
| `frechet.ts` | Discrete Fréchet distance and per-sector deviation |
| `turning.ts`, `dtw.ts` | Turning function θ(s) and Sakoe–Chiba-banded DTW |
| `corners.ts` | Curvature-run corner detection and matching along the DTW path |
| `blend.ts` | `scoreDrawing()`: sub-scores, penalties, blend |
| `feedback.ts` | Template feedback lines |
| `hints.ts` | `makeHint(track, level)`: Fourier outline / smoothed hull / rounded box |
| `config.ts` | Every constant in one place |

The constants were calibrated against `app/tests/fixtures/`. Print the full fixture table with
`npx tsx tests/fixtures/calibrate.ts` (`SUMMARY=1` for one line, `CFG='{"kShape":10}'` to try overrides).

## Data and legal

Circuit geometry: [bacinger/f1-circuits](https://github.com/bacinger/f1-circuits), MIT licence
(copy in `data/raw/LICENSE.bacinger.md`); attribution is shown in the app footer. This is an
unofficial fan project: circuit names only, no logos.
