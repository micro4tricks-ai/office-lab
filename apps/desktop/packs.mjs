/**
 * Engine packs: free programs some tools need (LibreOffice, calibre...). One already on the computer
 * is used; otherwise the person can download the pack from inside the app. Fixed versions and
 * checksums are in packs.json; nothing is unpacked before its checksum is right. No administrator.
 */
import { net } from 'electron';
import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { chmod, readFile, rename, rm, statfs, writeFile } from 'node:fs/promises';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PACKS = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'packs.json'), 'utf8'));
const WIN = process.platform === 'win32';
const OS = WIN ? 'win32' : 'linux';
const supported = (WIN || process.platform === 'linux') && process.arch === 'x64';

let root = '';
/** id → what is going on with it now: { state, done, total, stop }. */
const busy = new Map();
/** id → { exe, env, source } or null, asked once. */
const found = new Map();

const folder = (id) => join(root, `${id}-${PACKS[id].version}`);
const gone = (path) => rm(path, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });

export async function start(dir) {
	root = dir;
	mkdirSync(join(root, 'downloads'), { recursive: true });
	// Left by a crash, or an older version of a pack.
	const wanted = new Set(['downloads', ...Object.keys(PACKS).map((id) => `${id}-${PACKS[id].version}`)]);
	for (const name of readdirSync(root)) if (!wanted.has(name)) gone(join(root, name)).catch(() => {});
}

// ---- finding the programs

/** First existing path; one * stands for a folder name (the newest wins). */
function first(paths) {
	for (const p of paths) {
		if (!p.includes('*')) {
			if (existsSync(p)) return p;
			continue;
		}
		const [before, after] = p.split('*');
		const base = dirname(`${before}x`);
		const start = before.slice(base.length + 1);
		try {
			const hit = readdirSync(base)
				.filter((n) => n.startsWith(start))
				.sort()
				.reverse()
				.map((n) => join(base, n + after))
				.find((f) => existsSync(f));
			if (hit) return hit;
		} catch {
			/* no such folder */
		}
	}
	return null;
}
/** On PATH, as an absolute path (never from the current folder). Snap programs cannot read our files. */
const onPath = (name) => first((process.env.PATH ?? '').split(delimiter).filter((d) => d && !d.startsWith('.') && !d.includes('/snap/')).map((d) => join(d, WIN ? `${name}.exe` : name)));
const programs = [process.env.ProgramFiles, process.env['ProgramFiles(x86)']].filter(Boolean);
const inPrograms = (...rest) => programs.map((p) => join(p, ...rest));

const says = (exe, args, env) =>
	new Promise((done) => execFile(exe, args, { timeout: 20_000, windowsHide: true, maxBuffer: 1 << 24, env: { ...process.env, ...env } }, (e, out, err) => done(e && !out ? '' : `${out}${err}`)));

const libs = (dir) => ({ LD_LIBRARY_PATH: [dir, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':') });
/** Where each pack's programs are: on the computer, and in the unpacked folder. `ok` refuses a copy that cannot do the job. */
const WHERE = {
	office: {
		system: () => ({ soffice: WIN ? first(inPrograms('LibreOffice', 'program', 'soffice.com')) : (onPath('soffice') ?? onPath('libreoffice') ?? first(['/opt/libreoffice*/program/soffice'])) }),
		pack: (d) => ({ soffice: WIN ? first([join(d, 'program', 'soffice.com')]) : first([join(d, 'opt', 'libreoffice*', 'program', 'soffice')]) }),
		ok: async (x) => /LibreOffice (\d+)/.exec(await says(x.soffice, ['--version']))?.[1] >= 7
	},
	pdf: {
		system: () => ({ gs: WIN ? first(inPrograms('gs', 'gs*', 'bin', 'gswin64c.exe')) : onPath('gs'), qpdf: WIN ? (first(inPrograms('qpdf*', 'bin', 'qpdf.exe')) ?? onPath('qpdf')) : onPath('qpdf') }),
		pack: (d) => ({ gs: first([join(d, 'gs', ...(WIN ? ['bin', 'gswin64c.exe'] : ['usr', 'local', 'bin', 'gs']))]), qpdf: first(WIN ? [join(d, 'qpdf', 'qpdf*', 'bin', 'qpdf.exe')] : [join(d, 'qpdf', 'bin', 'qpdf')]) }),
		env: (d) => (WIN ? {} : libs([join(d, 'gs', 'usr', 'lib', 'x86_64-linux-gnu'), join(d, 'gs', 'lib', 'x86_64-linux-gnu'), join(d, 'qpdf', 'lib')].join(':'))),
		ok: async (x) => parseFloat(await says(x.gs, ['--version'])) >= 9.5 && /version 1[1-9]/.test(await says(x.qpdf, ['--version']))
	},
	// The Python packages must be these very versions: always our own copy.
	word: {
		system: () => ({ python: null }),
		pack: (d) => ({ python: first([join(d, 'python', ...(WIN ? ['python.exe'] : ['bin', 'python3']))]) })
	},
	docs: {
		system: () => ({ pandoc: first([...(WIN ? [join(process.env.LOCALAPPDATA ?? '', 'Pandoc', 'pandoc.exe'), ...inPrograms('Pandoc', 'pandoc.exe')] : [])]) ?? onPath('pandoc') }),
		pack: (d) => ({ pandoc: first([join(d, 'pandoc*', ...(WIN ? ['pandoc.exe'] : ['bin', 'pandoc']))]) }),
		ok: async (x) => /pandoc(\.exe)? (\d+)/.exec(await says(x.pandoc, ['--version']))?.[2] >= 3
	},
	books: {
		system: () => ({ ebook: first(WIN ? inPrograms('Calibre2', 'ebook-convert.exe') : ['/opt/calibre/ebook-convert']) ?? onPath('ebook-convert') }),
		pack: (d) => ({ ebook: first([WIN ? join(d, 'PFiles64', 'Calibre2', 'ebook-convert.exe') : join(d, 'ebook-convert')]) }),
		ok: async (x) => /calibre (\d+)/.exec(await says(x.ebook, ['--version']))?.[1] >= 6
	},
	media: {
		system: () => ({ ffmpeg: onPath('ffmpeg') }),
		pack: (d) => ({ ffmpeg: first([join(d, 'ffmpeg*', 'bin', WIN ? 'ffmpeg.exe' : 'ffmpeg')]) }),
		env: (d) => (WIN ? {} : libs(join(dirname(dirname(first([join(d, 'ffmpeg*', 'bin', 'ffmpeg')]) ?? d)), 'lib'))),
		ok: async (x) => {
			const all = await says(x.ffmpeg, ['-hide_banner', '-encoders']);
			return ['libx264', 'libvpx-vp9', 'libopus', 'libmp3lame'].every((c) => all.includes(c));
		}
	}
};
const whole = (x) => Object.values(x).every(Boolean);

/** The pack's programs, ready to run, or null. */
export async function locate(id) {
	if (!found.has(id)) {
		const w = WHERE[id];
		let hit = null;
		if (!process.env.OFFICE_LAB_ONLY_PACKS) {
			const x = w.system();
			if (whole(x) && (await w.ok(x))) hit = { exe: x, env: {}, source: 'system' };
		}
		if (!hit && existsSync(folder(id))) {
			const x = w.pack(folder(id));
			if (whole(x)) hit = { exe: x, env: w.env?.(folder(id)) ?? {}, source: 'pack' };
		}
		found.set(id, hit);
	}
	return found.get(id);
}

export async function list() {
	return Promise.all(
		Object.entries(PACKS).map(async ([id, p]) => {
			const files = p[OS]?.files ?? [];
			const now = busy.get(id);
			const here = now ? null : await locate(id);
			return {
				id,
				name: p.name,
				version: p.version,
				licence: p.licence,
				home: p.home,
				size: files.reduce((n, f) => n + f.size, 0),
				unpacked: (p[OS]?.unpacked ?? 0) * 1024 * 1024,
				state: here ? 'ready' : now ? now.state : supported ? 'none' : 'unsupported',
				source: here?.source,
				done: now?.done ?? 0,
				error: now?.error
			};
		})
	);
}

// ---- downloading and unpacking

const hashOf = (path) =>
	new Promise((done, fail) => {
		const h = createHash('sha256');
		createReadStream(path).on('data', (d) => h.update(d)).on('end', () => done(h.digest('hex'))).on('error', fail);
	});

// A server that says nothing for this long is given up, and the next one is asked.
const SILENCE = Number(process.env.OFFICE_LAB_PACK_SILENCE) || 30_000;

/** One file into downloads/; a broken-off download goes on from where it stopped, from another server when there is one. */
async function fetchFile(f, job) {
	const to = join(root, 'downloads', f.name);
	const before = job.done;
	// For tests: the same files from a folder (their checksums are checked all the same).
	const cache = process.env.OFFICE_LAB_PACK_FILES;
	if (cache && !existsSync(to)) {
		const { copyFile } = await import('node:fs/promises');
		const hit = readdirSync(cache, { recursive: true }).find((n) => !n.startsWith('engines') && !n.startsWith('x') && existsSync(join(cache, n)) && statSync(join(cache, n)).size === f.size);
		if (hit) await copyFile(join(cache, hit), to);
	}
	if (!existsSync(to) || statSync(to).size !== f.size) {
		const part = `${to}.part`;
		const urls = [f.url, ...(f.mirrors ?? [])];
		for (let tries = 0; ; tries++) {
			const have = existsSync(part) ? statSync(part).size : 0;
			job.done = before + have;
			if (have >= f.size) break;
			const quiet = new AbortController();
			let timer;
			const heard = () => {
				clearTimeout(timer);
				timer = setTimeout(() => quiet.abort(), SILENCE);
			};
			try {
				heard();
				const res = await net.fetch(urls[tries % urls.length], { signal: AbortSignal.any([job.stop.signal, quiet.signal]), headers: have ? { range: `bytes=${have}-` } : {} });
				if (!res.ok) throw new Error(`HTTP ${res.status}`);
				const go = res.status === 206;
				const length = Number(res.headers.get('content-length'));
				if (!go && length && length !== f.size) throw new Error(`${length} bytes instead of ${f.size}`);
				if (!go) job.done = before;
				const out = createWriteStream(part, { flags: go ? 'a' : 'w' });
				try {
					for await (const piece of res.body) {
						heard();
						if (!out.write(piece)) await new Promise((r) => out.once('drain', r));
						job.done += piece.length;
					}
				} finally {
					await new Promise((r) => out.end(r));
				}
				if (statSync(part).size < f.size) throw new Error('the download broke off');
				break;
			} catch (e) {
				if (job.stop.signal.aborted || tries >= 4 * urls.length) throw Object.assign(new Error(e.message), { why: 'network' });
				// The next server is asked at once; after a full round, wait a little.
				if ((tries + 1) % urls.length === 0) await new Promise((r) => setTimeout(r, 1500 * ((tries + 1) / urls.length)));
			} finally {
				clearTimeout(timer);
			}
		}
		await gone(to);
		await rename(part, to);
	}
	if ((await hashOf(to)) !== f.sha256) {
		await gone(to);
		throw Object.assign(new Error(`${f.name}: wrong checksum`), { why: 'checksum' });
	}
	job.done = before + f.size;
	return to;
}

const system32 = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32');
const tar = WIN ? join(system32, 'tar.exe') : (first(['/usr/bin/tar', '/bin/tar']) ?? 'tar');
function sh(exe, args, job, env = {}) {
	return new Promise((done, fail) => {
		const p = spawn(exe, args, { windowsHide: true, windowsVerbatimArguments: exe.endsWith('msiexec.exe'), stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, ...env }, signal: job.stop.signal });
		let err = '';
		p.stderr.on('data', (d) => (err = (err + d).slice(-2000)));
		p.on('error', fail);
		p.on('close', (code) => (code === 0 ? done() : fail(new Error(`${exe} ${code}: ${err}`))));
	});
}
const open = (file, to, job, ...more) => (mkdirSync(to, { recursive: true }), sh(tar, ['-xf', file, '-C', to, ...more], job));
/** Windows' own unpacking of an installer ("administrative install"): files only, nothing registered, no administrator. */
const openMsi = (file, to, job) => (mkdirSync(to, { recursive: true }), sh(join(system32, 'msiexec.exe'), ['/a', `"${file}"`, '/qn', `TARGETDIR="${to}"`], job));
/** A Debian package is an "ar" file; its data.tar holds the files. */
async function openDeb(file, to, job) {
	const b = await readFile(file);
	for (let i = 8; i + 60 <= b.length; ) {
		const name = b.toString('latin1', i, i + 16).trim().replace(/\/$/, '');
		const size = parseInt(b.toString('latin1', i + 48, i + 58), 10);
		if (name.startsWith('data.tar')) {
			const inner = join(dirname(file), name);
			await writeFile(inner, b.subarray(i + 60, i + 60 + size));
			return open(inner, to, job);
		}
		i += 60 + size + (size % 2);
	}
	throw new Error('no data in the package');
}

const UNPACK = {
	async office([file], to, job) {
		if (WIN) {
			await openMsi(file, to, job);
			await Promise.all([gone(join(to, 'help')), ...readdirSync(to).filter((n) => n.endsWith('.msi')).map((n) => gone(join(to, n)))]);
			return;
		}
		const debs = join(to, 'debs');
		await open(file, debs, job, '--strip-components=1');
		for (const n of readdirSync(join(debs, 'DEBS')).filter((n) => n.endsWith('.deb'))) await openDeb(join(debs, 'DEBS', n), to, job);
		await gone(debs);
	},
	async pdf([gs, qpdf, seven], to, job) {
		const tool = join(to, '7z');
		await open(qpdf, join(to, 'qpdf'), job).catch(async (e) => {
			if (WIN) throw e;
			// GNU tar does not open zip files: 7-Zip does, below.
		});
		if (WIN) {
			await openMsi(seven, tool, job);
			await sh(first([join(tool, 'Files', '7-Zip', '7z.exe'), join(tool, '7-Zip', '7z.exe'), join(tool, '*', '7-Zip', '7z.exe'), join(tool, '7z.exe')]), ['x', '-y', `-o${join(to, 'gs')}`, gs], job);
			await Promise.all(['vcredist_x64.exe', 'doc', 'examples', '$PLUGINSDIR'].map((n) => gone(join(to, 'gs', n))));
		} else {
			await open(seven, tool, job);
			const z = join(tool, '7zz');
			await open(gs, join(to, 'snap'), job);
			const image = first([join(to, 'snap', 'gs*', 'gs.snap')]) ?? join(to, 'snap', readdirSync(join(to, 'snap'))[0], readdirSync(join(to, 'snap', readdirSync(join(to, 'snap'))[0])).find((n) => n.endsWith('.snap')));
			// It warns about links that point outside (fontconfig's): not needed.
			await sh(z, ['x', '-y', `-o${join(to, 'gs')}`, image], job).catch(() => {});
			await sh(z, ['x', '-y', `-o${join(to, 'qpdf')}`, qpdf], job);
			await gone(join(to, 'snap'));
			await Promise.all([join(to, 'gs', 'usr', 'local', 'bin', 'gs'), join(to, 'qpdf', 'bin', 'qpdf')].map((f) => chmod(f, 0o755)));
		}
		await gone(tool);
	},
	async word([python, ...wheels], to, job) {
		await open(python, to, job);
		const exe = WHERE.word.pack(to).python;
		await sh(exe, ['-I', '-m', 'pip', 'install', '--no-index', '--no-deps', '--no-warn-script-location', '--disable-pip-version-check', ...wheels], job);
	},
	docs: ([file], to, job) => open(file, to, job),
	async books([file], to, job) {
		if (!WIN) return open(file, to, job);
		await openMsi(file, to, job);
		await Promise.all(readdirSync(to).filter((n) => n.endsWith('.msi')).map((n) => gone(join(to, n))));
	},
	media: ([file], to, job) => open(file, to, job)
};

/** Starts the download; `list` tells how it goes. */
export function install(id) {
	if (!Object.hasOwn(PACKS, id) || !supported) return false;
	if (busy.has(id) && busy.get(id).state !== 'failed') return true;
	const p = PACKS[id][OS];
	const job = { state: 'downloading', done: 0, stop: new AbortController() };
	busy.set(id, job);
	(async () => {
		const size = p.files.reduce((n, f) => n + f.size, 0);
		const disk = await statfs(root);
		if (disk.bavail * disk.bsize < size + p.unpacked * 1024 * 1024 + 200e6) throw Object.assign(new Error('disk full'), { why: 'space' });
		const files = [];
		for (const f of p.files) files.push(await fetchFile(f, job));
		job.state = 'unpacking';
		const draft = join(root, `new-${id}`);
		await gone(draft);
		mkdirSync(draft, { recursive: true });
		await UNPACK[id](files, draft, job);
		if (!whole(WHERE[id].pack(draft))) throw new Error('the programs are not where they should be');
		await gone(folder(id));
		// A virus scanner may still be reading the new files: try for a while.
		for (let i = 0; ; i++)
			try {
				await rename(draft, folder(id));
				break;
			} catch (e) {
				if (i === 20) throw e;
				await new Promise((r) => setTimeout(r, 500));
			}
		for (const f of files) await gone(f);
		found.delete(id);
		busy.delete(id);
	})().catch(async (e) => {
		await gone(join(root, `new-${id}`)).catch(() => {});
		if (job.stop.signal.aborted) return busy.delete(id);
		console.error(`[office-lab] pack ${id}:`, e);
		Object.assign(job, { state: 'failed', error: e.why ?? 'unpack' });
	});
	return true;
}

/** Stops a download, or deletes an unpacked pack (never a program that was on the computer before). */
export async function remove(id) {
	if (!Object.hasOwn(PACKS, id)) return false;
	busy.get(id)?.stop.abort();
	busy.delete(id);
	for (const f of PACKS[id][OS]?.files ?? []) await gone(join(root, 'downloads', `${f.name}.part`)).catch(() => {});
	await gone(folder(id));
	found.delete(id);
	return true;
}
