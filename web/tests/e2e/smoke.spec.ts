import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const fixture = (name: string) => fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));

test('root sends visitors to Arabic', async ({ page }) => {
	await page.goto('./');
	await expect(page).toHaveURL(/\/ar\/$/);
	await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
});

test('home works in both languages, switched in Settings and remembered', async ({ page }) => {
	await page.goto('ar/');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('روزمة');
	await page.goto('ar/settings/');
	await page.getByRole('link', { name: 'English' }).click();
	await expect(page).toHaveURL(/\/en\/settings\/$/);
	await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
	await page.goto('./');
	await expect(page).toHaveURL(/\/en\/$/);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Rozma');
});

test('search finds tools by name first, then close ones', async ({ page }) => {
	await page.goto('en/');
	await page.getByRole('searchbox').fill('html');
	await expect(page.getByRole('link', { name: /Text to HTML/ })).toBeVisible();
	await page.getByRole('searchbox').fill('zzzz');
	await expect(page.getByRole('status')).toBeVisible();
	await page.getByRole('button', { name: 'Clear the search' }).click();
	await expect(page.getByRole('region', { name: 'Most used' })).toBeVisible();
});

test('search: "/" focuses it, Arabic spellings and the other language match', async ({ page }) => {
	const phone = process.env.APP_SHELL === 'android'; // no keyboard shortcuts there
	await page.goto('ar/', { waitUntil: 'networkidle' }); // the key works once the page's scripts run
	if (!phone) {
		// With a mouse and keyboard, typing lands in search as soon as Home opens.
		if (await page.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches)) {
			await expect(page.getByRole('searchbox')).toBeFocused();
		}
		await page.keyboard.press('/');
		await expect(page.getByRole('searchbox')).toBeFocused();
		await expect(page.getByRole('searchbox')).toHaveValue(''); // the shortcut types nothing
	}
	await page.getByRole('searchbox').fill('اضافه صوره'); // «إضافة … صورة» written without hamza and with ه
	await expect(page.getByRole('link', { name: 'إضافة نص أو صورة إلى PDF' })).toBeVisible();
	await page.getByRole('searchbox').fill('merge');
	await expect(page.getByRole('link', { name: 'دمج ملفات PDF' })).toBeVisible();
});

test('every tool is on Home once, with its own icon that loads', async ({ page }) => {
	await page.goto('en/', { waitUntil: 'networkidle' });
	const cells = page.locator('.shelves [data-tool]');
	// The apps show two pairs of look-alike tools as one tool each.
	const inApp = !!(process.env.APP_EXECUTABLE || process.env.APP_SHELL || process.env.APP_NAME) || (await page.evaluate(() => location.protocol === 'app:'));
	await expect(cells).toHaveCount(inApp ? 112 : 114);
	const broken = await page.locator('.shelves [data-tool] img').evaluateAll(async (imgs) => {
		const bad: string[] = [];
		for (const i of imgs as HTMLImageElement[]) {
			await i.decode().catch(() => bad.push(i.src));
		}
		return bad;
	});
	expect(broken).toEqual([]);
	const srcs = await page.locator('.shelves [data-tool] img').evaluateAll((imgs) => imgs.map((i) => (i as HTMLImageElement).src));
	expect(new Set(srcs).size).toBe(inApp ? 112 : 114);
	// A phone keeps the type tabs behind "All tools".
	if (await page.getByTestId('all-tools').isVisible()) await page.getByTestId('all-tools').click();
	await page.getByRole('button', { name: 'PDF', exact: true }).click();
	await expect(cells).toHaveCount(inApp ? 42 : 43);
});

test('give a file first: suggestions, then the tool opens with it loaded', async ({ page }) => {
	await page.goto('en/', { waitUntil: 'networkidle' });
	const suggested = page.getByRole('region', { name: 'Suggested tools for your file' });
	await page.getByTestId('home-file-input').setInputFiles([fixture('pdf/text3.pdf'), fixture('pdf/text3.pdf')]);
	await expect(suggested.getByRole('link').first()).toHaveAccessibleName('Merge PDF');
	await page.getByTestId('home-file-input').setInputFiles(fixture('pdf/text3.pdf'));
	await expect(suggested.getByRole('link').first()).toHaveAccessibleName('Compress PDF');
	await suggested.getByRole('link', { name: 'Compress PDF' }).click();
	await expect(page).toHaveURL(/\/en\/compress-pdf\/$/);
	await expect(page.getByText('text3.pdf')).toBeVisible(); // no second file picker
	await page.getByRole('link', { name: 'Back' }).click();
	await page.getByTestId('home-file-input').setInputFiles({ name: 'data.xyz', mimeType: '', buffer: Buffer.from('x') });
	await expect(page.getByRole('status')).toContainText('XYZ');
});

test('suggestions for an image, an Excel file and a mixed set', async ({ page }) => {
	await page.goto('en/', { waitUntil: 'networkidle' });
	const input = page.getByTestId('home-file-input');
	const links = page.getByRole('region', { name: 'Suggested tools for your file' }).getByRole('link');
	await input.setInputFiles(fixture('pdf/photo-src.jpg'));
	await expect(links.first()).toHaveAccessibleName('Compress images');
	await input.setInputFiles(fixture('data/sales.xlsx'));
	await expect(links.first()).toHaveAccessibleName(/^Excel to (CSV|PDF)/); // PDF first where LibreOffice can be had: the server, the desktop app
	await input.setInputFiles([fixture('pdf/text3.pdf'), fixture('pdf/photo-src.jpg')]);
	await expect(links.filter({ hasText: 'Make a ZIP' }).or(page.locator('.suggest [data-tool="create-zip"]'))).toHaveCount(1);
	await expect(page.locator('.suggest [data-tool="merge-pdf"]')).toHaveCount(0);
});

test('Home has a door to the scanner; a phone starts from the job and still reaches every tool', async ({ page }) => {
	await page.goto('en/', { waitUntil: 'networkidle' });
	await expect(page.getByRole('button', { name: 'Take photo' })).toHaveCount(0); // it looked like the scanner and was not
	if (await page.getByTestId('all-tools').isVisible()) {
		// Design B: eight job cards; the shelves wait behind a card or "All tools".
		await expect(page.locator('[data-job]')).toHaveCount(8);
		await expect(page.locator('.shelves')).toBeHidden();
		await page.locator('[data-job="pages"]').click();
		await expect(page.locator('.shelves [data-tool="merge-pdf"]')).toBeVisible();
		await expect(page.locator('.shelves [data-tool="compress-image"]')).toHaveCount(0);
		await page.goBack();
		await expect(page.locator('[data-job]').first()).toBeVisible();
		await page.getByTestId('all-tools').click();
		await expect(page.locator('.shelves [data-tool="compress-image"]')).toBeVisible();
		await page.goBack();
	}
	await page.getByTestId('scan-door').click();
	await expect(page).toHaveURL(/\/en\/scan\/$/);
});

test('appearance: dark is remembered, "System" follows the device', async ({ page }) => {
	await page.goto('en/settings/', { waitUntil: 'networkidle' });
	await page.getByRole('radio', { name: 'Dark' }).click();
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	await page.reload();
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	await page.getByRole('radio', { name: 'System' }).click();
	await expect(page.locator('html')).not.toHaveAttribute('data-theme');
});

test('My files: a result is kept, opened again in another tool, and deleted', async ({ page }) => {
	await page.goto('en/rotate-pdf/');
	await page.getByTestId('file-input').setInputFiles(fixture('pdf/text3.pdf'));
	await page.getByTestId('run').click();
	await expect(page.locator('[data-status="done"]')).toHaveCount(1, { timeout: 30_000 });
	// The copy is written just after the result shows: leaving in that very moment would lose it.
	const kept = () =>
		page.evaluate(async () => {
			if (!(await indexedDB.databases()).some((d) => d.name === 'office-lab-files')) return 0;
			return new Promise<number>((done) => {
				const open = indexedDB.open('office-lab-files');
				open.onsuccess = () => {
					const n = open.result.transaction('list').objectStore('list').count();
					n.onsuccess = () => (open.result.close(), done(n.result));
				};
			});
		});
	await expect.poll(kept, { timeout: 30_000 }).toBe(1);
	await page.goto('en/files/');
	await expect(page.getByTestId('my-file')).toHaveCount(1, { timeout: 20_000 });
	await page.getByTestId('my-file').getByRole('button', { name: /^Open/ }).click();
	await page.getByRole('dialog').getByRole('link', { name: 'Compress PDF' }).click();
	await expect(page).toHaveURL(/\/en\/compress-pdf\/$/);
	await expect(page.getByTestId('run')).toBeEnabled();
	await page.goto('en/files/');
	await page.getByTestId('my-file').getByRole('button', { name: /^Delete/ }).click();
	await expect(page.getByRole('heading', { name: 'No files yet' })).toBeVisible();
});

test('My files can be switched off', async ({ page }) => {
	await page.goto('en/settings/', { waitUntil: 'networkidle' });
	await page.getByRole('switch', { name: /Keep my results/ }).click();
	await page.goto('en/txt-to-html/');
	await page.getByTestId('file-input').setInputFiles(fixture('sample.txt'));
	await page.getByTestId('run').click();
	await expect(page.locator('[data-status="done"]')).toHaveCount(1);
	await page.goto('en/files/');
	await expect(page.getByText('Keeping results is off')).toBeVisible();
});

test('cancel stops the work and keeps the files', async ({ page }) => {
	await page.goto('en/compress-image/');
	const jpg = fixture('pdf/photo-src.jpg');
	await page.getByTestId('file-input').setInputFiles(Array(12).fill(jpg));
	await page.getByTestId('run').click();
	await page.getByRole('button', { name: 'Cancel' }).click();
	await expect(page.getByTestId('run')).toBeEnabled();
	await expect(page.locator('[data-status="working"]')).toHaveCount(0);
	await page.getByTestId('run').click();
	await expect(page.locator('[data-status="done"]')).toHaveCount(12, { timeout: 30_000 });
});

/** DESIGN.md §6: at every size nothing is cut sideways and the main button is on the screen. */
const SIZES = [[360, 800], [800, 360], [768, 1024], [1024, 768], [1280, 800], [1366, 768], [1920, 1080], [2560, 1440]] as const;
for (const lang of ['ar', 'en']) {
	test(`layout at every size (${lang})`, async ({ page }) => {
		const sideways = () =>
			page.evaluate(() => {
				const m = document.querySelector('.main')!;
				return m.scrollWidth - m.clientWidth;
			});
		await page.goto(`${lang}/`);
		for (const [width, height] of SIZES) {
			await page.setViewportSize({ width, height });
			await expect.poll(sideways, `home ${width}×${height}`).toBeLessThanOrEqual(1);
		}
		for (const tool of ['compress-pdf', 'watermark-pdf', 'sign-pdf', 'merge-pdf']) {
			await page.goto(`${lang}/${tool}/`);
			await page.getByTestId('file-input').setInputFiles(fixture('pdf/text3.pdf'));
			for (const [width, height] of SIZES) {
				await page.setViewportSize({ width, height });
				await expect.poll(sideways, `${tool} ${width}×${height}`).toBeLessThanOrEqual(1);
				await expect(page.getByTestId('run'), `${tool} ${width}×${height}`).toBeInViewport({ ratio: 1 });
			}
		}
	});
}

test('Home shows at least 50 tools at 1920×1080 without scrolling', async ({ page }) => {
	test.skip(process.env.APP_SHELL === 'android', 'a phone’s window has its own size');
	await page.setViewportSize({ width: 1920, height: 1080 });
	await page.goto('ar/', { waitUntil: 'networkidle' });
	const n = await page.locator('.shelves [data-tool]').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().bottom <= innerHeight).length);
	expect(n).toBeGreaterThanOrEqual(50);
});

test('txt-to-html converts, downloads, and zips', async ({ page }) => {
	await page.goto('ar/txt-to-html/');
	await page.getByTestId('file-input').setInputFiles([fixture('sample.txt'), fixture('wrong.pdf')]);
	await expect(page.getByRole('alert')).toContainText('نوع الملف غير مدعوم');
	await page.getByTestId('run').click();
	const dl = page.waitForEvent('download');
	await page.getByRole('button', { name: /حفظ sample\.html/ }).click();
	const file = await dl;
	expect(file.suggestedFilename()).toBe('sample.html');
	await page.getByRole('button', { name: 'ملفات أخرى' }).click();
	await expect(page.getByRole('button', { name: 'اختر ملفات' })).toBeVisible();
});

test('download all as ZIP with two outputs', async ({ page }) => {
	await page.goto('en/txt-to-html/');
	await page.getByTestId('file-input').setInputFiles([fixture('sample.txt'), fixture('sample.txt')]);
	await page.getByTestId('run').click();
	const dl = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Save all (ZIP)' }).click();
	expect((await dl).suggestedFilename()).toBe('rozma.zip');
});

for (const path of ['ar/', 'en/', 'ar/txt-to-html/', 'ar/files/', 'ar/pipelines/', 'ar/settings/', 'ar/scan/', 'en/licenses/']) {
	test(`no serious a11y violations on ${path}`, async ({ page }) => {
		await page.goto(path);
		const { violations } = await new AxeBuilder({ page }).analyze();
		const serious = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
		expect(serious.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
	});
}

test('a file over a tool\'s limit is offered the tools that make it smaller first, when they can take it', async ({ page }) => {
	test.skip(process.env.APP_SHELL === 'android', 'tens of megabytes through the test bridge; the page is the same');
	// Files on the disk: the test tools refuse this much from memory.
	const { mkdirSync, mkdtempSync, writeFileSync } = await import('node:fs');
	const { tmpdir } = await import('node:os');
	const { join } = await import('node:path');
	const dir = mkdtempSync(join(tmpdir(), 'office-lab-big-'));
	const picture = (mb: number) => {
		const at = join(dir, String(mb), 'big.png');
		mkdirSync(join(dir, String(mb)));
		writeFileSync(at, Buffer.alloc(mb * 1024 * 1024 + 1));
		return at;
	};
	await page.goto('en/ocr-image/'); // takes up to 30 MB; Compress image takes 50
	await page.getByTestId('file-input').setInputFiles(picture(31));
	await expect(page.getByRole('alert')).toContainText('larger than the limit');
	await page.getByTestId('smaller-compress-image').click();
	await expect(page).toHaveURL(/compress-image\/$/);
	await expect(page.getByText('big.png').first()).toBeVisible(); // the file came along

	// Too large for those tools as well: nothing is offered that would only fail again.
	await page.goto('en/ocr-image/');
	await page.getByTestId('file-input').setInputFiles(picture(51));
	await expect(page.getByRole('alert')).toContainText('larger than the limit');
	await expect(page.locator('[data-testid^="smaller-"]')).toHaveCount(0);
});
