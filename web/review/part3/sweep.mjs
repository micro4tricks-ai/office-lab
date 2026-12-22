// Wording sweep in the Arabic app: every tool page (empty state) and the other pages, looking for words the rules forbid.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, out, say } from './lib.mjs';
const a = await launch({ width: 1366, height: 768 });
const p = a.page;
const ids = await p.locator('.shelves [data-tool]').evaluateAll((e) => [...new Set(e.map((x) => x.dataset.tool))]);
say('tools on Home', ids.length);
const names = await p.locator('.shelves [data-tool]').evaluateAll((e) => e.map((x) => x.dataset.tool + '=' + x.textContent.trim().replace(/\s+/g, ' ')));
const RULES = [
	['browser', /متصفح/], ['scan-as-wipe', /(^|[^\u0600-\u06ff])(امسح|المسح|مسح|يمسح|ماسح)(?!\s*(الضوئي|ضوئي|ضوئيًا))/], ['unit-gh', /ميغا|غيغا|كيلو بايت|م\.ب|ك\.ب/], ['unit-latin', /\d\s?(MB|KB|GB)\b/],
	['program', /LibreOffice|Ghostscript|qpdf|pdf2docx|Tesseract|FFmpeg|Pandoc|Calibre|OpenCV|WebGPU|WASM|Chrome|Edge\b/i], ['server', /الخادم|خادم|السيرفر|الموقع\b/], ['colloquial', /شيل|عايز|عاوز|دلوقتي|كده|ليه\b|\bمش\b|بتاع|الموبايل|موبايل|الكمبيوتر|كمبيوتر|لاب توب|برضه|إزاي|ازاي|هنا بس|علشان|عشان|حاجة\b|دوس|اتأكد/],
	['tech-english', /\b(DRM|EXIF|API|JSON|YAML|TOML|XML|CSV|SQL|Base64|Markdown|LaTeX|HTML|OCR|DPI|PDF\/A|metadata|regex|hash|URL)\b/i], ['steps-filler', /ثلاث خطوات/]
];
const found = {}; const texts = {};
const note = (where, text) => { for (const [rule, re] of RULES) for (const line of text.split(/\n+/)) if (re.test(line)) (found[rule] ??= []).push(`${where}: ${line.trim().slice(0, 110)}`); };
note('home', names.join('\n'));
for (const id of ids) {
	await a.go(`ar/${id}/`);
	await p.locator('.thead, .page').first().waitFor({ timeout: 15000 }).catch(() => {});
	await p.waitForTimeout(120);
	const t = await p.locator('.main').innerText().catch(() => '');
	texts[id] = t; note(id, t);
}
for (const pg of ['settings', 'files', 'pipelines', 'about', 'privacy', 'licenses', 'scan']) {
	await a.go(`ar/${pg}/`); await p.waitForTimeout(700);
	const t = await p.locator('.main').innerText().catch(() => '(none)');
	texts[`page:${pg}`] = t; note(`page:${pg}`, t);
	await a.shot(`sweep-${pg}`, { fullPage: false });
}
writeFileSync(join(out, 'sweep-texts.json'), JSON.stringify(texts, null, 1));
for (const [rule, list] of Object.entries(found)) { say(`\n## ${rule}: ${list.length}`); for (const l of [...new Set(list)].slice(0, rule === 'tech-english' ? 25 : 40)) say('  ', l); }
// where do Settings/About link to
say('\nsettings links:', await (async () => { await a.go('ar/settings/'); await p.waitForTimeout(500); return p.locator('.main a').evaluateAll((e) => e.map((x) => x.textContent.trim().slice(0, 30) + ' → ' + x.getAttribute('href'))); })());
say('LOG', a.log.slice(0, 6));
await a.close();
