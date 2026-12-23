// Follow-up: damaged files that come back as a success, locked files in the page tools, old links and old chains (with the helper programs).
import { statSync } from 'node:fs';
import { launch, fx, timed, say, PACKS } from './lib.mjs';
const FX = 'E:/Projects/office-lab-tmp/fx';
const a = await launch({ width: 1366, height: 768, env: PACKS });
const p = a.page;
const only = process.argv[2];
const done = (t = 120000) => p.locator('.done, .problem, [data-testid=batch-report]').first().waitFor({ timeout: t });
const save = async () => { const n = (await a.savedFiles()).length; await p.locator('.done .acts .btn.act').first().click(); for (let i = 0; i < 40 && (await a.savedFiles()).length === n; i++) await p.waitForTimeout(200); await p.waitForTimeout(500); return (await a.savedFiles()).at(-1); };
const job = async (name, fn) => { if (only && !only.split(',').includes(name)) return; say(`\n===== ${name}`); try { await fn(); } catch (e) { say(`!! ${name} STOPPED:`, String(e).slice(0, 400)); await a.shot(`${name}-stopped`).catch(() => {}); } };
const give = async (tool, files) => { await a.go(`ar/${tool}/`); await p.getByTestId('file-input').waitFor({ state: 'attached' }); await p.getByTestId('file-input').setInputFiles(files); await p.waitForTimeout(1200); };

await job('damaged', async () => {
	await give('compress-pdf', `${FX}/تالف.pdf`); await a.shot('m2-1-cut-pdf-given'); say('cut PDF given: filebar', await a.text('.filebar'));
	await p.getByTestId('run').click(); await done(); await p.waitForTimeout(600); await a.shot('m2-2-cut-pdf-compressed'); say('result:', (await a.text('.done, .problem')).slice(0, 200)); if (await p.locator('.done').count()) say('SAVED', await save());
	await give('merge-pdf', [fx('pdf/text3.pdf'), `${FX}/تالف.pdf`, fx('pdf/photo.pdf')]); await p.getByTestId('run').click(); await done(); await p.waitForTimeout(600);
	await a.shot('m2-3-merge-with-cut-pdf'); say('merge with the cut PDF:', (await a.text('.done, .problem, .flist')).slice(0, 300)); if (await p.locator('.done').count()) say('SAVED', await save());
	await give('merge-pdf', [fx('pdf/text3.pdf'), fx('wrong.pdf'), fx('pdf/photo.pdf')]); await p.getByTestId('run').click(); await p.waitForTimeout(2500);
	await a.shot('m2-4-merge-with-fake-pdf'); say('merge with wrong.pdf:', (await a.text('.flist, .done, .problem')).slice(0, 400));
	const rm = p.locator('.fcard.wrong .rm'); say('bad card can be removed:', await rm.count());
	if (await rm.count()) { await rm.first().click(); await p.waitForTimeout(400); await p.getByTestId('run').click(); await done(); await p.waitForTimeout(500); say('then:', (await a.text('.done, .problem')).slice(0, 120)); if (await p.locator('.done').count()) say('SAVED', await save()); }
	await give('split-pdf', `${FX}/تالف.pdf`); say('cut PDF in split:', (await a.text('.filebar')), '|', (await a.text('.side')).slice(0, 100));
	await give('pdf-to-image', `${FX}/تالف.pdf`); await p.getByTestId('run').click(); await done(); await p.waitForTimeout(500); say('cut PDF to images:', (await a.text('.done, .problem')).slice(0, 200));
	await give('merge-pdf', [fx('pdf/text3.pdf'), fx('images/photo.jpg')]); say('pdf + jpg in merge: run enabled', await p.getByTestId('run').isEnabled()); if (await p.getByTestId('run').isEnabled()) { await p.getByTestId('run').click(); await p.waitForTimeout(2000); say('  →', (await a.text('.done, .problem, .flist')).slice(0, 300)); await a.shot('m2-5-merge-pdf-jpg'); }
});

await job('locked', async () => {
	await give('split-pdf', fx('pdf/locked.pdf')); const sel = p.locator('.side select').first(); say('split options:', await sel.locator('option').evaluateAll((o) => o.map((x) => x.value)));
	await sel.selectOption({ index: 2 }).catch(() => {}); await p.waitForTimeout(300); say('run enabled', await p.getByTestId('run').isEnabled()); await p.getByTestId('run').click(); await done(20000).catch(() => {}); await p.waitForTimeout(500);
	say('locked → split (each page):', (await p.getByTestId('pdf-password').count()) ? 'asked' : 'NOT ASKED: ' + (await a.text('.work')).slice(0, 300)); await a.shot('m2-6-locked-split');
	await give('protect-pdf', fx('pdf/locked.pdf')); await p.locator('.side input[type=password], .side input[type=text]').first().fill('abcd'); await p.getByTestId('run').click(); await done(20000).catch(() => {}); await p.waitForTimeout(500);
	say('locked → protect:', (await p.getByTestId('pdf-password').count()) ? 'asked' : 'NOT ASKED: ' + (await a.text('.work')).slice(0, 300));
	await give('sign-pdf', fx('pdf/locked.pdf')); await p.waitForTimeout(1500); await a.shot('m2-7-locked-sign'); say('locked → sign:', (await a.text('.stage')).slice(0, 300), '| password field', await p.getByTestId('pdf-password').count());
	await give('edit-pdf', fx('pdf/locked.pdf')).catch(() => say('no edit-pdf')); await p.waitForTimeout(1500); say('locked → edit:', (await a.text('.stage')).slice(0, 200), '| password field', await p.getByTestId('pdf-password').count());
	await give('organize-pdf', fx('pdf/locked.pdf')); await p.waitForTimeout(1500); await a.shot('m2-8-locked-organize'); say('locked → organize, before run:', (await a.text('.stage')).slice(0, 300), '| run enabled', await p.getByTestId('run').isEnabled().catch(() => null));
	if (await p.getByTestId('run').isEnabled().catch(() => false)) { await p.getByTestId('run').click(); await done(20000).catch(() => {}); await p.waitForTimeout(400); if (await p.getByTestId('pdf-password').count()) { await p.getByTestId('pdf-password').fill('1234'); await p.getByTestId('pdf-open').click(); await p.waitForTimeout(2500); await a.shot('m2-9-locked-organize-after-password'); say('   after the right password:', (await a.text('.work')).slice(0, 300)); } }
	await give('fill-pdf-form', fx('pdf/locked.pdf')).catch(() => {}); await p.waitForTimeout(1200); say('locked → fill form:', (await a.text('.stage')).slice(0, 200));
	// the file given on Home
	await a.go('ar/'); await p.waitForTimeout(500); await p.getByTestId('home-file-input').setInputFiles(fx('pdf/locked.pdf')); await p.waitForTimeout(800); say('locked on Home:', (await a.text('.suggest')).slice(0, 200));
});

await job('old', async () => {
	await a.go('ar/compress-pdf-strong/'); await p.waitForTimeout(800); say('old link:', await p.locator('.thead h1').innerText(), '| back arrow, header:', (await a.text('.thead')).slice(0, 200));
	await p.getByTestId('file-input').setInputFiles(`${FX}/big-photos.pdf`); await p.waitForTimeout(800); say('options:', (await a.text('.side')).slice(0, 300));
	const [ms] = await timed(async () => { await p.getByTestId('run').click(); await done(); }); await p.waitForTimeout(400); say('old compress-pdf-strong ran, ms', ms, (await a.text('.done, .problem')).slice(0, 200)); if (await p.locator('.done').count()) { const f = await save(); say('SAVED', f, statSync(f).size); }
	await a.shot('old-link-compress-strong-done');
	// is the old tool findable from search / Home?
	await a.go('ar/'); await p.waitForTimeout(500); await p.locator('#q').fill('ضغط PDF قوي'); await p.waitForTimeout(300); say('search "ضغط PDF قوي":', await p.locator('.hits .hit strong').allInnerTexts());
	// saved chains with the old ids
	await p.evaluate(() => localStorage.setItem('chains', JSON.stringify([
		{ id: 'old1', name: { ar: 'سلسلة قديمة: ضغط قوي', en: 'Old chain: strong compress' }, steps: [{ tool: 'compress-pdf-strong', options: { mode: 'level', level: 'screen', target_mb: 2 } }] },
		{ id: 'old2', name: { ar: 'سلسلة قديمة: نص ثم ضغط', en: 'Old chain: OCR then compress' }, steps: [{ tool: 'ocr-pdf-server', options: { lang: 'ara+eng', straighten: false, redo: false } }, { tool: 'compress-pdf-strong', options: { mode: 'target', target_mb: 0.3 } }] },
		{ id: 'old3', name: { ar: 'سلسلة: دمج ثم ضغط قوي', en: 'Merge then strong' }, steps: [{ tool: 'merge-pdf', options: {} }, { tool: 'compress-pdf-strong', options: { mode: 'level', level: 'ebook' } }] }
	])));
	await a.go('ar/pipelines/'); await p.waitForTimeout(900); await a.shot('old-chains-list');
	say('chains page saved list:', await p.locator('.chain .h2').allInnerTexts());
	for (const [name, files] of [['سلسلة قديمة: ضغط قوي', [`${FX}/big-photos.pdf`]], ['سلسلة قديمة: نص ثم ضغط', [fx('ocr/scan.pdf')]], ['سلسلة: دمج ثم ضغط قوي', [fx('pdf/text3.pdf'), `${FX}/big-photos.pdf`]]]) {
		await a.go('ar/pipelines/'); await p.waitForTimeout(700);
		const card = p.locator('.pickchain', { hasText: name }); if (!(await card.count())) { say(`CHAIN "${name}" IS NOT LISTED (dropped on load)`); continue; }
		await card.click(); await p.waitForTimeout(700);
		say(`chain "${name}": steps shown:`, (await p.locator('.bstep, .builder .step').allInnerTexts()).map((s) => s.replace(/\n+/g, ' ').slice(0, 60)));
		if (name.includes('ضغط قوي') && !name.includes('دمج')) await a.shot('old-chain-open');
		await p.getByTestId('file-input').setInputFiles(files); await p.waitForTimeout(600);
		const n = (await a.savedFiles()).length;
		const [ms2] = await timed(async () => { await p.locator('.run .btn.big.wide').click(); await p.locator('.run .done, .run .problem, .run [data-status]').first().waitFor({ timeout: 180000 }).catch(() => {}); });
		await p.waitForTimeout(800); say('   ran, ms', ms2, '|', (await a.text('.run')).slice(0, 300)); await a.shot(`old-chain-${name.includes('دمج') ? 3 : name.includes('نص') ? 2 : 1}-done`);
		const sv = p.locator('.run .done .acts .btn.act').first(); if (await sv.count()) { await sv.click(); for (let i = 0; i < 30 && (await a.savedFiles()).length === n; i++) await p.waitForTimeout(200); const f = (await a.savedFiles()).at(-1); say('   SAVED', f, f ? statSync(f).size : ''); }
	}
	// a new step: the old tools must not be offered
	await a.go('ar/pipelines/'); await p.waitForTimeout(500); await p.locator('.phead .btn').click(); await p.waitForTimeout(500);
	say('new chain: old tools offered as a step:', await p.locator('#add-step option').evaluateAll((o) => o.filter((x) => /compress-pdf-strong|ocr-pdf-server/.test(x.value)).map((x) => x.value)));
});
say('\nALL SAVED', JSON.stringify(await a.savedFiles()));
say('LOG', a.log.slice(0, 12));
await a.close();
