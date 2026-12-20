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
 * Android's WebView ignores `download` links: write to Documents/Office Lab, in pieces, under a
 * temporary name. The file gets its own name once it is whole, so nobody opens half a file.
 */
async function saveOnAndroid(blob: Blob, name: string) {
	const fs = <T = unknown>(method: string, options: object) => capacitor()!.nativePromise<T>('Filesystem', method, options);
	const at = (file: string) => ({ path: `Office Lab/${file}`, directory: 'DOCUMENTS' });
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

export async function saveFile(blob: Blob, name: string): Promise<void> {
	if (platform() === 'android') await saveOnAndroid(blob, name);
	else saveByLink(blob, name);
}
