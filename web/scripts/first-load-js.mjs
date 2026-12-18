// First-load JavaScript of a page (CLAUDE.md budget: < 300 KB). Needs a running preview:
//   node scripts/first-load-js.mjs [url]
import { chromium } from '@playwright/test';
import { gzipSync } from 'node:zlib';

const url = process.argv[2] ?? 'http://localhost:4173/office-lab/ar/';
const browser = await chromium.launch();
const page = await browser.newPage();
let raw = 0;
let gz = 0;
page.on('response', async (r) => {
	if (r.request().resourceType() !== 'script') return;
	try {
		const b = await r.body();
		raw += b.length;
		gz += gzipSync(b).length;
	} catch {
		/* redirects have no body */
	}
});
await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForTimeout(500);
console.log(`${url}: JS ${(raw / 1024).toFixed(0)} KB raw, ${(gz / 1024).toFixed(0)} KB gzipped`);
await browser.close();
