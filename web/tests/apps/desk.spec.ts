import { PDFDocument } from '@cantoo/pdf-lib';
import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron, expect, test, type ElectronApplication, type Page } from 'playwright/test';

/** What makes it a desktop program: files from outside, folders, several windows, pictures from the phone. */
test.skip(process.env.APP_SHELL === 'android', 'desktop only');
const fx = (name: string) => fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));
const desktop = resolve(import.meta.dirname, '../../../apps/desktop');
const packaged = process.env.APP_EXECUTABLE;
// Electron is not installed where the Android app is tested, and this file is read there too.
const exe = packaged ?? (process.env.APP_SHELL === 'android' ? '' : createRequire(join(desktop, 'package.json'))('electron') as string);
const args = (...more: string[]) => [...(packaged ? [] : [desktop]), ...(process.env.APP_NO_SANDBOX ? ['--no-sandbox'] : []), ...more];
const temp = (what: string) => mkdtempSync(join(tmpdir(), `office-lab-${what}-`));

async function withApp(more: string[], env: Record<string, string>, work: (app: ElectronApplication, page: Page, data: string) => Promise<void>) {
	const data = temp('desk');
	const app = await _electron.launch({ executablePath: exe, args: args(...more), cwd: desktop, env: { ...(process.env as Record<string, string>), OFFICE_LAB_USER_DATA: data, ...env } });
	try {
		const page = await app.firstWindow();
		await page.waitForURL(/\/ar\//);
		await work(app, page, data);
	} finally {
		await app.close();
		rmSync(data, { recursive: true, force: true, maxRetries: 5 });
	}
}

test('a file opened with the app shows the tools for it; a right-click action goes straight to its tool, with all the files', async () => {
	const dir = temp('in');
	for (const n of ['عقد 1.pdf', 'عقد 2.pdf', 'عقد 10.pdf']) copyFileSync(fx('pdf/text3.pdf'), join(dir, n));
	await withApp([join(dir, 'عقد 1.pdf')], {}, async (app, page, data) => {
		await expect(page.getByTestId('shared-files')).toContainText('عقد 1.pdf');
		// As Windows does it: the program is started once for each file.
		const more = app.waitForEvent('window');
		for (const n of ['عقد 10.pdf', 'عقد 1.pdf', 'عقد 2.pdf']) spawn(exe, args('--tool=merge-pdf', join(dir, n)), { env: { ...process.env, OFFICE_LAB_USER_DATA: data }, stdio: 'ignore' });
		const second = await more;
		await expect(second).toHaveURL(/merge-pdf\/$/, { timeout: 20_000 });
		await expect(second.locator('.fcard .fn')).toHaveText(['عقد 1.pdf', 'عقد 2.pdf', 'عقد 10.pdf']);
		expect(app.windows().length).toBe(2);
	});
	rmSync(dir, { recursive: true, force: true });
});

test('a whole folder: what fits is converted into another folder, nothing is replaced, what failed is listed', async () => {
	const dir = temp('in');
	const out = temp('out');
	mkdirSync(join(dir, 'sub'));
	for (let i = 1; i <= 45; i++) copyFileSync(fx('images/alpha.png'), join(dir, i % 2 ? '' : 'sub', `pic-${i}.png`));
	copyFileSync(fx('images/broken.jpg'), join(dir, 'broken.jpg'));
	writeFileSync(join(dir, 'notes.txt'), 'not a picture');
	writeFileSync(join(out, 'pic-1.jpg'), 'mine');
	await withApp([], { OFFICE_LAB_TEST_FOLDER: out }, async (_app, page) => {
		await page.goto('app://office-lab/en/convert-to-jpg/');
		await page.getByTestId('folder-input').setInputFiles(dir);
		await expect(page.locator('.fcard[data-status]')).toHaveCount(46);
		await page.getByRole('button', { name: 'Save the results straight into a folder' }).click();
		await page.getByTestId('run').click();
		await expect(page.getByTestId('batch-report')).toContainText('45 done, 1 failed', { timeout: 90_000 });
	});
	const names = readdirSync(out);
	expect(names.length).toBe(46);
	expect(names).toContain('pic-1 (2).jpg');
	expect(readFileSync(join(out, 'pic-1.jpg'), 'utf8')).toBe('mine');
	for (const d of [dir, out]) rmSync(d, { recursive: true, force: true });
});

test('many results go into a folder as files, not into a ZIP', async () => {
	const out = temp('into');
	await withApp([], { OFFICE_LAB_TEST_FOLDER: out }, async (_app, page) => {
		await page.goto('app://office-lab/en/compress-image/');
		await page.getByTestId('file-input').setInputFiles(['photo.jpg', 'photo.webp', 'alpha.png'].map((n) => fx(`images/${n}`)));
		await page.getByTestId('run').click();
		await expect(page.locator('[data-status="waiting"], [data-status="working"]')).toHaveCount(0, { timeout: 60_000 });
		await page.getByTestId('save-into').first().click();
		await expect(page.getByTestId('saved-where').first()).toContainText('3');
	});
	expect(readdirSync(out).sort()).toEqual(['alpha.png', 'photo.jpg', 'photo.webp']);
	rmSync(out, { recursive: true, force: true });
});

test('several windows, and the size is remembered', async () => {
	await withApp([], {}, async (app, page) => {
		const more = app.waitForEvent('window');
		// Real key presses reach the window before the page; Playwright's go to the page only.
		const press = (keyCode: string) => app.evaluate(({ BrowserWindow }, k) => BrowserWindow.getAllWindows().at(-1)!.webContents.sendInputEvent({ type: 'keyDown', keyCode: k, modifiers: ['control'] }), keyCode);
		await press('N');
		await (await more).waitForURL(/\/ar\/$/);
		const same = await app.evaluate(async ({ BrowserWindow }) => {
			const w = BrowserWindow.getAllWindows().at(-1)!;
			w.setContentSize(901, 702);
			w.close();
			await new Promise((r) => setTimeout(r, 500));
			return BrowserWindow.getAllWindows().length;
		});
		expect(same).toBe(1);
		const next = app.waitForEvent('window');
		await press('N');
		await next;
		const size = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => w.getContentSize()));
		expect(size.some(([w, h]) => Math.abs(w - 901) < 5 && Math.abs(h - 702) < 5), JSON.stringify(size)).toBe(true);
	});
});

test('pictures from the phone arrive in the scanner, and nobody gets in without the key', async ({ browserName: _ }) => {
	await withApp([], {}, async (_app, page) => {
		await page.goto('app://office-lab/en/scan/');
		await page.getByRole('button', { name: 'Pictures from the phone' }).click();
		const sheet = page.getByTestId('phone-sheet');
		await expect(sheet.locator('svg').first()).toBeVisible();
		const url = await sheet.getAttribute('data-url');
		test.skip(!url, 'this computer has no local network');
		const door = new URL(url!);
		const local = door.origin;
		// Not open on other addresses of this computer.
		expect(await fetch(`http://127.0.0.1:${door.port}/`).then(() => 'open', () => 'closed')).toBe('closed');
		expect((await fetch(`${local}/`)).status).toBe(404);
		expect((await fetch(`${local}/${'x'.repeat(16)}/file?name=a.jpg`, { method: 'POST', body: 'x' })).status).toBe(404);
		expect(await (await fetch(local + door.pathname)).text()).toContain('إرسال الصور إلى الحاسوب');
		for (const n of ['tilted-1.jpg', '../../../evil.jpg']) {
			const r = await fetch(`${local}${door.pathname}file?name=${encodeURIComponent(n)}`, { method: 'POST', body: readFileSync(fx('scan/tilted-1.jpg')) });
			expect(r.status).toBe(200);
		}
		await expect(sheet).toContainText('Pictures received: 2', { timeout: 30_000 });
		await page.getByRole('button', { name: 'Use the pictures' }).click();
		await expect(page.getByTestId('scan-page')).toHaveCount(2, { timeout: 30_000 });
		// The door closes with the window.
		await expect.poll(() => fetch(local + door.pathname).then(() => 'open', () => 'closed')).toBe('closed');
	});
});

test('Windows right-click actions: on, then off without a trace', async () => {
	test.skip(process.platform !== 'win32' || !process.env.MENU, 'MENU=1 on Windows (writes to this user\'s registry and takes it away again)');
	const asked = (key: string) => {
		try {
			return execFileSync('reg', ['query', `HKCU\\Software\\Classes\\${key}`, '/s'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString();
		} catch {
			return '';
		}
	};
	await withApp([], { OFFICE_LAB_TEST_MENU: '1' }, async (_app, page) => {
		await page.goto('app://office-lab/en/settings/');
		const sw = page.getByRole('switch', { name: /Right-click actions/ });
		await sw.click();
		await expect(sw).toHaveAttribute('aria-checked', 'true');
		expect(asked('SystemFileAssociations\\.pdf\\shell\\Rozma.merge')).toContain('--tool=merge-pdf "%1"');
		expect(asked('SystemFileAssociations\\.docx\\shell\\Rozma.pdf')).toContain('Convert to PDF (Rozma)');
		await sw.click();
		await expect(sw).toHaveAttribute('aria-checked', 'false');
		for (const k of ['SystemFileAssociations\\.pdf\\shell\\Rozma.merge', 'SystemFileAssociations\\.docx\\shell\\Rozma.pdf', 'SystemFileAssociations\\.heic\\shell\\Rozma.compress']) expect(asked(k)).toBe('');
	});
});

test('a merged file made from a right-click really holds both', async () => {
	const dir = temp('in');
	for (const n of ['a.pdf', 'b.pdf']) copyFileSync(fx('pdf/text3.pdf'), join(dir, n));
	await withApp(['--tool=merge-pdf', join(dir, 'a.pdf'), join(dir, 'b.pdf')], {}, async (app, page) => {
		await expect(page.locator('.fcard .fn')).toHaveCount(2, { timeout: 20_000 });
		const path = join(dir, 'out.pdf').replace(/\\/g, '/');
		await app.evaluate(({ session }, p) => void session.defaultSession.on('will-download', (_e, item) => item.setSavePath(p)), join(dir, 'out.pdf'));
		await page.getByTestId('run').click();
		await page.getByRole('button', { name: /^حفظ/ }).first().click();
		await expect.poll(async () => (readdirSync(dir).includes('out.pdf') ? (await PDFDocument.load(readFileSync(path)).catch(() => null))?.getPageCount() : 0)).toBe(6);
	});
	rmSync(dir, { recursive: true, force: true });
});
