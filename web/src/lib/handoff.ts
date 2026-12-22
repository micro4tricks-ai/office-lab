/**
 * Files handed from one page to the next (the Share menu → a tool or a chain). Kept in memory:
 * client-side navigation keeps this module alive, a reload empties it.
 */
import type { Options } from './registry/types';

let pending: File[] = [];
let wanted: Options = {};

/** `options`: choices the next tool should start with (e.g. text from a scanned PDF as a PDF, not as text). */
export function handOff(files: File[], options: Options = {}) {
	pending = files;
	wanted = options;
}

/** The choices that came with the files, once. */
export function takeWanted(): Options {
	const o = wanted;
	wanted = {};
	return o;
}

/** The waiting files, once (the receiver owns them after this). */
export function takeHandoff(): File[] {
	const files = pending;
	pending = [];
	return files;
}
