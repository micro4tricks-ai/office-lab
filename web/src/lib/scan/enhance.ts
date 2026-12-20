import { isWhole, MARGIN, pageSize, type Quad } from './geometry';
import type { CV } from './detect';

export type Filter = 'original' | 'color' | 'gray' | 'bw' | 'shadow' | 'board';

/** Cuts the page out of the photo and flattens it. The result is a new RGBA Mat (the caller deletes it). */
export function flatten(cv: CV, rgba: CV, quad: Quad, size = pageSize(quad, rgba.cols, rgba.rows)): CV {
	const { width, height } = size;
	const from = cv.matFromArray(4, 1, cv.CV_32FC2, quad.flatMap((p) => [p.x, p.y]));
	// A hair inside the edges, or a line of the desk stays along them. Not for the whole picture.
	const m0 = isWhole(quad, rgba.cols, rgba.rows) ? 0 : MARGIN * Math.max(width, height);
	const to = cv.matFromArray(4, 1, cv.CV_32FC2, [-m0, -m0, width + m0, -m0, width + m0, height + m0, -m0, height + m0]);
	const m = cv.getPerspectiveTransform(from, to);
	const out = new cv.Mat();
	cv.warpPerspective(rgba, out, m, new cv.Size(width, height), cv.INTER_LINEAR, cv.BORDER_REPLICATE);
	for (const x of [from, to, m]) x.delete();
	return out;
}

/** Quarter turns clockwise, in place of `mat`. */
export function turn(cv: CV, mat: CV, turns: number): CV {
	const n = ((turns % 4) + 4) % 4;
	if (!n) return mat;
	const out = new cv.Mat();
	cv.rotate(mat, out, [cv.ROTATE_90_CLOCKWISE, cv.ROTATE_180, cv.ROTATE_90_COUNTERCLOCKWISE][n - 1]);
	mat.delete();
	return out;
}

/** A few degrees, to straighten the text lines; the corners that open up are filled from the edge. */
export function tilt(cv: CV, mat: CV, degrees: number): CV {
	if (Math.abs(degrees) < 0.1) return mat;
	const m = cv.getRotationMatrix2D(new cv.Point(mat.cols / 2, mat.rows / 2), degrees, 1);
	const out = new cv.Mat();
	cv.warpAffine(mat, out, m, new cv.Size(mat.cols, mat.rows), cv.INTER_LINEAR, cv.BORDER_REPLICATE);
	m.delete();
	mat.delete();
	return out;
}

/** The light on the page is worked out on a small copy, this long. */
const SMALL = 400;
function reduced(cv: CV, plane: CV): CV {
	const k = SMALL / Math.max(plane.cols, plane.rows);
	const small = new cv.Mat();
	cv.resize(plane, small, new cv.Size(Math.max(8, Math.round(plane.cols * k)), Math.max(8, Math.round(plane.rows * k))), 0, 0, cv.INTER_AREA);
	return small;
}
/** Print lifted off the paper. Closing leaves the edge of a shadow where it is (dilating alone moves it). */
function bare(cv: CV, small: CV) {
	const kernel = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(9, 9));
	cv.morphologyEx(small, small, cv.MORPH_CLOSE, kernel);
	cv.medianBlur(small, small, 7);
	kernel.delete();
}

/**
 * Where a printed picture is (1) and where there is paper (0), on the small copy: pictures stay busy
 * after the print is lifted off; a shadow is one smooth step.
 */
export function pictures(cv: CV, gray: CV): CV {
	const small = reduced(cv, gray);
	bare(cv, small);
	const three = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3));
	const big = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(19, 19));
	const step = new cv.Mat();
	cv.morphologyEx(small, step, cv.MORPH_GRADIENT, three);
	const busy = new cv.Mat(small.rows, small.cols, cv.CV_8U);
	// `.data` builds a new view at every use: once, outside the loops (and after the Mats are made).
	const [S, B, C] = [step.data, busy.data, small.data] as Uint8Array[];
	for (let i = 0; i < S.length; i++) B[i] = S[i] > 0.05 * C[i] + 2 ? 255 : 0;
	cv.blur(busy, busy, new cv.Size(25, 25));
	cv.threshold(busy, busy, 90, 1, cv.THRESH_BINARY);
	cv.morphologyEx(busy, busy, cv.MORPH_CLOSE, big);
	cv.dilate(busy, busy, big);
	for (const m of [small, three, big, step]) m.delete();
	return busy;
}

/** The paper's own brightness everywhere, as a one-channel Mat of the plane's size; under pictures it is guessed from around them. */
export function paper(cv: CV, plane: CV, busy: CV): CV {
	const small = reduced(cv, plane);
	bare(cv, small);
	const { cols, rows } = small;
	if (cv.countNonZero(busy)) {
		const known = new cv.Mat(rows, cols, cv.CV_32F);
		const weight = new cv.Mat(rows, cols, cv.CV_32F);
		const bright: number[] = [];
		{
			const [B, C] = [busy.data, small.data] as Uint8Array[];
			const [K, W] = [known.data32F, weight.data32F] as Float32Array[];
			for (let i = 0; i < cols * rows; i++) {
				const w = B[i] ? 0 : 1;
				K[i] = w * C[i];
				W[i] = w;
				if (w) bright.push(C[i]);
			}
		}
		// Hardly any paper (a full-page picture): even light, as bright as the brightest of it.
		const all = bright.length > 0.03 * cols * rows ? bright : [...small.data];
		all.sort((a, b) => a - b);
		const rest = all[Math.floor(all.length * 0.95)];
		for (const size of [31, 91, 201]) {
			const k = new cv.Mat();
			const w = new cv.Mat();
			cv.blur(known, k, new cv.Size(size, size));
			cv.blur(weight, w, new cv.Size(size, size));
			const [B, C] = [busy.data, small.data] as Uint8Array[];
			const [K, W] = [k.data32F, w.data32F] as Float32Array[];
			for (let i = 0; i < cols * rows; i++)
				if (B[i] === 1 && W[i] > 0.08) {
					C[i] = K[i] / W[i];
					B[i] = 2; // filled
				}
			k.delete();
			w.delete();
		}
		const [B, C] = [busy.data, small.data] as Uint8Array[];
		for (let i = 0; i < cols * rows; i++)
			if (B[i] === 1) C[i] = rest;
			else if (B[i] === 2) B[i] = 1;
		known.delete();
		weight.delete();
	}
	cv.GaussianBlur(small, small, new cv.Size(5, 5), 0);
	const out = new cv.Mat();
	cv.resize(small, out, new cv.Size(plane.cols, plane.rows), 0, 0, cv.INTER_LINEAR);
	small.delete();
	return out;
}

/** How dark the ink is (the darkest half per cent), so that it can be made properly black. */
export function ink(px: Uint8Array, step: number): number {
	const count = new Uint32Array(256);
	let n = 0;
	for (let i = 0; i < px.length; i += step * 7, n++) count[px[i]]++;
	let sum = 0;
	for (let v = 0; v < 256; v++) if ((sum += count[v]) > 0.005 * n) return Math.min(v, 110);
	return 110;
}

/** Levels as a table: `black` and below → 0, `white` and above → 255. */
const levels = (black: number, white: number, gamma = 1) =>
	Uint8ClampedArray.from({ length: 256 }, (_, i) => 255 * Math.min(1, Math.max(0, (i - black) / (white - black))) ** gamma);

/**
 * Levels, then colours, in one pass over an RGBA picture: real colours get stronger by `more`, and the
 * faint tint a camera gives to black print and white paper goes.
 */
function vivid(px: Uint8Array, table: Uint8ClampedArray, more: number) {
	const gain = Float32Array.from({ length: 256 }, (_, d) => 0.25 + (more - 0.25) * Math.min(1, Math.max(0, (d - 18) / 42)));
	for (let i = 0; i < px.length; i += 4) {
		const r = table[px[i]];
		const g = table[px[i + 1]];
		const b = table[px[i + 2]];
		const top = r > g ? (r > b ? r : b) : g > b ? g : b;
		const low = r < g ? (r < b ? r : b) : g < b ? g : b;
		const k = gain[top - low];
		const R = top - (top - r) * k;
		const G = top - (top - g) * k;
		const B = top - (top - b) * k;
		px[i] = R < 0 ? 0 : R;
		px[i + 1] = G < 0 ? 0 : G;
		px[i + 2] = B < 0 ? 0 : B;
	}
}

/** Black-and-white pages are at least this long (about 210 dpi on A4). */
const BW_SIDE = 2480;

/** Applies a look in place of `mat` (RGBA in, RGBA out). */
export function enhance(cv: CV, mat: CV, filter: Filter): CV {
	if (filter === 'original') return mat;
	const trash: { delete(): void }[] = [];
	const keep = <T extends { delete(): void }>(m: T): T => (trash.push(m), m);
	try {
		const out = new cv.Mat();
		const gray = keep(new cv.Mat());
		cv.cvtColor(mat, gray, cv.COLOR_RGBA2GRAY);
		const busy = keep(pictures(cv, gray));
		if (filter === 'gray' || filter === 'bw') {
			const light = keep(paper(cv, gray, busy));
			const even = keep(new cv.Mat());
			cv.divide(gray, light, even, 255);
			if (filter === 'gray') {
				const px = even.data as Uint8Array;
				const table = levels(ink(px, 1), 238, 1.1);
				for (let i = 0; i < px.length; i++) px[i] = table[px[i]];
			} else {
				// Black and white by what is around each point, so faint pen and bold print both survive.
				// Small pictures are enlarged first: at one pixel a stroke, thin Arabic letters close up.
				const k = BW_SIDE / Math.max(even.cols, even.rows);
				if (k > 1) cv.resize(even, even, new cv.Size(Math.round(even.cols * k), Math.round(even.rows * k)), 0, 0, cv.INTER_CUBIC);
				cv.GaussianBlur(even, even, new cv.Size(3, 3), 0);
				const block = Math.max(15, Math.round(Math.max(even.cols, even.rows) / 45) | 1);
				// What is really dark is black whatever lies around it (pictures, dark table headings).
				const dark = keep(new cv.Mat());
				cv.threshold(even, dark, 80, 255, cv.THRESH_BINARY);
				cv.adaptiveThreshold(even, even, 255, cv.ADAPTIVE_THRESH_MEAN_C, cv.THRESH_BINARY, block, 14);
				cv.bitwise_and(even, dark, even);
				cv.medianBlur(even, even, 3);
			}
			cv.cvtColor(even, out, cv.COLOR_GRAY2RGBA);
		} else {
			// The light comes off each colour by itself: this also takes out the yellow of a lamp.
			const rgb = keep(new cv.Mat());
			cv.cvtColor(mat, rgb, cv.COLOR_RGBA2RGB);
			const channels = keep(new cv.MatVector());
			cv.split(rgb, channels);
			const done = keep(new cv.MatVector());
			for (let c = 0; c < 3; c++) {
				const plane = keep(channels.get(c));
				const light = keep(paper(cv, plane, busy));
				const even = keep(new cv.Mat());
				cv.divide(plane, light, even, 255);
				done.push_back(even);
			}
			const mixed = keep(new cv.Mat());
			cv.merge(done, mixed);
			cv.cvtColor(mixed, out, cv.COLOR_RGB2RGBA);
			if (filter === 'color') vivid(out.data, levels(0.8 * ink(out.data.subarray(1), 4), 242, 1.1), 1.15);
			if (filter === 'board') vivid(out.data, levels(70, 236, 1.5), 1.5);
		}
		mat.delete();
		return out;
	} finally {
		for (const m of trash) m.delete();
	}
}
