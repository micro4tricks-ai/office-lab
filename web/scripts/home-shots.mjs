// Homepage screenshots + measurements for the roadmap (Stage 1 acceptance).
//   npm run build && npm run preview -- --port 4173   (another terminal)
//   node scripts/home-shots.mjs <out-dir> <label> [base-url]
// Writes <label>-<lang>-<w>x<h>.png and prints: tools fully visible on the first screen, page height.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const [out = 'shots', label = 'shot', base = 'http://localhost:4173/office-lab/'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });

const sizes = [
	[1920, 1080],
	[375, 812]
];
const browser = await chromium.launch();
for (const lang of ['ar', 'en']) {
	for (const [width, height] of sizes) {
		const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
		await page.goto(`${base}${lang}/`, { waitUntil: 'networkidle' });
		await page.waitForTimeout(300);
		const m = await page.evaluate(() => {
			const vh = innerHeight;
			const vw = innerWidth;
			const links = [...document.querySelectorAll('main a[href]')].filter((a) => {
				const r = a.getBoundingClientRect();
				return a.closest('li') && r.height > 0 && r.top >= 0 && r.bottom <= vh && r.left >= 0 && r.right <= vw;
			});
			const ids = new Set(links.map((a) => a.getAttribute('href')));
			return { visible: ids.size, pageHeight: document.documentElement.scrollHeight };
		});
		const file = join(out, `${label}-${lang}-${width}x${height}.png`);
		await page.screenshot({ path: file });
		console.log(`${label} ${lang} ${width}x${height}: ${m.visible} tools fully visible, page ${m.pageHeight}px → ${file}`);
		await page.close();
	}
}
await browser.close();
