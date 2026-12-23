// Renders the mock-ups to PNG. Run from web/: node review/design/shoot.mjs [name-filter]
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(here, '../../../docs/quality-review/design');
fs.mkdirSync(out, { recursive: true });
const only = process.argv[2] ?? '';
const SIZES = { phone: { width: 360, height: 800, deviceScaleFactor: 2 }, desktop: { width: 1366, height: 768, deviceScaleFactor: 1.25 } };
const browser = await chromium.launch();
for (const name of ['a-home', 'a-tool', 'a-scan', 'b-home', 'b-tool', 'b-scan']) {
	if (!name.includes(only) && !only.startsWith('full')) continue;
	for (const [size, s] of Object.entries(SIZES)) {
		const ctx = await browser.newContext({ viewport: { width: s.width, height: s.height }, deviceScaleFactor: s.deviceScaleFactor, colorScheme: 'light', locale: 'ar' });
		const page = await ctx.newPage();
		await page.goto(pathToFileURL(path.join(here, name + '.html')).href);
		await page.evaluate(() => document.fonts.ready);
		await page.waitForTimeout(250);
		// checks: nothing wider than the window, no text cut inside its own box
		const report = await page.evaluate(() => {
			const bad = [];
			const W = document.documentElement.clientWidth;
			if (document.documentElement.scrollWidth > W) bad.push('page scrolls sideways: ' + document.documentElement.scrollWidth);
			const main = document.querySelector('.main');
			if (main.scrollWidth > main.clientWidth + 1) bad.push('main wider than window: ' + main.scrollWidth + ' > ' + main.clientWidth);
			for (const el of document.querySelectorAll('.tname,.droptx,.job,.door,.scandoor,.btn,.tab,.seg button,.look,.gstep,.chip,.rtool,.thead,.field,.rfile,.savedrow')) {
				const r = el.getBoundingClientRect();
				if (!r.width) continue;
				const scroller = el.closest('.tabs,.rline');
				if (!scroller && (r.left < -0.5 || r.right > W + 0.5)) bad.push('outside window: ' + el.className + ' ' + el.textContent.trim().slice(0, 24));
				if (el.scrollWidth > el.clientWidth + 1) bad.push('text wider than box: ' + el.className + ' ' + el.textContent.trim().slice(0, 24));
			}
			for (const el of document.querySelectorAll('.card *')) {
				if (el.closest('.tabs,.rline,svg') || !el.getClientRects().length) continue;
				const c = el.closest('.card').getBoundingClientRect();
				const r = el.getBoundingClientRect();
				if (r.width && (r.left < c.left - 1 || r.right > c.right + 1)) bad.push('outside its card: ' + el.tagName + '.' + el.className + ' ' + el.textContent.trim().slice(0, 20));
			}
			return bad;
		});
		if (report.length) console.log(name, size, '\n  ' + [...new Set(report)].join('\n  '));
		if (!only.startsWith('full')) await page.screenshot({ path: path.join(out, `${name}-${size}.png`) });
		if (name.endsWith('home') && (only === '' || only.startsWith('full'))) {
			// the whole Home, to see the group order below the first screen
			await page.addStyleTag({ content: 'html,body{height:auto!important;overflow:visible!important}.app{height:auto!important;min-height:100vh}.main{overflow:visible!important}' });
			await page.screenshot({ path: path.join(out, `${name}-${size}-full.png`), fullPage: true });
		}
		await ctx.close();
	}
}
await browser.close();
console.log('done');
