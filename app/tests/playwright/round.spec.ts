import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Page, expect, test } from '@playwright/test';

const track = JSON.parse(readFileSync(join(import.meta.dirname, '../../public/tracks/monza.json'), 'utf8')) as {
  points: [number, number][];
};

/** Track points in page pixels, as a careful player would trace them (one lap, back to the start). */
async function lapInPixels(page: Page): Promise<{ x: number; y: number }[]> {
  const box = (await page.getByTestId('draw-canvas').boundingBox())!;
  const pts = [...track.points, track.points[0]];
  return pts.map(([x, y]) => ({ x: box.x + (x / 1000) * box.width, y: box.y + (y / 1000) * box.height }));
}

async function expectGoodReveal(page: Page, t0: number) {
  await expect(page.getByTestId('score')).toBeVisible();
  const elapsed = Date.now() - t0;
  expect(elapsed).toBeLessThan(2000);
  const score = Number(await page.getByTestId('score').textContent());
  expect(score).toBeGreaterThanOrEqual(85);
  expect(await page.getByTestId('feedback').locator('li').count()).toBeGreaterThanOrEqual(2);
  await expect(page.getByTestId('overlay')).toBeVisible();
}

test('full round with mouse/pen: pick, draw, submit, reveal', async ({ page, isMobile }) => {
  test.skip(isMobile, 'mouse round runs on desktop');
  await page.goto('/');
  await page.getByTestId('circuit-monza').click();
  await expect(page.getByTestId('track-name')).toHaveText(/Monza/);

  const lap = await lapInPixels(page);
  await page.mouse.move(lap[0].x, lap[0].y);
  await page.mouse.down();
  // Lift the pen halfway round and continue from the last point.
  const half = Math.floor(lap.length / 2);
  for (const p of lap.slice(1, half)) await page.mouse.move(p.x, p.y, { steps: 2 });
  await page.mouse.up();
  await page.mouse.move(lap[half - 1].x, lap[half - 1].y);
  await page.mouse.down();
  for (const p of lap.slice(half)) await page.mouse.move(p.x, p.y, { steps: 2 });
  await page.mouse.up();

  await expect(page.getByTestId('submit')).toHaveAttribute('data-closed', 'true'); // loop auto-closed
  const t0 = Date.now();
  await page.getByTestId('submit').click();
  await expectGoodReveal(page, t0);

  // Share exports a PNG score card (downloaded where the Web Share API can't take files).
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Share' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^trackdraw-monza-\d+\.png$/);
  if (process.env.SCORECARD_OUT) await file.saveAs(process.env.SCORECARD_OUT);

  await page.getByTestId('retry').click();
  await expect(page.getByTestId('draw-canvas')).toBeVisible();
});

test('full round with touch', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'touch round runs on the mobile project');
  await page.goto('/');
  await page.getByTestId('circuit-monza').click();
  const lap = await lapInPixels(page);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', p?: { x: number; y: number }) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p.x, y: p.y }] : [] });
  await touch('touchStart', lap[0]);
  for (const p of lap.slice(1)) await touch('touchMove', p);
  await touch('touchEnd');

  await expect(page.getByTestId('submit')).toHaveAttribute('data-closed', 'true');
  const t0 = Date.now();
  await page.getByTestId('submit').click();
  await expectGoodReveal(page, t0);
});
