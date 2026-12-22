// Home at every size: what is on the first screen, what is there twice, where the common jobs are.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, shots } from './app.mjs';

const SIZES = [[1600, 1000], [360, 800], [800, 360], [768, 1024], [1024, 768], [1280, 800], [1366, 768], [1920, 1080], [2560, 1440]];
const only = process.argv[2];
const out = {};
for (const [w, h] of SIZES) {
	if (only && only !== `${w}x${h}`) continue;
	const a = await launch({ width: w, height: h });
	const size = await a.page.evaluate(() => [innerWidth, innerHeight]);
	const seen = await a.page.evaluate(() => {
		const ids = [];
		for (const el of document.querySelectorAll('a.tool, button.tool')) {
			const r = el.getBoundingClientRect();
			const id = (el.getAttribute('href') ?? '').split('/').filter(Boolean).pop() ?? el.textContent.trim();
			if (r.width && r.bottom <= innerHeight && r.top >= 0 && !el.closest('[hidden]')) ids.push({ id, group: el.closest('[data-g]')?.dataset.g ?? 'most-used', y: Math.round(r.top) });
		}
		const where = (id) => {
			const el = [...document.querySelectorAll('.shelves a.tool')].find((x) => x.getAttribute('href')?.includes(`/${id}/`));
			return el ? Math.round(el.getBoundingClientRect().top) : null;
		};
		return {
			ids,
			sideways: document.documentElement.scrollWidth > innerWidth || [...document.querySelectorAll('.main,.page')].some((x) => x.scrollWidth > x.clientWidth + 1),
			y: Object.fromEntries(['pdf-to-word', 'word-to-pdf', 'ocr-image', 'compress-image', 'convert-to-toml', 'image-to-pdf'].map((id) => [id, where(id)]))
		};
	});
	const names = seen.ids.map((x) => x.id);
	const twice = [...new Set(names.filter((n, i) => names.indexOf(n) !== i))];
	out[`${w}x${h}`] = { real: size.join('x'), start: a.started, firstScreen: names.length, unique: new Set(names).size, twice, groups: [...new Set(seen.ids.map((x) => x.group))], sideways: seen.sideways, y: seen.y, data: seen.ids.filter((x) => x.group === 'data-fmt').map((x) => x.id) };
	await a.shot(`home-ar-${w}x${h}`);
	await a.close();
}
console.log(JSON.stringify(out, null, 1));
if (!only) writeFileSync(join(shots, 'home-first-screen.json'), JSON.stringify(out, null, 1));
