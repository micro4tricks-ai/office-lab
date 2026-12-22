// Timings to set against the baseline: app start (5 starts), a tool's page from an idle Home, five pictures into the scanner, a merge, memory.
import { launch, fx, timed, say } from './lib.mjs';
const starts = [];
for (let i = 0; i < 5; i++) { const a = await launch({ width: 1366, height: 768 }); starts.push(a.started); if (i < 4) await a.close(); else {
	const p = a.page; const opens = [];
	for (const id of ['merge-pdf', 'compress-pdf', 'sign-pdf', 'ocr-image', 'compress-image', 'pdf-to-word', 'image-to-pdf', 'organize-pdf', 'vat-calculator', 'translate-document']) {
		await a.go('ar/'); await p.locator('.shelves[style]').waitFor({ state: 'attached' }); await p.waitForLoadState('networkidle'); await p.waitForTimeout(300);
		const t = p.locator(`.shelves a.tool[href*="/${id}/"]`).first(); if (!(await t.count())) { say('no tile for', id); continue; }
		const [ms] = await timed(async () => { await t.click(); await p.locator('.thead').waitFor(); }); opens.push(ms);
	}
	say('tool open ms', opens.join(' '), 'median', [...opens].sort((x, y) => x - y)[Math.floor(opens.length / 2)]);
	const merges = [];
	for (let k = 0; k < 3; k++) { await a.go('ar/merge-pdf/'); await p.getByTestId('file-input').setInputFiles([fx('pdf/text3.pdf'), fx('pdf/photo.pdf'), fx('pdf/form.pdf')]); await p.waitForTimeout(800); const [ms] = await timed(async () => { await p.getByTestId('run').click(); await p.locator('.done').waitFor(); }); merges.push(ms); }
	say('merge 3 PDFs ms', merges.join(' '));
	const scans = [];
	for (let k = 0; k < 2; k++) { await a.go('ar/scan/'); await p.waitForTimeout(600); if (await p.getByTestId('scan-resume').count()) { await p.locator('[data-testid=scan-resume] .btn.ghost').click(); await p.locator('.dialog .btn.danger').click(); await p.waitForTimeout(800); } await p.getByTestId('scan-input').waitFor({ state: 'attached' }); const [ms] = await timed(async () => { await p.getByTestId('scan-input').setInputFiles(['tilted-1', 'shadow-1', 'lowlight-1', 'darktable-1', 'white-1'].map((n) => fx(`scan/${n}.jpg`))); await p.waitForFunction(() => document.querySelectorAll('[data-testid=scan-page]').length >= 5 && !document.querySelector('.pg .wait'), null, { timeout: 120000 }); }); scans.push(ms); await p.waitForTimeout(2500); }
	say('five pictures into the scanner ms', scans.join(' '));
	const [ocr] = await timed(async () => { await a.go('ar/ocr-image/'); await p.getByTestId('file-input').setInputFiles(fx('ocr/photo-letter.jpg')); await p.waitForTimeout(600); await p.getByTestId('run').click(); await p.locator('.done').waitFor({ timeout: 120000 }); });
	say('OCR photo (with page open and 0.6 s wait) ms', ocr);
	say('memory MB', await a.app.evaluate(({ app }) => Math.round(app.getAppMetrics().reduce((n, m) => n + m.memory.workingSetSize, 0) / 1024)));
	await a.close(); } }
say('app start ms', starts.join(' '), 'median', [...starts].sort((x, y) => x - y)[2]);
