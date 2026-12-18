import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const fixture = (name: string) => fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));

test('root sends visitors to Arabic', async ({ page }) => {
	await page.goto('./');
	await expect(page).toHaveURL(/\/ar\/$/);
	await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
});

test('home works in both languages', async ({ page }) => {
	await page.goto('ar/');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('المعمل');
	await page.getByRole('link', { name: 'Switch to English' }).click();
	await expect(page).toHaveURL(/\/en\/$/);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Office Lab');
	await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
});

test('search filters the tool grid', async ({ page }) => {
	await page.goto('en/');
	await page.getByRole('searchbox').fill('html');
	await expect(page.getByRole('link', { name: /Text to HTML/ })).toBeVisible();
	await page.getByRole('searchbox').fill('zzzz');
	await expect(page.getByRole('status')).toBeVisible();
});

test('search: "/" focuses it, Arabic spellings and the other language match', async ({ page }) => {
	await page.goto('ar/');
	await page.locator('main').click({ position: { x: 5, y: 5 } });
	await page.keyboard.press('/');
	await expect(page.getByRole('searchbox')).toBeFocused();
	await page.keyboard.type('اضافه صوره'); // «إضافة … صورة» written without hamza and with ه
	await expect(page.getByRole('link', { name: 'إضافة نص أو صورة إلى PDF' })).toBeVisible();
	await page.getByRole('searchbox').fill('merge');
	await expect(page.getByRole('link', { name: 'دمج ملفات PDF' })).toBeVisible();
});

test('homepage: compact grid and the "Most used" row', async ({ page }) => {
	await page.goto('en/');
	const most = page.getByRole('region', { name: 'Most used' });
	await expect(most.getByRole('link')).toHaveCount(8);
	const card = page.getByRole('link', { name: 'Unlock PDF' });
	const box = (await card.boundingBox())!;
	expect(box.height).toBeLessThanOrEqual(64);
	await card.focus();
	await expect(page.getByRole('tooltip').filter({ visible: true })).toContainText('password');
});

test('give a file first: suggestions, then the tool opens with it loaded', async ({ page }) => {
	await page.goto('en/');
	await page.getByTestId('home-file-input').setInputFiles([fixture('pdf/text3.pdf'), fixture('pdf/text3.pdf')]);
	const suggested = page.getByRole('region', { name: 'Suggested tools for your file' });
	await expect(suggested.getByRole('link').first()).toHaveAccessibleName('Merge PDF');
	await page.getByTestId('home-file-input').setInputFiles(fixture('pdf/text3.pdf'));
	await expect(suggested.getByRole('link').first()).toHaveAccessibleName('Compress PDF');
	await suggested.getByRole('link', { name: 'Compress PDF' }).click();
	await expect(page).toHaveURL(/\/en\/compress-pdf\/$/);
	await expect(page.getByText('text3.pdf')).toBeVisible(); // no second file picker
	await page.goto('en/');
	await page.getByTestId('home-file-input').setInputFiles({ name: 'data.xyz', mimeType: '', buffer: Buffer.from('x') });
	await expect(page.getByRole('status')).toContainText('XYZ');
});

test('suggestions for an image, an Excel file and a mixed set', async ({ page }) => {
	await page.goto('en/');
	const input = page.getByTestId('home-file-input');
	const first = page.getByRole('region', { name: 'Suggested tools for your file' }).getByRole('link').first();
	await input.setInputFiles(fixture('pdf/photo-src.jpg'));
	await expect(first).toHaveAccessibleName('Compress images');
	await input.setInputFiles(fixture('data/sales.xlsx'));
	await expect(first).toHaveAccessibleName('Excel to CSV'); // Excel to PDF first when a server is there
	await input.setInputFiles([fixture('pdf/text3.pdf'), fixture('pdf/photo-src.jpg')]);
	const names = await page.getByRole('region', { name: 'Suggested tools for your file' }).getByRole('link').allInnerTexts();
	expect(names.length).toBeGreaterThan(0);
	expect(names).not.toContain('Merge PDF');
	expect(names).toContain('Create a ZIP');
});

test('phones: "Take photo" opens the rear camera; scan to PDF and extract text come first', async ({ page, isMobile }) => {
	await page.goto('en/');
	const cam = page.getByRole('button', { name: 'Take photo' });
	if (!isMobile) {
		await expect(cam).toBeHidden(); // computers with a mouse have no camera button
		return;
	}
	await expect(cam).toBeVisible();
	await expect(page.getByTestId('home-camera-input')).toHaveAttribute('capture', 'environment');
	await page.getByTestId('home-camera-input').setInputFiles(fixture('pdf/photo-src.jpg'));
	const links = page.getByRole('region', { name: 'Suggested tools for your file' }).getByRole('link');
	await expect(links.nth(0)).toHaveAccessibleName('Images to PDF');
	await expect(links.nth(1)).toHaveAccessibleName('Image to text (OCR)');
});

test('theme toggle switches and persists', async ({ page }) => {
	await page.goto('en/', { waitUntil: 'networkidle' }); // the button works once the page's scripts run
	await page.getByRole('button', { name: 'Dark mode' }).click();
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	await page.reload();
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('txt-to-html converts, downloads, and zips', async ({ page }) => {
	await page.goto('ar/txt-to-html/');
	await page.getByTestId('file-input').setInputFiles([fixture('sample.txt'), fixture('wrong.pdf')]);
	await expect(page.getByRole('alert')).toContainText('نوع الملف غير مدعوم');
	await page.getByRole('button', { name: 'تحويل', exact: true }).click();
	const dl = page.waitForEvent('download');
	await page.getByRole('button', { name: /تنزيل sample\.html/ }).click();
	const file = await dl;
	expect(file.suggestedFilename()).toBe('sample.html');
	await page.getByRole('button', { name: 'تحويل ملفات أخرى' }).click();
	await expect(page.getByRole('button', { name: 'اختر ملفات' })).toBeVisible();
});

test('download all as ZIP with two outputs', async ({ page }) => {
	await page.goto('en/txt-to-html/');
	await page.getByTestId('file-input').setInputFiles([fixture('sample.txt'), fixture('sample.txt')]);
	await page.getByRole('button', { name: 'Convert', exact: true }).click();
	const dl = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Download all (ZIP)' }).click();
	expect((await dl).suggestedFilename()).toBe('office-lab.zip');
});

for (const path of ['ar/', 'en/', 'ar/txt-to-html/']) {
	test(`no serious a11y violations on ${path}`, async ({ page }) => {
		await page.goto(path);
		const { violations } = await new AxeBuilder({ page }).analyze();
		const serious = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
		expect(serious.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
	});
}
