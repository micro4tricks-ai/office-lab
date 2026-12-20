import { afterEach, expect, test, vi } from 'vitest';
import { scanner } from '../../src/lib/scan/client';

/** Workers that die without a word, as a phone short of memory leaves them. */
const made: { post: number; stopped: boolean; onmessage?: (e: unknown) => void }[] = [];
let alive = false;
class FakeWorker {
	post = 0;
	stopped = false;
	onmessage?: (e: unknown) => void;
	constructor() {
		made.push(this);
	}
	postMessage({ id }: { id: number }) {
		this.post++;
		if (alive) queueMicrotask(() => this.onmessage?.({ data: { id, ok: 'fine' } }));
	}
	terminate() {
		this.stopped = true;
	}
}
afterEach(() => vi.unstubAllGlobals());

test('a silent worker is given up after a while, and the next request gets a new one', async () => {
	vi.stubGlobal('Worker', FakeWorker);
	const lab = scanner(30);
	await expect(lab.load()).rejects.toThrow('stopped answering');
	expect(made[0].stopped).toBe(true);
	alive = true;
	expect(await lab.load()).toBe('fine');
	expect(made.length).toBe(2);
	// Nothing is waiting now: no alarm goes off later.
	await new Promise((r) => setTimeout(r, 60));
	expect(made[1].stopped).toBe(false);
});
