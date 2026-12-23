// Jobs 2, 3, 5, 6 at 1366x768 Arabic, started from Home each time, with the steps counted.
import { mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { launch, fx, timed, say } from './lib.mjs';
const OUT = 'E:/Projects/office-lab-tmp/folder-out'; mkdirSync(OUT, { recursive: true });
const a = await launch({ width: 1366, height: 768, env: { OFFICE_LAB_TEST_FOLDER: OUT.replaceAll('/', '\\') } });
const p = a.page;
const only = process.argv[2];
const home = async () => { await a.go('ar/'); await p.locator('.shelves[style]').waitFor({ state: 'attached' }); await p.waitForTimeout(300); };
const tile = (id) => p.locator(`.shelves a.tool[href*="/${id}/"]`).first();
const next = () => p.locator('.nexttools [data-tool]').evaluateAll((e) => e.map((x) => x.dataset.tool));
const done = (t = 120000) => p.locator('.done, .problem, [data-testid=batch-report]').first().waitFor({ timeout: t });
const save = async () => { const n = (await a.savedFiles()).length; await p.locator('.done .acts .btn.act').first().click(); for (let i = 0; i < 30 && (await a.savedFiles()).length === n; i++) await p.waitForTimeout(200); await p.waitForTimeout(600); return (await a.savedFiles()).at(-1); };
const job = async (name, fn) => { if (only && only !== name) return; say(`\n===== ${name}`); try { await fn(); } catch (e) { say(`!! ${name} STOPPED:`, String(e).slice(0, 400)); await a.shot(`${name}-stopped`).catch(() => {}); } };

await job('j2', async () => {
	let steps = 0;
	await home();
	const [open] = await timed(async () => { await tile('merge-pdf').click(); await p.locator('.thead').waitFor(); }); steps++;
	say('tool open ms', open);
	await p.getByTestId('file-input').setInputFiles([fx('pdf/text3.pdf'), fx('pdf/photo.pdf'), fx('pdf/form.pdf')]); steps++;
	await p.waitForTimeout(1200); await a.shot('j2-1-files');
	const [ms] = await timed(async () => { await p.getByTestId('run').click(); await done(); }); steps++;
	say('MERGE ms', ms); await p.waitForTimeout(700); await a.shot('j2-2-merged');
	say('merged:', await a.text('.done')); say('next:', await next());
	say('bars after merge:', await p.locator('.done .bars').count());
	await p.locator('.nexttools [data-tool="organize-pdf"]').click(); steps++;
	await p.getByTestId('page-card').first().waitFor({ timeout: 30000 }); await p.waitForTimeout(800);
	say('organize got the file; cards', await p.getByTestId('page-card').count(), 'filebar', await a.text('.filebar'));
	await a.shot('j2-3-organize');
	// move the last page to the front: one drag would be one step; with the button it is n clicks. Try a drag first.
	const cards = p.getByTestId('page-card'); const n = await cards.count();
	const labels = () => cards.evaluateAll((c) => c.map((x) => x.textContent.trim().replace(/\s+/g, ' ').slice(0, 12)));
	say('cards before', await labels());
	const bl = await cards.nth(n - 1).boundingBox(); const bf = await cards.nth(0).boundingBox();
	await cards.nth(n - 1).dragTo(cards.nth(0)).catch((e) => say('drag failed', String(e).slice(0, 100)));
	await p.waitForTimeout(500); say('cards after drag last→first', await labels()); steps++;
	await a.shot('j2-4-reordered');
	await p.getByTestId('run').click(); await done(); steps++;
	await p.waitForTimeout(600); say('organized:', await a.text('.done')); say('next:', await next()); await a.shot('j2-5-organized');
	const f1 = await save(); say('saved organised (extra, for checking):', f1);
	await p.locator('.nexttools [data-tool="compress-pdf"]').click(); steps++;
	await p.getByTestId('run').waitFor(); await p.waitForTimeout(900); await a.shot('j2-6-compress');
	say('compress page:', (await a.text('.work')).slice(0, 500));
	await p.getByTestId('run').click(); await done(); steps++;
	await p.waitForTimeout(600); say('compressed:', await a.text('.done')); await a.shot('j2-7-compressed');
	const f2 = await save(); steps++;
	say('saved where:', await a.text('[data-testid=saved-where]'));
	await a.shot('j2-8-saved');
	say('JOB2 STEPS', steps, 'saved', f2);
	await p.locator('[data-testid=saved-where] button').click(); await p.waitForTimeout(1500); say('show in folder clicked; log', a.log.slice(-2));
});

await job('j3', async () => {
	let steps = 0;
	await home();
	await tile('sign-pdf').click(); steps++; await p.locator('.thead').waitFor();
	await p.waitForTimeout(500); await a.shot('j3-1-open');
	await p.getByTestId('file-input').setInputFiles(fx('pdf/text3.pdf')); steps++;
	await p.locator('.x-page, .edpage img').first().waitFor({ timeout: 30000 }); await p.waitForTimeout(800);
	await a.shot('j3-2-file');
	const visibleButtons = () => p.locator('.work button:visible, .work label.btn:visible').evaluateAll((b) => b.map((x) => (x.getAttribute('aria-label') || x.textContent.trim()).replace(/\s+/g, ' ').slice(0, 26) + (x.disabled ? '(off)' : '')));
	say('buttons before anything is placed:', await visibleButtons());
	say('save-* / keep-* before placing:', await p.locator('[data-testid^="save-"], [data-testid^="keep-"]').count(), 'run:', await p.getByTestId('run').getAttribute('class'), 'disabled', await p.getByTestId('run').isDisabled());
	// draw
	await p.locator('.work button[aria-pressed]').first().click(); steps++;
	await p.getByTestId('sign-pad').waitFor(); const pad = await p.getByTestId('sign-pad').boundingBox();
	await p.mouse.move(pad.x + 40, pad.y + 60); await p.mouse.down(); for (let i = 0; i < 12; i++) await p.mouse.move(pad.x + 40 + i * 18, pad.y + 60 + (i % 2 ? 30 : -20), { steps: 3 }); await p.mouse.up(); steps++;
	await a.shot('j3-3-drawn');
	say('pad buttons:', await p.locator('.work button:visible').evaluateAll((b) => b.map((x) => x.textContent.trim().slice(0, 26) + (x.disabled ? '(off)' : '')).filter(Boolean)));
	await p.locator('.btn.btn-primary:visible').first().click(); steps++;
	await p.getByTestId('placed-item').first().waitFor(); await p.waitForTimeout(500);
	await a.shot('j3-4-placed');
	say('after placing: keep buttons', await p.locator('[data-testid^="keep-"]').evaluateAll((e) => e.map((x) => x.dataset.testid + ':' + x.textContent.trim())), 'saved-assets panel', await p.locator('[data-testid^="save-"]').count());
	// stamp: a picture
	await p.getByTestId('place-image').setInputFiles(fx('images/logo.svg')).catch(async () => p.getByTestId('place-image').setInputFiles(fx('images/alpha.png'))); steps++;
	await p.waitForTimeout(900);
	say('placed items', await p.getByTestId('placed-item').count());
	say('keep buttons for the picture:', await p.locator('[data-testid^="keep-"]').evaluateAll((e) => e.map((x) => x.dataset.testid + ':' + x.textContent.trim())));
	await a.shot('j3-5-stamp');
	// keep it as a stamp, for the next time
	if (await p.getByTestId('keep-stamp').count()) { await p.getByTestId('keep-stamp').click(); await p.waitForTimeout(700); say('kept as stamp; panel now:', await a.text('.sigs, .saved-assets, #side-slot')); await a.shot('j3-6-kept'); }
	await p.getByTestId('run').click(); steps++; await done(); await p.waitForTimeout(600);
	say('signed:', await a.text('.done')); say('next:', await next()); await a.shot('j3-7-done');
	const f = await save(); steps++;
	say('JOB3 STEPS', steps, 'saved', f);
	// next time: is the saved stamp offered?
	await a.go('ar/sign-pdf/'); await p.getByTestId('file-input').setInputFiles(fx('pdf/form.pdf')); await p.locator('.x-page, .edpage img').first().waitFor({ timeout: 30000 }); await p.waitForTimeout(1200);
	await a.shot('j3-8-next-time');
	say('next time side:', await a.text('#side-slot'));
	say('next time buttons:', await visibleButtons());
});

await job('j5', async () => {
	let steps = 0;
	await home();
	await tile('ocr-image').click(); steps++; await p.locator('.thead').waitFor();
	await p.getByTestId('file-input').setInputFiles(fx('ocr/photo-letter.jpg')); steps++;
	await p.waitForTimeout(900); await a.shot('j5-1-file'); say('options:', (await a.text('.side')).slice(0, 400));
	const [ms] = await timed(async () => { await p.getByTestId('run').click(); await done(180000); }); steps++;
	say('OCR ms', ms); await p.waitForTimeout(600); await a.shot('j5-2-done');
	const got = await p.getByTestId('result-text').inputValue();
	const want = readFileSync(fx('ocr/photo-letter.txt'), 'utf8');
	// character accuracy by edit distance
	const lev = (s, t) => { const d = Array.from({ length: t.length + 1 }, (_, i) => i); for (let i = 1; i <= s.length; i++) { let prev = d[0]; d[0] = i; for (let j = 1; j <= t.length; j++) { const tmp = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (s[i - 1] === t[j - 1] ? 0 : 1)); prev = tmp; } } return d[t.length]; };
	const norm = (s) => s.replace(/\s+/g, ' ').trim();
	say('OCR chars', got.length, 'expected', want.length, 'accuracy %', (100 * (1 - lev(norm(got), norm(want)) / norm(want).length)).toFixed(1));
	say('OCR text:', norm(got).slice(0, 300));
	say('done panel:', (await a.text('.done')).slice(-400)); say('bars:', await p.locator('.done .bars').count(), 'next:', await next());
	await p.locator('.done .acts button').filter({ hasText: /نسخ/ }).first().click(); steps++;
	await p.waitForTimeout(400);
	const clip = await a.app.evaluate(({ clipboard }) => clipboard.readText());
	say('JOB5 STEPS', steps, 'clipboard has the text:', clip.length, clip === got);
	const f = await save(); say('saved txt', f);
});

await job('j6', async () => {
	let steps = 0;
	await home();
	await tile('compress-image').click(); steps++; await p.locator('.thead').waitFor();
	const srcs = ['images/photo.jpg', 'pdf/photo-src.jpg', 'scan/tilted-1.jpg', 'scan/shadow-1.jpg', 'ocr/photo-letter.jpg'];
	const files = Array.from({ length: 20 }, (_, i) => ({ name: `صورة ${i + 1}.jpg`, mimeType: 'image/jpeg', buffer: readFileSync(fx(srcs[i % srcs.length])) }));
	const total = files.reduce((n, f) => n + f.buffer.length, 0);
	await p.getByTestId('file-input').setInputFiles(files); steps++;
	await p.waitForTimeout(1500); await a.shot('j6-1-files'); say('before:', (await a.text('.side')).slice(0, 500), '| filebar:', await a.text('.filebar'));
	const [ms] = await timed(async () => { await p.getByTestId('run').click(); await p.getByTestId('batch-report').waitFor({ timeout: 180000 }); }); steps++;
	say('COMPRESS 20 ms', ms, 'input total bytes', total); await p.waitForTimeout(700); await a.shot('j6-2-done');
	say('report:', await a.text('[data-testid=batch-report]')); say('side:', await a.text('.side'));
	say('first rows:', (await a.text('.scrolls')).slice(0, 500));
	await p.getByTestId('save-into').click(); steps++;
	await p.getByTestId('saved-where').waitFor({ timeout: 30000 }); await p.waitForTimeout(500);
	say('saved where:', await a.text('[data-testid=saved-where]')); await a.shot('j6-3-saved');
	const got = readdirSync(OUT); say('JOB6 STEPS', steps, 'files in folder', got.length, 'bytes', got.reduce((n, f) => n + statSync(`${OUT}/${f}`).size, 0), got.slice(0, 4));
	// again into the same folder: must not replace
	await p.getByTestId('save-into').click(); await p.waitForTimeout(2500); say('after a second save into the same folder:', readdirSync(OUT).length, readdirSync(OUT).filter((f) => /\(2\)/.test(f)).length, 'with (2)');
});
say('\nALL SAVED', JSON.stringify(await a.savedFiles()));
say('LOG', a.log.slice(0, 10));
await a.close();
