/**
 * What makes it a desktop program: windows that remember their size, files opened from the file
 * manager, results written straight into a folder, the taskbar's progress, and (Windows, only when
 * asked in Settings) the right-click actions.
 */
import { app, BrowserWindow, dialog, shell } from 'electron';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

const WIN = process.platform === 'win32';

// ---- windows

const memory = () => join(app.getPath('userData'), 'window.json');
export function lastBounds() {
	try {
		const b = JSON.parse(readFileSync(memory(), 'utf8'));
		if ([b.width, b.height].every((n) => Number.isInteger(n) && n >= 300 && n < 10_000)) return { width: b.width, height: b.height, maximized: b.maximized === true };
	} catch {
		/* the first time */
	}
	return { width: 1280, height: 800, maximized: false };
}
export function rememberBounds(win, asked) {
	// The inside is measured, without the frame. On a scaled screen it comes out a few pixels off what was
	// asked: that is not the person's doing, and kept, the window would grow a little at each start.
	let inside = asked;
	win.on('resize', () => {
		if (!win.isMaximized() && !win.isFullScreen() && !win.isMinimized()) {
			const now = win.getContentSize();
			inside = now.every((n, i) => Math.abs(n - asked[i]) < 7) ? asked : now;
		}
	});
	win.on('close', () => {
		const [width, height] = inside;
		try {
			writeFileSync(memory(), JSON.stringify({ width, height, maximized: win.isMaximized() }));
		} catch {
			/* a full disk must not keep the window open */
		}
	});
}

// ---- files from the file manager

/** token → paths. Only files the person opened can be read, and only through their token. */
const opened = new Map();
export function keepOpened(paths) {
	const token = randomUUID();
	opened.set(token, paths);
	if (opened.size > 20) opened.delete(opened.keys().next().value);
	return token;
}
const isFile = (p) => {
	try {
		return statSync(p).isFile();
	} catch {
		return false;
	}
};
/** What the command line asks for: files, and the tool of a right-click action. */
export function parseArgs(argv, cwd) {
	const files = [];
	let tool = '';
	for (const a of argv) {
		const t = /^--tool=([a-z0-9-]{2,40})$/.exec(a);
		if (t) tool = t[1];
		else if (!a.startsWith('-')) {
			const path = a.startsWith('file://') ? decodeURIComponent(new URL(a).pathname.replace(/^\/([a-z]:)/i, '$1')) : a;
			const full = /^([a-z]:[\\/]|[\\/])/i.test(path) ? path : join(cwd, path);
			if (isFile(full)) files.push(full);
		}
	}
	return { files, tool };
}

// ---- results into a folder

const folders = new Map();
async function chooseFolder() {
	const win = BrowserWindow.getFocusedWindow() ?? undefined;
	const preset = process.env.OFFICE_LAB_TEST_FOLDER;
	const r = preset ? { filePaths: [preset] } : await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] });
	if (!r.filePaths?.[0]) return { token: null };
	const token = randomUUID();
	folders.set(token, r.filePaths[0]);
	return { token, path: r.filePaths[0] };
}
/** Never writes over a file: "a.pdf", "a (2).pdf"... */
export async function writeFreely(dir, name, bytes) {
	const safe = basename(name.replace(/[\u0000-\u001f<>:"/\\|?*]/g, '_')).replace(/[. ]+$/, '') || 'file';
	const dot = safe.lastIndexOf('.');
	const [stem, end] = dot > 0 ? [safe.slice(0, dot), safe.slice(dot)] : [safe, ''];
	for (let n = 1; n < 10_000; n++) {
		const free = n === 1 ? safe : `${stem} (${n})${end}`;
		try {
			await writeFile(join(dir, free), bytes, { flag: 'wx' });
			return free;
		} catch (e) {
			if (e.code !== 'EEXIST') throw e;
		}
	}
	throw new Error('no free name');
}

// ---- right-click actions (Windows, for this user only: no administrator)

const CLASSES = 'HKCU\\Software\\Classes';
const PDF = ['pdf'];
const PICTURES = ['jpg', 'jpeg', 'png', 'webp', 'heic', 'bmp', 'tif', 'tiff'];
const OFFICE = { 'word-to-pdf': ['doc', 'docx', 'odt', 'rtf'], 'excel-to-pdf': ['xls', 'xlsx', 'ods'], 'powerpoint-to-pdf': ['ppt', 'pptx', 'odp'] };
const WORDS = {
	ar: { merge: 'دمج في ملف PDF واحد (روزمة)', compress: 'ضغط (روزمة)', pdf: 'تحويل إلى PDF (روزمة)' },
	en: { merge: 'Merge into one PDF (Rozma)', compress: 'Compress (Rozma)', pdf: 'Convert to PDF (Rozma)' }
};
/** The portable version unpacks itself somewhere new each time: its own file is the one to start. */
const program = () => process.env.PORTABLE_EXECUTABLE_FILE ?? process.execPath;
const actions = (w) => [
	...PDF.flatMap((e) => [[e, 'merge', w.merge, 'merge-pdf'], [e, 'compress', w.compress, 'compress-pdf']]),
	...PICTURES.flatMap((e) => [[e, 'pdf', w.pdf, 'image-to-pdf'], [e, 'compress', w.compress, 'compress-image']]),
	...Object.entries(OFFICE).flatMap(([tool, list]) => list.map((e) => [e, 'pdf', w.pdf, tool]))
];
const verbKey = (ext, verb) => `${CLASSES}\\SystemFileAssociations\\.${ext}\\shell\\Rozma.${verb}`;
const APP_KEY = () => `${CLASSES}\\Applications\\${basename(program())}`;
const reg = (...args) => new Promise((done) => execFile(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'reg.exe'), args, { windowsHide: true }, (e, out) => done({ ok: !e, out: String(out) })));
/** Many values at once: one .reg file instead of a hundred programs. */
async function importReg(entries) {
	const q = (s) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
	const text = `Windows Registry Editor Version 5.00\r\n${entries
		.map(([key, values]) => `\r\n[${key.replace('HKCU', 'HKEY_CURRENT_USER')}]\r\n${Object.entries(values ?? {}).map(([k, v]) => `${k ? `"${q(k)}"` : '@'}="${q(v)}"`).join('\r\n')}\r\n`)
		.join('')}`;
	const file = join(app.getPath('temp'), `office-lab-${randomUUID()}.reg`);
	await writeFile(file, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, 'utf16le')]));
	try {
		return (await reg('import', file)).ok;
	} finally {
		await rm(file, { force: true });
	}
}
async function menuState() {
	if (!WIN || !(app.isPackaged || process.env.OFFICE_LAB_TEST_MENU)) return { possible: false, on: false };
	const r = await reg('query', `${verbKey('pdf', 'merge')}\\command`, '/ve');
	// An action that points at a program that is gone, or at another copy, counts as off.
	return { possible: true, on: r.ok && r.out.toLowerCase().includes(program().toLowerCase()) };
}
async function setMenu(on, lang) {
	if (!(await menuState()).possible) return false;
	const exe = program();
	const all = actions(WORDS[lang] ?? WORDS.ar);
	if (!on) {
		await Promise.all([...new Set(all.map(([ext, verb]) => verbKey(ext, verb)))].map((k) => reg('delete', k, '/f')));
		await reg('delete', APP_KEY(), '/f');
		return true;
	}
	const entries = all.flatMap(([ext, verb, label, tool]) => [
		// "Player": the menu also shows for more than 15 files; each comes as a start of its own and they are gathered here.
		[verbKey(ext, verb), { '': label, Icon: `"${exe}",0`, MultiSelectModel: 'Player' }],
		[`${verbKey(ext, verb)}\\command`, { '': `"${exe}" --tool=${tool} "%1"` }]
	]);
	const types = Object.fromEntries([...new Set(all.map(([ext]) => `.${ext}`))].map((e) => [e, '']));
	entries.push([APP_KEY(), { FriendlyAppName: 'Rozma' }], [`${APP_KEY()}\\shell\\open\\command`, { '': `"${exe}" "%1"` }], [`${APP_KEY()}\\SupportedTypes`, types]);
	return importReg(entries);
}

// ---- the page's requests

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const TYPES = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', svg: 'image/svg+xml', txt: 'text/plain', csv: 'text/csv', html: 'text/html', mp4: 'video/mp4', mp3: 'audio/mpeg' };
export const typeOf = (name) => TYPES[name.split('.').pop().toLowerCase()] ?? '';

/** A list of files by token, then each by its number. */
export async function serveList(paths, rest) {
	if (rest === undefined) return json(paths.map((p) => ({ name: basename(p), size: statSync(p).size, type: typeOf(p) })));
	const path = paths[Number(rest)];
	if (!path || !existsSync(path)) return json({}, 404);
	return new Response(await readFile(path), { headers: { 'content-type': typeOf(path) || 'application/octet-stream' } });
}

/** The file the save dialog last wrote, so the page can say where it went and show it. */
let saved = null;
export const noteSaved = (path) => (saved = { path, at: Date.now() });

/** → a Response, or null when the address is not one of these. */
export async function answerDesk(req, path) {
	const [what, a, b] = path.split('/');
	const post = req.method === 'POST';
	if (what === 'saved' && req.method === 'GET') return json(saved && saved.at > Number(a ?? 0) ? { name: basename(saved.path), folder: basename(dirname(saved.path)), at: saved.at } : {});
	if (what === 'saved' && post) {
		if (saved && existsSync(saved.path)) shell.showItemInFolder(saved.path);
		return json({ ok: !!saved });
	}
	if (what === 'opened' && req.method === 'GET') return opened.has(a) ? serveList(opened.get(a), b) : json({}, 404);
	if (what === 'folder' && post && !a) return json(await chooseFolder());
	if (what === 'folder' && post && folders.has(a)) {
		if (b === undefined) return json({ ok: !(await shell.openPath(folders.get(a))) });
		try {
			return json({ name: await writeFreely(folders.get(a), decodeURIComponent(b), Buffer.from(await req.arrayBuffer())) });
		} catch (e) {
			return json({ code: e.code === 'ENOSPC' ? 'space' : 'write' }, 507);
		}
	}
	if (what === 'progress' && post) {
		const n = Number(a);
		const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows().find((w) => w.isVisible());
		win?.setProgressBar(Number.isFinite(n) && n >= 0 && n < 1 ? n : -1);
		return json({});
	}
	if (what === 'menu') {
		if (req.method === 'GET') return json(await menuState());
		if (post && (a === 'on' || a === 'off')) return json({ ok: await setMenu(a === 'on', b) });
	}
	return null;
}
export const openDialog = async (win) => (await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'] })).filePaths ?? [];
export const folderOf = dirname;
