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

/** Android's WebView ignores `download` links: write to Documents/Office Lab, in pieces. */
async function saveOnAndroid(blob: Blob, name: string) {
	const safe = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_') || 'file';
	const file = { path: `Office Lab/${safe}`, directory: 'DOCUMENTS' };
	const fs = capacitor()!;
	await fs.nativePromise('Filesystem', 'writeFile', { ...file, data: await base64(blob.slice(0, PIECE)), recursive: true });
	for (let at = PIECE; at < blob.size; at += PIECE)
		await fs.nativePromise('Filesystem', 'appendFile', { ...file, data: await base64(blob.slice(at, at + PIECE)) });
}

export async function saveFile(blob: Blob, name: string): Promise<void> {
	if (platform() === 'android') await saveOnAndroid(blob, name);
	else saveByLink(blob, name);
}
