// The merged Compress PDF in the real app: the two extra choices, with and without the PDF helper program.
import { readFileSync, statSync } from 'node:fs';
import { launch, fx, timed } from './app.mjs';
const P = 'C:/Users/Admin/office-lab-packs';
const say = (...x) => console.log(...x);
const before = statSync(fx('pdf/photo.pdf')).size;

// 1. With the helper program on the computer.
let a = await launch({ width: 1366, height: 768, env: { OFFICE_LAB_ONLY_PACKS: '1', OFFICE_LAB_PACK_FILES: P, OFFICE_LAB_ENGINES: P + '/engines' } });
let p = a.page;
await a.go('ar/');
say('home tiles for old tools:', await p.locator('a[href$="/compress-pdf-strong/"], a[href$="/ocr-pdf-server/"]').count(), 'all tiles:', await p.locator('.shelves [data-tool]').count());
for (const [level, mb] of [['medium'], ['smallest'], ['target', '0.3']]) {
	await a.go('ar/compress-pdf/');
	await p.getByTestId('file-input').setInputFiles(fx('pdf/photo.pdf'));
	await p.locator('#opt-level').selectOption(level);
	if (mb) await p.locator('#opt-target_mb').fill(mb);
	const n = (await a.savedFiles()).length;
	const [ms] = await timed(async () => {
		await p.getByTestId('run').click();
		await p.locator('[data-status="done"], .done, .problem').first().waitFor({ timeout: 120000 });
	});
	await p.waitForTimeout(600);
	const save = p.getByRole('button', { name: /^حفظ/ }).first();
	if (await save.count()) await save.click().catch(() => {});
	await p.waitForTimeout(1200);
	const files = await a.savedFiles();
	const out = files.length > n ? statSync(files.at(-1)).size : null;
	say(level, mb ?? '', 'ms', ms, 'before', before, 'after', out, out && readFileSync(files.at(-1)).subarray(0, 5).toString(), 'pack row:', await p.getByTestId('pack').count());
	if (level === 'target') await a.shot('after/compress-target-ar-1366x768');
}
say('LOG', a.log.slice(0, 4));
await a.close();

// 2. Without it: the choice is there, the download row appears, the run waits.
a = await launch({ width: 1366, height: 768, env: { OFFICE_LAB_ONLY_PACKS: '1' } });
p = a.page;
await a.go('ar/compress-pdf/');
await p.getByTestId('file-input').setInputFiles(fx('pdf/photo.pdf'));
say('no pack, medium: pack row', await p.getByTestId('pack').count(), 'run disabled', await p.getByTestId('run').isDisabled());
await p.locator('#opt-level').selectOption('smallest');
await p.waitForTimeout(800);
say('no pack, smallest: pack row', await p.getByTestId('pack').count(), 'run disabled', await p.getByTestId('run').isDisabled());
await a.shot('after/compress-smallest-nopack-ar-1366x768');
await a.go('ar/ocr-pdf-server/');
say('old page still opens:', await p.locator('.thead h1').innerText(), 'file input', await p.getByTestId('file-input').count());
say('LOG', a.log.slice(0, 4));
await a.close();
