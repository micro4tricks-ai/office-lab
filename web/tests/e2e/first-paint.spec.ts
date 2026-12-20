import { expect, test } from '@playwright/test';

/** What a slow phone shows before the scripts have run. */
test.use({ javaScriptEnabled: false, viewport: { width: 360, height: 780 } });

test('Home is readable before its scripts run: groups full width, names not cut to pieces', async ({ page }) => {
	await page.goto('ar/');
	const shelves = page.locator('.shelves > .shelf');
	expect(await shelves.count()).toBeGreaterThan(5);
	for (const box of [await shelves.nth(0).boundingBox(), await shelves.nth(3).boundingBox()]) expect(box!.width).toBeGreaterThan(300);
	expect((await shelves.nth(0).locator('.cells > *').first().boundingBox())!.width).toBeGreaterThan(70);
});
