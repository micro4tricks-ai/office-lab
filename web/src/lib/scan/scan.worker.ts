/// <reference lib="webworker" />
/**
 * The scanner's own long-lived worker: OpenCV is loaded once when the scanner opens and stays until
 * it closes. One message at a time; every Mat is deleted before the answer goes back.
 */
import { decodeImage } from '../adapters/image/decode';
import { evenLight, skewAngle, toGray } from '../adapters/ocr/prepare';
import { findPage, refine, SURE, type CV } from './detect';
import { enhance, flatten, tilt, turn, type Filter } from './enhance';
import { fullFrame, scaled, type Quad } from './geometry';

export type Look = { quad: Quad | null; turns: number; tilt: number; filter: Filter; width?: number; height?: number };
export type Ask =
	| { kind: 'load' }
	| { kind: 'find'; frame: ImageBitmap }
	| { kind: 'take'; photo: Blob; name: string; hint?: Quad }
	| { kind: 'make'; held?: number; photo: Blob; look: Look; half?: 'left' | 'right'; straighten?: boolean }
	| { kind: 'card'; sides: Blob[] }
	| { kind: 'estimate'; pages: Blob[] };
export type Seen = { quad: Quad | null; score: number; mark: Uint8Array };
export type Taken = { photo: Blob; width: number; height: number; quad: Quad; sure: boolean; held: number };
export type Made = { image: Blob; thumb: Blob; width: number; height: number; tilt: number };

/** Photos are kept at this size at most: A4 at 300 dpi needs 3508, and phones have little memory. */
const PHOTO_MAX = 4096;

let ready: Promise<{ cv: CV }> | undefined;
function load(): Promise<{ cv: CV }> {
	ready ??= (async () => {
		const href = self.location.href;
		const i = href.indexOf('/_app/');
		const root = i >= 0 ? href.slice(0, i) : self.location.origin;
		await import(/* @vite-ignore */ `${root}/opencv/opencv.js`);
		const g = self as unknown as { cv: CV };
		if (g.cv instanceof Promise) g.cv = await g.cv;
		else if (!g.cv.Mat) await new Promise<void>((r) => (g.cv.onRuntimeInitialized = () => r()));
		// The module answers to "then" and would be unwrapped for ever: hand it over in a box.
		return { cv: g.cv };
	})();
	return ready;
}

const jpeg = async (img: ImageData | ImageBitmap, quality: number, max = Infinity): Promise<Blob> => {
	const k = Math.min(1, max / Math.max(img.width, img.height));
	const c = new OffscreenCanvas(Math.max(1, Math.round(img.width * k)), Math.max(1, Math.round(img.height * k)));
	const ctx = c.getContext('2d')!;
	if (img instanceof ImageData) {
		if (k === 1) ctx.putImageData(img, 0, 0);
		else {
			const bmp = await createImageBitmap(img);
			ctx.drawImage(bmp, 0, 0, c.width, c.height);
			bmp.close();
		}
	} else ctx.drawImage(img, 0, 0, c.width, c.height);
	return c.convertToBlob({ type: 'image/jpeg', quality });
};
async function pixels(blob: Blob): Promise<ImageData> {
	const bmp = await createImageBitmap(blob);
	const ctx = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d')!;
	ctx.drawImage(bmp, 0, 0);
	bmp.close();
	return ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
}
const toData = (m: CV) => new ImageData(new Uint8ClampedArray(m.data), m.cols, m.rows);

/** A tiny gray copy of the frame: enough to notice that another page is lying there now. */
function mark(img: ImageData): Uint8Array {
	const n = 16;
	const out = new Uint8Array(n * n);
	for (let y = 0; y < n; y++)
		for (let x = 0; x < n; x++) {
			let s = 0;
			let k = 0;
			for (let j = Math.floor((y * img.height) / n); j < ((y + 1) * img.height) / n; j += 3)
				for (let i = Math.floor((x * img.width) / n); i < ((x + 1) * img.width) / n; i += 3, k++) {
					const p = (j * img.width + i) * 4;
					s += img.data[p] + img.data[p + 1] + img.data[p + 2];
				}
			out[y * n + x] = s / (3 * k || 1);
		}
	return out;
}

/** The last photo, still unpacked: its page is nearly always made next, and unpacking it again is slow. */
let held: { n: number; mat: CV } | undefined;
let takes = 0;
function letGo() {
	held?.mat.delete();
	held = undefined;
}

async function answer(ask: Ask): Promise<unknown> {
	if (ask.kind === 'load') return void (await load());

	if (ask.kind === 'find') {
		const { cv } = await load();
		const ctx = new OffscreenCanvas(ask.frame.width, ask.frame.height).getContext('2d', { willReadFrequently: true })!;
		ctx.drawImage(ask.frame, 0, 0);
		ask.frame.close();
		const img = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
		const mat = cv.matFromImageData(img);
		try {
			const found = findPage(cv, mat);
			return { quad: found && found.score >= SURE ? found.quad : null, score: found?.score ?? 0, mark: mark(img) } satisfies Seen;
		} finally {
			mat.delete();
		}
	}

	if (ask.kind === 'take') {
		letGo();
		// Any picture the app can read (HEIC too), turned the right way up, as one kind of file.
		const bytes = new Uint8Array(await ask.photo.arrayBuffer());
		let { image } = await decodeImage({ name: ask.name, type: ask.photo.type, bytes });
		const max = Math.max(image.width, image.height);
		const photo = await jpeg(image, 0.92, PHOTO_MAX);
		if (max > PHOTO_MAX) image = await pixels(photo);
		const { cv } = await load();
		const mat = cv.matFromImageData(image);
		try {
			const found = findPage(cv, mat);
			// The live view may have seen the edges better than the still photo does (or the other way round).
			const start = found && found.score >= SURE ? found.quad : ask.hint && scaled(ask.hint, image.width, image.height);
			const sure = !!start;
			const quad = start ? refine(cv, mat, start) : fullFrame(image.width, image.height);
			held = { n: ++takes, mat };
			return { photo, width: image.width, height: image.height, quad, sure, held: takes } satisfies Taken;
		} catch (e) {
			mat.delete();
			throw e;
		}
	}

	if (ask.kind === 'make') {
		const { cv } = await load();
		const { look } = ask;
		let mat: CV;
		if (held && held.n === ask.held) {
			mat = held.mat;
			held = undefined;
		} else {
			letGo();
			mat = cv.matFromImageData(await pixels(ask.photo));
		}
		try {
			const quad = look.quad ?? fullFrame(mat.cols, mat.rows);
			const size = look.width && look.height ? { width: look.width, height: look.height } : undefined;
			const flat = flatten(cv, mat, quad, size);
			mat.delete();
			mat = flat;
			if (ask.half) {
				const w = Math.floor(mat.cols / 2);
				const part = mat.roi(new cv.Rect(ask.half === 'left' ? 0 : mat.cols - w, 0, w, mat.rows));
				const own = part.clone();
				part.delete();
				mat.delete();
				mat = own;
			}
			mat = turn(cv, mat, look.turns);
			let angle = look.tilt;
			if (ask.straighten) {
				const img = toData(mat);
				angle = skewAngle(evenLight(toGray(img.data, img.width, img.height), img.width, img.height), img.width, img.height);
			}
			mat = tilt(cv, mat, angle);
			mat = enhance(cv, mat, look.filter);
			const out = toData(mat);
			return { image: await jpeg(out, 0.92), thumb: await jpeg(out, 0.8, 420), width: out.width, height: out.height, tilt: angle } satisfies Made;
		} finally {
			mat.delete();
		}
	}

	if (ask.kind === 'card') {
		// Both sides of a card, at its real size (85.6 × 54 mm), one above the other on an A4 page at 300 dpi.
		const dot = 300 / 25.4;
		const c = new OffscreenCanvas(Math.round(210 * dot), Math.round(297 * dot));
		const ctx = c.getContext('2d')!;
		ctx.fillStyle = '#fff';
		ctx.fillRect(0, 0, c.width, c.height);
		ctx.imageSmoothingQuality = 'high';
		const [w, h] = [85.6 * dot, 53.98 * dot];
		const tops = ask.sides.length > 1 ? [70 * dot, 150 * dot] : [110 * dot];
		for (const [i, side] of ask.sides.slice(0, 2).entries()) {
			const bmp = await createImageBitmap(side);
			const upright = bmp.height > bmp.width;
			const [cw, ch] = upright ? [h, w] : [w, h];
			ctx.save();
			ctx.beginPath();
			ctx.roundRect((c.width - cw) / 2, tops[i], cw, ch, 3.18 * dot);
			ctx.clip();
			ctx.drawImage(bmp, (c.width - cw) / 2, tops[i], cw, ch);
			ctx.restore();
			bmp.close();
		}
		const img = ctx.getImageData(0, 0, c.width, c.height);
		return { image: await jpeg(img, 0.92), thumb: await jpeg(img, 0.8, 420), width: c.width, height: c.height, tilt: 0 } satisfies Made;
	}

	// How big the file would be at each quality: measured on a few pages, then times all of them.
	const { shrink, QUALITY } = await import('./quality');
	const some = ask.pages.slice(0, 3);
	const sizes: Record<string, number> = {};
	for (const q of Object.keys(QUALITY) as (keyof typeof QUALITY)[]) {
		let sum = 0;
		for (const p of some) sum += (await shrink(p, q)).size;
		sizes[q] = Math.round((sum / some.length) * ask.pages.length);
	}
	return sizes;
}

// One at a time, in order: two big photos in memory at once is what stops a phone.
let queue: Promise<unknown> = Promise.resolve();
self.onmessage = ({ data }: MessageEvent<{ id: number; ask: Ask }>) => {
	queue = queue.then(async () => {
		try {
			self.postMessage({ id: data.id, ok: await answer(data.ask) });
		} catch (e) {
			self.postMessage({ id: data.id, error: e instanceof Error ? (e.stack ?? e.message) : String(e) });
		}
	});
};
