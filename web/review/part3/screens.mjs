// Arabic/English, light/dark: Home, a tool page, the result screen, the scanner review. Texts in the wrong language, low contrast, sideways scrolling.
// node review/part3/screens.mjs <lang> <theme> <width> <height>
import { launch, fx, say } from './lib.mjs';
const [lang = 'en', theme = 'light', w = '1366', h = '768'] = process.argv.slice(2);
const tag = `scr-${lang}-${theme}-${w}x${h}`;
const a = await launch({ width: +w, height: +h, lang, theme });
const p = a.page;
const audit = async (name) => {
	await p.waitForTimeout(700);
	await a.shot(`${tag}-${name}`);
	const r = await p.evaluate((lang) => {
		const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
		const parse = (s) => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) { const k = s.match(/color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)/); return k ? [k[1] * 255, k[2] * 255, k[3] * 255, k[4] === undefined ? 1 : +k[4]] : null; } const v = m[1].split(/[ ,/]+/).map(Number); return [v[0], v[1], v[2], v[3] === undefined ? 1 : v[3]]; };
		const bgOf = (el) => { let over = []; for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.backgroundImage !== 'none') return null; const c = parse(s.backgroundColor); if (c && c[3] > 0) { over.push(c); if (c[3] >= 0.99) break; } } if (!over.length) over.push([255, 255, 255, 1]); let base = over.pop().slice(0, 3); if (over.length === 0) return base; while (over.length) { const c = over.pop(); base = base.map((b, i) => b * (1 - c[3]) + c[i] * c[3]); } return base; };
		const low = [], wrong = [];
		const seen = new Set();
		const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
		for (let n = walker.nextNode(); n; n = walker.nextNode()) {
			const t = n.textContent.trim(); if (!t) continue;
			const el = n.parentElement; const r = el.getBoundingClientRect(); const s = getComputedStyle(el);
			if (!r.width || !r.height || s.visibility === 'hidden' || s.opacity === '0' || r.bottom < 0 || r.top > innerHeight || el.closest('.visually-hidden')) continue;
			if (lang === 'en' && /[\u0600-\u06ff]/.test(t) && !el.closest('img, .paper, canvas')) wrong.push(t.slice(0, 50));
			if (lang === 'ar' && /[A-Za-z]{3,}/.test(t)) wrong.push(t.slice(0, 50));
			const fg = parse(s.color); const bg = bgOf(el); if (!fg || !bg) continue;
			const f = fg.slice(0, 3).map((v, i) => v * fg[3] + bg[i] * (1 - fg[3]));
			const [l1, l2] = [lum(f), lum(bg)].sort((x, y) => y - x); const ratio = (l1 + 0.05) / (l2 + 0.05);
			const big = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && +s.fontWeight >= 700);
			const off = el.closest('[disabled], .pc, .off, [aria-disabled=true]');
			if (ratio < (big ? 3 : 4.5) && !off) { const k = t.slice(0, 30) + '|' + ratio.toFixed(2); if (!seen.has(k)) { seen.add(k); low.push(`${t.slice(0, 30)} (${ratio.toFixed(2)}, ${Math.round(parseFloat(s.fontSize))}px, ${el.className.toString().slice(0, 20) || el.tagName})`); } }
		}
		return { low: low.slice(0, 14), wrong: [...new Set(wrong)].slice(0, 30), sideways: document.documentElement.scrollWidth > innerWidth, dir: document.documentElement.dir, htmlLang: document.documentElement.lang, theme: document.documentElement.dataset.theme ?? document.documentElement.className };
	}, lang);
	say(`\n[${tag} ${name}] dir=${r.dir} lang=${r.htmlLang} theme=${r.theme} sideways=${r.sideways}`);
	say('  low contrast:', r.low); say(lang === 'en' ? '  ARABIC LEFT IN ENGLISH:' : '  latin words in Arabic:', r.wrong);
};
await audit('home');
await a.go(`${lang}/merge-pdf/`); await p.locator('.thead').waitFor(); await audit('tool-empty');
await p.getByTestId('file-input').setInputFiles([fx('pdf/text3.pdf'), fx('pdf/photo.pdf')]); await audit('tool-files');
await p.getByTestId('run').click(); await p.locator('.done').waitFor(); await audit('result');
await a.go(`${lang}/compress-pdf/`); await p.getByTestId('file-input').setInputFiles(fx('pdf/photo.pdf')); await p.waitForTimeout(500); await audit('compress-options');
await p.getByTestId('run').click(); await p.locator('.done').waitFor(); await audit('result-bars');
await a.go(`${lang}/compress-pdf/`); await p.getByTestId('file-input').setInputFiles(fx('pdf/locked.pdf')); await p.waitForTimeout(800); if (await p.getByTestId('run').count()) await p.getByTestId('run').click().catch(() => {}); await p.waitForTimeout(1200); await audit('problem-password');
await a.go(`${lang}/scan/`); await p.getByTestId('scan-input').waitFor({ state: 'attached', timeout: 30000 }); await audit('scan-start');
await p.getByTestId('scan-input').setInputFiles(['tilted-1', 'shadow-1', 'lowlight-1'].map((n) => fx(`scan/${n}.jpg`)));
await p.waitForFunction(() => document.querySelectorAll('[data-testid=scan-page]').length >= 3 && !document.querySelector('.pg .wait'), null, { timeout: 120000 });
await p.waitForFunction(() => document.querySelectorAll('.lookpic img').length >= 5, null, { timeout: 60000 }).catch(() => {});
await audit('scan-review');
if (+w < 600) { await p.evaluate(() => document.querySelector('.main')?.scrollTo(0, 99999)); await audit('scan-review-bottom'); }
await p.locator('.cta .btn.big').click(); await p.locator('.dialog').waitFor(); await audit('scan-export');
await p.keyboard.press('Escape'); await p.locator('.dialog .iconbtn').first().click().catch(() => {});
await a.go(`${lang}/settings/`); await audit('settings');
await p.evaluate(() => document.querySelector('.main')?.scrollTo(0, 99999)); await audit('settings-bottom');
await a.go(`${lang}/files/`); await audit('files');
await a.go(`${lang}/pipelines/`); await audit('chains');
say('LOG', a.log.slice(0, 6));
await a.close();
