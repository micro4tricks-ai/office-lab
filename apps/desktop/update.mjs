/**
 * New versions, from the project's releases on GitHub. The app asks one address for the number of
 * the latest release and sends nothing about the person or the computer (no id, no version, no
 * statistics). Nothing is downloaded or installed before the person says so, and the daily look
 * can be switched off in Settings. A downloaded installer is run only when its SHA-256 is in the
 * release's SHA256SUMS.txt AND that list carries the project's signature (Ed25519; the public half
 * is below, the private half is never in the repository). A release without a good signature is
 * only announced, with a link to the download page.
 */
import { app, net, shell } from 'electron';
import { spawn } from 'node:child_process';
import { createHash, createPublicKey, verify } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { chmod, copyFile, mkdir, rename, rm } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { cancel } from './run.mjs';

const REPO = 'micro4tricks-ai/office-lab';
const PAGE = `https://github.com/${REPO}/releases/latest`;
const WIN = process.platform === 'win32';
const DAY = 20 * 3600_000;

/** Tests give a feed on this computer; "off" means the app never looks by itself. Nothing else is accepted. */
const asked = process.env.OFFICE_LAB_UPDATES ?? '';
const FEED = /^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(asked) ? asked : '';
const LATEST = FEED ? `${FEED}/latest` : `https://api.github.com/repos/${REPO}/releases/latest`;
const FILES = FEED ? `${FEED}/` : `https://github.com/${REPO}/releases/download/`;

/**
 * How this copy can be renewed: the Windows installer and the AppImage replace themselves; the
 * portable file and the .deb package cannot (no rights, or no fixed place), so the page is shown.
 */
function kind() {
	if (!app.isPackaged && !FEED) return 'none';
	if (FEED && process.env.OFFICE_LAB_UPDATE_AS === 'install') return 'install'; // tests, up to the moment of installing
	if (WIN) return app.isPackaged && !process.env.PORTABLE_EXECUTABLE_FILE ? 'install' : 'page';
	if (process.platform === 'linux') return process.env.APPIMAGE ? 'install' : 'page';
	return 'none';
}
/** A release's file for this copy has exactly this name: an older signed list cannot stand in for a newer version. */
const wanted = (version) => (WIN ? `rozma-${version}-windows-setup.exe` : `rozma-${version}-linux-x86_64.AppImage`);
const NAMED = WIN ? /^rozma-[\d.]+-windows-setup\.exe$/ : /^rozma-[\d.]+-linux-x86_64\.AppImage$/;

/** The project's public key for releases. Tests with a feed on this computer may give their own. */
const KEY = (FEED && process.env.OFFICE_LAB_UPDATE_KEY) || 'MCowBQYDK2VwAyEAT0yidfTyGu9iwEsRB5344fd/uMIMosFhK9kAmINzMxg=';
function signedByUs(bytes, signature) {
	try {
		return verify(null, bytes, createPublicKey({ key: Buffer.from(KEY, 'base64'), format: 'der', type: 'spki' }), Buffer.from(String(signature).trim(), 'base64'));
	} catch {
		return false;
	}
}

const memory = () => join(app.getPath('userData'), 'update.json');
const folder = () => join(app.getPath('userData'), 'update');
function saved() {
	try {
		const m = JSON.parse(readFileSync(memory(), 'utf8'));
		return { auto: m.auto !== false, last: Number(m.last) || 0 };
	} catch {
		return { auto: true, last: 0 };
	}
}
function keep(change) {
	try {
		writeFileSync(memory(), JSON.stringify({ ...saved(), ...change }));
	} catch {
		/* a full disk: asked again next time */
	}
}

/** 'idle' | 'checking' | 'none' | 'available' | 'downloading' | 'ready' | 'failed' */
const now = { state: 'idle', version: '', done: 0, total: 0, error: '' };
let found = null; // { url, name, size, sha256 }
let file = '';
let stop = null;

/** "v1.2.10" → [1, 2, 10]; anything else → null. */
export const numbers = (v) => (/^v?(\d{1,5})\.(\d{1,5})\.(\d{1,5})$/.exec(String(v).trim())?.slice(1).map(Number) ?? null);
export function newer(a, b) {
	const [x, y] = [numbers(a), numbers(b)];
	if (!x || !y) return false;
	for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
	return false;
}

/** The same plain name from every copy: not the version, not the system. */
const get = (url, signal) => net.fetch(url, { signal, headers: { accept: 'application/vnd.github+json, */*', 'user-agent': 'Rozma' }, credentials: 'omit', cache: 'no-store' });

/** The SHA-256 of a file from the release's signed list; '' when the list, its signature or the line is missing or wrong. */
async function stated(release, name) {
	const one = (n) => release.assets.find((a) => a.name === n && String(a.browser_download_url).startsWith(FILES));
	const [list, sig] = [one('SHA256SUMS.txt'), one('SHA256SUMS.txt.sig')];
	if (!list || !sig) return '';
	const read = async (a) => {
		const res = await get(a.browser_download_url, AbortSignal.timeout(20_000));
		if (!res.ok) throw new Error(`status ${res.status}`);
		return Buffer.from(await res.arrayBuffer());
	};
	const bytes = await read(list);
	if (bytes.length > 100_000 || !signedByUs(bytes, (await read(sig)).toString('latin1'))) return '';
	for (const line of bytes.toString('utf8').split(/\r?\n/)) {
		const m = /^([0-9a-f]{64})\s+\*?(.+)$/i.exec(line.trim());
		if (m && m[2] === name) return m[1].toLowerCase();
	}
	return '';
}

let looking = null;
/** Asks for the latest release. `quiet`: the app's own daily look, which never shows a failure. */
export function check(quiet = false) {
	if (kind() === 'none') return Promise.resolve();
	if (now.state === 'downloading' || now.state === 'ready') return Promise.resolve();
	looking ??= (async () => {
		const before = { ...now };
		Object.assign(now, { state: 'checking', error: '' });
		try {
			const res = await get(LATEST, AbortSignal.timeout(20_000));
			// No release published yet is an answer, not a failure.
			if (res.status === 404) return void Object.assign(now, { state: 'none', version: '' });
			if (!res.ok) throw new Error(`status ${res.status}`);
			const release = await res.json();
			keep({ last: Date.now() });
			if (!newer(release.tag_name, app.getVersion())) return void Object.assign(now, { state: 'none', version: '' });
			found = null;
			const version = numbers(release.tag_name).join('.');
			const asset = kind() === 'install' && Array.isArray(release.assets) ? release.assets.find((a) => a.name === wanted(version) && String(a.browser_download_url).startsWith(FILES)) : null;
			if (asset) {
				const sha256 = await stated(release, asset.name).catch(() => '');
				if (sha256) found = { url: asset.browser_download_url, name: asset.name, size: Number(asset.size) || 0, sha256 };
			}
			Object.assign(now, { state: 'available', version, done: 0, total: found?.size ?? 0 });
		} catch (e) {
			if (quiet) Object.assign(now, before.state === 'available' ? before : { state: 'idle' });
			else Object.assign(now, { state: 'failed', error: 'network' });
			if (!quiet) console.warn('[office-lab] update:', e?.message);
		} finally {
			looking = null;
		}
	})();
	return looking;
}

/** Downloads the installer the person asked for, and keeps it only when its checksum is right. */
async function download() {
	if (now.state !== 'available' || !found) return false;
	const { url, name, sha256, size } = found;
	const ac = new AbortController();
	stop = () => ac.abort();
	Object.assign(now, { state: 'downloading', done: 0, total: size, error: '' });
	const part = join(folder(), `${name}.part`);
	try {
		await rm(folder(), { recursive: true, force: true });
		await mkdir(folder(), { recursive: true });
		const res = await get(url, ac.signal);
		if (!res.ok || !res.body) throw Object.assign(new Error(`status ${res.status}`), { code: 'network' });
		const hash = createHash('sha256');
		const out = createWriteStream(part);
		const done = new Promise((ok, no) => out.on('finish', ok).on('error', no));
		for await (const piece of res.body) {
			hash.update(piece);
			now.done += piece.length;
			if (!out.write(piece)) await new Promise((r) => out.once('drain', r));
		}
		out.end();
		await done;
		if (hash.digest('hex') !== sha256) throw Object.assign(new Error('checksum'), { code: 'checksum' });
		file = join(folder(), name);
		await rename(part, file);
		if (!WIN) await chmod(file, 0o755);
		Object.assign(now, { state: 'ready' });
	} catch (e) {
		await rm(folder(), { recursive: true, force: true }).catch(() => {});
		if (ac.signal.aborted) Object.assign(now, { state: 'available', done: 0 });
		else Object.assign(now, { state: 'failed', error: e.code === 'checksum' ? 'checksum' : e.code === 'ENOSPC' ? 'space' : 'network' });
	} finally {
		stop = null;
	}
	return true;
}

/** Closes the app and puts the new version in its place; it then opens by itself. */
async function install() {
	if (now.state !== 'ready' || !file || !found) return false;
	// The file waited on the disk: it is run only if it is still the one that was checked.
	const hash = createHash('sha256');
	try {
		for await (const piece of createReadStream(file)) hash.update(piece);
	} catch {
		/* gone: the comparison below fails */
	}
	if (hash.digest('hex') !== found.sha256) {
		await rm(folder(), { recursive: true, force: true }).catch(() => {});
		Object.assign(now, { state: 'failed', error: 'checksum' });
		return false;
	}
	if (WIN) {
		// The installer the project's own releases carry: silent, as an update, and the app is started again.
		spawn(file, ['--updated', '/S', '--force-run'], { detached: true, stdio: 'ignore' }).unref();
		app.quit();
		return true;
	}
	const old = process.env.APPIMAGE;
	// A file named like a release takes the new release's name; one the person renamed keeps its name.
	const next = NAMED.test(basename(old)) ? join(dirname(old), basename(file)) : old;
	const fresh = `${next}.new`;
	try {
		await copyFile(file, fresh);
		await chmod(fresh, 0o755);
		await rename(fresh, next);
		if (next !== old) await rm(old, { force: true });
	} catch (e) {
		await rm(fresh, { force: true }).catch(() => {});
		console.warn('[office-lab] update:', e?.code);
		Object.assign(now, { state: 'failed', error: 'write' });
		return false;
	}
	await rm(folder(), { recursive: true, force: true }).catch(() => {});
	// (Where the system's rules made the person start it with --no-sandbox, it starts that way again.)
	const again = process.argv.includes('--no-sandbox') ? ['--no-sandbox'] : [];
	// Nothing of the old copy goes along (its folder, the places it was unpacked to), or the old one could not finish closing.
	const env = { ...process.env, APPIMAGE: next };
	for (const name of ['APPDIR', 'ARGV0', 'OWD', 'LD_LIBRARY_PATH', 'GSETTINGS_SCHEMA_DIR', 'CHROME_DESKTOP']) delete env[name];
	// The new copy waits a moment, so this one has gone and does not answer "already running".
	// An AppImage stays "in use" while any program holds what it was started with: the new copy lets go of all that first.
	const letGo = 'for f in /proc/$$/fd/*; do n=${f##*/}; if [ "$n" -gt 2 ]; then eval "exec $n>&-" 2>/dev/null; fi; done; ';
	const bash = existsSync('/bin/bash');
	spawn(bash ? '/bin/bash' : '/bin/sh', ['-c', `${bash ? letGo : ''}sleep 2; exec "$0" "$@"`, next, ...again], { detached: true, stdio: 'ignore', cwd: dirname(next), env }).unref();
	cancel(); // a helper program at work is stopped, as on any quit
	app.exit(0); // not quit(): nothing is asked of the windows, and nothing can keep this copy open
	return true;
}

/** At start: an installer left from before is cleared, and once a day, if not switched off, the app looks for a new version. */
export function startUpdates() {
	if (kind() === 'none') return;
	rm(folder(), { recursive: true, force: true }).catch(() => {});
	if (asked === 'off') return;
	const { auto, last } = saved();
	if (auto && Date.now() - last > (FEED ? 0 : DAY)) setTimeout(() => check(true), FEED ? 300 : 15_000).unref();
}

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** → a Response, or null when the address is not one of these. */
export async function answerUpdate(req, path) {
	const [what, a, b] = path.split('/');
	if (what !== 'update') return null;
	const post = req.method === 'POST';
	if (!a && req.method === 'GET') return json({ ...now, can: now.state === 'available' && !found ? 'page' : kind(), auto: saved().auto, current: app.getVersion() });
	if (!post || kind() === 'none') return json({}, 404);
	if (a === 'auto' && (b === 'on' || b === 'off')) return keep({ auto: b === 'on' }), json({ ok: true });
	if (a === 'check') return await check(), json({ ok: true });
	if (a === 'get') return void download(), json({ ok: true });
	if (a === 'stop') return stop?.(), json({ ok: true });
	if (a === 'install') return json({ ok: await install() });
	if (a === 'page') return FEED || shell.openExternal(PAGE), json({ ok: true });
	return json({}, 404);
}
