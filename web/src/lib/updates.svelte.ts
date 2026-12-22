/**
 * New versions of the desktop app (apps/desktop/update.mjs answers). The app only looks; nothing
 * is downloaded or installed before the person presses.
 */
import { platform } from './platform';

export type Update = {
	state: 'idle' | 'checking' | 'none' | 'available' | 'downloading' | 'ready' | 'failed';
	version: string;
	done: number;
	total: number;
	error: '' | 'network' | 'checksum' | 'space' | 'write';
	/** 'install': the app can replace itself; 'page': the download page is shown; 'none': not in this copy. */
	can: 'install' | 'page' | 'none';
	auto: boolean;
	current: string;
};

export const update = $state<{ now: Update | null }>({ now: null });
let timer: ReturnType<typeof setTimeout> | undefined;

export async function loadUpdate(): Promise<Update | null> {
	if (platform() !== 'desktop') return null;
	clearTimeout(timer);
	try {
		const r = (await (await fetch('/api/update')).json()) as Update;
		update.now = r.can === 'none' ? null : r;
	} catch {
		update.now = null;
	}
	const s = update.now?.state;
	if (s === 'checking' || s === 'downloading') timer = setTimeout(loadUpdate, 600);
	return update.now;
}
/** check · get (download) · stop · install · page (the download page) · auto/on · auto/off */
export async function askUpdate(what: string): Promise<Update | null> {
	await fetch(`/api/update/${what}`, { method: 'POST' }).catch(() => {});
	return loadUpdate();
}

const SEEN = 'update-seen';
/** The notice at the top is shown once for each new version; Settings always shows it. */
export const seenUpdate = () => (typeof localStorage === 'undefined' ? '' : (localStorage.getItem(SEEN) ?? ''));
export const noteSeen = (version: string) => localStorage.setItem(SEEN, version);
