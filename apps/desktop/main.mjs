/**
 * The desktop shell: windows that show the app copy of the site (web/build-app) from local files.
 * The page gets no Node and no bridge; what it may ask of the computer are the addresses under
 * /api (local.mjs, desk.mjs, phone.mjs), which only this app's own windows can reach.
 */
import { app, BrowserWindow, Menu, net, protocol, session, shell } from 'electron';
import { existsSync, statSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { answerDesk, folderOf, noteSaved, keepOpened, lastBounds, openDialog, parseArgs, rememberBounds } from './desk.mjs';
import { answer } from './local.mjs';
import { answerModels, startModels } from './models.mjs';
import { start as startPacks } from './packs.mjs';
import { answerPhone, closePhone } from './phone.mjs';
import { cancel } from './run.mjs';
import { sweep } from './temp.mjs';
import { answerUpdate, startUpdates } from './update.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const SITE = app.isPackaged ? join(here, 'site') : resolve(here, '../../web/build-app');
const ORIGIN = 'app://office-lab';

if (process.env.OFFICE_LAB_USER_DATA) app.setPath('userData', process.env.OFFICE_LAB_USER_DATA);
/** The AI models are not in the installer: they live in the user's folder once downloaded. */
const MODELS = process.env.OFFICE_LAB_MODELS ?? join(app.getPath('userData'), 'models');

// A real origin (not file://): module workers, WASM streaming, fetch and IndexedDB need one.
protocol.registerSchemesAsPrivileged([
	{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }
]);

const isFile = (p) => existsSync(p) && statSync(p).isFile();

/** The file for a path, or null. Never outside `root`. */
function inside(root, path) {
	const full = resolve(root, `.${sep}${path}`);
	if (full !== root && !full.startsWith(root + sep)) return null;
	return [full, join(full, 'index.html')].find(isFile) ?? null;
}

async function serve(req) {
	const url = new URL(req.url);
	if (url.host !== 'office-lab') return new Response('Not found', { status: 404 });
	// Before decoding: a file name in the address may hold an encoded slash.
	if (url.pathname.startsWith('/api/')) {
		const path = url.pathname.slice('/api/'.length);
		return (await answerDesk(req, path)) ?? (await answerPhone(req, path)) ?? (await answerUpdate(req, path)) ?? (await answerModels(req, path)) ?? answer(req, path);
	}
	let path;
	try {
		path = decodeURIComponent(url.pathname).replace(/^\/+/, '');
	} catch {
		return new Response('Bad request', { status: 400 });
	}
	const model = path.startsWith('models/');
	const file = model ? inside(MODELS, path.slice('models/'.length)) : inside(SITE, path);
	if (file) {
		const res = await net.fetch(pathToFileURL(file).href);
		const headers = new Headers(res.headers);
		headers.set('content-length', String(statSync(file).size));
		return new Response(res.body, { status: res.status, headers });
	}
	// Unknown page → the app shell, which shows the right route; a missing file → a plain 404.
	if (model || /\.[a-z0-9]+$/i.test(path)) return new Response('Not found', { status: 404 });
	return net.fetch(pathToFileURL(join(SITE, '404.html')).href);
}

const isOurs = (url) => url.startsWith(`${ORIGIN}/`);
function openOutside(url) {
	if (/^https?:\/\//i.test(url)) shell.openExternal(url);
}

const windows = new Set();
function createWindow(address = '/') {
	const { width, height, maximized } = lastBounds();
	const near = BrowserWindow.getFocusedWindow()?.getBounds();
	const win = new BrowserWindow({
		width,
		height,
		useContentSize: true,
		...(near && { x: near.x + 28, y: near.y + 28 }),
		minWidth: 360,
		minHeight: 400,
		backgroundColor: '#f6f5f1',
		webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true }
	});
	win.setContentSize(width, height); // on a scaled screen a new window comes out some pixels larger than asked
	if (maximized && !near) win.maximize();
	windows.add(win);
	win.on('closed', () => windows.delete(win));
	rememberBounds(win, [width, height]);
	win.webContents.setWindowOpenHandler(({ url }) => {
		openOutside(url);
		return { action: 'deny' };
	});
	win.webContents.on('will-navigate', (e) => {
		if (isOurs(e.url)) return;
		e.preventDefault();
		openOutside(e.url);
	});
	win.webContents.on('before-input-event', (e, input) => {
		if (input.type === 'keyDown' && shortcut(win, input)) e.preventDefault();
	});
	win.loadURL(ORIGIN + address);
	return win;
}

/** Ctrl+N window, Ctrl+O open, Ctrl+W close, Ctrl with + - 0 size, F11 full screen. By the key's place, so an Arabic keyboard works too. */
function shortcut(win, { code, control, alt, key }) {
	const wc = win.webContents;
	const size = (by) => wc.setZoomLevel(by ? Math.min(4, Math.max(-3, wc.getZoomLevel() + by)) : 0);
	const keys = {
		KeyN: () => createWindow(),
		KeyO: () => openDialog(win).then((files) => files.length && win.loadURL(ORIGIN + addressOf(files))),
		KeyW: () => win.close(),
		Equal: () => size(0.5),
		NumpadAdd: () => size(0.5),
		Minus: () => size(-0.5),
		NumpadSubtract: () => size(-0.5),
		Digit0: () => size(0),
		Numpad0: () => size(0)
	};
	const does = key === 'F11' ? () => win.setFullScreen(!win.isFullScreen()) : control && !alt ? keys[code || `Key${key.toUpperCase()}`] : undefined;
	does?.();
	return !!does;
}

// ---- files from outside

const addressOf = (files, tool) => `/?open=${keepOpened(files)}${tool ? `&tool=${tool}` : ''}`;

/** Windows starts the program once for each selected file: they are gathered for a moment, then opened together. */
let waiting = null;
function flush() {
	if (!waiting) return;
	const { files, tool, timer } = waiting;
	clearTimeout(timer);
	waiting = null;
	files.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
	createWindow(addressOf(files, tool)).focus();
}
function gather({ files, tool }) {
	if (!files.length) return false;
	if (waiting && waiting.tool !== tool) flush();
	waiting ??= { files: [], tool };
	waiting.files.push(...files);
	clearTimeout(waiting.timer);
	waiting.timer = setTimeout(flush, 500);
	return true;
}

if (!app.requestSingleInstanceLock({ argv: process.argv.slice(1), cwd: process.cwd() })) app.quit();
else {
	app.on('second-instance', (_e, _argv, cwd, data) => {
		if (!gather(parseArgs(data?.argv ?? [], data?.cwd ?? cwd))) createWindow().focus();
	});
	app.whenReady().then(() => {
		Menu.setApplicationMenu(null);
		protocol.handle('app', serve);
		startPacks(process.env.OFFICE_LAB_ENGINES ?? join(app.getPath('userData'), 'engines')).catch((e) => console.error('[office-lab] engines:', e));
		sweep().catch(() => {});
		startModels(MODELS);
		startUpdates();
		// The camera and "copy" are the only permissions any tool needs.
		const allowed = new Set(['media', 'clipboard-sanitized-write']);
		session.defaultSession.setPermissionRequestHandler((wc, permission, done) => done(isOurs(wc.getURL()) && allowed.has(permission)));
		// The system's save dialog opens where the last file was saved.
		let last = app.getPath('downloads');
		session.defaultSession.on('will-download', (_e, item) => {
			item.setSaveDialogOptions({ defaultPath: join(last, item.getFilename()) });
			item.once('done', (_d, state) => {
				if (state !== 'completed' || !item.getSavePath()) return;
				last = folderOf(item.getSavePath());
				noteSaved(item.getSavePath());
			});
		});
		// In development the first argument is the app's own folder.
		if (!gather(parseArgs(process.argv.slice(app.isPackaged ? 1 : 2), process.cwd()))) createWindow();
		app.on('activate', () => windows.size === 0 && createWindow());
	});
	app.on('before-quit', () => {
		cancel(); // a conversion does not go on without its window
		closePhone();
	});
	app.on('window-all-closed', () => process.platform !== 'darwin' && !waiting && app.quit());
}
