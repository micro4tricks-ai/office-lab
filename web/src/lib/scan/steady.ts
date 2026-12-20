import { dist, type Quad } from './geometry';

/**
 * Decides when the live camera takes the page by itself: the same sure page, held still for a
 * moment. After a page is taken it waits until something else is there (a new page, or the old one
 * taken away), so one page is never taken twice. Pure logic; times are passed in.
 */
export type Frame = { quad: Quad | null; mark: Uint8Array; at: number; size: number };
export const HOLD = 700;

const apart = (a: Uint8Array, b: Uint8Array) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
const moved = (a: Quad, b: Quad, size: number) => Math.max(...a.map((p, i) => dist(p, b[i]))) / size;

export function steady(hold = HOLD) {
	let since: number | null = null;
	let last: Frame | null = null;
	let taken: Frame | null = null;
	return {
		/** 0…1 how long the page has been still; 1 = take it now. */
		see(f: Frame): number {
			const same = last?.quad && f.quad && moved(last.quad, f.quad, f.size) < 0.02;
			last = f;
			if (!f.quad) {
				since = null;
				taken = null; // the page is gone: whatever comes next is new
				return 0;
			}
			if (taken?.quad && moved(taken.quad, f.quad, f.size) < 0.12 && apart(taken.mark, f.mark) < 9) {
				since = null;
				return 0;
			}
			if (!same) since = f.at;
			since ??= f.at;
			return Math.min(1, (f.at - since) / hold);
		},
		took() {
			taken = last;
			since = null;
		}
	};
}
