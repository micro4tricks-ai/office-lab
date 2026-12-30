import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { expect, test, type Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const fx = (name: string) => fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));
const pdf = (name: string) => fx(`pdf/${name}`);
const open = (b: Buffer, password?: string) => PDFDocument.load(b, { password, updateMetadata: false });

async function run(page: Page, tool: string, files: (string | { name: string; mimeType: string; buffer: Buffer })[], setOptions?: (p: Page) => Promise<unknown>) {
	await page.goto(`en/${tool}/`);
	await page.getByTestId('file-input').setInputFiles(files as string[]);
	if (setOptions) await setOptions(page);
	await page.getByTestId('run').click();
	await expect(page.locator('[data-status="waiting"], [data-status="working"]')).toHaveCount(0, { timeout: 120_000 });
}

/** Downloads one result (by file name) or, with no name, the only/first result. */
async function grab(page: Page, name?: string) {
	const dl = page.waitForEvent('download');
	await page.getByRole('button', { name: name ? `Save ${name}` : /^Save (?!all)/ }).first().click();
	const file = await dl;
	return { name: file.suggestedFilename(), bytes: readFileSync((await file.path())!) };
}

async function grabZip(page: Page) {
	const dl = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Save all (ZIP)' }).click();
	return Object.entries(unzipSync(readFileSync((await (await dl).path())!)));
}

test.describe('pdf tools', () => {
	test.describe.configure({ timeout: 120_000 });

	test('merge in the chosen order', async ({ page }) => {
		await page.goto('en/merge-pdf/');
		await page.getByTestId('file-input').setInputFiles([pdf('text3.pdf'), pdf('photo.pdf')]);
		await page.getByRole('button', { name: 'Move photo.pdf up' }).click();
		await page.getByTestId('run').click();
		const doc = await open((await grab(page)).bytes);
		expect(doc.getPageCount()).toBe(4);
		expect(doc.getPage(0).getWidth()).toBe(720); // photo.pdf moved first
	});

	test('merge needs at least two files', async ({ page }) => {
		await page.goto('en/merge-pdf/');
		await page.getByTestId('file-input').setInputFiles([pdf('text3.pdf')]);
		await page.getByTestId('run').click();
		await expect(page.getByRole('alert')).toContainText('At least 2');
	});

	test('split by ranges', async ({ page }) => {
		await run(page, 'split-pdf', [pdf('text3.pdf')], async (p) => {
			await p.getByLabel('Ranges (one file each)').fill('1, 2-3');
		});
		expect((await open((await grab(page, 'text3-p1.pdf')).bytes)).getPageCount()).toBe(1);
		expect((await open((await grab(page, 'text3-p2-3.pdf')).bytes)).getPageCount()).toBe(2);
	});

	test('extract, delete, rotate', async ({ page }) => {
		await run(page, 'extract-pdf-pages', [pdf('text3.pdf')], (p) => p.getByLabel('Pages').fill('3,1'));
		expect((await open((await grab(page)).bytes)).getPageCount()).toBe(2);

		await run(page, 'delete-pdf-pages', [pdf('text3.pdf')], (p) => p.getByLabel('Pages').fill('2'));
		expect((await open((await grab(page)).bytes)).getPageCount()).toBe(2);

		await run(page, 'rotate-pdf', [pdf('text3.pdf')]);
		const rotated = await open((await grab(page)).bytes);
		expect(rotated.getPages().map((p) => p.getRotation().angle)).toEqual([90, 180, 90]);
	});

	test('bad page numbers give a clear error', async ({ page }) => {
		await run(page, 'extract-pdf-pages', [pdf('text3.pdf')], (p) => p.getByLabel('Pages').fill('9'));
		await expect(page.getByRole('alert')).toContainText("page numbers don't fit");
	});

	test('crop margins', async ({ page }) => {
		await run(page, 'crop-pdf', [pdf('text3.pdf')]);
		const box = (await open((await grab(page)).bytes)).getPage(0).getCropBox();
		expect(Math.round(box.width)).toBe(Math.round(595 - (2 * 10 * 72) / 25.4));
	});

	test('page numbers and watermark change the pages', async ({ page }) => {
		const src = readFileSync(pdf('text3.pdf'));
		await run(page, 'pdf-page-numbers', [pdf('text3.pdf')], (p) => p.getByLabel('Digits').selectOption('arabic'));
		const numbered = (await grab(page)).bytes;
		expect(numbered.length).toBeGreaterThan(src.length);
		expect((await open(numbered)).getPageCount()).toBe(3);

		await run(page, 'watermark-pdf', [pdf('text3.pdf')], async (p) => {
			await p.getByLabel('Text', { exact: true }).fill('سري للغاية');
			await p.getByLabel('Position').selectOption('tile');
		});
		expect((await grab(page)).bytes.length).toBeGreaterThan(src.length);
	});

	test('images to one PDF', async ({ page }) => {
		await run(page, 'image-to-pdf', [fx('images/alpha.png'), fx('images/photo.jpg')]);
		const doc = await open((await grab(page)).bytes);
		expect(doc.getPageCount()).toBe(2);
		expect(Math.round(doc.getPage(0).getWidth())).toBe(842); // A4, landscape for a wide image
	});

	test('PDF to images at 72 DPI', async ({ page }) => {
		await run(page, 'pdf-to-image', [pdf('text3.pdf')], (p) => p.getByLabel('Resolution').selectOption('72'));
		const entries = await grabZip(page);
		expect(entries.map(([n]) => n)).toEqual(['text3-p1.jpg', 'text3-p2.jpg', 'text3-p3.jpg']);
		expect(Buffer.from(entries[0][1]).subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))).toBe(true);
	});

	test('extract images and text', async ({ page }) => {
		await run(page, 'extract-pdf-images', [pdf('photo.pdf')]);
		const png = (await grab(page)).bytes;
		expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([960, 720]);

		await run(page, 'pdf-to-text', [pdf('text3.pdf')]);
		const text = (await grab(page)).bytes.toString('utf8');
		expect(text).toContain('Invoice total is 1500 pounds.');
		expect(text).toContain('--- 3 ---');
	});

	test('compress makes a photo PDF smaller', async ({ page }) => {
		await run(page, 'compress-pdf', [pdf('photo.pdf')], (p) => p.getByLabel('Compression').selectOption('strong'));
		const out = (await grab(page)).bytes;
		expect(out.length).toBeLessThan(readFileSync(pdf('photo.pdf')).length);
		expect((await open(out)).getPageCount()).toBe(1);
	});

	test('compare two versions', async ({ page }) => {
		await run(page, 'compare-pdf', [pdf('text3.pdf'), pdf('text3-changed.pdf')]);
		const html = (await grab(page, 'compare-report.html')).bytes.toString('utf8');
		expect(html).toContain('<del>1500</del>');
		expect(html).toContain('<ins>1750</ins>');
	});

	test('protect, then unlock', async ({ page }) => {
		await run(page, 'protect-pdf', [pdf('text3.pdf')], (p) => p.getByLabel('Password').fill('s3cret'));
		const locked = (await grab(page)).bytes;
		await expect(open(locked)).rejects.toThrow();
		expect((await open(locked, 's3cret')).getPageCount()).toBe(3);

		await run(page, 'unlock-pdf', [pdf('locked.pdf')], (p) => p.getByLabel('Password (if any)').fill('1234'));
		expect((await open((await grab(page)).bytes)).getPageCount()).toBe(1);

		// A wrong password is asked for again in the same place, and the right one finishes the job.
		await run(page, 'unlock-pdf', [pdf('locked.pdf')], (p) => p.getByLabel('Password (if any)').fill('wrong'));
		await expect(page.getByRole('alert')).toContainText('protected with a password');
		await page.getByTestId('pdf-password').fill('again wrong');
		await page.getByTestId('pdf-open').click();
		await expect(page.getByRole('alert')).toContainText('not right');
		await page.getByTestId('pdf-password').fill('1234');
		await page.getByTestId('pdf-open').click();
		expect((await open((await grab(page)).bytes)).getPageCount()).toBe(1);
	});

	test('a locked file in another tool asks for the password there, and goes on with it', async ({ page }) => {
		await run(page, 'rotate-pdf', [pdf('locked.pdf')]);
		await expect(page.getByRole('alert')).toContainText('protected with a password');
		await page.getByTestId('pdf-password').fill('1234');
		await page.getByTestId('pdf-open').click();
		const turned = await open((await grab(page)).bytes);
		expect(turned.getPageCount()).toBe(1);
		expect(turned.getPage(0).getRotation().angle).toBe(90);
	});

	test('a damaged or locked file among files to merge is named, and the others merge without it', async ({ page }) => {
		await run(page, 'merge-pdf', [fx('wrong.pdf'), pdf('text3.pdf'), pdf('locked.pdf'), pdf('photo.pdf')]);
		await expect(page.getByRole('alert').filter({ hasText: 'damaged' })).toHaveCount(1);
		await expect(page.getByRole('alert').filter({ hasText: 'Protected with a password' })).toHaveCount(1);
		await page.getByTestId('run').click();
		await expect(page.locator('[data-status="waiting"], [data-status="working"]')).toHaveCount(0, { timeout: 60_000 });
		expect((await open((await grab(page)).bytes)).getPageCount()).toBe(4);
	});

	test('a PDF cut short is called damaged, alone and among files to merge (never a blank success)', async ({ page }) => {
		// A download that stopped: the first third of a real file.
		const whole = readFileSync(pdf('photo.pdf'));
		const cut = { name: 'cut.pdf', mimeType: 'application/pdf', buffer: whole.subarray(0, Math.floor(whole.length / 3)) };
		await page.goto('en/compress-pdf/');
		await page.getByTestId('file-input').setInputFiles(cut);
		await page.getByTestId('run').click();
		await expect(page.getByRole('alert')).toContainText('damaged', { timeout: 30_000 });

		await page.goto('en/merge-pdf/');
		await page.getByTestId('file-input').setInputFiles([{ name: 'text3.pdf', mimeType: 'application/pdf', buffer: readFileSync(pdf('text3.pdf')) }, cut]);
		await page.getByTestId('run').click();
		await expect(page.getByRole('alert').filter({ hasText: 'damaged' })).toHaveCount(1, { timeout: 30_000 });
	});

	test('a locked file in the signing editor asks for the password first, then opens the pages', async ({ page }) => {
		await page.goto('en/sign-pdf/');
		await page.getByTestId('file-input').setInputFiles(pdf('locked.pdf'));
		await expect(page.getByRole('alert')).toContainText('protected with a password', { timeout: 30_000 });
		await page.getByTestId('pdf-password').fill('1234');
		await page.getByTestId('pdf-open').click();
		await expect(page.getByRole('img', { name: 'Page 1 of 1' })).toBeVisible({ timeout: 30_000 });
	});

	test('edit and wipe metadata', async ({ page }) => {
		await run(page, 'pdf-metadata', [pdf('text3.pdf')], (p) => p.getByLabel('Title').fill('عقد صيانة 2026'));
		expect((await open((await grab(page)).bytes)).getTitle()).toBe('عقد صيانة 2026');

		await run(page, 'pdf-metadata', [pdf('text3.pdf')], (p) => p.getByLabel('Remove all metadata').check());
		const wiped = await open((await grab(page)).bytes);
		expect(wiped.getAuthor() ?? '').toBe('');
	});
});

test('merging a 200-page PDF keeps the page responsive', async ({ page }, info) => {
	test.skip(info.project.name !== 'desktop', 'one run is enough');
	test.setTimeout(180_000);
	const doc = await PDFDocument.create();
	const font = await doc.embedFont(StandardFonts.Helvetica);
	for (let i = 1; i <= 200; i++) doc.addPage([595, 842]).drawText(`Page ${i}`, { x: 60, y: 760, size: 28, font });
	const big = Buffer.from(await doc.save());

	await page.goto('en/merge-pdf/');
	await page.getByTestId('file-input').setInputFiles([
		{ name: 'big-200.pdf', mimeType: 'application/pdf', buffer: big },
		{ name: 'text3.pdf', mimeType: 'application/pdf', buffer: readFileSync(pdf('text3.pdf')) }
	]);
	await page.evaluate(() => {
		const w = window as unknown as { longest: number };
		w.longest = 0;
		new PerformanceObserver((l) => l.getEntries().forEach((e) => (w.longest = Math.max(w.longest, e.duration)))).observe({ type: 'longtask' });
	});
	const t0 = Date.now();
	await page.getByTestId('run').click();
	await page.evaluate(() => new Promise((r) => requestAnimationFrame(r))); // the page still draws while merging
	await expect(page.locator('[data-status="done"]')).toHaveCount(1, { timeout: 150_000 });
	const longest = await page.evaluate(() => (window as unknown as { longest: number }).longest);
	console.log(`200+3 pages merged in ${Date.now() - t0} ms; longest main-thread task ${Math.round(longest)} ms`);
	expect((await open((await grab(page)).bytes)).getPageCount()).toBe(203);
	expect(longest).toBeLessThan(500);
});

/** All text on the pages, read with pdf.js (as a reader would see it). */
async function pdfText(bytes: Buffer) {
	const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
	const doc = await getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise;
	let text = '';
	for (let n = 1; n <= doc.numPages; n++) {
		const content = await (await doc.getPage(n)).getTextContent();
		text += content.items.map((i) => ('str' in i ? i.str : '')).join(' ') + '\n';
	}
	return text;
}

/** How many images each page draws (XObjects in its resources). */
async function imagesPerPage(bytes: Buffer) {
	const { PDFName, PDFDict } = await import('@cantoo/pdf-lib');
	const doc = await open(bytes);
	return doc.getPages().map((p) => {
		const xo = p.node.Resources()?.lookup(PDFName.of('XObject'), PDFDict);
		return xo ? xo.keys().length : 0;
	});
}

test.describe('interactive pdf editors', () => {
	test.describe.configure({ timeout: 120_000 });

	test('organize: delete, reorder, rotate', async ({ page }) => {
		await page.goto('en/organize-pdf/');
		await page.getByTestId('file-input').setInputFiles(pdf('text3.pdf'));
		await expect(page.getByTestId('page-card')).toHaveCount(3, { timeout: 30_000 });
		await page.getByRole('button', { name: 'Delete Page 2' }).click();
		await page.getByRole('button', { name: 'Move Page 3 earlier' }).click();
		await page.getByRole('button', { name: 'Rotate Page 1 right' }).click();
		await page.getByTestId('run').click();
		const doc = await open((await grab(page)).bytes);
		expect(doc.getPageCount()).toBe(2);
		expect(doc.getPages().map((p) => p.getRotation().angle)).toEqual([0, 90]);
	});

	test('sign: draw, type in Ruqaa, date — and one on every page', async ({ page }) => {
		await page.goto('ar/sign-pdf/');
		await page.getByTestId('file-input').setInputFiles(pdf('text3.pdf'));
		await expect(page.getByRole('img', { name: 'صفحة 1 من 3' })).toBeVisible({ timeout: 30_000 });

		await page.getByRole('button', { name: 'ارسم التوقيع' }).click();
		const pad = await page.getByTestId('sign-pad').boundingBox();
		await page.mouse.move(pad!.x + 40, pad!.y + 60);
		await page.mouse.down();
		for (let i = 1; i <= 10; i++) await page.mouse.move(pad!.x + 40 + i * 25, pad!.y + 60 + (i % 2) * 30);
		await page.mouse.up();
		await page.getByRole('button', { name: 'إضافة للصفحة' }).click();

		await page.getByRole('button', { name: 'اكتب التوقيع' }).click();
		await page.getByLabel('اسمك').fill('أحمد علي');
		await page.getByRole('button', { name: 'إضافة للصفحة' }).click();
		await page.getByLabel('على كل الصفحات').check();

		await page.getByRole('button', { name: 'التاريخ' }).click();
		await page.getByTestId('date-ar').click();
		await expect(page.getByTestId('placed-item')).toHaveCount(3);

		// Nudge the date with the keyboard.
		await page.getByTestId('placed-item').last().press('ArrowUp');
		await page.getByTestId('run').click();
		const dl = page.waitForEvent('download');
		await page.getByRole('button', { name: /^حفظ text3/ }).click();
		const counts = await imagesPerPage(readFileSync((await (await dl).path())!));
		expect(counts).toEqual([3, 1, 1]); // drawn + typed + date on page 1; typed on every page
	});

	test('sign: the date in the language chosen, delete, undo and redo, and back from the result', async ({ page }, info) => {
		await page.goto('ar/sign-pdf/');
		await page.getByTestId('file-input').setInputFiles(pdf('text3.pdf'));
		await expect(page.getByRole('img', { name: 'صفحة 1 من 3' })).toBeVisible({ timeout: 30_000 });
		const placed = page.getByTestId('placed-item');
		const addDate = async (id: string) => {
			await page.getByRole('button', { name: 'التاريخ' }).click();
			await page.getByTestId(`date-${id}`).click();
		};
		await expect(page.getByTestId('undo')).toBeDisabled();
		await page.getByRole('button', { name: 'التاريخ' }).click();
		await page.getByLabel('اليوم', { exact: true }).fill('2026-12-30');
		await expect(page.getByTestId('date-ar')).toHaveText('٣٠ ديسمبر ٢٠٢٦');
		await page.screenshot({ path: info.outputPath('dates.png') });
		await page.getByTestId('date-en').click();
		await expect(page.getByRole('button', { name: /^30 December 2026/ })).toHaveCount(1);
		await addDate('digits');
		await addDate('hijri');
		await expect(placed).toHaveCount(3);
		await page.screenshot({ path: info.outputPath('placed.png') });

		// The × on the item itself, then the button above the page.
		await page.getByTestId('item-x').click();
		await expect(placed).toHaveCount(2);
		await placed.first().click();
		await page.getByTestId('remove-item').click();
		await expect(placed).toHaveCount(1);
		await page.getByTestId('undo').click();
		await page.getByTestId('undo').click();
		await expect(placed).toHaveCount(3);
		await page.getByTestId('redo').click();
		await expect(placed).toHaveCount(2);

		// A move is undone too, with the keyboard.
		const at = () => placed.first().evaluate((e) => (e as HTMLElement).style.top);
		const was = await at();
		await placed.first().press('ArrowUp');
		await placed.first().press('ArrowUp');
		expect(await at()).not.toBe(was);
		await page.keyboard.press('Control+KeyZ');
		await expect.poll(at).toBe(was);

		// From the result back to the page, with everything still on it.
		await page.getByTestId('run').click();
		await expect(page.locator('[data-status="done"]')).toHaveCount(1, { timeout: 60_000 });
		await page.screenshot({ path: info.outputPath('done.png') });
		await page.getByTestId('step-back').click();
		await expect(placed).toHaveCount(2, { timeout: 30_000 });
		await addDate('en');
		await page.getByTestId('run').click();
		await expect(page.locator('[data-status="done"]')).toHaveCount(1, { timeout: 60_000 });
		// The arrow at the top does the same.
		await page.getByRole('link', { name: 'رجوع' }).click();
		await expect(placed).toHaveCount(3, { timeout: 30_000 });

		// Leaving with work on the page asks first.
		await page.getByRole('link', { name: 'رجوع' }).click();
		await page.getByTestId('leave-no').click();
		await expect(placed).toHaveCount(3);
		await page.getByRole('link', { name: 'رجوع' }).click();
		await page.getByTestId('leave-yes').click();
		await expect(page).toHaveURL(/\/ar\/$/);
	});

	test('back from the result: arranged pages, a filled form and merged files are still there', async ({ page }) => {
		const run = async () => {
			await page.getByTestId('run').click();
			await expect(page.locator('[data-status="done"]')).toHaveCount(1, { timeout: 60_000 });
		};
		await page.goto('en/organize-pdf/');
		await page.getByTestId('file-input').setInputFiles(pdf('text3.pdf'));
		await expect(page.getByTestId('page-card')).toHaveCount(3, { timeout: 30_000 });
		await page.getByRole('button', { name: 'Delete Page 2' }).click();
		await run();
		await page.getByTestId('step-back').click();
		await expect(page.getByTestId('page-card')).toHaveCount(2, { timeout: 30_000 });
		await run();
		expect((await open((await grab(page)).bytes)).getPageCount()).toBe(2);

		await page.goto('en/fill-pdf-form/');
		await page.getByTestId('file-input').setInputFiles(pdf('form.pdf'));
		await page.getByLabel('city', { exact: true }).fill('Cairo');
		await run();
		await page.getByTestId('step-back').click();
		await expect(page.getByLabel('city', { exact: true })).toHaveValue('Cairo', { timeout: 30_000 });
		// Another file starts clean.
		await page.getByRole('button', { name: 'Change' }).click();
		await page.getByTestId('file-input').setInputFiles(pdf('form.pdf'));
		await expect(page.getByLabel('city', { exact: true })).not.toHaveValue('Cairo', { timeout: 30_000 });

		await page.goto('en/merge-pdf/');
		await page.getByTestId('file-input').setInputFiles([pdf('text3.pdf'), pdf('photo.pdf')]);
		await run();
		await page.getByTestId('step-back').click();
		await expect(page.locator('.fcard:not(.add)')).toHaveCount(2);
		await run();
		expect((await open((await grab(page)).bytes)).getPageCount()).toBeGreaterThan(3);
	});

	test('fill a form in Arabic: flattened and editable', async ({ page }) => {
		const fill = async (flatten: boolean) => {
			await page.goto('en/fill-pdf-form/');
			await page.getByTestId('file-input').setInputFiles(pdf('form.pdf'));
			await page.getByLabel('name', { exact: true }).fill('أحمد علي');
			await page.getByLabel('city', { exact: true }).fill('Cairo');
			await page.getByLabel('agree').check();
			await page.getByLabel('kind').selectOption('Visit');
			if (!flatten) await page.getByLabel('Flatten (values can no longer be edited)').uncheck();
			await page.getByTestId('run').click();
			return (await grab(page)).bytes;
		};
		const flat = await fill(true);
		expect((await open(flat)).getForm().getFields()).toHaveLength(0);
		// Latin values become real text; the Arabic one is drawn as an image — never as "????".
		const text = await pdfText(flat);
		expect(text).toContain('Cairo');
		expect(text).not.toContain('?');

		const editable = await open(await fill(false));
		const form = editable.getForm();
		expect(form.getTextField('name').getText()).toBe('أحمد علي');
		expect(form.getTextField('city').getText()).toBe('Cairo');
		expect(form.getCheckBox('agree').isChecked()).toBe(true);
		expect(form.getDropdown('kind').getSelected()).toEqual(['Visit']);
	});

	test('a PDF without a form says so', async ({ page }) => {
		await page.goto('en/fill-pdf-form/');
		await page.getByTestId('file-input').setInputFiles(pdf('text3.pdf'));
		await expect(page.getByRole('alert')).toHaveText('This file has no fillable form fields.');
	});

	test('edit: Arabic text and an image', async ({ page }) => {
		await page.goto('en/edit-pdf/');
		await page.getByTestId('file-input').setInputFiles(pdf('text3.pdf'));
		await expect(page.getByRole('img', { name: 'Page 1 of 3' })).toBeVisible({ timeout: 30_000 });
		await page.getByTestId('run').click();
		await expect(page.getByRole('alert')).toHaveText('Add at least one item first.');

		await page.getByRole('button', { name: 'Text', exact: true }).click();
		await page.getByLabel('Text', { exact: true }).fill('تمت المراجعة');
		await page.getByRole('button', { name: 'Add to page' }).click();
		await page.getByRole('button', { name: 'Next page' }).click();
		await page.getByTestId('place-image').setInputFiles(fx('images/logo.svg'));
		// The image loads asynchronously: wait until it is on page 2 before converting.
		await expect(page.getByTestId('placed-item')).toHaveCount(1);
		await page.getByTestId('run').click();
		expect(await imagesPerPage((await grab(page)).bytes)).toEqual([1, 1, 0]);
	});
});

test('saved signature: save once, reuse after a reload, delete (roadmap Stage 2.6)', async ({ page }) => {
	await page.goto('en/sign-pdf/');
	await page.getByTestId('file-input').setInputFiles(pdf('text3.pdf'));
	await expect(page.getByRole('img', { name: 'Page 1 of 3' })).toBeVisible({ timeout: 30_000 });
	// Nothing to save before a signature exists: the offer comes with the picture just placed.
	await expect(page.getByText('Save your signature')).toHaveCount(0);
	await page.getByTestId('place-image').setInputFiles(fx('images/alpha.png'));
	await expect(page.getByTestId('placed-item')).toHaveCount(1);
	await page.getByTestId('keep-signature').click();
	await expect(page.getByText('Saved on this device.')).toBeVisible();
	await page.getByRole('button', { name: 'Use saved signature' }).click();
	await expect(page.getByTestId('placed-item')).toHaveCount(2);

	// Still there after a reload: it lives in this browser (IndexedDB), not on a server.
	await page.reload();
	await page.getByTestId('file-input').setInputFiles(pdf('text3.pdf'));
	await expect(page.getByRole('button', { name: 'Use saved signature' })).toBeVisible({ timeout: 30_000 });
	await page.getByRole('button', { name: 'Delete saved assets' }).click();
	await expect(page.getByRole('button', { name: 'Use saved signature' })).toHaveCount(0);
	await page.reload();
	await page.getByTestId('file-input').setInputFiles(pdf('text3.pdf'));
	await expect(page.getByRole('img', { name: 'Page 1 of 3' })).toBeVisible({ timeout: 30_000 });
	await expect(page.getByRole('button', { name: 'Use saved signature' })).toHaveCount(0);
});
