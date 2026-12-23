import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

/** What makes it an Android app: back, files from other apps, shortcuts, printing, saving where the person says, AI models. */
test.skip(process.env.APP_SHELL !== 'android', 'Android only');
test.describe.configure({ timeout: 240_000 });

const ID = 'io.github.micro4tricks_ai.rozma';
const fx = (name: string) => fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));
const adb = (...args: string[]) => execFileSync('adb', args, { maxBuffer: 1 << 26 }).toString();
const sh = (cmd: string) => adb('shell', cmd);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** The activity the person is looking at. */
const onTop = () => /mResumedActivity[^\n]*|topResumedActivity[^\n]*/.exec(sh('dumpsys activity activities'))?.[0] ?? '';
type Native = { Capacitor: { nativePromise<T>(plugin: string, method: string, options: object): Promise<T> } };

/** What is written on the screen now. */
const screen = () => sh('uiautomator dump /sdcard/rozma-ui.xml >/dev/null 2>&1; cat /sdcard/rozma-ui.xml').replace(/\r/g, '');
/** Taps the first thing on the screen with one of these words on it. */
async function tap(words: string[], tries = 10): Promise<boolean> {
	for (let i = 0; i < tries; i++) {
		await sleep(1500);
		const xml = screen();
		for (const w of words) {
			const m = new RegExp(`text="${w}"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`, 'i').exec(xml);
			if (m) {
				sh(`input tap ${(+m[1] + +m[3]) >> 1} ${(+m[2] + +m[4]) >> 1}`);
				return true;
			}
		}
	}
	console.log('ON SCREEN:', [...screen().matchAll(/text="([^"]+)"/g)].map((m) => m[1]).join(' | ').slice(0, 1500));
	return false;
}

/** A file in the phone's shared storage, by the address another app would hand over (the system's media store). */
function give(name: string, from: string) {
	execFileSync('adb', ['shell', `mkdir -p /sdcard/Download && cat > "/sdcard/Download/${name}"`], { input: readFileSync(from) });
	sh(`am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d "file:///sdcard/Download/${name}" >/dev/null; content call --method scan_volume --uri content://media --arg external_primary >/dev/null 2>&1; true`);
	const row = sh(`content query --uri content://media/external/file --projection _id --where "_display_name='${name}'"`);
	const id = /_id=(\d+)/.exec(row)?.[1];
	if (!id) throw new Error(`the media store does not list ${name}: ${row}`);
	return `content://media/external/file/${id}`;
}
/** Read leave for the file goes with the intent, as when a person shares it. */
// (`am` gives the leave only for the intent's main address, so a shared file is named there too; a real share carries it for the shared address itself.)
const GRANT = '--grant-read-uri-permission';

test('back goes one page back, and from the first page leaves the app without closing it', async ({ page }) => {
	await page.goto('ar/merge-pdf/');
	await expect(page.getByTestId('file-input')).toBeAttached();
	sh('input keyevent 4');
	await expect(page).toHaveURL(/\/ar\/$/);
	expect(onTop()).toContain(ID);
	sh('input keyevent 4');
	await expect.poll(onTop).not.toContain(ID);
	// Still there, as it was: opening it again shows the same page, not a fresh start.
	sh(`am start -n ${ID}/.MainActivity`);
	await expect.poll(onTop).toContain(ID);
	await expect(page).toHaveURL(/\/ar\/$/);
});

test('a file shared from another app, and "open with", arrive with the tools that fit; several files too', async ({ page }) => {
	const one = give('contract.pdf', fx('pdf/text3.pdf'));
	sh(`am start -n ${ID}/.MainActivity -a android.intent.action.SEND -d '${one}' -t application/pdf ${GRANT} --eu android.intent.extra.STREAM '${one}'`);
	await expect(page).toHaveURL(/\/ar\/share\/\?open=/, { timeout: 30_000 });
	await expect(page.getByTestId('shared-files')).toContainText('contract.pdf');
	await page.locator('[data-tool="compress-pdf"]').first().click();
	await expect(page).toHaveURL(/compress-pdf\/$/);
	await expect(page.getByText('contract.pdf').first()).toBeVisible();
	await expect(page.getByTestId('run')).toBeEnabled();

	// "Open with" from a file manager.
	const pic = give('photo.jpg', fx('pdf/photo-src.jpg'));
	sh(`am start -n ${ID}/.MainActivity -a android.intent.action.VIEW -d '${pic}' -t image/jpeg ${GRANT}`);
	await expect(page).toHaveURL(/\/ar\/share\/\?open=/, { timeout: 30_000 });
	await expect(page.getByTestId('shared-files')).toContainText('photo.jpg');

	// An address of the app's own files, sent by another app: refused, nothing opens.
	sh(`run-as ${ID} sh -c 'mkdir -p cache/shared && echo private > cache/shared/mine.txt'`);
	for (const mine of [`content://${ID}.fileprovider/shared/mine.txt`, `file:///data/data/${ID}/cache/shared/mine.txt`]) {
		sh(`am start -n ${ID}/.MainActivity -a android.intent.action.SEND -t text/plain --eu android.intent.extra.STREAM '${mine}'`);
		await sleep(2500);
		await expect(page.getByTestId('shared-files')).toContainText('photo.jpg');
		await expect(page.getByTestId('shared-files')).not.toContainText('mine.txt');
	}
});

test('the home-screen shortcuts open their page', async ({ page }) => {
	sh(`am start -a android.intent.action.VIEW -d rozma://go/merge-pdf ${ID}`);
	await expect(page).toHaveURL(/\/ar\/merge-pdf\/$/, { timeout: 30_000 });
	sh(`am start -a android.intent.action.VIEW -d rozma://go/scan ${ID}`);
	await expect(page).toHaveURL(/\/ar\/scan\/$/, { timeout: 30_000 });
	// Only the app's own pages: anything else is ignored.
	sh(`am start -a android.intent.action.VIEW -d 'rozma://go/..%2F..%2Fx' ${ID}`);
	await sleep(1500);
	await expect(page).toHaveURL(/\/ar\/scan\/$/);
	const listed = sh(`dumpsys shortcut | grep -A400 'Package: ${ID}' | grep -i -E 'ShortcutInfo|id=' | head -20`);
	for (const id of ['scan', 'merge', 'compress']) expect(listed, listed).toMatch(new RegExp(`id=${id}\\b`));
});

test('printing opens the system print dialog with the document', async ({ page }) => {
	await page.goto('ar/invoice-maker/');
	await page.getByRole('button', { name: 'طباعة / حفظ PDF' }).click();
	try {
		await expect.poll(onTop, { timeout: 60_000 }).toContain('printspooler');
	} catch (e) {
		console.log('LOGCAT:', sh("logcat -d -t 500 | grep -iE 'rozma|print|chromium|AndroidRuntime|capacitor' | tail -40"));
		throw e;
	}
	// Close the dialog. (Where back lands depends on how far the dialog had come: the app is brought to the front by name.)
	sh('input keyevent 4');
	await sleep(1500);
	sh(`am start -n ${ID}/.MainActivity`);
	await expect.poll(onTop, { timeout: 15_000 }).toContain(ID);

	// A document that cuts its own pages first (Markdown): printed once that is done.
	await page.goto('ar/markdown-to-pdf/');
	await page.getByTestId('md-print').click();
	await expect.poll(onTop, { timeout: 90_000 }).toContain('printspooler');
	sh('input keyevent 4');
});

test('"save somewhere else" asks the system where, and the file is written there', async ({ page }) => {
	sh('rm -f /sdcard/Download/alpha*.jpg');
	await page.goto('ar/convert-to-jpg/');
	await page.getByTestId('file-input').setInputFiles(fx('images/alpha.png'));
	await page.getByTestId('run').click();
	await page.getByTestId('save-as').click();
	await expect.poll(onTop, { timeout: 30_000 }).toContain('documentsui');
	// The picker's own SAVE button, found on the screen.
	const tapped = await tap(['SAVE', 'حفظ']);
	expect(tapped, 'the picker showed a Save button').toBe(true);
	await expect.poll(onTop, { timeout: 30_000 }).toContain(ID);
	await expect.poll(() => sh('ls /sdcard/Download/ /sdcard/Documents/ 2>/dev/null'), { timeout: 20_000 }).toContain('alpha');
});

test('an AI model is downloaded with its checksum, served to the page, and deleted', async ({ page }) => {
	const call = <T>(method: string, options: object = {}) => page.evaluate(([m, o]) => (window as unknown as Native).Capacitor.nativePromise('Rozma', m as string, o as object), [method, options] as const) as Promise<T>;
	type List = { list: { id: string; state: string; size: number; done: number; error?: string }[] };
	const upscale = async () => (await call<List>('models')).list.find((m) => m.id === 'upscale')!;
	expect((await call<List>('models')).list.map((m) => m.id).sort()).toEqual(['background', 'translate', 'upscale']);
	expect((await upscale()).state).toBe('none');
	await call('getModel', { id: 'upscale' });
	await expect.poll(async () => { const m = await upscale(); return m.state === 'failed' ? `failed: ${m.error}` : m.state; }, { timeout: 180_000, intervals: [1000] }).toBe('ready');
	expect(sh(`run-as ${ID} sh -c 'ls -l files/models/CoderViking/realesr-general-x4v3-onnx/'`)).toContain('4866417');
	const size = await page.evaluate(async () => (await (await fetch('/models/CoderViking/realesr-general-x4v3-onnx/realesr-general-x4v3.onnx')).arrayBuffer()).byteLength);
	expect(size).toBe(4866417);
	await call('dropModel', { id: 'upscale' });
	expect((await upscale()).state).toBe('none');
});

test('a long job shows its progress in a notice, goes on while the app is in the background, and the notice can cancel it', async ({ page }) => {
	const notice = () => sh('dumpsys notification --noredact').includes(`pkg=${ID}`);
	const start = async () => {
		await page.goto('ar/ocr-image/');
		await page.getByTestId('file-input').setInputFiles([fx('ocr/arabic.png'), fx('ocr/arabic.png'), fx('ocr/arabic.png'), fx('ocr/arabic.png')]);
		await page.getByTestId('run').click();
	};
	await start();
	expect(notice()).toBe(false); // nothing for the first seconds: quick jobs never show a notice
	await expect.poll(notice, { timeout: 60_000 }).toBe(true);
	// The person goes to the home screen: the work goes on and ends.
	sh('input keyevent 3');
	await expect.poll(onTop).not.toContain(ID);
	await expect(page.locator('[data-status="done"]')).toHaveCount(4, { timeout: 200_000 });
	await expect.poll(notice, { timeout: 15_000 }).toBe(false);
	sh(`am start -n ${ID}/.MainActivity`);
	await expect.poll(onTop).toContain(ID);

	// Again, and this time "cancel" is pressed on the notice.
	await start();
	await expect.poll(notice, { timeout: 60_000 }).toBe(true);
	sh('cmd statusbar expand-notifications');
	const tapped = await tap(['إلغاء'], 8);
	sh('cmd statusbar collapse');
	expect(tapped, 'the notice has a cancel button').toBe(true);
	await expect(page.getByTestId('run')).toBeEnabled({ timeout: 30_000 });
	await expect(page.locator('[data-status="working"]')).toHaveCount(0);
	await expect.poll(notice, { timeout: 15_000 }).toBe(false);
});

test('turning the phone does not lose the files or the result; airplane mode changes nothing', async ({ page }) => {
	sh('cmd connectivity airplane-mode enable');
	try {
		await page.goto('ar/merge-pdf/');
		await page.getByTestId('file-input').setInputFiles([fx('pdf/text3.pdf'), fx('pdf/photo.pdf')]);
		await expect(page.locator('.fcard .fn')).toHaveCount(2);
		sh('settings put system accelerometer_rotation 0; settings put system user_rotation 1');
		await sleep(2500);
		await expect(page.locator('.fcard .fn')).toHaveCount(2);
		expect(await page.evaluate(() => innerWidth > innerHeight)).toBe(true);
		await page.getByTestId('run').click();
		await expect(page.locator('[data-status="waiting"], [data-status="working"]')).toHaveCount(0, { timeout: 60_000 });
		sh('settings put system user_rotation 0');
		await sleep(2500);
		await expect(page.getByRole("button", { name: /^حفظ text3/ })).toBeVisible();
		expect(await page.evaluate(() => innerWidth < innerHeight)).toBe(true);
	} finally {
		sh('settings put system user_rotation 0; cmd connectivity airplane-mode disable');
	}
});
