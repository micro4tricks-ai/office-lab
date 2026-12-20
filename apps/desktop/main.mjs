/**
 * The desktop shell: one window that shows the app copy of the site (web/build-app) from local
 * files. The page gets no Node and no bridge; it is the same page as on the website.
 */
import { app, BrowserWindow, net, protocol, session, shell } from 'electron';
import { existsSync, statSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { sweep } from './engines.mjs';
import { answer } from './local.mjs';
import { start as startPacks } from './packs.mjs';
import { cancel } from './run.mjs';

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
	let path;
	try {
		path = decodeURIComponent(url.pathname).replace(/^\/+/, '');
	} catch {
		return new Response('Bad request', { status: 400 });
	}
	if (path.startsWith('api/')) return answer(req, path.slice('api/'.length));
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

function createWindow() {
	const win = new BrowserWindow({
		width: 1280,
		height: 800,
		minWidth: 360,
		minHeight: 400,
		backgroundColor: '#f6f5f1',
		autoHideMenuBar: true,
		webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true }
	});
	win.webContents.setWindowOpenHandler(({ url }) => {
		openOutside(url);
		return { action: 'deny' };
	});
	win.webContents.on('will-navigate', (e) => {
		if (isOurs(e.url)) return;
		e.preventDefault();
		openOutside(e.url);
	});
	win.loadURL(`${ORIGIN}/`);
	return win;
}

app.whenReady().then(() => {
	protocol.handle('app', serve);
	startPacks(process.env.OFFICE_LAB_ENGINES ?? join(app.getPath('userData'), 'engines')).catch((e) => console.error('[office-lab] engines:', e));
	sweep().catch(() => {});
	// The camera and "copy" are the only permissions any tool needs.
	const allowed = new Set(['media', 'clipboard-sanitized-write']);
	session.defaultSession.setPermissionRequestHandler((wc, permission, done) => done(isOurs(wc.getURL()) && allowed.has(permission)));
	createWindow();
	app.on('activate', () => BrowserWindow.getAllWindows().length === 0 && createWindow());
});
app.on('before-quit', cancel); // a conversion does not go on without its window
app.on('window-all-closed', () => process.platform !== 'darwin' && app.quit());
