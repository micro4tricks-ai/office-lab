// Saved chains that use the old tool ids (compress-pdf-strong, ocr-pdf-server) must still run.
import { statSync } from 'node:fs';
import { launch, fx, timed, say, PACKS } from './lib.mjs';
const FX = 'E:/Projects/office-lab-tmp/fx';
const a = await launch({ width: 1366, height: 768, env: PACKS });
const p = a.page;
await p.evaluate(() => localStorage.setItem('chains', JSON.stringify([
	{ id: 'old1', name: { ar: 'قديمة 1', en: 'Old 1' }, steps: [{ tool: 'compress-pdf-strong', options: { mode: 'level', level: 'screen', target_mb: 2 } }] },
	{ id: 'old2', name: { ar: 'قديمة 2', en: 'Old 2' }, steps: [{ tool: 'ocr-pdf-server', options: { lang: 'ara+eng', straighten: false, redo: false } }, { tool: 'compress-pdf-strong', options: { mode: 'target', target_mb: 0.3 } }] },
	{ id: 'old3', name: { ar: 'قديمة 3', en: 'Old 3' }, steps: [{ tool: 'merge-pdf', options: {} }, { tool: 'compress-pdf-strong', options: { mode: 'level', level: 'ebook' } }] }
])));
for (const [name, files] of [['قديمة 1', [`${FX}/big-photos.pdf`]], ['قديمة 2', [fx('ocr/scan.pdf')]], ['قديمة 3', [fx('pdf/text3.pdf'), `${FX}/big-photos.pdf`]]]) {
	await a.go('ar/pipelines/'); await p.waitForTimeout(700);
	const card = p.locator('.pickchain', { hasText: name }); if (!(await card.count())) { say(`CHAIN "${name}" NOT LISTED`); continue; }
	await card.click(); await p.waitForTimeout(700);
	say(`chain ${name}: builder text:`, (await p.locator('.builder').innerText().catch(() => '')).replace(/\n+/g, ' | ').slice(0, 260));
	if (name === 'قديمة 2') await a.shot('old-chain-open');
	await p.getByTestId('file-input').setInputFiles(files); await p.waitForTimeout(600);
	const n = (await a.savedFiles()).length;
	const [ms] = await timed(async () => { await p.locator('.run .btn.big.wide').click(); await p.waitForFunction(() => document.querySelector('.run [data-status="done"], .run [data-status="error"]') && !document.querySelector('.run [role=status]'), null, { timeout: 240000 }).catch(() => say('  NEVER FINISHED')); });
	await p.waitForTimeout(600); say('   ran, ms', ms, '|', (await p.locator('.run').innerText()).replace(/\n+/g, ' | ').slice(0, 300)); await a.shot(`old-chain-${name.slice(-1)}-done`);
	const sv = p.locator('.run button', { hasText: /^\s*حفظ/ }).first(); if (await sv.count()) { await sv.click(); for (let i = 0; i < 30 && (await a.savedFiles()).length === n; i++) await p.waitForTimeout(200); const f = (await a.savedFiles()).at(-1); say('   SAVED', f, f ? statSync(f).size : ''); }
}
say('LOG', a.log.slice(0, 6)); say('ALL', JSON.stringify(await a.savedFiles()));
await a.close();
