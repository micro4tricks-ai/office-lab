import { PDFDocument } from '@cantoo/pdf-lib';
import { execFileSync, spawn } from 'node:child_process';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingHttpHeaders } from 'node:http';
import { createRequire } from 'node:module';
import type { AddressInfo } from 'node:net';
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

test('new versions: the app only asks for the latest number, says so once, and stops asking when switched off', async () => {
	let answer: { status: number; body: object } = { status: 200, body: { tag_name: 'v0.0.1', assets: [] } };
	const asked: { url: string; headers: IncomingHttpHeaders }[] = [];
	const feed = createServer((req, res) => {
		asked.push({ url: req.url ?? '', headers: req.headers });
		res.writeHead(answer.status, { 'content-type': 'application/json' }).end(JSON.stringify(answer.body));
	});
	await new Promise<void>((r) => feed.listen(0, '127.0.0.1', r));
	const env = { OFFICE_LAB_UPDATES: `http://127.0.0.1:${(feed.address() as AddressInfo).port}` };
	const data = temp('update');
	const open = async (work: (page: Page) => Promise<void>) => {
		const app = await _electron.launch({ executablePath: exe, args: args(), cwd: desktop, env: { ...(process.env as Record<string, string>), OFFICE_LAB_USER_DATA: data, ...env } });
		try {
			const page = await app.firstWindow();
			await page.waitForURL(/\/ar\//);
			await work(page);
		} finally {
			await app.close();
		}
	};
	try {
		await open(async (page) => {
			await expect.poll(() => asked.length).toBe(1);
			// One address, a name that is the same for everyone, and nothing that could tell one copy from another.
			expect(asked[0].url).toBe('/latest');
			expect(asked[0].headers['user-agent']).toBe('Rozma');
			expect(Object.keys(asked[0].headers).filter((h) => /cookie|^x-|authorization|referer/i.test(h))).toEqual([]);
			await page.goto('app://office-lab/ar/settings/');
			const card = page.getByTestId('update');
			await expect(card).toHaveAttribute('data-state', 'none');
			await expect(page.getByTestId('update-note')).toHaveCount(0);

			// A newer release without an installer this copy can use: the download page is offered, nothing is fetched.
			answer = { status: 200, body: { tag_name: 'v9.9.9', assets: [{ name: 'rozma-9.9.9-windows-setup.exe', browser_download_url: 'http://elsewhere.example/rozma-9.9.9-windows-setup.exe', size: 5 }] } };
			await card.getByRole('button', { name: 'ابحث الآن' }).click();
			await expect(card).toHaveAttribute('data-state', 'available');
			await expect(card).toContainText('الإصدار 9.9.9 متاح');
			await expect(card.getByRole('button', { name: 'فتح صفحة التنزيل' })).toBeVisible();
			await expect(card.getByRole('button', { name: 'تنزيل التحديث' })).toHaveCount(0);
			expect(asked.length).toBe(2);

			// The releases page cannot be reached: said plainly, with a way to try again.
			answer = { status: 500, body: {} };
			await page.evaluate(() => fetch('/api/update/check', { method: 'POST' }));
			await page.reload();
			await expect(card).toHaveAttribute('data-state', 'failed');
			await expect(card.getByRole('button', { name: 'أعد المحاولة' })).toBeVisible();
		});

		// The next start asks again and tells the person once, on whatever page they are.
		// (9.9.9 was already seen in Settings, so it is not announced again.)
		answer = { status: 200, body: { tag_name: 'v9.9.10', assets: [] } };
		const second = asked.length;
		await open(async (page) => {
			const note = page.getByTestId('update-note');
			await expect.poll(() => asked.length).toBe(second + 1); // the look happens a moment after the start
			await page.reload();
			await expect(note).toContainText('9.9.10');
			await note.getByRole('button', { name: 'لاحقًا' }).click();
			await expect(note).toHaveCount(0);
			await page.reload();
			await expect(page.locator('.shelves')).toBeVisible();
			await expect(note).toHaveCount(0);
			await page.goto('app://office-lab/ar/settings/');
			await page.getByTestId('update').getByRole('switch').click();
			await expect(page.getByTestId('update').getByRole('switch')).toHaveAttribute('aria-checked', 'false');
		});
		expect(JSON.parse(readFileSync(join(data, 'update.json'), 'utf8')).auto).toBe(false);

		// Switched off: a start asks nobody.
		const before = asked.length;
		await open(async (page) => {
			await page.waitForTimeout(1500);
			await page.goto('app://office-lab/ar/settings/');
			await expect(page.getByTestId('update')).toHaveAttribute('data-state', 'idle');
		});
		expect(asked.length).toBe(before);
	} finally {
		feed.close();
		rmSync(data, { recursive: true, force: true, maxRetries: 5 });
	}
});

test('an update is downloaded only from a release that carries our signature, and is checked again before it is run', async () => {
	const ours = generateKeyPairSync('ed25519');
	const theirs = generateKeyPairSync('ed25519');
	const name = process.platform === 'win32' ? 'rozma-9.9.9-windows-setup.exe' : 'rozma-9.9.9-linux-x86_64.AppImage';
	const installer = Buffer.from('not a real installer: it is never run');
	const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
	let list = '';
	let signer = theirs.privateKey;
	const feed = createServer((req, res) => {
		const at = `http://127.0.0.1:${(feed.address() as AddressInfo).port}`;
		const files: Record<string, Buffer | string> = {
			'/latest': JSON.stringify({ tag_name: 'v9.9.9', assets: [name, 'SHA256SUMS.txt', 'SHA256SUMS.txt.sig'].map((n) => ({ name: n, size: installer.length, browser_download_url: `${at}/${n}` })) }),
			[`/${name}`]: installer,
			'/SHA256SUMS.txt': list,
			'/SHA256SUMS.txt.sig': sign(null, Buffer.from(list), signer).toString('base64')
		};
		const body = files[req.url ?? ''];
		res.writeHead(body === undefined ? 404 : 200).end(body);
	});
	await new Promise<void>((r) => feed.listen(0, '127.0.0.1', r));
	const env = {
		OFFICE_LAB_UPDATES: `http://127.0.0.1:${(feed.address() as AddressInfo).port}`,
		OFFICE_LAB_UPDATE_AS: 'install',
		OFFICE_LAB_UPDATE_KEY: ours.publicKey.export({ type: 'spki', format: 'der' }).toString('base64')
	};
	try {
		await withApp([], env, async (_app, page, data) => {
			await page.goto('app://office-lab/ar/settings/');
			const card = page.getByTestId('update');
			const look = async () => {
				await page.evaluate(() => fetch('/api/update/check', { method: 'POST' }));
				await page.reload();
				await expect(card).toHaveAttribute('data-state', 'available');
			};
			const get = card.getByRole('button', { name: 'تنزيل التحديث' });

			// The right file and the right number, signed by someone else: announced, never downloaded.
			list = `${sha(installer)}  ${name}\n`;
			await look();
			await expect(get).toHaveCount(0);
			await expect(card.getByRole('button', { name: 'فتح صفحة التنزيل' })).toBeVisible();

			// Our signature, but the file is not the one the list names: deleted, and said.
			signer = ours.privateKey;
			list = `${sha(Buffer.from('another file'))}  ${name}\n`;
			await look();
			await get.click();
			await expect(card).toHaveAttribute('data-state', 'failed');
			await expect(card).toContainText('لا يطابق الإصدار المنشور');
			expect(readdirSync(data).includes('update')).toBe(false);

			// All right: it waits, ready, for the person.
			list = `${sha(installer)}  ${name}\n`;
			await look();
			await get.click();
			await expect(card).toHaveAttribute('data-state', 'ready');
			expect(readFileSync(join(data, 'update', name)).equals(installer)).toBe(true);

			// Changed on the disk while it waited: not run.
			writeFileSync(join(data, 'update', name), 'something else');
			await card.getByRole('button', { name: 'ثبّت الآن' }).click();
			await expect(card).toHaveAttribute('data-state', 'failed');
			expect(readdirSync(data).includes('update')).toBe(false);
		});
	} finally {
		feed.close();
	}
});

test('an AI model that is not on the computer is downloaded from the tool, checked, and can be deleted in Settings', async () => {
	const from = resolve(import.meta.dirname, '../../static/models');
	const repo = 'CoderViking/realesr-general-x4v3-onnx';
	const file = 'realesr-general-x4v3.onnx';
	const models = temp('models');
	const bad = temp('bad');
	mkdirSync(join(bad, repo), { recursive: true });
	writeFileSync(join(bad, repo, file), readFileSync(join(from, repo, file)).fill(7, 0, 64)); // the right size, other bytes
	try {
		// A file that is not the one named: refused, nothing kept.
		await withApp([], { OFFICE_LAB_MODELS: models, OFFICE_LAB_MODEL_FILES: bad }, async (_app, page) => {
			await page.goto('app://office-lab/ar/upscale-image/');
			const card = page.getByTestId('model');
			await expect(card).toHaveAttribute('data-state', 'none');
			await expect(page.getByTestId('file-input')).toHaveCount(0);
			await card.getByRole('button', { name: /تنزيل/ }).click();
			await expect(card).toHaveAttribute('data-state', 'failed');
			await expect(card.getByRole('alert')).toContainText('غير سليم');
			expect(readdirSync(join(models, repo))).toEqual([]);
		});
		await withApp([], { OFFICE_LAB_MODELS: models, OFFICE_LAB_MODEL_FILES: from }, async (_app, page) => {
			await page.goto('app://office-lab/ar/upscale-image/');
			await page.getByTestId('model').getByRole('button', { name: /تنزيل/ }).click();
			// The tool takes the place of the card, and does its work with the model.
			await page.getByTestId('file-input').setInputFiles(fx('images/alpha.png'));
			await page.getByTestId('run').click();
			await expect(page.locator('[data-status="done"]')).toHaveCount(1, { timeout: 120_000 });
			expect(readFileSync(join(models, repo, file)).equals(readFileSync(join(from, repo, file)))).toBe(true);

			await page.goto('app://office-lab/ar/settings/');
			const row = page.getByTestId('model-upscale');
			await expect(row).toHaveAttribute('data-state', 'ready');
			await expect(page.getByTestId('model-translate')).toHaveAttribute('data-state', 'none');
			await row.getByRole('button').click();
			await expect(row).toHaveAttribute('data-state', 'none');
			expect(readdirSync(join(models, repo))).toEqual([]);
		});
	} finally {
		rmSync(models, { recursive: true, force: true, maxRetries: 5 });
		rmSync(bad, { recursive: true, force: true });
	}
});
