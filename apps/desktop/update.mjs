/**
 * New versions, from the project's releases on GitHub. The app asks one address for the number of
 * the latest release and sends nothing about the person or the computer (no id, no version, no
 * statistics). Nothing is downloaded or installed before the person says so, and the daily look
 * can be switched off in Settings. A downloaded installer is run only when its SHA-256 is the one
 * the release states.
 */
import { app, net, shell } from 'electron';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createWriteStream, readFileSync, writeFileSync } from 'node:fs';
import { chmod, copyFile, mkdir, rename, rm } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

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
	if (WIN) return app.isPackaged && !process.env.PORTABLE_EXECUTABLE_FILE ? 'install' : 'page';
	if (process.platform === 'linux') return process.env.APPIMAGE ? 'install' : 'page';
	return 'none';
}
const WANTED = WIN ? /^rozma-[\d.]+-windows-setup\.exe$/ : /^rozma-[\d.]+-linux-x86_64\.AppImage$/;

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

/** The SHA-256 the release states for a file: from its SHA256SUMS list, else from GitHub's own record of the file. */
async function stated(release, asset) {
	const list = release.assets.find((a) => /^SHA256SUMS(\.txt)?$/i.test(a.name));
	if (list && String(list.browser_download_url).startsWith(FILES)) {
		const text = await (await get(list.browser_download_url)).text();
		for (const line of text.split(/\r?\n/)) {
			const m = /^([0-9a-f]{64})\s+\*?(.+)$/i.exec(line.trim());
			if (m && basename(m[2]) === asset.name) return m[1].toLowerCase();
		}
	}
	return /^sha256:([0-9a-f]{64})$/i.exec(asset.digest ?? '')?.[1].toLowerCase() ?? '';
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
			const asset = kind() === 'install' && Array.isArray(release.assets) ? release.assets.find((a) => WANTED.test(a.name) && String(a.browser_download_url).startsWith(FILES)) : null;
			if (asset) {
				const sha256 = await stated(release, asset).catch(() => '');
				if (sha256) found = { url: asset.browser_download_url, name: asset.name, size: Number(asset.size) || 0, sha256 };
			}
			Object.assign(now, { state: 'available', version: numbers(release.tag_name).join('.'), done: 0, total: found?.size ?? 0 });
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
	if (now.state !== 'ready' || !file) return false;
	if (WIN) {
		// The installer the project's own releases carry: silent, as an update, and the app is started again.
		spawn(file, ['--updated', '/S', '--force-run'], { detached: true, stdio: 'ignore' }).unref();
		app.quit();
		return true;
	}
	const old = process.env.APPIMAGE;
	// A file named like a release takes the new release's name; one the person renamed keeps its name.
	const next = WANTED.test(basename(old)) ? join(dirname(old), basename(file)) : old;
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
	// Started once this copy has gone, or it would only be told "already running".
	app.once('quit', () => spawn('/bin/sh', ['-c', 'sleep 1; exec "$0"', next], { detached: true, stdio: 'ignore', env: { ...process.env, APPIMAGE: next } }).unref());
	app.quit();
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
