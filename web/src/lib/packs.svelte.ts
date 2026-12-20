/**
 * The free programs some desktop tools need ("engine packs"): what is here, and downloading or
 * deleting one. The desktop app answers these addresses itself (apps/desktop/packs.mjs).
 */
import { platform } from './platform';

export type PackId = 'office' | 'pdf' | 'word' | 'docs' | 'books' | 'media';
export type Pack = {
	id: PackId;
	/** The programs' own names, e.g. "LibreOffice". */
	name: string;
	version: string;
	licence: string;
	home: string;
	/** Bytes to download, and what it takes unpacked. */
	size: number;
	unpacked: number;
	state: 'none' | 'downloading' | 'unpacking' | 'ready' | 'failed' | 'unsupported';
	/** Already on the computer, or downloaded by the app. */
	source?: 'system' | 'pack';
	done: number;
	error?: 'network' | 'checksum' | 'space' | 'unpack';
};

export const packs = $state<{ list: Pack[] }>({ list: [] });
let timer: ReturnType<typeof setTimeout> | undefined;

/** Asks how things are; keeps asking while something is being downloaded. */
export async function loadPacks(): Promise<Pack[]> {
	if (platform() !== 'desktop') return [];
	clearTimeout(timer);
	try {
		packs.list = (await (await fetch('/api/packs')).json()) as Pack[];
	} catch (e) {
		console.warn('[office-lab] engines:', e);
	}
	if (packs.list.some((p) => p.state === 'downloading' || p.state === 'unpacking')) timer = setTimeout(loadPacks, 700);
	return packs.list;
}
export async function getPack(id: PackId) {
	await fetch(`/api/packs/${id}`, { method: 'POST' });
	await loadPacks();
}
/** Stops a download or deletes the pack. A program that was on the computer before is never touched. */
export async function dropPack(id: PackId) {
	await fetch(`/api/packs/${id}`, { method: 'DELETE' });
	await loadPacks();
}
