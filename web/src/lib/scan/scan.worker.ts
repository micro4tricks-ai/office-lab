/// <reference lib="webworker" />
/**
 * The scanner's own long-lived worker: OpenCV is loaded once when the scanner opens and stays until
 * it closes. One message at a time; every Mat is deleted before the answer goes back.
 */
import { evenLight, skewAngle, toGray } from '../adapters/ocr/prepare';
import { findPage, refine, SURE, type CV } from './detect';
import { enhance, flatten, tilt, turn, type Filter } from './enhance';
import { Painter } from './gl';
import { readPhoto } from './read-photo';
import { fullFrame, scaled, type Quad } from './geometry';

export type Look = { quad: Quad; turns: number; tilt: number; filter: Filter };
type Half = 'left' | 'right' | undefined;
export type Ask =
	| { kind: 'load' }
	| { kind: 'find'; frame: ImageBitmap }
	/** A new photo (a file, or a frame of the live picture): find the page in it and make it, in one go. */
	| { kind: 'shoot'; key: string; photo: Blob | ImageBitmap; name: string; hint?: Quad; filter: Filter; halves: Half[] }
	| { kind: 'make'; key: string; photo: Blob; look: Look; half?: Half; straighten?: boolean }
	| { kind: 'card'; sides: Blob[] }
	| { kind: 'estimate'; pages: Blob[] };
export type Seen = { quad: Quad | null; score: number; mark: Uint8Array };
export type Made = { image: Blob; thumb: Blob; width: number; height: number; tilt: number };
export type Shot = { photo: Blob; width: number; height: number; quad: Quad; sure: boolean; made: Made[]; took: Took };
/** Milliseconds of each step of one photo, and whether the graphics chip did the drawing. */
export type Took = { open: number; find: number; make: number; all: number; chip: boolean };

/** Photos are kept at this size at most: a page that fills one comes out at about 250 dpi, and phones stay quick. */
const PHOTO_MAX = 3264;
/** The small picture of a page: sharp enough to fill a phone's screen. */
const THUMB = 1000;
/** Where the page is looked for and its edges are set exactly; more pixels do not make it better. */
const LOOK_AT = 1280;
/** Live video is searched smaller: as good on 249 real frames, in half the time. */
const LIVE = 320;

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

async function jpeg(img: ImageData | ImageBitmap | OffscreenCanvas, quality: number, max = Infinity): Promise<Blob> {
	const k = Math.min(1, max / Math.max(img.width, img.height));
	if (img instanceof OffscreenCanvas && k === 1) return img.convertToBlob({ type: 'image/jpeg', quality });
	const c = new OffscreenCanvas(Math.max(1, Math.round(img.width * k)), Math.max(1, Math.round(img.height * k)));
	const ctx = c.getContext('2d')!;
	ctx.imageSmoothingQuality = 'high';
	if (img instanceof ImageData) {
		const bmp = await createImageBitmap(img);
		ctx.drawImage(bmp, 0, 0, c.width, c.height);
		bmp.close();
	} else ctx.drawImage(img, 0, 0, c.width, c.height);
	return c.convertToBlob({ type: 'image/jpeg', quality });
}
/** A bitmap's pixels, made smaller first. */
function pixels(bmp: ImageBitmap, max = Infinity): ImageData {
	const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
	const ctx = new OffscreenCanvas(Math.round(bmp.width * k), Math.round(bmp.height * k)).getContext('2d', { willReadFrequently: true })!;
	ctx.imageSmoothingQuality = 'medium';
	ctx.drawImage(bmp, 0, 0, ctx.canvas.width, ctx.canvas.height);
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

/** The last photo, still unpacked: changing its look again should not wait for that. */
let held: { key: string; bmp: ImageBitmap } | undefined;
function hold(key: string, bmp: ImageBitmap) {
	held?.bmp.close();
	held = { key, bmp };
	onChip = '';
}

/** The graphics chip's page maker; null where it does not work, and OpenCV does it all, slowly. */
let painter: Painter | null | undefined;
/** Which photo is on the chip. */
let onChip = '';
const textTilt = (img: ImageData) => skewAngle(evenLight(toGray(img.data, img.width, img.height), img.width, img.height), img.width, img.height);

async function makePage(key: string, bmp: ImageBitmap, look: Look, half: Half, straighten = false): Promise<Made> {
	const { cv } = await load();
	let drawn: { canvas: OffscreenCanvas; tilt: number } | undefined;
	if (painter?.lost) painter = undefined;
	if (painter !== null)
		try {
			if (!painter) onChip = '';
			painter ??= new Painter();
			if (onChip !== key) painter.load(bmp);
			onChip = key;
			drawn = painter.page(cv, { ...look, half }, straighten ? textTilt : undefined);
		} catch (e) {
			console.warn('[office-lab] scan: without the graphics chip', e);
			painter = painter?.lost ? undefined : null; // a lost chip comes back, a missing one does not
		}
	if (!drawn) drawn = slowPage(cv, bmp, look, half, straighten);
	const { canvas, tilt } = drawn;
	const [width, height] = [canvas.width, canvas.height];
	// Both copies are taken before anything else is drawn on the canvas.
	const [image, thumb] = await Promise.all([jpeg(canvas, 0.9), jpeg(canvas, 0.82, THUMB)]);
	return { image, thumb, width, height, tilt };
}
function slowPage(cv: CV, bmp: ImageBitmap, look: Look, half: Half, straighten: boolean) {
	let mat = cv.matFromImageData(pixels(bmp));
	try {
		const flat = flatten(cv, mat, look.quad);
		mat.delete();
		mat = flat;
		if (half) {
			const w = Math.floor(mat.cols / 2);
			const part = mat.roi(new cv.Rect(half === 'left' ? 0 : mat.cols - w, 0, w, mat.rows));
			const own = part.clone();
			part.delete();
			mat.delete();
			mat = own;
		}
		mat = turn(cv, mat, look.turns);
		const angle = straighten ? textTilt(toData(mat)) : look.tilt;
		mat = tilt(cv, mat, angle);
		mat = enhance(cv, mat, look.filter);
		const canvas = new OffscreenCanvas(mat.cols, mat.rows);
		canvas.getContext('2d')!.putImageData(toData(mat), 0, 0);
		return { canvas, tilt: angle };
	} finally {
		mat.delete();
	}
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
			const found = findPage(cv, mat, LIVE);
			return { quad: found && found.score >= SURE ? found.quad : null, score: found?.score ?? 0, mark: mark(img) } satisfies Seen;
		} finally {
			mat.delete();
		}
	}

	if (ask.kind === 'shoot') {
		const t0 = performance.now();
		// Any picture the app can read (HEIC too), turned the right way up.
		const bmp = ask.photo instanceof ImageBitmap ? ask.photo : await readPhoto(ask.photo, ask.name, PHOTO_MAX);
		hold(ask.key, bmp);
		const { width, height } = bmp;
		const { cv } = await load();
		const t1 = performance.now();
		const small = pixels(bmp, LOOK_AT);
		const mat = cv.matFromImageData(small);
		let quad = fullFrame(width, height);
		let sure = false;
		try {
			const found = findPage(cv, mat);
			const start = found && found.score >= SURE ? found.quad : ask.hint && scaled(ask.hint, small.width, small.height);
			if (start) {
				quad = scaled(refine(cv, mat, start), width / small.width, height / small.height);
				sure = true;
			}
		} finally {
			mat.delete();
		}
		const t2 = performance.now();
		const photo = jpeg(bmp, 0.9);
		const made: Made[] = [];
		for (const half of ask.halves) made.push(await makePage(ask.key, bmp, { quad, turns: 0, tilt: 0, filter: ask.filter }, half));
		const t3 = performance.now();
		const kept = await photo;
		const took: Took = { open: t1 - t0, find: t2 - t1, make: t3 - t2, all: performance.now() - t0, chip: !!painter };
		return { photo: kept, width, height, quad, sure, made, took } satisfies Shot;
	}

	if (ask.kind === 'make') {
		if (held?.key !== ask.key) hold(ask.key, await createImageBitmap(ask.photo));
		return makePage(ask.key, held!.bmp, ask.look, ask.half, ask.straighten);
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
		return { image: await jpeg(img, 0.92), thumb: await jpeg(img, 0.82, THUMB), width: c.width, height: c.height, tilt: 0 } satisfies Made;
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
