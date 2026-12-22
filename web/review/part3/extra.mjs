// Loose ends: the sign page's keep buttons, the scanned note for Excel/EPUB, a contrast sample, a low window (800x360), a file dropped on Home, translate tool wording.
import { readFileSync } from 'node:fs';
import { launch, fx, say } from './lib.mjs';
const a = await launch({ width: 1366, height: 768 });
const p = a.page;
// 1. sign: where are the keep buttons
await a.go('ar/sign-pdf/'); await p.getByTestId('file-input').setInputFiles(fx('pdf/text3.pdf')); await p.locator('.x-page').first().waitFor(); await p.waitForTimeout(800);
await p.getByTestId('place-image').setInputFiles(fx('images/alpha.png')); await p.waitForTimeout(900);
say('keep buttons after placing a picture:', await p.locator('[data-testid^="keep-"]').evaluateAll((e) => e.map((x) => { const r = x.getBoundingClientRect(); const sc = x.closest('.scrolls'); const s = sc?.getBoundingClientRect(); return x.textContent.trim() + ` y=${Math.round(r.top)}..${Math.round(r.bottom)} window=${innerHeight} scroller bottom=${Math.round(s?.bottom ?? 0)}` + (r.bottom <= Math.min(innerHeight, s?.bottom ?? innerHeight) ? ' VISIBLE' : ' HIDDEN BELOW (must scroll)'); })));
say('text beside them:', await p.locator('[data-testid^="keep-"]').first().evaluate((x) => x.parentElement.parentElement.innerText.replace(/\n+/g, ' | ').slice(0, 200)).catch(() => ''));
await a.shot('extra-sign-keep');
await p.locator('[data-testid="keep-stamp"]').scrollIntoViewIfNeeded().catch(() => {}); await p.waitForTimeout(300); await a.shot('extra-sign-keep-scrolled');
// 2. scanned note in PDF to Excel and to EPUB
for (const t of ['pdf-to-excel', 'pdf-to-epub', 'pdf-to-word', 'pdf-to-text', 'translate-document']) { await a.go(`ar/${t}/`); await p.waitForTimeout(600); if (!(await p.getByTestId('file-input').count())) { say(t, 'no file field:', (await a.text()).slice(0, 200)); continue; } await p.getByTestId('file-input').setInputFiles(fx('ocr/scan.pdf')); await p.waitForTimeout(2500); say(`${t}: scanned note`, await p.getByTestId('scanned-note').count(), '|', (await a.text('.stage')).slice(0, 160)); }
await a.go('ar/pdf-to-text/'); await p.getByTestId('file-input').setInputFiles(fx('ocr/scan.pdf')); await p.waitForTimeout(800); await p.getByTestId('run').click(); await p.locator('.done, .problem').first().waitFor(); say('pdf-to-text on a scanned PDF:', await a.text('.problem, .done')); await a.shot('extra-pdf-to-text-scanned');
// 3. contrast sample, both themes
for (const th of ['light', 'dark']) {
	await p.evaluate((t) => { localStorage.setItem('theme', t); }, th); await a.go('ar/merge-pdf/'); await p.waitForTimeout(700);
	say(`contrast sample (${th}):`, await p.evaluate(() => { const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }; const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true }); const px = (css) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = css; cx.fillRect(0, 0, 1, 1); return [...cx.getImageData(0, 0, 1, 1).data]; }; const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const c = px(getComputedStyle(e).backgroundColor); if (c[3] > 250) return c; } return [255, 255, 255, 255]; }; return ['.thead .sub, .thead p', '.local', '.pick small, .drop small, .dz small, .formats', '.note.ok p', '.navi:not(.on)', '.muted', '.hint'].map((sel) => { const el = [...document.querySelectorAll(sel)].find((x) => x.getBoundingClientRect().width); if (!el) return sel + ': (none)'; const s = getComputedStyle(el); const f = px(s.color), b = bgOf(el); const [l1, l2] = [lum(f), lum(b)].sort((x, y) => y - x); return `${sel} "${el.textContent.trim().slice(0, 18)}" ${s.color} on ${b.slice(0, 3)} = ${((l1 + 0.05) / (l2 + 0.05)).toFixed(2)}`; }); }));
}
await p.evaluate(() => localStorage.setItem('theme', 'light'));
// 4. translate tool wording
await a.go('ar/translate-document/'); await p.waitForTimeout(800); say('translate page:', (await a.text()).slice(0, 600)); await a.shot('extra-translate');
// 5. drop files on Home (drag from the file manager)
await a.go('ar/'); await p.waitForTimeout(700);
const dt = await p.evaluateHandle((b64) => { const d = new DataTransfer(); const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); d.items.add(new File([bytes], 'تقرير.pdf', { type: 'application/pdf' })); return d; }, readFileSync(fx('pdf/text3.pdf')).toString('base64'));
await p.dispatchEvent('.home', 'dragenter', { dataTransfer: dt }); await p.dispatchEvent('.home', 'dragover', { dataTransfer: dt }); await p.waitForTimeout(300); await a.shot('extra-home-dragover'); say('while dragging over Home: class', await p.locator('.home').getAttribute('class'));
await p.dispatchEvent('.home', 'drop', { dataTransfer: dt }); await p.waitForTimeout(800); say('dropped on Home:', (await a.text('.suggest')).slice(0, 200)); await a.shot('extra-home-dropped');
await p.locator('.sugs [data-tool]').first().click(); await p.waitForTimeout(1200); say('first suggestion →', p.url().replace('app://office-lab', ''), (await a.text('.filebar')).slice(0, 80));
// 6. a low window
await a.app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.setContentSize(800, 360); return w.getMinimumSize(); }).then((m) => say('window minimum size', m));
await p.waitForTimeout(600); say('asked 800x360, got', await p.evaluate(() => [innerWidth, innerHeight]));
await a.go('ar/compress-pdf/'); await p.getByTestId('file-input').setInputFiles(fx('pdf/photo.pdf')); await p.waitForTimeout(900); await a.shot('extra-low-tool'); say('low window, tool: run button in view', await p.getByTestId('run').evaluate((x) => { const r = x.getBoundingClientRect(); return r.bottom <= innerHeight && r.top >= 0; }), 'sideways', await p.evaluate(() => document.documentElement.scrollWidth > innerWidth));
await p.getByTestId('run').click(); await p.locator('.done').waitFor(); await p.waitForTimeout(500); await a.shot('extra-low-result'); say('low window, result: save in view', await p.locator('.done .acts .btn.act').evaluate((x) => { const r = x.getBoundingClientRect(); return r.bottom <= innerHeight && r.top >= 0; }));
await a.go('ar/scan/'); await p.getByTestId('scan-input').waitFor({ state: 'attached' }); await p.getByTestId('scan-input').setInputFiles(['tilted-1', 'shadow-1', 'white-1'].map((n) => fx(`scan/${n}.jpg`))); await p.waitForFunction(() => document.querySelectorAll('[data-testid=scan-page]').length >= 3 && !document.querySelector('.pg .wait'), null, { timeout: 120000 }); await p.waitForTimeout(1800); await a.shot('extra-low-scan-review');
say('low window, scan review: export in view', await p.locator('.cta .btn.big').evaluate((x) => { const r = x.getBoundingClientRect(); return r.bottom <= innerHeight && r.top >= 0; }), '| look strip in view', await p.locator('.lookc').first().evaluate((x) => { const r = x.getBoundingClientRect(); return r.bottom <= innerHeight && r.top >= 0; }), '| pages in view', await p.locator('[data-testid=scan-page]').first().evaluate((x) => { const r = x.getBoundingClientRect(); return `${Math.round(r.top)}..${Math.round(r.bottom)} of ${innerHeight}`; }));
say('LOG', a.log.slice(0, 6));
await a.close();
