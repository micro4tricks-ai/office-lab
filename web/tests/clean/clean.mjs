/**
 * The life of the program on a machine that never had it: install, update, uninstall, with the
 * places a real installation uses (not a test folder). Run by .github/workflows/clean.yml on
 * fresh Windows and Ubuntu machines; "use, offline" is the tool tests run against the installed
 * program between these steps.
 *   node tests/clean/clean.mjs install | update | uninstall
 * Needs apps/desktop/dist (this version) and apps/desktop/dist-next (the same, numbered 9.0.0).
 */
import { _electron } from 'playwright';
import { execFileSync, spawnSync } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import { appendFileSync, copyFileSync, createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const WIN = process.platform === 'win32';
const desktop = resolve(import.meta.dirname, '../../../apps/desktop');
const OLD = JSON.parse(readFileSync(join(desktop, 'package.json'), 'utf8')).version;
const NEXT = '9.0.0';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (...a) => console.log('[clean]', ...a);
const fail = (why) => {
	console.error(`[clean] FAILED: ${why}`);
	process.exit(1);
};
async function until(what, test, seconds = 120) {
	for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(1000)) if (await test()) return say('ok:', what);
	fail(`${what} (waited ${seconds} s)`);
}
const reg = (...args) => spawnSync('reg', args, { encoding: 'utf8' });
const has = (key) => reg('query', key).status === 0;

// ---- where things are

const local = process.env.LOCALAPPDATA ?? '';
const roaming = process.env.APPDATA ?? '';
const winDir = () => [join(local, 'Programs', 'Rozma'), ...(existsSync(join(local, 'Programs')) ? readdirSync(join(local, 'Programs')).map((d) => join(local, 'Programs', d)) : [])].find((d) => existsSync(join(d, 'Rozma.exe')));
const shortcut = join(roaming, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Rozma.lnk');
const userData = WIN ? join(roaming, 'Rozma') : join(homedir(), '.config', 'Rozma');
const MENU = 'HKCU\\Software\\Classes\\SystemFileAssociations\\.pdf\\shell\\Rozma.merge';
const listed = () => /Rozma/i.test(reg('query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall', '/s', '/f', 'Rozma', '/d').stdout ?? '');
const appImages = join(homedir(), 'Applications');
const appImage = (v) => join(appImages, `rozma-${v}-linux-x86_64.AppImage`);
const running = () => (WIN ? /Rozma\.exe/i.test(spawnSync('tasklist', ['/FI', 'IMAGENAME eq Rozma.exe'], { encoding: 'utf8' }).stdout) : spawnSync('pgrep', ['-f', `rozma-${NEXT}-linux-x86_64.AppImage`], { encoding: 'utf8' }).status === 0);
const stopAll = () => (WIN ? spawnSync('taskkill', ['/IM', 'Rozma.exe', '/F', '/T']) : spawnSync('pkill', ['-f', 'linux-x86_64.AppImage|/tmp/.mount_rozma']));
const versionOf = (exe) => spawnSync('powershell', ['-NoProfile', '-Command', `(Get-Item '${exe}').VersionInfo.ProductVersion`], { encoding: 'utf8' }).stdout.trim();

async function open(exe, env, work) {
	const app = await _electron.launch({ executablePath: exe, args: WIN ? [] : ['--no-sandbox'], env: { ...process.env, ...env } });
	// What the program itself says, for when a step fails.
	for (const out of [app.process().stdout, app.process().stderr]) out?.on('data', (d) => String(d).split('\n').filter((l) => /office-lab|rror/.test(l)).forEach((l) => say('app:', l.slice(0, 300))));
	const page = await app.firstWindow();
	await page.waitForURL(/\/ar\//);
	let closed = false;
	app.on('close', () => (closed = true));
	try {
		return await work(page, app, () => closed);
	} finally {
		if (!closed) await app.close().catch(() => {});
	}
}

// ---- the steps

async function install() {
	if (WIN) {
		if (winDir() || existsSync(userData)) fail('this machine already has the program');
		execFileSync(join(desktop, 'dist', `rozma-${OLD}-windows-setup.exe`), ['/S']);
		await until('the program is in its folder', () => !!winDir(), 60);
		if (!existsSync(shortcut)) fail('no Start menu shortcut');
		if (!listed()) fail('not listed among the installed programs');
		say('installed in', winDir(), 'version', versionOf(join(winDir(), 'Rozma.exe')));
		if (process.env.GITHUB_ENV) appendFileSync(process.env.GITHUB_ENV, `APP_EXECUTABLE=${join(winDir(), 'Rozma.exe')}\n`);
	} else {
		// The .deb is installed by the workflow (it needs the administrator); here the AppImage is put where a person keeps one.
		mkdirSync(appImages, { recursive: true });
		copyFileSync(join(desktop, 'dist', `rozma-${OLD}-linux-x86_64.AppImage`), appImage(OLD));
		execFileSync('chmod', ['+x', appImage(OLD)]);
		say('AppImage placed at', appImage(OLD));
	}
}

async function update() {
	const exe = WIN ? join(winDir(), 'Rozma.exe') : appImage(OLD);
	const file = WIN ? `rozma-${NEXT}-windows-setup.exe` : `rozma-${NEXT}-linux-x86_64.AppImage`;
	const next = join(desktop, 'dist-next');
	// A key made for this run signs the list, with the same script a release uses.
	const key = generateKeyPairSync('ed25519');
	execFileSync(process.execPath, [join(desktop, 'sign-release.mjs'), next, file], { env: { ...process.env, UPDATE_SIGNING_KEY: key.privateKey.export({ type: 'pkcs8', format: 'pem' }) } });
	const feed = createServer((req, res) => {
		const at = `http://127.0.0.1:${feed.address().port}`;
		const name = decodeURIComponent((req.url ?? '').slice(1));
		if (name === 'latest') return res.writeHead(200).end(JSON.stringify({ tag_name: `v${NEXT}`, assets: [file, 'SHA256SUMS.txt', 'SHA256SUMS.txt.sig'].map((n) => ({ name: n, size: statSync(join(next, n)).size, browser_download_url: `${at}/${n}` })) }));
		if (![file, 'SHA256SUMS.txt', 'SHA256SUMS.txt.sig'].includes(name)) return res.writeHead(404).end();
		res.writeHead(200, { 'content-length': statSync(join(next, name)).size });
		createReadStream(join(next, name)).pipe(res);
	});
	await new Promise((r) => feed.listen(0, '127.0.0.1', r));
	const env = { OFFICE_LAB_UPDATES: `http://127.0.0.1:${feed.address().port}`, OFFICE_LAB_UPDATE_KEY: key.publicKey.export({ type: 'spki', format: 'der' }).toString('base64') };

	await open(exe, env, async (page, _app, closed) => {
		// Things of the person's that an update must keep.
		await page.evaluate(() => localStorage.setItem('clean-check', 'kept'));
		if (WIN) {
			await page.evaluate(() => fetch('/api/menu/on/ar', { method: 'POST' }));
			if (!has(MENU)) fail('the right-click actions were not written');
		}
		await page.evaluate(() => fetch('/api/update/check', { method: 'POST' }));
		await page.goto('app://office-lab/ar/settings/');
		const card = page.getByTestId('update');
		await card.getByRole('button', { name: 'تنزيل التحديث' }).click({ timeout: 30_000 });
		await card.getByRole('button', { name: 'ثبّت الآن' }).click({ timeout: 300_000 });
		for (let i = 0; i < 60 && !closed(); i++) await sleep(1000);
		if (!closed()) {
			say('still open; the update says', await page.evaluate(async () => JSON.stringify(await (await fetch('/api/update')).json())).catch((e) => e.message));
			if (!WIN) say('in the folder:', readdirSync(appImages).join(', '));
			if (!WIN) say(spawnSync('sh', ['-c', 'ps -eo pid,ppid,etime,args | grep -i -E "rozma|AppImage" | grep -v grep | cut -c1-200'], { encoding: 'utf8' }).stdout);
			fail('the old version did not close');
		}
	});
	if (WIN) {
		await until(`the installed program is version ${NEXT}`, () => versionOf(exe).startsWith(NEXT), 240);
		await until('the new version opened by itself', running, 120);
	} else {
		await until('the new AppImage took the place of the old one', () => existsSync(appImage(NEXT)) && !existsSync(appImage(OLD)), 60);
		await until('the new version opened by itself', running, 60);
	}
	await sleep(5000);
	stopAll();
	await sleep(3000);
	await open(WIN ? exe : appImage(NEXT), { OFFICE_LAB_UPDATES: 'off' }, async (page) => {
		const now = await page.evaluate(async () => ({ version: (await (await fetch('/api/update')).json()).current, kept: localStorage.getItem('clean-check'), menu: await (await fetch('/api/menu')).json() }));
		say('after the update:', JSON.stringify(now));
		if (now.version !== NEXT) fail(`the program says version ${now.version}`);
		if (now.kept !== 'kept') fail('the person\'s settings did not survive the update');
		if (WIN && !now.menu.on) fail('the right-click actions did not survive the update');
	});
	feed.close();
	if (existsSync(join(userData, 'update'))) fail('the downloaded installer was left behind');
}

async function uninstall() {
	if (!WIN) {
		// (apt removes the .deb in the workflow.) An AppImage is one file: deleting it is the uninstall.
		for (const f of readdirSync(appImages)) say('AppImage still there, as expected until deleted:', f);
		return;
	}
	const dir = winDir();
	const un = readdirSync(dir).find((f) => /^Uninstall .*\.exe$/i.test(f));
	if (!un) fail('no uninstaller');
	execFileSync(join(dir, un), ['/S']);
	await until('the program folder is gone', () => !existsSync(dir), 120);
	await sleep(3000);
	const left = [
		existsSync(shortcut) && 'the Start menu shortcut',
		listed() && 'the entry among installed programs',
		has(MENU) && 'the right-click actions',
		has('HKCU\\Software\\Classes\\Applications\\Rozma.exe') && 'the "Open with" entry',
		existsSync(userData) && `the settings folder ${userData}`,
		existsSync(join(local, 'rozma-updater')) && 'an updater folder'
	].filter(Boolean);
	if (left.length) fail(`left after uninstalling: ${left.join('; ')}`);
	say('nothing left after uninstalling');
}

await { install, update, uninstall }[process.argv[2]]?.();
