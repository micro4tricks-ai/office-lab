/**
 * The one place that knows where the page runs: the website, the desktop app (Electron) or the
 * Android app (Capacitor). Everything else asks here instead of checking for a platform itself.
 */
declare const __APP__: boolean;

/** True in the build that goes inside the apps (APP=1), false on the website. */
export const IS_APP = __APP__;

/** What Capacitor puts on the page inside the Android app. */
type CapacitorBridge = { nativePromise<T>(plugin: string, method: string, options: object): Promise<T> };
const capacitor = () => (globalThis as unknown as { Capacitor?: CapacitorBridge }).Capacitor;

export type Platform = 'web' | 'desktop' | 'android';
export const platform = (): Platform => (!IS_APP ? 'web' : capacitor() ? 'android' : 'desktop');

/** Browsers and Electron save a link with `download`; Electron then shows the system's save dialog. */
function saveByLink(blob: Blob, name: string) {
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = name;
	document.body.append(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const base64 = (blob: Blob) =>
	new Promise<string>((resolve, reject) => {
		const r = new FileReader();
		r.onload = () => resolve((r.result as string).split(',', 2)[1] ?? '');
		r.onerror = () => reject(r.error);
		r.readAsDataURL(blob);
	});

/** A multiple of 3 bytes, so each piece is whole base64; small enough for the bridge to copy. */
const PIECE = 3 * 256 * 1024;

/**
 * Gives the file "name.pdf", or "name (2).pdf" when there already is one: saving never replaces a
 * file. `give` may fail too: Android hides files that another app (or this one before it was
 * installed again) put there, and only refuses their names.
 */
export async function nameFreely(name: string, taken: (name: string) => Promise<boolean>, give: (name: string) => Promise<unknown>): Promise<string> {
	const dot = name.lastIndexOf('.');
	const [stem, end] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
	for (let n = 1, refused = 0; ; n++) {
		const free = n === 1 ? name : `${stem} (${n})${end}`;
		if (await taken(free)) continue;
		try {
			await give(free);
			return free;
		} catch (e) {
			if (++refused === 20) throw e;
		}
	}
}

/**
 * Android's WebView ignores `download` links: write to Documents/Rozma, in pieces, under a
 * temporary name. The file gets its own name once it is whole, so nobody opens half a file.
 */
async function saveOnAndroid(blob: Blob, name: string) {
	const fs = <T = unknown>(method: string, options: object) => capacitor()!.nativePromise<T>('Filesystem', method, options);
	const at = (file: string) => ({ path: `Rozma/${file}`, directory: 'DOCUMENTS' });
	const safe = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_') || 'file';
	const part = at(`${Date.now()}.part`);
	await fs('writeFile', { ...part, data: await base64(blob.slice(0, PIECE)), recursive: true });
	for (let i = PIECE; i < blob.size; i += PIECE) await fs('appendFile', { ...part, data: await base64(blob.slice(i, i + PIECE)) });
	try {
		await nameFreely(
			safe,
			(n) => fs('stat', at(n)).then(() => true, () => false),
			(n) => fs('rename', { from: part.path, to: at(n).path, directory: 'DOCUMENTS', toDirectory: 'DOCUMENTS' })
		);
	} catch (e) {
		await fs('deleteFile', part).catch(() => {});
		throw e;
	}
}

/**
 * Android's share sheet (WhatsApp, e-mail, Drive…). The WebView has no `navigator.share` for
 * files: each file is written to the app's own cache and handed over by its address. What was
 * shared before is cleared first, so nothing piles up.
 */
async function shareOnAndroid(files: { name: string; blob: Blob }[]) {
	const call = <T = unknown>(plugin: string, method: string, options: object) => capacitor()!.nativePromise<T>(plugin, method, options);
	const dir = { path: 'shared', directory: 'CACHE' };
	await call('Filesystem', 'rmdir', { ...dir, recursive: true }).catch(() => {});
	const uris: string[] = [];
	const taken = new Set<string>();
	for (const f of files) {
		let name = f.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_') || 'file';
		for (let n = 2; taken.has(name); n++) name = f.name.replace(/(\.[^./]+)?$/, ` (${n})$1`);
		taken.add(name);
		const at = { path: `shared/${name}`, directory: 'CACHE' };
		await call('Filesystem', 'writeFile', { ...at, data: await base64(f.blob.slice(0, PIECE)), recursive: true });
		for (let i = PIECE; i < f.blob.size; i += PIECE) await call('Filesystem', 'appendFile', { ...at, data: await base64(f.blob.slice(i, i + PIECE)) });
		uris.push((await call<{ uri: string }>('Filesystem', 'getUri', at)).uri);
	}
	await call('Share', 'share', { files: uris });
}

/** Can these files be handed to another app from here? (The desktop shows the saved file in its folder instead.) */
export function canShareFiles(files: File[]): boolean {
	if (!files.length || files.length > 10) return false;
	if (platform() === 'android') return true;
	return platform() === 'web' && typeof navigator !== 'undefined' && !!navigator.canShare && navigator.canShare({ files });
}
/** Opens the system's share sheet; closing it without sharing is not an error. */
export async function shareFiles(files: File[]): Promise<void> {
	if (platform() === 'android') await shareOnAndroid(files.map((f) => ({ name: f.name, blob: f })));
	else await navigator.share({ files });
}

/**
 * Android's WebView has no print of its own: the whole document goes to the app, which lays it out
 * off screen and opens the system's print dialog (it can also save a PDF). `ready` is a test in
 * the document's page that turns true when it may be printed. False where the page prints itself.
 */
export async function printDocument(html: string, name: string, ready = 'true'): Promise<boolean> {
	if (platform() !== 'android') return false;
	// The same rule as the app's own pages: its own files and what is inside the document, nothing from outside.
	const rule = `<meta http-equiv="Content-Security-Policy" content="default-src 'self' data: blob: 'unsafe-inline' 'unsafe-eval'; connect-src 'self' data: blob:; form-action 'none'">`;
	const closed = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + rule) : html.replace(/^\s*(<!doctype[^>]*>)?/i, (m) => m + rule);
	await capacitor()!.nativePromise('Rozma', 'print', { html: closed, name, ready });
	return true;
}

/** Android: the system's own "save as" (any folder, a cloud drive, a USB stick). Gives the name it got, or null when the person changed their mind. */
export async function saveAsOnAndroid(blob: Blob, name: string): Promise<string | null> {
	const call = <T = unknown>(plugin: string, method: string, options: object) => capacitor()!.nativePromise<T>(plugin, method, options);
	const path = `saving/${Date.now()}`;
	const at = { path, directory: 'CACHE' };
	await call('Filesystem', 'writeFile', { ...at, data: await base64(blob.slice(0, PIECE)), recursive: true });
	try {
		for (let i = PIECE; i < blob.size; i += PIECE) await call('Filesystem', 'appendFile', { ...at, data: await base64(blob.slice(i, i + PIECE)) });
		const r = await call<{ saved: boolean; name?: string }>('Rozma', 'saveAs', { path, name, type: blob.type || 'application/octet-stream' });
		return r.saved ? (r.name ?? name) : null;
	} finally {
		await call('Filesystem', 'deleteFile', at).catch(() => {});
	}
}

/** The app's own part on Android (apps/android: RozmaPlugin). */
export const android = <T = unknown>(method: string, options: object = {}) => capacitor()!.nativePromise<T>('Rozma', method, options);

export async function saveFile(blob: Blob, name: string): Promise<void> {
	if (platform() === 'android') await saveOnAndroid(blob, name);
	else saveByLink(blob, name);
}

/**
 * Android: a job that runs long is kept alive when the person leaves the app, with a notice that
 * shows the progress and a cancel button. Call with the progress (0…1) while it runs and null at
 * the end; quick jobs never show anything. `onCancel` is the page's own way to stop.
 */
let job: { since: number; shown: boolean; last: number } | null = null;
let stopJob: (() => void) | null = null;
if (typeof window !== 'undefined') window.addEventListener('rozma-cancel', () => stopJob?.());
export function longJob(ratio: number | null, words: { title: string; cancel: string }, onCancel: () => void) {
	if (platform() !== 'android') return;
	if (ratio === null) {
		if (job?.shown) void android('jobEnd').catch(() => {});
		job = stopJob = null;
		return;
	}
	const now = Date.now();
	job ??= { since: now, shown: false, last: 0 };
	stopJob = onCancel;
	if (!job.shown && now - job.since > 4000) {
		job.shown = true;
		void android('jobStart', words).catch(() => {});
	}
	if (job.shown && now - job.last > 1000) {
		job.last = now;
		const percent = Math.round(ratio * 100);
		void android('jobProgress', { percent, text: `${percent}%` }).catch(() => {});
	}
}
