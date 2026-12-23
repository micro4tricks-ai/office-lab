// Job 8 (mistakes) and job 4 without the helper programs. No packs on this run.
import { statSync } from 'node:fs';
import { launch, fx, timed, say } from './lib.mjs';
const FX = 'E:/Projects/office-lab-tmp/fx';
const a = await launch({ width: 1366, height: 768, env: { OFFICE_LAB_ONLY_PACKS: '1' } });
const p = a.page;
const only = process.argv[2];
const done = (t = 120000) => p.locator('.done, .problem, [data-testid=batch-report]').first().waitFor({ timeout: t });
const save = async () => { const n = (await a.savedFiles()).length; await p.locator('.done .acts .btn.act').first().click(); for (let i = 0; i < 40 && (await a.savedFiles()).length === n; i++) await p.waitForTimeout(200); await p.waitForTimeout(500); return (await a.savedFiles()).at(-1); };
const job = async (name, fn) => { if (only && !only.split(',').includes(name)) return; say(`\n===== ${name}`); try { await fn(); } catch (e) { say(`!! ${name} STOPPED:`, String(e).slice(0, 400)); await a.shot(`${name}-stopped`).catch(() => {}); } };
const give = async (tool, files) => { await a.go(`ar/${tool}/`); await p.getByTestId('file-input').waitFor({ state: 'attached' }); await p.getByTestId('file-input').setInputFiles(files); await p.waitForTimeout(1200); };

await job('locked', async () => {
	await give('compress-pdf', fx('pdf/locked.pdf'));
	await a.shot('j8-1-locked-given'); say('given:', (await a.text('.work')).slice(0, 400));
	if (await p.getByTestId('run').count()) { await p.getByTestId('run').click(); await done(); await p.waitForTimeout(500); }
	await a.shot('j8-2-locked-asked'); say('asked:', await a.text('.problem'));
	say('password field in place:', await p.getByTestId('pdf-password').count(), 'focused:', await p.evaluate(() => document.activeElement?.id));
	await p.getByTestId('pdf-password').fill('wrong'); await p.getByTestId('pdf-open').click(); await p.waitForTimeout(1200);
	await a.shot('j8-3-wrong-password'); say('wrong password:', await a.text('.problem'), '| field kept text:', await p.getByTestId('pdf-password').inputValue());
	await p.getByTestId('pdf-password').fill('1234'); await p.keyboard.press('Enter'); await p.waitForTimeout(600);
	await done(); await p.waitForTimeout(700);
	await a.shot('j8-4-right-password'); say('right password:', (await a.text('.work')).slice(0, 500));
	if (await p.locator('.done').count()) { const f = await save(); say('saved', f); }
	else if (await p.getByTestId('run').count()) { say('back on the options: must press run again'); await p.getByTestId('run').click(); await done(); await p.waitForTimeout(500); say('then:', (await a.text('.done, .problem')).slice(0, 300)); if (await p.locator('.done').count()) say('saved', await save()); }
	// other PDF tools
	for (const tool of ['split-pdf', 'rotate-pdf', 'pdf-to-image', 'sign-pdf', 'organize-pdf', 'pdf-page-numbers', 'watermark-pdf', 'ocr-pdf', 'pdf-to-text', 'protect-pdf']) {
		await give(tool, fx('pdf/locked.pdf')).catch((e) => say(tool, 'no file input', String(e).slice(0, 80)));
		await p.waitForTimeout(800);
		let state = (await p.getByTestId('pdf-password').count()) ? 'asked at once' : '';
		if (!state && (await p.getByTestId('run').count()) && (await p.getByTestId('run').isEnabled())) { await p.getByTestId('run').click(); await done(30000).catch(() => {}); await p.waitForTimeout(400); state = (await p.getByTestId('pdf-password').count()) ? 'asked after run' : 'NOT ASKED: ' + (await a.text('.problem, .done, .work')).slice(0, 200); }
		else if (!state) state = 'NO FIELD, run off or absent: ' + (await a.text('.work')).slice(0, 260);
		say(`locked → ${tool}:`, state);
		if (state.startsWith('N')) await a.shot(`j8-locked-${tool}`);
		else { await p.getByTestId('pdf-password').fill('1234'); await p.getByTestId('pdf-open').click(); await p.waitForTimeout(2500); say('   after the password:', (await a.text('.work')).slice(0, 160)); }
	}
	// unlock tool, wrong password
	await give('unlock-pdf', fx('pdf/locked.pdf')); say('unlock page:', (await a.text('.side')).slice(0, 300));
	const pw = p.locator('.side input').first(); await pw.fill('wrong'); await p.getByTestId('run').click(); await done(); await p.waitForTimeout(500);
	await a.shot('j8-5-unlock-wrong'); say('unlock, wrong password:', await a.text('.problem, .done'));
});

await job('damaged', async () => {
	await give('compress-pdf', `${FX}/تالف.pdf`); if (await p.getByTestId('run').count()) { await p.getByTestId('run').click(); await done(); } await p.waitForTimeout(500);
	await a.shot('j8-6-damaged-alone'); say('damaged alone (cut file):', await a.text('.problem, .done'));
	await give('compress-pdf', fx('wrong.pdf')); if (await p.getByTestId('run').count()) { await p.getByTestId('run').click(); await done(); } await p.waitForTimeout(500);
	say('damaged alone (wrong.pdf):', await a.text('.problem, .done'));
	await give('merge-pdf', [fx('pdf/text3.pdf'), `${FX}/تالف.pdf`, fx('pdf/photo.pdf')]);
	await a.shot('j8-7-merge-damaged-given'); say('merge list before run:', (await a.text('.flist')).slice(0, 400));
	await p.getByTestId('run').click(); await p.waitForTimeout(2500);
	await a.shot('j8-8-merge-damaged-run'); say('after run:', (await a.text('.work')).slice(0, 700));
	say('run button now:', await p.getByTestId('run').count() ? [await p.getByTestId('run').innerText(), 'disabled', await p.getByTestId('run').isDisabled()] : 'none');
	// the way out: remove it and go on
	const rm = p.locator('.fcard.wrong .rm'); say('remove button on the bad card:', await rm.count());
	if (await rm.count()) { await rm.click(); await p.waitForTimeout(400); say('run after removing:', await p.getByTestId('run').isEnabled()); await p.getByTestId('run').click(); await done(); await p.waitForTimeout(500); say('merged the others:', (await a.text('.done, .problem')).slice(0, 200)); if (await p.locator('.done').count()) say('saved', await save()); }
	// a locked one among good ones
	await give('merge-pdf', [fx('pdf/text3.pdf'), fx('pdf/locked.pdf'), fx('pdf/photo.pdf')]); await p.getByTestId('run').click(); await p.waitForTimeout(2500);
	await a.shot('j8-9-merge-locked'); say('merge with a locked file:', (await a.text('.flist')).slice(0, 500), '| password field:', await p.getByTestId('pdf-password').count());
	// damaged picture among 3 in compress-image
	await give('compress-image', [fx('images/photo.jpg'), fx('images/broken.jpg'), fx('pdf/photo-src.jpg')]); await p.getByTestId('run').click(); await done(); await p.waitForTimeout(800);
	await a.shot('j8-10-broken-picture'); say('broken picture in a batch:', (await a.text('.stage')).slice(0, 500));
});

await job('type', async () => {
	await give('compress-pdf', `${FX}/note.txt`); await a.shot('j8-11-wrong-type'); say('txt → compress pdf:', (await a.text('.work')).slice(0, 300));
	await give('merge-pdf', [fx('pdf/text3.pdf'), fx('images/photo.jpg')]); say('jpg among pdfs in merge:', (await a.text('.work')).slice(0, 400)); await a.shot('j8-12-wrong-type-merge');
	await give('compress-image', fx('doc/report.docx')); say('docx → compress image:', (await a.text('.work')).slice(0, 300));
	// a pdf that is really a jpg (renamed)
	await p.goto('app://office-lab/ar/compress-pdf/'); await p.getByTestId('file-input').setInputFiles({ name: 'صورة باسم خاطئ.pdf', mimeType: 'application/pdf', buffer: (await import('node:fs')).readFileSync(fx('images/photo.jpg')) }); await p.waitForTimeout(800);
	if (await p.getByTestId('run').count()) { await p.getByTestId('run').click(); await done(); } await p.waitForTimeout(400); say('jpg renamed .pdf → compress:', await a.text('.problem, .done'));
});

await job('big', async () => {
	await a.go('ar/compress-pdf/'); const [ms] = await timed(async () => { await p.getByTestId('file-input').setInputFiles(`${FX}/big215.pdf`); await p.locator('.problem, .filebar').first().waitFor({ timeout: 60000 }); });
	await p.waitForTimeout(800); await a.shot('j8-13-too-big'); say('215 MB into compress, ms', ms, ':', (await a.text('.work')).slice(0, 500));
	say('ways out offered:', await p.locator('.problem button, .problem a').evaluateAll((b) => b.map((x) => x.textContent.trim())));
	await a.go('ar/merge-pdf/'); await p.getByTestId('file-input').setInputFiles([fx('pdf/text3.pdf'), `${FX}/big215.pdf`]); await p.waitForTimeout(2500); say('215 MB in a merge:', (await a.text('.work')).slice(0, 400)); await a.shot('j8-14-too-big-merge');
	await a.go('ar/split-pdf/'); await p.getByTestId('file-input').setInputFiles(`${FX}/big215.pdf`); await p.waitForTimeout(2500); say('215 MB into split (the way out the design names):', (await a.text('.work')).slice(0, 300));
});

await job('nopack', async () => {
	await a.go('ar/'); await p.waitForTimeout(800);
	say('Home: word-to-pdf tile class:', await p.locator('.shelves a.tool[href*="/word-to-pdf/"]').first().getAttribute('class'));
	let steps = 0;
	await p.locator('.shelves a.tool[href*="/word-to-pdf/"]').first().click(); steps++; await p.locator('.thead').waitFor(); await p.waitForTimeout(1200);
	await a.shot('j4-n1-word-no-program'); say('page:', (await a.text()).slice(0, 700));
	say('pack card:', await p.getByTestId('pack').count(), 'state', await p.getByTestId('pack').first().getAttribute('data-state').catch(() => null), '| file field present:', await p.getByTestId('file-input').count());
	await p.getByTestId('file-input').setInputFiles(fx('doc/report.docx')); steps++; await p.waitForTimeout(1200);
	await a.shot('j4-n2-word-file-no-program'); say('with the file:', (await a.text('.work')).slice(0, 700));
	say('run disabled:', await p.getByTestId('run').isDisabled(), '| pack buttons:', await p.getByTestId('pack').locator('button').evaluateAll((b) => b.map((x) => x.textContent.trim())));
	say('steps so far (tile, file); then Download, wait, Convert, Save = 6 in all, the same count as before; the wait can now overlap choosing the file');
	await a.go('ar/pdf-to-word/'); await p.waitForTimeout(800); await p.getByTestId('file-input').setInputFiles(fx('ocr/scan.pdf')); await p.waitForTimeout(2500);
	await a.shot('j4-n3-p2w-scanned-no-program'); say('pdf-to-word, scanned, no program:', (await a.text('.work')).slice(0, 700));
	await a.go('ar/compress-pdf/'); await p.getByTestId('file-input').setInputFiles(fx('pdf/photo.pdf')); await p.waitForTimeout(600);
	say('compress levels without the program:', await p.locator('#opt-level option').allInnerTexts());
	await p.locator('#opt-level').selectOption('target'); await p.waitForTimeout(800); await a.shot('j4-n4-compress-target-no-program');
	say('target chosen: pack row', await p.getByTestId('pack').count(), 'run disabled', await p.getByTestId('run').isDisabled(), '|', (await a.text('.side')).slice(0, 500));
	await p.locator('#opt-level').selectOption('strong'); await p.waitForTimeout(500); say('back to strong: pack row', await p.getByTestId('pack').count(), 'run disabled', await p.getByTestId('run').isDisabled());
	await a.go('ar/compress-pdf-strong/'); await p.waitForTimeout(1000); await a.shot('old-link-compress-strong-no-program'); say('old link compress-pdf-strong (no program):', p.url(), (await a.text()).slice(0, 400));
});

await job('ocr23', async () => {
	for (const [tool, out] of [['ocr-pdf', 'txt'], ['ocr-pdf', 'pdf'], ['ocr-pdf-server', 'txt']]) {
		await a.go(`ar/${tool}/`); await p.waitForTimeout(800);
		say(`--- ${tool} (${out}) title:`, await p.locator('.thead h1').innerText().catch(() => '(no title)'), 'url', p.url());
		await p.getByTestId('file-input').setInputFiles(`${FX}/scan23.pdf`); await p.waitForTimeout(1500);
		const opts = await p.locator('.side select').evaluateAll((s) => s.map((x) => x.id + '=' + [...x.options].map((o) => o.value).join('/')));
		say('options:', opts, '| filebar:', await a.text('.filebar'));
		const sel = p.locator('.side select').filter({ has: p.locator('option[value="pdf"]') }).first();
		if (await sel.count()) await sel.selectOption(out === 'pdf' ? 'pdf' : { index: 0 }); else say('no output choice here');
		const [ms] = await timed(async () => { await p.getByTestId('run').click(); await p.waitForTimeout(3000); if (tool === 'ocr-pdf' && out === 'txt') { await a.shot('ocr23-working'); say('while working:', await a.text('.over')); } await done(600000); });
		await p.waitForTimeout(600); say('ms', ms, (await a.text('.done, .problem')).slice(0, 300));
		if (await p.locator('.done').count()) { const t = await p.getByTestId('result-text').inputValue().catch(() => null); if (t !== null) say('text chars', t.length, 'form feeds/pages?', t.split(/\f/).length, '| "مرحبا"-like lines:', t.split('\n').filter((l) => l.trim()).length); const f = await save(); say('saved', f, statSync(f).size); }
		await a.shot(`ocr23-${tool}-${out}`);
	}
	await a.go('ar/pdf-to-text/').catch(() => {}); await p.waitForTimeout(500);
});
say('\nALL SAVED', JSON.stringify(await a.savedFiles()));
say('LOG', a.log.slice(0, 12));
await a.close();
