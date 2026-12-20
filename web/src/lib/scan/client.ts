import type { Quad } from './geometry';
import type { Ask, Made, Seen, Taken } from './scan.worker';

/** The page's side of the scanner worker. */
export function scanner() {
	const worker = new Worker(new URL('./scan.worker.ts', import.meta.url), { type: 'module' });
	const waiting = new Map<number, { resolve: (v: never) => void; reject: (e: Error) => void }>();
	let seq = 0;
	worker.onmessage = ({ data }: MessageEvent<{ id: number; ok?: never; error?: string }>) => {
		const w = waiting.get(data.id);
		waiting.delete(data.id);
		if (data.error !== undefined) w?.reject(new Error(data.error));
		else w?.resolve(data.ok as never);
	};
	worker.onerror = (e) => {
		for (const w of waiting.values()) w.reject(new Error(e.message || 'scanner worker'));
		waiting.clear();
	};
	const ask = <T>(a: Ask, transfer: Transferable[] = []) =>
		new Promise<T>((resolve, reject) => {
			const id = ++seq;
			waiting.set(id, { resolve: resolve as (v: never) => void, reject });
			worker.postMessage({ id, ask: a }, transfer);
		});
	return {
		load: () => ask<void>({ kind: 'load' }),
		find: (frame: ImageBitmap) => ask<Seen>({ kind: 'find', frame }, [frame]),
		take: (photo: Blob, name = 'photo.jpg', hint?: Quad) => ask<Taken>({ kind: 'take', photo, name, hint }),
		make: (a: Omit<Extract<Ask, { kind: 'make' }>, 'kind'>) => ask<Made>({ kind: 'make', ...a }),
		card: (sides: Blob[]) => ask<Made>({ kind: 'card', sides }),
		estimate: (pages: Blob[]) => ask<Record<'small' | 'medium' | 'high', number>>({ kind: 'estimate', pages }),
		close: () => worker.terminate()
	};
}
export type Scanner = ReturnType<typeof scanner>;
