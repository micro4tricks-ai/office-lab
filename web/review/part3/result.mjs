// The result screen after different kinds of job, saving many results into a folder, "show in folder"; then the sign page's saved signature.
import { mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { launch, fx, say } from './lib.mjs';
const OUT = 'E:/Projects/office-lab-tmp/folder-out2'; rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
const a = await launch({ width: 1366, height: 768, env: { OFFICE_LAB_TEST_FOLDER: OUT.replaceAll('/', '\\') } });
const p = a.page;
// Do not open Explorer windows on the owner's screen: note what would be shown instead.
await a.app.evaluate(({ shell }) => { globalThis.shown = []; shell.showItemInFolder = (x) => globalThis.shown.push('item:' + x); shell.openPath = async (x) => (globalThis.shown.push('folder:' + x), ''); });
const shown = () => a.app.evaluate(() => globalThis.shown);
const only = process.argv[2];
const done = (t = 120000) => p.locator('.done, .problem, [data-testid=batch-report]').first().waitFor({ timeout: t });
const next = () => p.locator('.nexttools [data-tool]').evaluateAll((e) => e.map((x) => x.dataset.tool));
const job = async (name, fn) => { if (only && !only.split(',').includes(name)) return; say(`\n===== ${name}`); try { await fn(); } catch (e) { say(`!! ${name} STOPPED:`, String(e).slice(0, 400)); await a.shot(`${name}-stopped`).catch(() => {}); } };
const run = async (tool, files, prep) => { await a.go(`ar/${tool}/`); await p.getByTestId('file-input').waitFor({ state: 'attached' }); await p.getByTestId('file-input').setInputFiles(files); await p.waitForTimeout(900); if (prep) await prep(); await p.getByTestId('run').click(); await done(); await p.waitForTimeout(600); };

await job('kinds', async () => {
	for (const [tool, files, prep] of [
		['image-to-pdf', [fx('images/photo.jpg'), fx('pdf/photo-src.jpg')]],
		['compress-image', [fx('pdf/photo-src.jpg')]],
		['pdf-to-image', [fx('pdf/text3.pdf')]],
		['split-pdf', [fx('pdf/text3.pdf')], async () => p.locator('.side select').first().selectOption('each')],
		['rotate-pdf', [fx('pdf/text3.pdf')]],
		['protect-pdf', [fx('pdf/text3.pdf')], async () => p.locator('.side input').first().fill('abc123')],
		['pdf-to-text', [fx('pdf/text3.pdf')]],
		['convert-image', [fx('images/photo.heic')]],
		['excel-to-csv', []]
	]) {
		if (!files.length) continue;
		await run(tool, files, prep).catch((e) => say(tool, 'FAILED TO RUN', String(e).slice(0, 120)));
		const head = (await a.text('.done .okhead')).slice(0, 120);
		say(`${tool}: ${head} | bars ${await p.locator('.done .bars').count()} | buttons: ${(await p.locator('.done .acts button').allInnerTexts()).map((s) => s.trim()).join(' / ')} | next: ${(await next()).join(' ')}`);
		await a.shot(`result-${tool}`);
	}
});

await job('many', async () => {
	await run('split-pdf', [fx('pdf/text3.pdf')], async () => p.locator('.side select').first().selectOption('each'));
	say('split into pages:', (await a.text('.done')).slice(0, 400));
	await p.getByTestId('save-into').click(); await p.getByTestId('saved-where').waitFor({ timeout: 20000 }); await p.waitForTimeout(400);
	say('saved where:', await a.text('[data-testid=saved-where]'), '| in folder:', readdirSync(OUT));
	await a.shot('result-many-into-folder');
	await p.locator('[data-testid=saved-where] button').click(); await p.waitForTimeout(600); say('show in folder asked for:', await shown());
	// the ZIP way still there
	const n = (await a.savedFiles()).length; await p.locator('.done .acts .btn.line').first().click(); await p.waitForTimeout(2500); say('ZIP saved:', (await a.savedFiles()).slice(n));
	// a single file: save, then "show in folder"
	await run('rotate-pdf', [fx('pdf/text3.pdf')]);
	await p.locator('.done .acts .btn.act').click(); await p.getByTestId('saved-where').waitFor({ timeout: 20000 }).catch(() => say('NO "saved in" LINE after a single save')); await p.waitForTimeout(400);
	say('single: went-to line:', await a.text('[data-testid=saved-where]')); await a.shot('result-single-saved');
	await p.locator('[data-testid=saved-where] button').click(); await p.waitForTimeout(800); say('show in folder asked for:', (await shown()).slice(-1));
	// save twice: what does the line say, what is the second file called
	await p.locator('.done .acts .btn.act').click(); await p.waitForTimeout(2000); say('saved twice:', (await a.savedFiles()).slice(-2));
	// a result name with Arabic letters
	await a.go('ar/rotate-pdf/'); await p.getByTestId('file-input').setInputFiles({ name: 'عقد الإيجار 2026.pdf', mimeType: 'application/pdf', buffer: readFileSync(fx('pdf/text3.pdf')) }); await p.waitForTimeout(800); await p.getByTestId('run').click(); await done(); await p.waitForTimeout(500);
	say('Arabic name result head:', await a.text('.done .okhead')); await a.shot('result-arabic-name');
	await p.locator('.done .acts .btn.act').click(); await p.waitForTimeout(2000); say('saved as:', (await a.savedFiles()).slice(-1));
});

await job('sign', async () => {
	const openSign = async (file = fx('pdf/text3.pdf')) => { await a.go('ar/sign-pdf/'); await p.getByTestId('file-input').setInputFiles(file); await p.locator('.x-page').first().waitFor({ timeout: 30000 }); await p.waitForTimeout(900); };
	await openSign();
	say('nothing placed: saved panel', await p.locator('text=محفوظاتك').count(), '| run class', await p.getByTestId('run').getAttribute('class'), 'disabled', await p.getByTestId('run').isDisabled());
	await p.getByTestId('run').click(); await p.waitForTimeout(700); say('pressed save with nothing placed →', await p.locator('.errtx').innerText().catch(() => '(no message)'), '| done?', await p.locator('.done').count()); await a.shot('sign-1-empty-save');
	// draw, use and keep
	await p.locator('.work button[aria-pressed]').first().click(); const pad = await p.getByTestId('sign-pad').boundingBox();
	await p.mouse.move(pad.x + 40, pad.y + 60); await p.mouse.down(); for (let i = 0; i < 10; i++) await p.mouse.move(pad.x + 40 + i * 20, pad.y + 60 + (i % 2 ? 30 : -20), { steps: 3 }); await p.mouse.up();
	await p.locator('.work button', { hasText: 'استخدمه واحفظه' }).click(); await p.waitForTimeout(900);
	say('drawn + "use and keep": placed', await p.getByTestId('placed-item').count(), '| saved panel:', (await a.text('#side-slot')).slice(0, 300));
	const keep = p.locator('[data-testid^="keep-"]'); say('keep buttons after placing:', await keep.count(), 'in view:', await keep.evaluateAll((e) => e.map((x) => { const r = x.getBoundingClientRect(); return x.textContent.trim() + (r.top >= 0 && r.bottom <= innerHeight && r.width ? ' (visible)' : ` (OUT OF VIEW y=${Math.round(r.top)} of ${innerHeight})`); })));
	await a.shot('sign-2-placed-keep');
	// typed signature in Arabic
	await p.locator('.work button[aria-pressed]').nth(1).click(); await p.waitForTimeout(300); await p.locator('.work input[type=text]').first().fill('محمد أحمد'); await p.waitForTimeout(300); await a.shot('sign-3-typed'); await p.locator('.btn.btn-primary:visible').first().click(); await p.waitForTimeout(600);
	say('typed signature placed; items', await p.getByTestId('placed-item').count(), '| the two items overlap:', await p.getByTestId('placed-item').evaluateAll((e) => { const [r1, r2] = e.map((x) => x.getBoundingClientRect()); return r2 ? !(r1.right < r2.left || r2.right < r1.left || r1.bottom < r2.top || r2.bottom < r1.top) : 'one item'; }));
	await a.shot('sign-4-two-items');
	await p.getByTestId('run').click(); await done(); await p.waitForTimeout(500); const n = (await a.savedFiles()).length; await p.locator('.done .acts .btn.act').click(); await p.waitForTimeout(2000); say('signed saved:', (await a.savedFiles()).slice(n));
	// next time
	await openSign(fx('pdf/form.pdf')); say('next time, saved panel:', (await a.text('#side-slot')).slice(0, 300)); await a.shot('sign-5-next-time');
	const use = p.locator('#side-slot button', { hasText: 'استخدم' }).first(); if (await use.count()) { await use.click(); await p.waitForTimeout(700); say('used the saved signature: placed', await p.getByTestId('placed-item').count()); } else say('NO SAVED SIGNATURE OFFERED NEXT TIME');
	// after an app restart-like reload
	await p.reload(); await p.waitForTimeout(1200); await openSign(); say('after reload, saved panel:', (await a.text('#side-slot')).slice(0, 200));
	// delete
	const del = p.locator('#side-slot button', { hasText: 'احذف' }).first(); if (await del.count()) { await del.click(); await p.waitForTimeout(700); await a.shot('sign-6-after-delete'); say('after delete: panel:', (await a.text('#side-slot')).slice(0, 200), '| dialog asked first:', await p.locator('.dialog').count()); if (await p.locator('.dialog').count()) { await p.locator('.dialog .btn.danger, .dialog .btn').last().click(); await p.waitForTimeout(500); say('  confirmed →', (await a.text('#side-slot')).slice(0, 200)); } }
	await openSign(); say('next time after delete:', (await a.text('#side-slot')).slice(0, 200));
});
say('\nALL SAVED', JSON.stringify(await a.savedFiles()));
say('LOG', a.log.slice(0, 10));
await a.close();
