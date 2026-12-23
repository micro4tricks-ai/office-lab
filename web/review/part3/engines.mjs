// Job 4 with the helper programs, the five levels of Compress PDF, cancelling a long job.
import { statSync } from 'node:fs';
import { launch, fx, timed, say, PACKS } from './lib.mjs';
const FX = 'E:/Projects/office-lab-tmp/fx';
const a = await launch({ width: 1366, height: 768, env: PACKS });
const p = a.page;
const only = process.argv[2];
const home = async () => { await a.go('ar/'); await p.locator('.shelves[style]').waitFor({ state: 'attached' }); await p.waitForTimeout(300); };
const tile = (id) => p.locator(`.shelves a.tool[href*="/${id}/"]`).first();
const next = () => p.locator('.nexttools [data-tool]').evaluateAll((e) => e.map((x) => x.dataset.tool));
const done = (t = 180000) => p.locator('.done, .problem').first().waitFor({ timeout: t });
const save = async () => { const n = (await a.savedFiles()).length; await p.locator('.done .acts .btn.act').first().click(); for (let i = 0; i < 40 && (await a.savedFiles()).length === n; i++) await p.waitForTimeout(200); await p.waitForTimeout(500); return (await a.savedFiles()).at(-1); };
const job = async (name, fn) => { if (only && !only.split(',').includes(name)) return; say(`\n===== ${name}`); try { await fn(); } catch (e) { say(`!! ${name} STOPPED:`, String(e).slice(0, 400)); await a.shot(`${name}-stopped`).catch(() => {}); } };

await job('w2p', async () => {
	for (const round of [1, 2]) {
		let steps = 0;
		await home();
		await tile('word-to-pdf').click(); steps++; await p.locator('.thead').waitFor();
		await p.waitForTimeout(500); if (round === 1) { await a.shot('j4-1-w2p-open'); say('page:', (await a.text()).slice(0, 400)); }
		await p.getByTestId('file-input').setInputFiles(fx('doc/report.docx')); steps++;
		await p.waitForTimeout(800);
		const [ms] = await timed(async () => { await p.getByTestId('run').click(); if (round === 1) { await p.waitForTimeout(2500); await a.shot('j4-2-w2p-working'); say('while working:', await a.text('.over')); } await done(); }); steps++;
		say(`WORD TO PDF round ${round} ms`, ms); await p.waitForTimeout(500);
		say('done:', await a.text('.done, .problem')); say('next:', await next());
		if (round === 1) await a.shot('j4-3-w2p-done');
		const f = await save(); steps++; say('STEPS', steps, 'saved', f);
	}
});

await job('p2w', async () => {
	let steps = 0;
	await home();
	await tile('pdf-to-word').click(); steps++; await p.locator('.thead').waitFor();
	await p.getByTestId('file-input').setInputFiles(fx('pdf/text3.pdf')); steps++;
	await p.waitForTimeout(800); say('scanned note on a text PDF:', await p.getByTestId('scanned-note').count());
	const [ms] = await timed(async () => { await p.getByTestId('run').click(); await done(); }); steps++;
	say('PDF TO WORD ms', ms); await p.waitForTimeout(500); say('done:', await a.text('.done, .problem')); say('next:', await next());
	await a.shot('j4-4-p2w-done');
	const f = await save(); steps++; say('STEPS', steps, 'saved', f);
	// a scanned PDF
	await a.go('ar/pdf-to-word/'); await p.getByTestId('file-input').setInputFiles(fx('ocr/scan.pdf'));
	await p.waitForTimeout(2500); await a.shot('j4-5-p2w-scanned');
	say('scanned note:', await a.text('[data-testid=scanned-note]'));
	say('run still possible:', await p.getByTestId('run').isEnabled());
	await p.locator('[data-testid=scanned-note] button').click(); await p.waitForTimeout(2000);
	say('after "extract the text first": url', p.url(), '| file carried:', await a.text('.filebar'), '| options:', (await a.text('.side')).slice(0, 300));
	await a.shot('j4-6-scanned-text-first');
	// what does the person do now to get a Word file? run it with defaults
	await p.getByTestId('run').click(); await done(); await p.waitForTimeout(600);
	say('ocr done:', (await a.text('.done, .problem')).slice(0, 500)); say('next after OCR:', await next());
	await a.shot('j4-7-scanned-ocr-done');
	const outKind = await p.locator('.done .fname').first().innerText();
	say('OCR result file:', outKind);
	if ((await next()).includes('pdf-to-word')) { await p.locator('.nexttools [data-tool="pdf-to-word"]').click(); await p.waitForTimeout(2000); say('back in pdf-to-word: scanned note', await p.getByTestId('scanned-note').count()); await p.getByTestId('run').click(); await done(); await p.waitForTimeout(500); say('word from OCR-ed pdf:', await a.text('.done, .problem')); const f2 = await save(); say('saved', f2); }
	else say('NO WAY BACK to PDF to Word among the next tools');
	// and running the scanned PDF anyway
	await a.go('ar/pdf-to-word/'); await p.getByTestId('file-input').setInputFiles(fx('ocr/scan.pdf')); await p.waitForTimeout(1500);
	await p.getByTestId('run').click(); await done(); await p.waitForTimeout(500); say('scanned run anyway:', await a.text('.done, .problem')); const f3 = await save(); say('saved', f3);
});

await job('cancel', async () => {
	await a.go('ar/word-to-pdf/'); await p.getByTestId('file-input').setInputFiles(fx('doc/report.docx')); await p.waitForTimeout(600);
	await p.getByTestId('run').click(); await p.waitForTimeout(1500);
	say('[working]', await a.text('.over'));
	const [ms] = await timed(async () => { await p.locator('.cta .btn.line').click(); await p.waitForFunction(() => !document.querySelector('.over')); });
	await p.waitForTimeout(600); say('CANCEL ms', ms, '| after:', (await a.text('.work')).slice(0, 300)); await a.shot('j8-cancelled');
	say('file kept:', await p.locator('.filebar').count(), 'run enabled again:', await p.getByTestId('run').isEnabled().catch(() => 'no run button'));
	// run again after the cancel: does it work?
	const [ms2] = await timed(async () => { await p.getByTestId('run').click(); await done(); });
	say('run again after cancel ms', ms2, await a.text('.done, .problem'));
});

await job('levels', async () => {
	for (const file of [fx('pdf/photo.pdf'), `${FX}/big-photos.pdf`, fx('pdf/text3.pdf')]) {
		const before = statSync(file).size; say('--- file', file.split(/[\\/]/).pop(), before);
		for (const [level, mb] of [['light'], ['medium'], ['strong'], ['smallest'], ['target', '0.02'], ['target', '0.3'], ['target', '0.05']]) {
			await a.go('ar/compress-pdf/');
			await p.getByTestId('file-input').setInputFiles(file); await p.waitForTimeout(500);
			await p.locator('#opt-level').selectOption(level);
			if (mb) { await p.locator('#opt-target_mb').fill(mb); await p.waitForTimeout(200); }
			const off = await p.getByTestId('run').isDisabled();
			if (off) { say(level, mb ?? '', 'RUN IS OFF:', (await a.text('.side')).slice(0, 300)); await a.shot(`compress-${level}-${mb}-off`); continue; }
			const [ms] = await timed(async () => { await p.getByTestId('run').click(); await done(); });
			await p.waitForTimeout(400);
			const txt = await a.text('.done, .problem');
			const f = (await p.locator('.done').count()) ? await save() : null;
			say(level, mb ?? '', 'ms', ms, 'after bytes', f ? statSync(f).size : null, '|', txt.slice(0, 260));
			if (mb === '0.02') await a.shot(`compress-target-0.02-${file.split(/[\\/]/).pop()}`);
		}
	}
});
say('\nALL SAVED', JSON.stringify(await a.savedFiles()));
say('memory MB', await a.app.evaluate(({ app }) => Math.round(app.getAppMetrics().reduce((n, m) => n + m.memory.workingSetSize, 0) / 1024)));
say('LOG', a.log.slice(0, 10));
await a.close();
