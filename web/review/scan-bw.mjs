// The scanner's black-and-white look on each test photo: the page as made, its share of black and its size.
//   node review/scan-bw.mjs <out folder> [photo names…]
import { _electron } from 'playwright';
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const out = resolve(process.argv[2] ?? '.');
mkdirSync(out, { recursive: true });
const fixtures = resolve(import.meta.dirname, '../tests/fixtures/scan');
const names = process.argv.length > 3 ? process.argv.slice(3) : readdirSync(fixtures).filter((f) => f.endsWith('.jpg')).map((f) => f.replace('.jpg', ''));
const desktop = resolve(import.meta.dirname, '../../apps/desktop');
const data = mkdtempSync(join(tmpdir(), 'office-lab-bw-'));
const app = await _electron.launch({ executablePath: createRequire(join(desktop, 'package.json'))('electron'), args: [desktop], cwd: desktop, env: { ...process.env, OFFICE_LAB_USER_DATA: data, OFFICE_LAB_UPDATES: 'off' } });
const page = await app.firstWindow();
await page.waitForURL(/\/ar\//);
const rows = [];
for (const name of names) {
	await page.goto('app://office-lab/ar/scan/');
	await page.evaluate(() => indexedDB.deleteDatabase('office-lab-scan'));
	await page.reload();
	await page.getByTestId('scan-input').setInputFiles(join(fixtures, `${name}.jpg`));
	await page.waitForFunction(() => document.querySelectorAll('[data-testid=scan-page]').length >= 1 && !document.querySelector('.pg .wait'), null, { timeout: 120000 });
	const t0 = Date.now();
	await page.locator('[data-look="bw"]').first().click();
	await page.waitForTimeout(2500);
	const r = await page.evaluate(async () => {
		const img = document.querySelector('[data-testid=scan-page] img');
		const blob = await (await fetch(img.src)).blob();
		const bmp = await createImageBitmap(blob);
		const c = new OffscreenCanvas(bmp.width, bmp.height);
		const ctx = c.getContext('2d');
		ctx.drawImage(bmp, 0, 0);
		const px = ctx.getImageData(0, 0, c.width, c.height).data;
		let black = 0;
		for (let i = 0; i < px.length; i += 4) if (px[i] < 128) black++;
		return { w: bmp.width, h: bmp.height, kb: Math.round(blob.size / 1024), black: +((100 * black) / (px.length / 4)).toFixed(1), bytes: [...new Uint8Array(await blob.arrayBuffer())] };
	});
	writeFileSync(join(out, `${name}-bw.jpg`), Buffer.from(r.bytes));
	rows.push(`${name.padEnd(14)} ${r.w}x${r.h}  ${String(r.kb).padStart(5)} KB  black ${String(r.black).padStart(5)}%`);
	console.log(rows.at(-1));
}
await app.close();
rmSync(data, { recursive: true, force: true, maxRetries: 5 });
