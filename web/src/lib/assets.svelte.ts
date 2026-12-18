/**
 * Remembered assets (roadmap Stage 2.6): a company logo, a stamp and a signature, saved once and
 * reused in the sign, watermark, letterhead and invoice tools. Kept ONLY in this browser
 * (IndexedDB); never uploaded. "Delete saved assets" removes them all.
 */
export type AssetKind = 'logo' | 'stamp' | 'signature';
export const ASSET_KINDS: AssetKind[] = ['logo', 'stamp', 'signature'];
/** Big photos make no sense as a logo, and IndexedDB space is the visitor's. */
export const ASSET_MAX_BYTES = 5 * 1024 * 1024;

const DB = 'office-lab';
const STORE = 'assets';

type Saved = { file: File; url: string };

/** What is saved now (reactive). `ok` = this browser can keep them (not e.g. a private window). */
export const assets = $state<{ ready: boolean; ok: boolean; saved: Partial<Record<AssetKind, Saved>> }>({
	ready: false,
	ok: true,
	saved: {}
});

function open(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const req = indexedDB.open(DB, 1);
		req.onupgradeneeded = () => req.result.createObjectStore(STORE);
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
	const db = await open();
	try {
		return await new Promise<T>((resolve, reject) => {
			const tx = db.transaction(STORE, mode);
			const req = fn(tx.objectStore(STORE));
			tx.oncomplete = () => resolve(req.result);
			tx.onerror = () => reject(tx.error);
			tx.onabort = () => reject(tx.error);
		});
	} finally {
		db.close();
	}
}

function set(kind: AssetKind, file: File | undefined) {
	const old = assets.saved[kind];
	if (old) URL.revokeObjectURL(old.url);
	if (file) assets.saved[kind] = { file, url: URL.createObjectURL(file) };
	else delete assets.saved[kind];
}

let loading: Promise<void> | null = null;

/** Reads the saved assets once per page load. */
export function loadAssets(): Promise<void> {
	loading ??= (async () => {
		try {
			for (const kind of ASSET_KINDS) {
				const rec = await run<{ name: string; type: string; bytes: ArrayBuffer } | undefined>('readonly', (s) => s.get(kind));
				set(kind, rec ? new File([rec.bytes], rec.name, { type: rec.type }) : undefined);
			}
		} catch {
			assets.ok = false; // no IndexedDB here (private window, blocked storage)
		}
		assets.ready = true;
	})();
	return loading;
}

/** Saves `file` as the logo / stamp / signature. Throws 'too-big' or 'not-image'. */
export async function saveAsset(kind: AssetKind, file: File): Promise<void> {
	if (!file.type.startsWith('image/')) throw new Error('not-image');
	if (file.size > ASSET_MAX_BYTES) throw new Error('too-big');
	const bytes = await file.arrayBuffer();
	await run('readwrite', (s) => s.put({ name: file.name, type: file.type, bytes }, kind));
	set(kind, new File([bytes], file.name, { type: file.type }));
}

/** "Delete saved assets": all three, from this browser. */
export async function deleteAssets(): Promise<void> {
	await run('readwrite', (s) => s.clear());
	for (const kind of ASSET_KINDS) set(kind, undefined);
}
