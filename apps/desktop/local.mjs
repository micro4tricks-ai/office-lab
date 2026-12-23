/**
 * The tools that ran on the server version, answered by the app itself: the page sends the same
 * requests (/api/capabilities, /api/convert/{tool}), they arrive here through the app:// protocol,
 * and nothing goes out. Only the app's own window can reach this: other pages open in a session
 * that does not know the app:// address.
 */
import { BrowserWindow, session } from 'electron';
import { convert, ENGINE_TOOLS } from './engines.mjs';
import { STATUS, ToolError } from './error.mjs';
import { install, list, remove } from './packs.mjs';
import { cancel, stops } from './run.mjs';

const TIMEOUT = 90_000;
const PAPER = { a4: 'A4', letter: 'Letter' };
const DEVICES = { desktop: [1366, 768], tablet: [820, 1180], phone: [390, 844] };
const IMAGES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
/** Chromium cannot draw a taller picture. */
const MAX_HEIGHT = 16_000;

/** One of the allowed values, or the first. */
const pick = (value, allowed) => (allowed.includes(value) ? value : allowed[0]);

function webAddress(text) {
	let url;
	try {
		url = new URL(String(text ?? '').trim());
	} catch {
		throw new ToolError('bad-options', 'bad url');
	}
	// Never file:, app: or the like; and no name and password inside the address.
	if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.href.length > 2000) throw new ToolError('bad-options', 'bad url');
	return url.href;
}

/** For a saved page: whatever it carries may run, but it may load and call nothing except itself. */
const SHUT = "default-src job: data: blob: 'unsafe-inline' 'unsafe-eval'; connect-src job: data: blob:; form-action 'none'; webrtc 'block'";

let jobs = 0;
/**
 * Opens a page in a hidden window of its own: no Node, no bridge, nothing allowed, nothing kept.
 * `files`: the page comes from these bytes and the network is shut.
 */
async function withPage({ url, files }, size, work) {
	const ses = session.fromPartition(`job-${++jobs}`); // no "persist:": memory only
	ses.setPermissionRequestHandler((_wc, _permission, done) => done(false));
	ses.setPermissionCheckHandler(() => false);
	ses.on('will-download', (e) => e.preventDefault());
	if (files) {
		ses.protocol.handle('job', (req) => {
			const file = files.get(decodeURIComponent(new URL(req.url).pathname).split('/').pop());
			return file ? new Response(file.bytes, { headers: { 'content-type': file.type, 'content-security-policy': SHUT, 'x-dns-prefetch-control': 'off' } }) : new Response('', { status: 404 });
		});
		ses.webRequest.onBeforeRequest((d, done) => done({ cancel: !/^(job|data|blob|about|devtools):/.test(d.url) }));
		// What does not pass through requests (name look-ups, WebRTC) ends at a proxy that is not there.
		await ses.setProxy({ proxyRules: 'socks5://127.0.0.1:1', proxyBypassRules: '<-loopback>' });
		url = 'job://page/index.html';
	}
	const win = new BrowserWindow({
		show: false,
		width: size[0],
		height: size[1],
		webPreferences: { session: ses, offscreen: true, sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true, backgroundThrottling: false }
	});
	win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
	win.webContents.setAudioMuted(true);
	if (files) win.webContents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
	win.webContents.on('will-prevent-unload', (e) => e.preventDefault()); // "leave this page?" must not hold the window
	const stayOnWeb = (e) => (files ? /^job:/ : /^https?:/).test(e.url) || e.preventDefault();
	win.webContents.on('will-navigate', stayOnWeb);
	win.webContents.on('will-redirect', stayOnWeb);
	let alarm;
	try {
		return await Promise.race([
			(async () => {
				try {
					await win.loadURL(url);
				} catch (e) {
					throw new ToolError(files ? 'corrupted' : 'unreachable', e.message);
				}
				return work(win.webContents);
			})(),
			new Promise((_, no) => (alarm = setTimeout(() => no(new ToolError('timeout')), TIMEOUT)))
		]);
	} finally {
		clearTimeout(alarm);
		win.destroy();
		ses.clearStorageData().catch(() => {});
	}
}

/** Fonts and pictures are in; pages laid out by Paged.js say when they are ready. Pages that never settle are taken after a while. */
const settle = (wc, extra = 0) =>
	wc.executeJavaScript(`Promise.race([
		(async () => {
			while (window.PagedConfig && document.documentElement.dataset.paged !== 'done') await new Promise((r) => setTimeout(r, 100));
			await document.fonts.ready;
			await Promise.all([...document.images].map((i) => i.complete || new Promise((r) => (i.onload = i.onerror = r))));
			await new Promise((r) => setTimeout(r, ${extra}));
		})(),
		new Promise((r) => setTimeout(r, 30000))
	]).then(() => true)`);

const print = (wc, o, margins) =>
	wc.printToPDF({
		pageSize: PAPER[pick(o.paper, ['a4', 'letter'])],
		landscape: o.landscape === true,
		printBackground: o.background !== false,
		preferCSSPageSize: true, // a page's own @page size wins over the paper option
		...(margins && { margins })
	});
const pdf = (bytes) => ({ bytes, ext: 'pdf', type: 'application/pdf' });

const TOOLS = {
	async 'html-to-pdf'({ file, assets, options }) {
		if (!file || !/\.html?$/i.test(file.name)) throw new ToolError('wrong-type');
		const files = new Map();
		for (const a of assets) files.set(a.name, { bytes: await a.arrayBuffer(), type: a.type || 'application/octet-stream' });
		files.set('index.html', { bytes: await file.arrayBuffer(), type: 'text/html' }); // its own <meta charset> decides
		return withPage({ files }, DEVICES.desktop, async (wc) => {
			await settle(wc);
			return pdf(await print(wc, options, { top: 0, bottom: 0, left: 0, right: 0 }));
		});
	},
	'url-to-pdf': ({ url, options }) =>
		withPage({ url: webAddress(url) }, DEVICES.desktop, async (wc) => {
			await settle(wc, 1000);
			if (options.media === 'screen') {
				wc.debugger.attach();
				await wc.debugger.sendCommand('Emulation.setEmulatedMedia', { media: 'screen' });
			}
			return pdf(await print(wc, options));
		}),
	'url-to-image'({ url, options }) {
		const size = DEVICES[pick(options.device, ['desktop', 'tablet', 'phone'])];
		const format = pick(options.format, ['png', 'jpg', 'webp']);
		return withPage({ url: webAddress(url) }, size, async (wc) => {
			wc.debugger.attach();
			const send = (method, params) => wc.debugger.sendCommand(method, params);
			const view = (height) => send('Emulation.setDeviceMetricsOverride', { width: size[0], height, deviceScaleFactor: 1, mobile: options.device === 'phone' });
			await view(size[1]);
			await settle(wc, 1000);
			let height = size[1];
			if (options.full_page !== false) {
				const { cssContentSize } = await send('Page.getLayoutMetrics');
				height = Math.min(MAX_HEIGHT, Math.max(height, Math.ceil(cssContentSize.height)));
				await view(height); // pictures that wait to be scrolled to load now
				await settle(wc, 500);
			}
			const { data } = await send('Page.captureScreenshot', {
				format: format === 'jpg' ? 'jpeg' : format,
				...(format !== 'png' && { quality: 85 }),
				clip: { x: 0, y: 0, width: size[0], height, scale: 1 },
				captureBeyondViewport: true
			});
			return { bytes: Buffer.from(data, 'base64'), ext: format, type: IMAGES[format] };
		});
	}
};

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const stem = (name) => name.replace(/\.[^.]+$/, '').replace(/[\u0000-\u001f<>:"/\\|?*]/g, '').slice(0, 120) || 'document';

/** One job at a time: these programs take all the computer has. */
let queue = Promise.resolve();

export async function answer(req, path) {
	const { method } = req;
	if (path === 'capabilities' && method === 'GET')
		return json({
			tools: [...Object.keys(TOOLS), ...Object.keys(ENGINE_TOOLS)],
			packs: Object.fromEntries(Object.entries(ENGINE_TOOLS).map(([id, t]) => [id, t.pack])),
			maxMB: 1000,
			maxFiles: 500,
			dailyJobs: 0
		});
	if (path === 'packs' && method === 'GET') return json(await list());
	if (path.startsWith('packs/')) {
		const id = path.slice('packs/'.length);
		const ok = method === 'POST' ? install(id) : method === 'DELETE' ? await remove(id).catch(() => false) : false;
		return json({ ok }, ok ? 200 : 409);
	}
	if (path === 'cancel' && method === 'POST') return cancel(), json({ ok: true });
	const id = path.startsWith('convert/') ? path.slice('convert/'.length) : '';
	const own = Object.hasOwn(TOOLS, id);
	if (method !== 'POST' || !(own || Object.hasOwn(ENGINE_TOOLS, id))) return json({ code: 'not-found' }, 404);
	try {
		const stop = stops();
		const form = await req.formData();
		const options = JSON.parse(form.get('options') ?? '{}') ?? {};
		const job = { file: form.get('file'), assets: form.getAll('assets'), url: form.get('url'), options };
		const run = queue.then(() => (own ? TOOLS[id](job) : convert(id, job.file, options, stop)));
		queue = run.catch(() => {});
		const out = await run;
		const name = encodeURIComponent(`${job.file ? stem(job.file.name) : 'page'}.${out.ext}`);
		const headers = { 'content-type': out.type, 'content-disposition': `attachment; filename*=UTF-8''${name}` };
		if (out.note) headers['x-office-lab-note'] = out.note;
		return new Response(out.bytes, { headers });
	} catch (e) {
		// Never the file's name or content.
		if (!(e instanceof ToolError)) console.error(`[office-lab] ${id}:`, e);
		// Tests may see what the program said.
		const debug = process.env.OFFICE_LAB_DEBUG && { said: e.message };
		return json({ code: e.code in STATUS ? e.code : 'unknown', ...debug }, STATUS[e.code] ?? 500);
	}
}
