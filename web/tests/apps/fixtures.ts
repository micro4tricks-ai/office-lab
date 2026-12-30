/**
 * Runs the website's own browser tests inside the apps: playwright.apps.config.ts points
 * '@playwright/test' here, and `page` becomes the app's window instead of a browser tab.
 * Needs `APP=1 npm run build` first (and, for Android, the test app installed on a device).
 */
import { _android, _electron, test as base, type AndroidDevice, type Download, type ElectronApplication, type Page } from 'playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, extname, join, resolve } from 'node:path';

export * from 'playwright/test';

const desktop = resolve(import.meta.dirname, '../../../apps/desktop');
const ANDROID_ID = 'io.github.micro4tricks_ai.rozma';
const SAVED = '/sdcard/Documents/Rozma';

const temp = (what: string) => mkdtempSync(join(tmpdir(), `office-lab-${what}-`));

/** Opening the print dialog would wait for a person: note the call instead. */
const noPrintDialog = (page: Page) => page.addInitScript(() => (window.print = () => console.log('print asked')));

/** The specs use addresses relative to the site's root; an app's window has no base address. */
function relativeTo(page: Page, root: string) {
	const go = page.goto.bind(page);
	page.goto = (url, options) => go(new URL(url, root).href, options);
}

/**
 * Playwright gets no "download" event from Electron: let the app save the file for real (only the
 * save dialog is answered for it) and hand over what reached the disk.
 */
async function savesFrom(app: ElectronApplication) {
	const dir = temp('saved');
	await app.evaluate(({ session }, folder) => {
		const saved: { name: string; path: string }[] = [];
		(globalThis as unknown as { saved: typeof saved }).saved = saved;
		let n = 0;
		session.defaultSession.on('will-download', (_e, item) => {
			const path = `${folder}/${++n}`;
			item.setSavePath(path);
			item.once('done', (_d, state) => {
				if (state === 'completed') saved.push({ name: item.getFilename(), path });
			});
		});
	}, dir);
	const next = async (): Promise<Download> => {
		const end = Date.now() + 30_000;
		while (Date.now() < end) {
			const file = await app.evaluate(() => (globalThis as unknown as { saved: { name: string; path: string }[] }).saved.shift());
			if (file) return { suggestedFilename: () => file.name, path: async () => file.path } as Download;
			await new Promise((r) => setTimeout(r, 50));
		}
		throw new Error('the app saved no file');
	};
	return { next, dir };
}

/** `page.waitForEvent('download')`, answered by `next`. */
function downloadsBy(page: Page, next: () => Promise<Download>) {
	const wait = page.waitForEvent.bind(page) as (e: string, o?: object) => Promise<unknown>;
	(page as unknown as { waitForEvent: typeof wait }).waitForEvent = (e, o) => (e === 'download' ? next() : wait(e, o));
}

async function electronPage(use: (page: Page) => Promise<void>) {
	const data = temp('data');
	const packaged = process.env.APP_EXECUTABLE;
	const app = await _electron.launch({
		executablePath: packaged ?? (createRequire(join(desktop, 'package.json'))('electron') as string),
		// APP_ARGS: more switches, e.g. a proxy that is not there, to prove the tools need no internet.
		args: [...(packaged ? [] : [desktop]), ...(process.env.APP_NO_SANDBOX ? ['--no-sandbox'] : []), ...(process.env.APP_ARGS?.split(' ').filter(Boolean) ?? [])],
		cwd: desktop,
		env: {
			...(process.env as Record<string, string>),
			OFFICE_LAB_USER_DATA: data,
			// The app under test never asks GitHub about new versions by itself.
			OFFICE_LAB_UPDATES: process.env.OFFICE_LAB_UPDATES ?? 'off',
			OFFICE_LAB_MODELS: process.env.OFFICE_LAB_MODELS ?? resolve(import.meta.dirname, '../../static/models')
		}
	});
	try {
		const page = await app.firstWindow();
		await noPrintDialog(page);
		relativeTo(page, 'app://office-lab/');
		const saves = await savesFrom(app);
		downloadsBy(page, saves.next);
		await page.waitForURL(/\/ar\/$/);
		await use(page);
		rmSync(saves.dir, { recursive: true, force: true });
	} finally {
		await app.close();
		rmSync(data, { recursive: true, force: true, maxRetries: 5 });
	}
}

const adb = (...args: string[]) => execFileSync('adb', args, { maxBuffer: 1 << 28 });
/** Android keeps a list of files beside the files: `rm` alone leaves the names in it taken. */
const emptySaved = () => {
	adb('shell', `content delete --uri content://media/external/file --where "_data LIKE '/storage/emulated/0/Documents/Rozma/%'"`);
	adb('shell', `rm -rf '${SAVED}'`);
};
const ls = () =>
	adb('shell', `ls -1 '${SAVED}' 2>/dev/null || true`).toString().split(/\r?\n/).filter((n) => n && !n.endsWith('.part'));

/** Android has no "download" event: wait for the file to appear, whole, in Documents/Rozma. */
async function savedFile(timeout = 30_000): Promise<Download> {
	const end = Date.now() + timeout;
	let before = '';
	while (Date.now() < end) {
		const name = ls()[0];
		if (name) {
			const size = adb('shell', `stat -c %s '${SAVED}/${name}'`).toString().trim();
			if (size !== '0' && `${name}:${size}` === before) {
				const local = join(temp('saved'), 'file');
				adb('pull', `${SAVED}/${name}`, local);
				emptySaved();
				return { suggestedFilename: () => name, path: async () => local } as Download;
			}
			before = `${name}:${size}`;
		}
		await new Promise((r) => setTimeout(r, 300));
	}
	throw new Error(`no file was saved in Documents/Rozma:\n${adb('shell', `ls -la '${SAVED}' 2>&1; logcat -d -t 400 | grep -iE 'capacitor|MediaProvider|Filesystem' | tail -25`)}`);
}

const TYPES: Record<string, string> = {
	pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', avif: 'image/avif', gif: 'image/gif',
	bmp: 'image/bmp', tiff: 'image/tiff', ico: 'image/x-icon', svg: 'image/svg+xml', heic: 'image/heic', jxl: 'image/jxl',
	txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', json: 'application/json', xml: 'application/xml', zip: 'application/zip',
	mp4: 'video/mp4', webm: 'video/webm', avi: 'video/x-msvideo', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg',
	docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
	xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
};

/** The device can't see this computer's files: send what is in them, not their paths. */
function sendContents(page: Page) {
	const proto = Object.getPrototypeOf(page.locator('html'));
	if (proto.sendsContents) return;
	proto.sendsContents = true;
	const set = proto.setInputFiles;
	const load = (f: unknown) =>
		typeof f === 'string' ? { name: basename(f), mimeType: TYPES[extname(f).slice(1).toLowerCase()] ?? '', buffer: readFileSync(f) } : f;
	proto.setInputFiles = function (files: unknown, options?: object) {
		return set.call(this, Array.isArray(files) ? files.map(load) : load(files), options);
	};
}

/**
 * Starts the app and connects to its page. On a busy emulator the connection (not the app: its log shows a
 * normal start) sometimes never answers; then the app is started again, and the log says so.
 */
async function attach(device: AndroidDevice): Promise<Page> {
	for (let go = 1; ; go++) {
		await device.shell(`am start -n ${ANDROID_ID}/.MainActivity`);
		let timer: ReturnType<typeof setTimeout> | undefined;
		try {
			return await Promise.race([
				device.webView({ pkg: ANDROID_ID }, { timeout: 25_000 }).then((view) => view.page()),
				new Promise<never>((_, no) => (timer = setTimeout(() => no(new Error('no connection to the app in 30 s')), 30_000)))
			]);
		} catch (e) {
			if (go === 3) throw e;
			console.log(`attach ${go}: ${(e as Error).message}; starting the app again`);
			await device.shell(`am force-stop ${ANDROID_ID}`);
		} finally {
			clearTimeout(timer);
		}
	}
}

async function androidPage(device: AndroidDevice, use: (page: Page) => Promise<void>) {
	emptySaved();
	await device.shell(`am force-stop ${ANDROID_ID}`);
	await device.shell(`pm clear ${ANDROID_ID}`);
	// A long job asks once whether notices may be shown; a system dialog in the middle of a test would cover the page.
	await device.shell(`pm grant ${ANDROID_ID} android.permission.POST_NOTIFICATIONS`);
	const page = await attach(device);
	await noPrintDialog(page);
	sendContents(page);
	relativeTo(page, 'https://localhost/');
	downloadsBy(page, savedFile);
	await page.waitForURL(/\/ar\/$/, { timeout: 60_000 });
	await use(page);
}

export const test = base.extend<{ page: Page }, { device: AndroidDevice | null }>({
	device: [
		async ({}, use) => {
			if (process.env.APP_SHELL !== 'android') return use(null);
			const [device] = await _android.devices();
			if (!device) throw new Error('no Android device (adb devices)');
			await use(device);
			await device.close();
		},
		{ scope: 'worker' }
	],
	page: async ({ device }, use) => (device ? androidPage(device, use) : electronPage(use))
});
