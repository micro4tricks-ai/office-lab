import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

// The site's service worker hands the scanner's file over itself, past the change made below: not in this test.
test.use({ serviceWorkers: 'block' });

/** Where the graphics chip cannot be used, the scanner still works (slower, with OpenCV alone). */
test('without the graphics chip a page is made all the same', async ({ page }, info) => {
	test.skip(!!process.env.APP_SHELL || !!process.env.APP_NAME || !!process.env.APP_EXECUTABLE || info.project.name !== 'desktop', 'Chromium only');
	await page.route(/scan\.worker[^/]*\.js/, async (route) => {
		const res = await route.fetch();
		const no = 'const was = OffscreenCanvas.prototype.getContext; OffscreenCanvas.prototype.getContext = function (k, o) { return k === "webgl2" ? null : was.call(this, k, o); };';
		await route.fulfill({ response: res, body: `${no}\n${await res.text()}` });
	});
	await page.goto('en/scan/');
	await page.getByTestId('scan-input').setInputFiles([fileURLToPath(new URL('../fixtures/scan/tilted-1.jpg', import.meta.url))]);
	await expect(page.getByRole('button', { name: 'Export' })).toBeEnabled({ timeout: 60_000 });
	await expect(page.getByText('Check the edges')).toHaveCount(0);
	// Proof that it was the slow way, as Settings shows it.
	await page.goto('en/settings/');
	await expect(page.getByText(/chip=false/)).toBeVisible();
});
