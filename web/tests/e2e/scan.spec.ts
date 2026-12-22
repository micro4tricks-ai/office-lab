import { PDFDocument } from '@cantoo/pdf-lib';
import { expect, test, type Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const photo = (name: string) => fileURLToPath(new URL(`../fixtures/scan/${name}.jpg`, import.meta.url));
const open = (b: Buffer, password?: string) => PDFDocument.load(b, { password, updateMetadata: false });
const cards = (page: Page) => page.getByTestId('scan-page');

/** Opens the scanner on its first screen (a phone goes straight to the camera) and gives it pictures. */
async function scan(page: Page, names: string[], mode?: string) {
	await page.goto('en/scan/');
	await expect(page.getByTestId('scan-input')).toBeAttached({ timeout: 20_000 });
	if (mode) {
		const webcam = page.getByRole('button', { name: 'Use the webcam' });
		if (await webcam.isVisible()) await webcam.click();
		await page.getByRole('radio', { name: mode }).click();
	}
	await page.getByTestId('scan-input').setInputFiles(names.map(photo));
}
async function ready(page: Page, n: number) {
	await expect(cards(page)).toHaveCount(n, { timeout: 60_000 });
	await expect(page.getByRole('button', { name: 'Export' })).toBeEnabled({ timeout: 60_000 });
}
async function exportAs(page: Page, set?: () => Promise<unknown>) {
	await page.getByRole('button', { name: 'Export' }).click();
	await set?.();
	await page.getByRole('button', { name: /^Create / }).click();
	await expect(page.locator('[data-status="done"]')).toBeVisible({ timeout: 150_000 });
	const dl = page.waitForEvent('download');
	await page.getByRole('button', { name: /^Save/ }).first().click();
	const file = await dl;
	return { name: file.suggestedFilename(), bytes: readFileSync((await file.path())!) };
}
const noText = (page: Page) => page.getByRole('dialog').getByRole('switch', { name: /search and copy/ }).click();

async function wordsOf(bytes: Buffer, n = 1) {
	const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
	const doc = await getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise;
	const content = await (await doc.getPage(n)).getTextContent();
	return content.items.map((i) => ('str' in i ? i.str : '')).join(' ');
}

test.describe('scanner', () => {
	test.describe.configure({ timeout: 180_000 });

	test('a tilted photo becomes a flat A4 page with Arabic text that can be found', async ({ page }) => {
		await scan(page, ['tilted-1']);
		await ready(page, 1);
		await expect(page.getByText('Check the edges')).toHaveCount(0);
		await expect(page.getByTestId('scan-size')).toContainText(/\d/, { timeout: 30_000 });
		const out = await exportAs(page);
		expect(out.name).toMatch(/^Scan \d{4}-\d\d-\d\d( \(\d\))?\.pdf$/);
		const doc = await open(out.bytes);
		expect(doc.getPageCount()).toBe(1);
		expect(doc.getPage(0).getWidth()).toBeCloseTo(595, 0);
		const text = await wordsOf(out.bytes);
		console.log(`scan text: ${text.slice(0, 300)}`);
		for (const w of ['الصيانة', 'المبنى', 'maintenance', '4750']) expect(text).toContain(w);
		// What to do with it next.
		for (const id of ['sign-pdf', 'compress-pdf']) await expect(page.locator(`[data-tool="${id}"]`)).toBeVisible();
		await page.getByRole('button', { name: 'Merge with another PDF' }).click();
		await expect(page.getByTestId('run')).toBeVisible();
		await expect(page.getByRole('button', { name: 'Add another file' })).toBeVisible();
		await page.locator('input[type=file][multiple]').setInputFiles([fileURLToPath(new URL('../fixtures/pdf/text3.pdf', import.meta.url))]);
		await page.getByTestId('run').click();
		await expect(page.locator('[data-status="done"]')).toBeVisible({ timeout: 30_000 });
	});

	test('five hard photos: every page is found; move, turn, delete; it all survives closing the app', async ({ page }) => {
		await scan(page, ['shadow-1', 'lowlight-1', 'darktable-1', 'white-1', 'tilted-2']);
		await ready(page, 5);
		await expect(page.getByText('Check the edges')).toHaveCount(0);
		const ids = () => cards(page).evaluateAll((e) => e.map((x) => (x as HTMLElement).dataset.page));
		const before = await ids();

		// Drag the first page onto the third.
		const a = (await cards(page).nth(0).boundingBox())!;
		const b = (await cards(page).nth(1).boundingBox())!;
		const touch = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
		if (!touch) {
			await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
			await page.mouse.down();
			await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
			await page.mouse.up();
		} else {
			await page.getByRole('button', { name: 'Buttons for Page 1' }).click();
			await page.getByRole('button', { name: 'Move Page 1 later' }).click();
			await page.getByRole('button', { name: 'Buttons for Page 2' }).click(); // closes its buttons
		}
		await expect.poll(ids).toEqual([before[1], before[0], ...before.slice(2)]);

		await page.getByRole('button', { name: 'Buttons for Page 5' }).click();
		await page.getByRole('button', { name: 'Rotate' }).click();
		await ready(page, 5);
		await page.getByRole('button', { name: 'Delete Page 5' }).click();
		await page.getByRole('alertdialog').getByRole('button', { name: 'Delete the page' }).click();
		await ready(page, 4);

		await page.goto('en/files/');
		await expect(page.getByTestId('scan-resume')).toContainText('4 pages');
		await page.goto('en/scan/');
		await expect(page.getByTestId('scan-resume')).toContainText('4 pages');
		await page.getByRole('button', { name: 'Resume' }).click();
		await ready(page, 4);
		expect(await ids()).toEqual([before[1], before[0], before[2], before[3]]);

		const out = await exportAs(page, async () => {
			await noText(page);
			await page.getByRole('switch', { name: 'Protect with a password' }).click();
			await page.getByLabel('Password', { exact: true }).fill('سر123');
			await page.getByLabel('File name').fill('عقد');
		});
		expect(out.name).toMatch(/^عقد( \(\d\))?\.pdf$/);
		await expect(open(out.bytes)).rejects.toThrow();
		expect((await open(out.bytes, 'سر123')).getPageCount()).toBe(4);

		// Starting over leaves nothing behind.
		await page.getByRole('button', { name: 'New scan' }).click();
		await page.getByRole('alertdialog').getByRole('button', { name: 'Delete all pages' }).click();
		await expect(page.getByRole('alertdialog')).toHaveCount(0);
		await page.goto('en/');
		await page.goto('en/scan/');
		await expect(page.getByTestId('scan-input')).toBeAttached({ timeout: 20_000 });
		await expect(page.getByTestId('scan-resume')).toHaveCount(0);
	});

	test('both sides of a card on one A4 page; a book photo becomes two pages', async ({ page }) => {
		await scan(page, ['darktable-2', 'darktable-3'], 'ID card');
		await ready(page, 2);
		await expect(page.getByText('First side')).toBeVisible();
		await page.getByRole('button', { name: 'Add a page' }).click();
		await page.getByRole('radio', { name: 'Book' }).click();
		await page.getByTestId('scan-input').setInputFiles([photo('darktable-1')]);
		await ready(page, 4);
		const out = await exportAs(page, () => noText(page));
		const doc = await open(out.bytes);
		expect(doc.getPageCount()).toBe(3);
		expect(doc.getPage(0).getHeight()).toBeCloseTo(842, 0);
	});

	test('review: the pages come first, and one look goes on all of them', async ({ page }) => {
		await scan(page, ['white-2', 'shadow-2']);
		await ready(page, 2);
		const gray = page.locator('[data-look="gray"]');
		await expect(gray.locator('img')).toBeVisible({ timeout: 60_000 }); // each look is drawn on the real page
		await gray.click();
		await expect(gray).toHaveAttribute('aria-checked', 'true', { timeout: 60_000 });
		if (await page.getByTestId('scan-big').isVisible()) {
			// A phone: one page large, the others in a strip. The first touch shows a page, the second edits it.
			await cards(page).nth(1).getByRole('button', { name: 'Page 2', exact: true }).click();
			await expect(page.getByText('2 / 2')).toBeVisible();
			await expect(page.getByTestId('scan-made')).toHaveCount(0);
		}
	});

	test('corners, looks and pictures out', async ({ page }) => {
		await scan(page, ['white-2', 'shadow-2']);
		await ready(page, 2);
		await cards(page).nth(0).getByRole('button', { name: 'Page 1', exact: true }).click();
		// A tap shows the finished page, large; the others are one step away.
		await expect(page.getByTestId('scan-made')).toBeVisible();
		await page.getByRole('button', { name: 'Next page' }).click();
		await expect(page.getByText('2 / 2')).toBeVisible();
		await page.getByRole('button', { name: 'Previous page' }).click();
		await page.getByRole('button', { name: 'Edges' }).click();
		const corner = page.getByTestId('corner-tl').locator('circle').last();
		const x = async () => Number(await corner.getAttribute('cx'));
		const was = await x();
		await page.getByTestId('corner-tl').focus();
		await page.keyboard.press('Shift+ArrowRight');
		await expect.poll(x).toBeGreaterThan(was + 10);
		await page.getByRole('switch', { name: 'Apply to all pages' }).click();
		await page.getByRole('radio', { name: 'Black & white' }).click();
		await expect(page.getByTestId('scan-made')).toBeVisible();
		await expect(page.getByRole('radio', { name: 'Black & white' })).toBeEnabled({ timeout: 60_000 });
		await page.getByRole('button', { name: 'Done' }).click();
		await ready(page, 2);

		await page.getByRole('button', { name: 'Export' }).click();
		await page.getByRole('button', { name: 'JPG' }).click();
		await page.getByRole('button', { name: /^Create JPG/ }).click();
		await expect(page.locator('[data-status="done"]')).toBeVisible({ timeout: 60_000 });
		const dl = page.waitForEvent('download');
		await page.getByRole('button', { name: 'Save all (ZIP)' }).click();
		const zip = unzipSync(readFileSync((await (await dl).path())!));
		expect(Object.keys(zip).map((n) => n.slice(-6))).toEqual(['-1.jpg', '-2.jpg']);
	});

	test('copy the text on a page', async ({ page }, info) => {
		test.skip(info.project.name !== 'desktop', 'one run is enough (OCR is slow)');
		await scan(page, ['tilted-3']);
		await ready(page, 1);
		await page.getByRole('button', { name: 'Copy the text on the pages' }).click();
		await expect(page.getByTestId('scan-text')).toHaveValue(/الصيانة/, { timeout: 120_000 });
	});

	const MANY = 30;
	test('thirty phone-sized photos (12 megapixels each) in one scan', async ({ page }, info) => {
		test.skip(info.project.name !== 'desktop', 'one run is enough');
		test.setTimeout(600_000);
		await page.goto('en/scan/');
		const input = page.getByTestId('scan-input');
		await expect(input).toBeAttached({ timeout: 20_000 });
		await input.evaluate(
			async (el: HTMLInputElement, { jpg, many }) => {
				const small = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${jpg}`)).blob());
				const c = new OffscreenCanvas(3000, 4000);
				c.getContext('2d')!.drawImage(small, 0, 0, 3000, 4000);
				const photo = await c.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
				const all = new DataTransfer();
				for (let i = 0; i < many; i++) all.items.add(new File([photo], `photo-${i + 1}.jpg`, { type: 'image/jpeg' }));
				el.files = all.files;
				el.dispatchEvent(new Event('change', { bubbles: true }));
			},
			{ jpg: readFileSync(photo('tilted-4')).toString('base64'), many: MANY }
		);
		const began = Date.now();
		await expect(page.getByText(`${MANY} pages`).first()).toBeVisible({ timeout: 400_000 });
		await ready(page, MANY);
		const made = Date.now();
		const out = await exportAs(page, () => noText(page));
		console.log(`${MANY} pages: prepared in ${((made - began) / 1000).toFixed(1)} s, PDF in ${((Date.now() - made) / 1000).toFixed(1)} s, ${(out.bytes.length / 1e6).toFixed(1)} MB`);
		expect((await open(out.bytes)).getPageCount()).toBe(MANY);
	});

	test('a 60-megapixel photo, and a phone that kills the worker: the scan goes on', async ({ page }, info) => {
		test.skip(info.project.name !== 'desktop', 'one run is enough');
		test.skip(process.env.APP_SHELL === 'android', 'making the photo itself needs more memory than the emulator has');
		const workers: { url(): string; evaluate(f: () => void): Promise<void> }[] = [];
		page.on('worker', (w) => workers.push(w));
		await page.goto('en/scan/');
		const input = page.getByTestId('scan-input');
		await expect(input).toBeAttached({ timeout: 20_000 });
		await input.evaluate(
			async (el: HTMLInputElement, jpg) => {
				const small = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${jpg}`)).blob());
				const c = new OffscreenCanvas(6720, 8960);
				c.getContext('2d')!.drawImage(small, 0, 0, 6720, 8960);
				const all = new DataTransfer();
				all.items.add(new File([await c.convertToBlob({ type: 'image/jpeg', quality: 0.8 })], 'huge.jpg', { type: 'image/jpeg' }));
				el.files = all.files;
				el.dispatchEvent(new Event('change', { bubbles: true }));
			},
			readFileSync(photo('tilted-3')).toString('base64')
		);
		await ready(page, 1);
		await expect(page.getByText('Check the edges')).toHaveCount(0);

		// The worker dies; the next picture fails or not, but the one after it works again.
		await workers.find((w) => w.url().includes('scan.worker'))!.evaluate(() => {
			setTimeout(() => {
				throw new Error('killed');
			});
		});
		await page.waitForTimeout(500);
		await page.getByRole('button', { name: 'Add a page' }).click();
		await page.getByTestId('scan-input').setInputFiles([photo('white-3')]);
		await ready(page, 2);
	});

	test('a file that is not a picture is refused with a word about it', async ({ page }) => {
		await page.goto('en/scan/');
		await page.getByTestId('scan-input').setInputFiles([{ name: 'x.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not a picture') }]);
		await expect(page.getByText('Pictures we could not read: 1')).toBeVisible({ timeout: 30_000 });
	});
});
