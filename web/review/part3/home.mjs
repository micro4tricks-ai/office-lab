// Home at six sizes, Arabic light: first screen contents, doubles, data formats, sideways scroll, clipped text.
import { launch, say } from './lib.mjs';
const SIZES = [[1366, 768], [1280, 800], [1920, 1080], [800, 360], [768, 1024], [360, 800]];
const only = process.argv[2];
for (const [w, h] of SIZES) {
	if (only && only !== `${w}x${h}`) continue;
	const a = await launch({ width: w, height: h });
	const p = a.page;
	await p.waitForTimeout(800);
	const r = await p.evaluate(() => {
		const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && r.bottom <= innerHeight + 1 && r.top >= 0 && r.left >= 0 && r.right <= innerWidth + 1; };
		const partly = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.top < innerHeight && r.bottom > 0; };
		const idOf = (el) => el.dataset.tool || (el.getAttribute('href') ?? '').split('/').filter(Boolean).pop() || el.textContent.trim();
		const tools = [...document.querySelectorAll('a.tool, button.tool, a.rtool')].filter(vis).map((el) => ({ id: idOf(el), g: el.closest('[data-g]')?.dataset.g ?? (el.classList.contains('rtool') ? 'recent' : '?') }));
		const fanTiles = [...document.querySelectorAll('.job')].filter(partly).length;
		// clipped text: elements whose scrollWidth > clientWidth with overflow hidden
		const clipped = [];
		for (const el of document.querySelectorAll('.home *')) {
			if (!partly(el) || !el.childElementCount === 0) continue;
			const s = getComputedStyle(el);
			if (el.children.length === 0 && el.textContent.trim() && (el.scrollWidth > el.clientWidth + 1) && s.overflow !== 'visible' && s.display !== 'inline') clipped.push((el.className || el.tagName) + ':' + el.textContent.trim().slice(0, 30));
		}
		// off-screen horizontally
		const off = [...document.querySelectorAll('.home a, .home button, nav a, .rail a, .bottom a')].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && partly(el) && (r.left < -1 || r.right > innerWidth + 1) && !el.closest('.tabs') && !el.closest('.rline'); }).map((el) => (el.getAttribute('aria-label') || el.textContent.trim()).slice(0, 25));
		return {
			size: [innerWidth, innerHeight],
			sideways: document.documentElement.scrollWidth > innerWidth, mainSide: [...document.querySelectorAll('.main,.page')].filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.className + ' ' + x.scrollWidth + '>' + x.clientWidth),
			tools, jobsVisible: fanTiles, clipped: clipped.slice(0, 12), off: off.slice(0, 10),
			focus: document.activeElement?.id || document.activeElement?.tagName,
			doors: [...document.querySelectorAll('.doors > *')].filter(partly).map((x) => x.textContent.trim().slice(0, 40)),
			nav: [...document.querySelectorAll('.rail a, .bottom a')].filter(partly).map((x) => { const r = x.getBoundingClientRect(); return x.textContent.trim() + ' ' + Math.round(r.width) + 'x' + Math.round(r.height); })
		};
	});
	const ids = r.tools.map((x) => x.id);
	const twice = [...new Set(ids.filter((n, i) => ids.indexOf(n) !== i))];
	say(`\n== ${w}x${h} real ${r.size} start ${a.started} ms`);
	say('first screen tools', ids.length, 'unique', new Set(ids).size, 'TWICE', twice);
	say('groups', [...new Set(r.tools.map((x) => x.g))].join(','));
	say('DATA-FMT on first screen', r.tools.filter((x) => x.g === 'data-fmt').map((x) => x.id), 'toml/yaml', ids.filter((x) => /toml|yaml/.test(x)));
	say('sideways', r.sideways, r.mainSide, 'clipped', r.clipped, 'off', r.off);
	say('focus', r.focus, 'doors', r.doors, 'jobs', r.jobsVisible);
	say('nav', r.nav);
	await a.shot(`home-ar-${w}x${h}`);
	say('LOG', a.log.slice(0, 5));
	await a.close();
}
