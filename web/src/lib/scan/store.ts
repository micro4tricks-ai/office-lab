/**
 * The scan in progress, kept on this device (IndexedDB) page by page as it is taken, so closing the
 * app or a crash loses nothing. Separate from "My files": this is unfinished work.
 */
import type { Filter } from './enhance';
import type { Quad } from './geometry';

export type Mode = 'document' | 'card' | 'book' | 'receipt' | 'board';
export type ScanPage = {
	id: string;
	pos: number;
	/** The photo it was cut from (the two pages of a book share one). */
	photo: string;
	photoW: number;
	photoH: number;
	quad: Quad;
	/** The detector was sure about the edges; false = the person should look at them. */
	sure: boolean;
	turns: number;
	tilt: number;
	filter: Filter;
	mode: Mode;
	half?: 'left' | 'right';
	/** The two sides of one card carry the same number and leave on one sheet. */
	card?: string;
	/** Size of the finished page; 0 = not made yet (the app closed in between). */
	width: number;
	height: number;
	at: number;
};

const DB = 'office-lab-scan';
function open(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const req = indexedDB.open(DB, 1);
		req.onupgradeneeded = () => {
			req.result.createObjectStore('pages', { keyPath: 'id' });
			req.result.createObjectStore('blobs');
		};
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
}
async function tx<T>(mode: IDBTransactionMode, fn: (pages: IDBObjectStore, blobs: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
	const db = await open();
	try {
		return await new Promise<T>((resolve, reject) => {
			const t = db.transaction(['pages', 'blobs'], mode);
			const req = fn(t.objectStore('pages'), t.objectStore('blobs'));
			t.oncomplete = () => resolve((req ? req.result : undefined) as T);
			t.onerror = t.onabort = () => reject(t.error);
		});
	} finally {
		db.close();
	}
}

export const photoKey = (photo: string) => `${photo}:photo`;
export const imageKey = (id: string) => `${id}:image`;
export const thumbKey = (id: string) => `${id}:thumb`;

export const allPages = async () => (await tx<ScanPage[]>('readonly', (p) => p.getAll())).sort((a, b) => a.pos - b.pos);
export const blob = (key: string) => tx<Blob | undefined>('readonly', (_, b) => b.get(key));
/** Writes pages and pictures together: all of it is there afterwards, or none of it. */
export const write = (pages: ScanPage[], blobs: Record<string, Blob> = {}) =>
	tx('readwrite', (p, b) => {
		for (const x of pages) p.put(x);
		for (const [k, v] of Object.entries(blobs)) b.put(v, k);
	});
export const erase = (pages: string[], blobs: string[]) =>
	tx('readwrite', (p, b) => {
		for (const id of pages) p.delete(id);
		for (const k of blobs) b.delete(k);
	});
export const eraseAll = () =>
	tx('readwrite', (p, b) => {
		p.clear();
		b.clear();
	});
