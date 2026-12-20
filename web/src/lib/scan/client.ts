import type { Quad } from './geometry';
import type { Ask, Made, Seen, Taken } from './scan.worker';

/** No step takes this long: after it the worker is taken for dead (phones close one that uses much memory, without a word). */
export const PATIENCE = 90_000;

/**
 * The page's side of the scanner worker. If the worker dies, what it was doing fails and the next
 * request starts a fresh one; the pages are safe on the device.
 */
export function scanner(patience = PATIENCE) {
	let worker: Worker | undefined;
	let alarm: ReturnType<typeof setTimeout> | undefined;
	const waiting = new Map<number, { resolve: (v: never) => void; reject: (e: Error) => void }>();
	let seq = 0;
	function died(why: string) {
		clearTimeout(alarm);
		worker?.terminate();
		worker = undefined;
		const all = [...waiting.values()];
		waiting.clear();
		for (const w of all) w.reject(new Error(why));
	}
	/** Runs while something is asked for, from the last sign of life. */
	function watch() {
		clearTimeout(alarm);
		if (waiting.size) alarm = setTimeout(() => died('the scanner worker stopped answering'), patience);
	}
	function start() {
		const w = new Worker(new URL('./scan.worker.ts', import.meta.url), { type: 'module' });
		w.onmessage = hear;
		w.onerror = (e) => died(e.message || 'scanner worker');
		return w;
	}
	const hear = ({ data }: MessageEvent<{ id: number; ok?: never; error?: string }>) => {
		const w = waiting.get(data.id);
		waiting.delete(data.id);
		if (data.error !== undefined) w?.reject(new Error(data.error));
		else w?.resolve(data.ok as never);
		watch();
	};
	const ask = <T>(a: Ask, transfer: Transferable[] = []) =>
		new Promise<T>((resolve, reject) => {
			const id = ++seq;
			waiting.set(id, { resolve: resolve as (v: never) => void, reject });
			(worker ??= start()).postMessage({ id, ask: a }, transfer);
			watch();
		});
	return {
		load: () => ask<void>({ kind: 'load' }),
		find: (frame: ImageBitmap) => ask<Seen>({ kind: 'find', frame }, [frame]),
		take: (photo: Blob, name = 'photo.jpg', hint?: Quad) => ask<Taken>({ kind: 'take', photo, name, hint }),
		make: (a: Omit<Extract<Ask, { kind: 'make' }>, 'kind'>) => ask<Made>({ kind: 'make', ...a }),
		card: (sides: Blob[]) => ask<Made>({ kind: 'card', sides }),
		estimate: (pages: Blob[]) => ask<Record<'small' | 'medium' | 'high', number>>({ kind: 'estimate', pages }),
		close: () => died('closed')
	};
}
export type Scanner = ReturnType<typeof scanner>;
