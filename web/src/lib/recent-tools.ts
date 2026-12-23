/**
 * The tools this person opened last, newest first: Home's "recently used" line. Kept on this
 * device only (localStorage); nothing is counted and nothing is sent.
 */
const KEY = 'recent-tools';
const MAX = 12;

export function recentTools(): string[] {
	try {
		const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
		return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string').slice(0, MAX) : [];
	} catch {
		return [];
	}
}

export function noteTool(id: string) {
	try {
		localStorage.setItem(KEY, JSON.stringify([id, ...recentTools().filter((x) => x !== id)].slice(0, MAX)));
	} catch {
		/* storage is off or full: the line shows the common tools instead */
	}
}

/** The line itself: the person's own tools first, the common ones after, `n` in all, none twice. */
export function recentLine(mine: string[], common: string[], ok: (id: string) => boolean, n = 8): string[] {
	return [...new Set([...mine, ...common])].filter(ok).slice(0, n);
}
