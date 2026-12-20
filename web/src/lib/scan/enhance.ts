import { pageSize, type Quad } from './geometry';
import type { CV } from './detect';

export type Filter = 'original' | 'color' | 'gray' | 'bw' | 'shadow' | 'board';

/** Cuts the page out of the photo and flattens it. The result is a new RGBA Mat (the caller deletes it). */
export function flatten(cv: CV, rgba: CV, quad: Quad, size = pageSize(quad, rgba.cols, rgba.rows)): CV {
	const { width, height } = size;
	const from = cv.matFromArray(4, 1, cv.CV_32FC2, quad.flatMap((p) => [p.x, p.y]));
	const to = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, width, 0, width, height, 0, height]);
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

/** The paper's own brightness everywhere (no print on it), as a one-channel Mat of the picture's size. */
function paper(cv: CV, plane: CV): CV {
	const k = 400 / Math.max(plane.cols, plane.rows);
	const small = new cv.Mat();
	cv.resize(plane, small, new cv.Size(Math.max(8, Math.round(plane.cols * k)), Math.max(8, Math.round(plane.rows * k))), 0, 0, cv.INTER_AREA);
	const kernel = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(9, 9));
	cv.dilate(small, small, kernel);
	cv.medianBlur(small, small, 21);
	cv.GaussianBlur(small, small, new cv.Size(9, 9), 0);
	const out = new cv.Mat();
	cv.resize(small, out, new cv.Size(plane.cols, plane.rows), 0, 0, cv.INTER_LINEAR);
	small.delete();
	kernel.delete();
	return out;
}

/** Levels as a lookup: `black` and below → 0, `white` and above → 255. */
function levels(cv: CV, mat: CV, black: number, white: number, gamma = 1) {
	const table = Array.from({ length: 256 }, (_, i) => Math.round(255 * Math.min(1, Math.max(0, (i - black) / (white - black))) ** gamma));
	const lut = cv.matFromArray(1, 256, cv.CV_8U, table);
	cv.LUT(mat, lut, mat);
	lut.delete();
}

/** Applies a look in place of `mat` (RGBA in, RGBA out). */
export function enhance(cv: CV, mat: CV, filter: Filter): CV {
	if (filter === 'original') return mat;
	const trash: { delete(): void }[] = [];
	const keep = <T extends { delete(): void }>(m: T): T => (trash.push(m), m);
	try {
		const out = new cv.Mat();
		if (filter === 'gray' || filter === 'bw') {
			const gray = keep(new cv.Mat());
			cv.cvtColor(mat, gray, cv.COLOR_RGBA2GRAY);
			const light = keep(paper(cv, gray));
			const even = keep(new cv.Mat());
			cv.divide(gray, light, even, 255);
			if (filter === 'gray') levels(cv, even, 40, 238, 1.15);
			else {
				// Black and white by what is around each point, so faint pen and bold print both survive.
				cv.GaussianBlur(even, even, new cv.Size(3, 3), 0);
				const block = Math.max(15, Math.round(Math.max(mat.cols, mat.rows) / 45) | 1);
				cv.adaptiveThreshold(even, even, 255, cv.ADAPTIVE_THRESH_GAUSSIAN_C, cv.THRESH_BINARY, block, 14);
				cv.medianBlur(even, even, 3);
			}
			cv.cvtColor(even, out, cv.COLOR_GRAY2RGBA);
		} else {
			// Light comes off the brightness alone, so stamps, ink and highlighter keep their colour.
			const rgb = keep(new cv.Mat());
			cv.cvtColor(mat, rgb, cv.COLOR_RGBA2RGB);
			const channels = keep(new cv.MatVector());
			cv.split(rgb, channels);
			const done = keep(new cv.MatVector());
			for (let c = 0; c < 3; c++) {
				const plane = keep(channels.get(c));
				// Per channel: this also takes out the yellow of a lamp.
				const light = keep(paper(cv, plane));
				const even = keep(new cv.Mat());
				cv.divide(plane, light, even, 255);
				if (filter === 'color') levels(cv, even, 18, 244, 1.1);
				if (filter === 'board') levels(cv, even, 70, 236, 1.5);
				done.push_back(even);
			}
			const mixed = keep(new cv.Mat());
			cv.merge(done, mixed);
			if (filter !== 'shadow') {
				const hsv = keep(new cv.Mat());
				cv.cvtColor(mixed, hsv, cv.COLOR_RGB2HSV);
				const px = hsv.data as Uint8Array;
				const more = filter === 'board' ? 1.5 : 1.15;
				for (let i = 1; i < px.length; i += 3) px[i] = Math.min(255, px[i] * more);
				cv.cvtColor(hsv, mixed, cv.COLOR_HSV2RGB);
			}
			cv.cvtColor(mixed, out, cv.COLOR_RGB2RGBA);
		}
		mat.delete();
		return out;
	} finally {
		for (const m of trash) m.delete();
	}
}
