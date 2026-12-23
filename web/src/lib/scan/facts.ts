/**
 * How the scanner did on this device last time (sizes and milliseconds only). Kept on the device and
 * shown in Settings, where the person can copy it into a message if the scanner is slow for them.
 */
export type Facts = {
	live?: string;
	/** Pictures a second of the live view, and milliseconds to look for the page in one. */
	fps?: number;
	seek?: number;
	photo?: string;
	open?: number;
	find?: number;
	make?: number;
	all?: number;
	chip?: boolean;
};
const KEY = 'scan-facts';
export function facts(): Facts {
	try {
		return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Facts;
	} catch {
		return {};
	}
}
export function note(more: Facts) {
	try {
		const all: Facts = { ...facts(), ...more };
		for (const [k, v] of Object.entries(all)) if (typeof v === 'number') (all as Record<string, unknown>)[k] = Math.round(v);
		localStorage.setItem(KEY, JSON.stringify(all));
	} catch {
		/* no storage here */
	}
}
export const line = (f: Facts) =>
	Object.entries(f)
		.map(([k, v]) => `${k}=${v}`)
		.join(' ');
