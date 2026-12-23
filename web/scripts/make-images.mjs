// Makes the Open Graph pictures (static/og/{home|category}-{lang}.jpg, 1200×630) and the PWA icons
// (static/icons/*.png), favicon.svg and Android's launcher icons and start screen, from the registry
// and src/lib/logo.ts, with the site's own font. The output is
// committed; run again after adding a category or renaming one:   node scripts/make-images.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = (...p) => join(root, 'static', ...p);
mkdirSync(out('og'), { recursive: true });
mkdirSync(out('icons'), { recursive: true });

// The registry is TypeScript (and imports Svelte modules): load it through Vite.
const vite = await createServer({ root, logLevel: 'error', server: { middlewareMode: true } });
const { tools } = await vite.ssrLoadModule('/src/lib/registry/tools.ts');
const { CATEGORIES } = await vite.ssrLoadModule('/src/lib/registry/types.ts');
const { MARK, TEAL } = await vite.ssrLoadModule('/src/lib/logo.ts');
await vite.close();
const dict = {
	ar: JSON.parse(readFileSync(join(root, 'src/lib/i18n/ar.json'), 'utf8')),
	en: JSON.parse(readFileSync(join(root, 'src/lib/i18n/en.json'), 'utf8'))
};
const t = (lang, key, n) => dict[lang][key].replace('{n}', String(n));

const font = (file) =>
	readFileSync(join(root, 'node_modules/@fontsource-variable/cairo/files', file)).toString('base64');
const FONTS = `
@font-face{font-family:Cairo;font-weight:200 1000;src:url(data:font/woff2;base64,${font('cairo-arabic-wght-normal.woff2')}) format('woff2');unicode-range:U+0600-06FF,U+0750-077F,U+0870-08FF,U+FB50-FDFF,U+FE70-FEFF,U+200C-200E,U+2010-2011,U+204F,U+2E41}
@font-face{font-family:Cairo;font-weight:200 1000;src:url(data:font/woff2;base64,${font('cairo-latin-wght-normal.woff2')}) format('woff2');unicode-range:U+0000-00FF,U+2000-206F,U+2190-21FF}`;

const SHIELD = 'M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6L12 3Zm-3 9 2 2 4-4';
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const svg = (d, size, color) =>
	`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;

const mark = (size) => `<svg width="${size}" height="${size}" viewBox="0 0 256 256">${MARK}</svg>`;

function card(lang, title, sub, chips) {
	return `<!doctype html><html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><style>${FONTS}
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;font-family:Cairo,sans-serif;color:#fff;background:radial-gradient(circle at 85% 0%,#1d8d83 0,#0f6e66 45%,#0a4f4a 100%);padding:64px 72px;display:flex;flex-direction:column;justify-content:space-between}
.brand{display:flex;align-items:center;gap:20px;font-size:38px;font-weight:800}
.logo{width:76px;height:76px;border-radius:20px;background:${TEAL};border:2px solid rgba(255,255,255,.35);display:grid;place-items:center}
.brand small{font-size:26px;font-weight:600;opacity:.75}
h1{font-size:${title.length > 34 ? 60 : 76}px;font-weight:900;line-height:1.2;max-width:1000px}
p.sub{font-size:34px;font-weight:600;opacity:.88;margin-top:14px}
.chips{display:flex;flex-wrap:wrap;gap:14px;margin-top:30px}
.chips span{background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.28);border-radius:999px;padding:6px 22px;font-size:26px;font-weight:600}
.foot{display:flex;align-items:center;gap:14px;font-size:28px;font-weight:700;color:#bff0e8}
</style></head><body>
<div class="brand"><span class="logo">${mark(60)}</span><span>${esc(dict[lang]['app.name'])} <small>· ${lang === 'ar' ? 'Rozma' : 'روزمة'}</small></span></div>
<div><h1>${esc(title)}</h1>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}<div class="chips">${chips.map((c) => `<span>${esc(c)}</span>`).join('')}</div></div>
<div class="foot">${svg(SHIELD, 34, '#bff0e8')}<span>${esc(dict[lang]['tool.privacy'])}</span></div>
</body></html>`;
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
async function shot(html, file) {
	await page.setContent(html);
	await page.evaluate(() => document.fonts.ready);
	await page.screenshot({ path: file, type: 'jpeg', quality: 86 });
	console.log('wrote', file.slice(root.length + 1));
}

for (const lang of ['ar', 'en']) {
	const browserTools = tools.filter((x) => x.runtime === 'browser').length;
	await shot(
		card(lang, dict[lang]['app.tagline'], t(lang, 'og.tools', tools.length), [
			'PDF',
			dict[lang]['cat.image'],
			'Word · Excel',
			'OCR',
			t(lang, 'og.local', browserTools)
		]),
		out('og', `home-${lang}.jpg`)
	);
	for (const cat of CATEGORIES) {
		const list = tools.filter((x) => x.category === cat);
		if (!list.length) continue;
		await shot(
			card(lang, dict[lang][`cat.${cat}`], t(lang, 'og.tools', list.length), list.slice(0, 5).map((x) => x.i18n[lang].title)),
			out('og', `${cat}-${lang}.jpg`)
		);
	}
}

writeFileSync(
	out('favicon.svg'),
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><rect width="256" height="256" rx="60" fill="${TEAL}"/><g transform="translate(20.5 20.5) scale(.84)">${MARK}</g></svg>\n`
);

/** The mark in the middle of a picture: `share` of the shorter side; `radius` (0 to 0.5) rounds the teal, null = no teal. */
async function icon(file, w, h, share, radius) {
	const bg = radius === null ? 'transparent' : TEAL;
	await page.setViewportSize({ width: w, height: h });
	await page.setContent(`<style>*{margin:0}div{width:${w}px;height:${h}px;border-radius:${(radius ?? 0) * 100}%;background:${bg};display:grid;place-items:center;overflow:hidden}</style><div>${mark(Math.round(Math.min(w, h) * share))}</div>`);
	await page.screenshot({ path: file, omitBackground: radius !== 0 });
}

// "any" keeps the rounded square; maskable and Apple fill the whole square (the OS cuts the shape).
await icon(out('icons', 'icon-192.png'), 192, 192, 0.84, 0.22);
await icon(out('icons', 'icon-512.png'), 512, 512, 0.84, 0.22);
await icon(out('icons', 'maskable-512.png'), 512, 512, 0.6, 0);
await icon(out('icons', 'apple-touch-icon.png'), 180, 180, 0.76, 0);

// Android: the launcher shows the middle 66 to 72 of the foreground's 108 units.
const res = (dir, file) => join(root, '../apps/android/android/app/src/main/res', dir, file);
for (const [dpi, x] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
	await icon(res(`mipmap-${dpi}`, 'ic_launcher.png'), 48 * x, 48 * x, 0.84, 0.22);
	await icon(res(`mipmap-${dpi}`, 'ic_launcher_round.png'), 48 * x, 48 * x, 0.7, 0.5);
	await icon(res(`mipmap-${dpi}`, 'ic_launcher_foreground.png'), 108 * x, 108 * x, 0.5, null);
}
const START = { mdpi: [320, 480], hdpi: [480, 800], xhdpi: [720, 1280], xxhdpi: [960, 1600], xxxhdpi: [1280, 1920] };
for (const [dpi, [w, h]] of Object.entries(START)) {
	await icon(res(`drawable-port-${dpi}`, 'splash.png'), w, h, 0.34, 0);
	await icon(res(`drawable-land-${dpi}`, 'splash.png'), h, w, 0.34, 0);
}
await icon(res('drawable', 'splash.png'), 480, 320, 0.34, 0);
console.log('wrote favicon.svg, static/icons and the Android icons');
await browser.close();
