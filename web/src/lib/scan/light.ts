import type { CV } from './detect';
import { ink, paper, pictures, type Filter } from './enhance';

export type { CV };
/** What the graphics chip needs to know about a page: the light on it, and how dark its print is. */
export type Light = {
	/** The paper's own brightness, per colour. */
	paper: ImageData;
	/** Mean brightness around each point once the light is even, in the red channel (for black and white). */
	around: ImageData;
	inkColor: number;
	inkGray: number;
};

/** Works the light out from a flat copy of the page about 700 pixels long. */
export function lightOf(cv: CV, page: ImageData): Light {
	const trash: { delete(): void }[] = [];
	const keep = <T extends { delete(): void }>(m: T): T => (trash.push(m), m);
	try {
		const mat = keep(cv.matFromImageData(page));
		const gray = keep(new cv.Mat());
		cv.cvtColor(mat, gray, cv.COLOR_RGBA2GRAY);
		const busy = keep(pictures(cv, gray));
		const planes = keep(new cv.MatVector());
		cv.split(mat, planes);
		const n = page.width * page.height;
		const map = new ImageData(page.width, page.height);
		const even = new Uint8Array(n);
		const rgb = [0.299, 0.587, 0.114];
		const sum = new Float32Array(n);
		let green = even;
		for (let c = 0; c < 3; c++) {
			const plane = keep(planes.get(c));
			const light = keep(paper(cv, plane, busy));
			const flat = new Uint8Array(n);
			// `.data` builds a new view at every use: once, outside the loop.
			const lit = light.data as Uint8Array;
			const px = plane.data as Uint8Array;
			for (let i = 0; i < n; i++) {
				const l = lit[i];
				map.data[4 * i + c] = l;
				const e = Math.min(255, (px[i] * 255) / Math.max(5, l));
				flat[i] = e;
				sum[i] += e * rgb[c];
			}
			if (c === 1) green = flat;
		}
		for (let i = 0; i < n; i++) {
			map.data[4 * i + 3] = 255;
			even[i] = sum[i];
		}
		const mean = keep(cv.matFromArray(page.height, page.width, cv.CV_8U, even));
		const block = Math.max(9, Math.round(Math.max(page.width, page.height) / 45) | 1);
		cv.blur(mean, mean, new cv.Size(block, block));
		const around = new ImageData(page.width, page.height);
		const means = mean.data as Uint8Array;
		for (let i = 0; i < n; i++) {
			around.data[4 * i] = means[i];
			around.data[4 * i + 3] = 255;
		}
		return { paper: map, around, inkColor: ink(green, 1), inkGray: ink(even, 1) };
	} finally {
		for (const m of trash) m.delete();
	}
}

export const levelsOf = (filter: Filter, l: Light) =>
	filter === 'gray'
		? { black: l.inkGray, white: 238, gamma: 1.1, more: 1 }
		: filter === 'board'
			? { black: 70, white: 236, gamma: 1.5, more: 1.5 }
			: { black: 0.5 * l.inkColor, white: 242, gamma: 1.1, more: 1.15 };
