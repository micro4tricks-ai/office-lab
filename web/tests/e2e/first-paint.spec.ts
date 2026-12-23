import { expect, test } from '@playwright/test';

/** What a slow phone shows before the scripts have run. */
test.use({ javaScriptEnabled: false, viewport: { width: 360, height: 780 } });

test('Home is readable before its scripts run: two doors and eight jobs, nothing squeezed', async ({ page }) => {
	await page.goto('ar/');
	// A phone starts from the job (design B); the shelves wait behind a card.
	const doors = page.locator('.doors > :visible');
	await expect(doors).toHaveCount(2);
	const jobs = page.locator('.jobs > .job');
	await expect(jobs).toHaveCount(8);
	for (const box of [await doors.nth(0).boundingBox(), await doors.nth(1).boundingBox(), await jobs.nth(0).boundingBox(), await jobs.nth(7).boundingBox()]) {
		expect(box!.width).toBeGreaterThan(150);
	}
	await expect(page.locator('.shelves')).toBeHidden();
	// Nothing wider than the screen.
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
