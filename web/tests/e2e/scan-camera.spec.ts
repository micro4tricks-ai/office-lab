import { expect, test } from '@playwright/test';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The live camera, played from a film made of the test photos (Chromium's fake camera). Not inside the apps. */
const photo = (name: string) => readFileSync(fileURLToPath(new URL(`../fixtures/scan/${name}.jpg`, import.meta.url)));
/** Two seconds and a half of each: the page lies still, then another one lies there. */
const film = join(mkdtempSync(join(tmpdir(), 'office-lab-film-')), 'pages.mjpeg');
writeFileSync(film, Buffer.concat(['darktable-1', 'tilted-2'].flatMap((n) => Array<Buffer>(75).fill(photo(n)))));

test.use({
	permissions: ['camera'],
	launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${film}`] }
});

test('the live camera finds the page and takes it by itself, each page once', async ({ page }, info) => {
	test.skip(!!process.env.APP_SHELL || !!process.env.APP_NAME || !!process.env.APP_EXECUTABLE || info.project.name !== 'desktop', 'Chromium only');
	test.setTimeout(60_000);
	await page.goto('en/scan/');
	await page.getByRole('button', { name: 'Use the webcam' }).click();
	await expect(page.getByTestId('scan-edges')).toBeVisible({ timeout: 15_000 });
	// The page that was taken is shown at once.
	await expect(page.getByTestId('scan-taken')).toBeVisible({ timeout: 15_000 });
	await expect(page.getByTestId('scan-count')).toBeVisible({ timeout: 15_000 });
	await expect(page.getByTestId('scan-count')).toContainText('2', { timeout: 20_000 });
	// Off: nothing is taken until the button is pressed.
	await page.getByRole('button', { name: 'Automatic' }).click();
	await page.waitForTimeout(1500);
	const n = Number(await page.getByTestId('scan-count').locator('b').textContent());
	await page.waitForTimeout(4000);
	await expect(page.getByTestId('scan-count').locator('b')).toHaveText(String(n));
	await page.getByRole('button', { name: 'Take the page' }).click();
	await expect(page.getByTestId('scan-count').locator('b')).toHaveText(String(n + 1), { timeout: 15_000 });
	await page.getByTestId('scan-count').click();
	await expect(page.getByTestId('scan-page')).toHaveCount(n + 1);
	await expect(page.getByText('Check the edges')).toHaveCount(0);
});
