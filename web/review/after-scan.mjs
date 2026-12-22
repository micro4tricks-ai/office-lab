// After the changes: the scanner's review screen with five pictures, into docs/quality-review/after/.
import { launch, fx, timed } from './app.mjs';

for (const [w, h] of [[1366, 768], [360, 800]]) {
	const a = await launch({ width: w, height: h });
	const p = a.page;
	await a.go('ar/scan/');
	const [ms] = await timed(async () => {
		await p.getByTestId('scan-input').setInputFiles(['tilted-1', 'shadow-1', 'lowlight-1', 'darktable-1', 'white-1'].map((n) => fx(`scan/${n}.jpg`)));
		await p.waitForFunction(() => document.querySelectorAll('[data-testid=scan-page]').length >= 5 && !document.querySelector('.wait:not(.s)'), null, { timeout: 120000 });
	});
	const [looksMs] = await timed(() => p.waitForFunction(() => document.querySelectorAll('.lookpic img').length >= 5, null, { timeout: 120000 }).catch(() => {}));
	console.log(`${w}x${h}`, 'five pages ms', ms, 'look previews ms', looksMs, 'previews', await p.locator('.lookpic img').count(), 'sideways', await p.evaluate(() => document.documentElement.scrollWidth > innerWidth));
	await p.waitForTimeout(500);
	await a.shot(`after/scan-review-ar-${w}x${h}`);
	if (w < 600) {
		await p.getByTestId('scan-page').nth(2).click();
		await p.waitForTimeout(1500);
		await a.shot(`after/scan-review-ar-${w}x${h}-third`);
		await p.evaluate(() => document.querySelector('.main')?.scrollTo(0, 9999));
		await p.waitForTimeout(400);
		await a.shot(`after/scan-review-ar-${w}x${h}-bottom`);
	} else {
		await p.locator('[data-look="gray"]').click();
		await p.waitForFunction(() => !document.querySelector('.lookc[disabled]'), null, { timeout: 60000 }).catch(() => {});
		await p.waitForTimeout(800);
		await a.shot(`after/scan-review-ar-${w}x${h}-gray`);
	}
	console.log('LOG', a.log.slice(0, 5));
	await a.close();
}
