import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** The tools the website's browser tests don't open (their engines have unit tests), so every on-device tool runs in the apps. */
const fx = (name: string) => fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));
const VCF = 'BEGIN:VCARD\r\nVERSION:3.0\r\nFN:أحمد سالم\r\nTEL:0100000000\r\nEND:VCARD\r\n';

for (const [tool, file, starts] of [
	['excel-to-json', 'data/sales.xlsx', /شركة النور/],
	['excel-to-html', 'data/sales.xlsx', /شركة النور/],
	['excel-to-markdown', 'data/sales.xlsx', /شركة النور/],
	['excel-to-sql', 'data/sales.xlsx', /INSERT INTO/],
	['convert-to-json', 'data/sample.yaml', /المعمل/],
	['convert-to-xml', 'data/sample.json', /المعمل/],
	['convert-to-toml', 'data/sample.json', /المعمل/],
	['split-excel', 'data/sales.xlsx', /^PK/],
	['remove-duplicates', 'data/sales.xlsx', /^PK/],
	['clean-data', 'data/sales.xlsx', /^PK/],
	['vcard-to-excel', VCF, /^PK/],
	['video-to-webm', 'media/clip.mp4', /webm/]
] as const) {
	test(tool, async ({ page }) => {
		await page.goto(`en/${tool}/`);
		await page
			.getByTestId('file-input')
			.setInputFiles(file === VCF ? { name: 'contacts.vcf', mimeType: 'text/vcard', buffer: Buffer.from(VCF) } : fx(file));
		if (tool === 'split-excel') await page.getByLabel('Split by').selectOption('rows');
		await page.getByRole('button', { name: 'Convert', exact: true }).click();
		await expect(page.locator('[data-status="done"]')).toHaveCount(1, { timeout: 90_000 });
		const dl = page.waitForEvent('download');
		await page.getByRole('button', { name: /^Download (?!all)/ }).first().click();
		expect(readFileSync((await (await dl).path())!).toString('utf8')).toMatch(starts);
	});
}
