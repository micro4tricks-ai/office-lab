/**
 * "My files": the last results, kept ONLY on this device (IndexedDB) so they can be opened again or
 * go on to another tool. The person can delete one, delete all, or switch this off in Settings.
 */
import type { FileData } from './registry/types';
import { settings } from './settings.svelte';

export type Recent = { id: number; name: string; type: string; size: number; tool: string; at: number };

const DB = 'office-lab-files';
const LIST = 'list';
const DATA = 'data';
/** The newest results win; older ones make room. One result over the file limit is not kept. */
export const MAX_FILES = 60;
export const MAX_FILE = 100 * 1024 * 1024;
export const MAX_TOTAL = 500 * 1024 * 1024;

export const recent = $state<{ ready: boolean; list: Recent[] }>({ ready: false, list: [] });

function open(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const req = indexedDB.open(DB, 1);
		req.onupgradeneeded = () => {
			req.result.createObjectStore(LIST, { keyPath: 'id', autoIncrement: true });
			req.result.createObjectStore(DATA);
		};
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
}

async function tx<T>(mode: IDBTransactionMode, fn: (list: IDBObjectStore, data: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
	const db = await open();
	try {
		return await new Promise<T>((resolve, reject) => {
			const t = db.transaction([LIST, DATA], mode);
			const req = fn(t.objectStore(LIST), t.objectStore(DATA));
			t.oncomplete = () => resolve((req ? req.result : undefined) as T);
			t.onerror = t.onabort = () => reject(t.error);
		});
	} finally {
		db.close();
	}
}

/** What no longer fits, oldest first (`list` is newest first). */
export function overflow(list: Pick<Recent, 'id' | 'size'>[], files = MAX_FILES, total = MAX_TOTAL): number[] {
	let sum = 0;
	let full = false;
	const out: number[] = [];
	for (const [i, r] of list.entries()) {
		sum += r.size;
		full ||= i >= files || sum > total;
		if (full) out.push(r.id);
	}
	return out;
}

export async function loadRecent() {
	try {
		recent.list = (await tx<Recent[]>('readonly', (l) => l.getAll())).sort((a, b) => b.at - a.at || b.id - a.id);
	} catch {
		recent.list = []; // no IndexedDB here (a private window)
	}
	recent.ready = true;
}

/** Keeps a tool's results. Never gets in the way: a full disk or a blocked store just keeps nothing. */
export async function keepResults(tool: string, files: FileData[]) {
	if (!settings.keepFiles) return;
	const at = Date.now();
	try {
		for (const f of files.slice(0, 10)) {
			if (!f.bytes.byteLength || f.bytes.byteLength > MAX_FILE) continue;
			const entry = { name: f.name, type: f.type, size: f.bytes.byteLength, tool, at };
			const blob = new Blob([f.bytes as Uint8Array<ArrayBuffer>], { type: f.type });
			await tx('readwrite', (l, d) => {
				const req = l.add(entry);
				req.onsuccess = () => d.put(blob, req.result);
			});
		}
		await loadRecent();
		const old = overflow(recent.list);
		if (old.length) await forget(old);
	} catch (e) {
		console.warn('[office-lab] my files: not kept', e);
	}
}

export async function recentFile(r: Recent): Promise<File> {
	const blob = await tx<Blob>('readonly', (_, d) => d.get(r.id));
	return new File([blob], r.name, { type: r.type });
}

export async function forget(ids: number[]) {
	await tx('readwrite', (l, d) => {
		for (const id of ids) {
			l.delete(id);
			d.delete(id);
		}
	});
	recent.list = recent.list.filter((r) => !ids.includes(r.id));
}

export async function forgetAll() {
	await tx('readwrite', (l, d) => {
		l.clear();
		d.clear();
	});
	recent.list = [];
}
