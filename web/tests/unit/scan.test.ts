import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import jpeg from 'jpeg-js';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { findPage, refine, SURE } from '../../src/lib/scan/detect';
import { enhance, flatten, tilt, turn } from '../../src/lib/scan/enhance';
import { dist, fullFrame, iou, isConvex, ordered, pageSize, type Quad } from '../../src/lib/scan/geometry';
import { units } from '../../src/lib/scan/scan.svelte';
import { drawnTo, squareTo } from '../../src/lib/scan/gl';
import { jpegSize } from '../../src/lib/scan/read-photo';
import { steady } from '../../src/lib/scan/steady';
import type { ScanPage } from '../../src/lib/scan/store';
import { openCv } from '../scan-cv';

const dir = fileURLToPath(new URL('../fixtures/scan/', import.meta.url));
const truth = JSON.parse(readFileSync(dir + 'corners.json', 'utf8')) as Record<string, Quad>;
const CASES = ['tilted', 'shadow', 'lowlight', 'darktable', 'white'] as const;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let cv: any;
vi.setConfig({ testTimeout: 60_000 }); // whole photos, on a computer that may be busy
beforeAll(async () => {
	cv = await openCv();
});
function photo(name: string) {
	const { data, width, height } = jpeg.decode(readFileSync(dir + name), { useTArray: true });
	const m = new cv.Mat(height, width, cv.CV_8UC4);
	m.data.set(data);
	return m;
}

describe('geometry', () => {
	const page: Quad = [{ x: 10, y: 20 }, { x: 110, y: 20 }, { x: 110, y: 170 }, { x: 10, y: 170 }];
	test('corners come out in reading order whatever order they were found in', () => {
		expect(ordered([page[2], page[0], page[3], page[1]])).toEqual(page);
	});
	test('crossed corners are not a page', () => {
		expect(isConvex(page)).toBe(true);
		expect(isConvex([page[0], page[2], page[1], page[3]])).toBe(false);
	});
	test('a nearly A4 page becomes exactly A4; a receipt keeps its shape', () => {
		const a4 = pageSize(fullFrame(1000, 1430), 1000, 1430);
		expect(a4.height / a4.width).toBeCloseTo(297 / 210, 2);
		const receipt = pageSize(fullFrame(300, 1500), 300, 1500);
		expect(receipt.height / receipt.width).toBeCloseTo(5, 1);
	});
	test('no page is made bigger than A4 at 300 dpi', () => {
		expect(Math.max(...Object.values(pageSize(fullFrame(6000, 8000), 6000, 8000)))).toBeLessThanOrEqual(3508);
	});
});

describe('finding the page (drawn photos with known corners)', () => {
	test.each(CASES)('%s: all four photos, corners within 1% of the picture', (name) => {
		for (let i = 1; i <= 4; i++) {
			const file = `${name}-${i}.jpg`;
			const m = photo(file);
			const found = findPage(cv, m);
			expect(found?.score ?? 0, `${file} is sure`).toBeGreaterThanOrEqual(SURE);
			const q = refine(cv, m, found!.quad);
			const off = Math.max(...q.map((p, k) => dist(p, truth[file][k]))) / Math.max(m.cols, m.rows);
			console.log(`${file}: furthest corner off by ${(100 * off).toFixed(2)}%, overlap ${iou(q, truth[file]).toFixed(3)}`);
			expect(off, file).toBeLessThan(0.01);
			m.delete();
		}
	});
	test('no page in the picture: it does not claim one', () => {
		const m = new cv.Mat(960, 720, cv.CV_8UC4, new cv.Scalar(150, 110, 70, 255));
		expect(findPage(cv, m)?.score ?? 0).toBeLessThan(SURE);
		m.delete();
	});
});

describe('enhancing', () => {
	/** Brightness of the paper (the brightest tenth) in each ninth of the page: how even the light is. */
	function evenness(m: { data: Uint8Array; cols: number; rows: number }) {
		const out: number[] = [];
		for (let r = 0; r < 3; r++)
			for (let c = 0; c < 3; c++) {
				const v: number[] = [];
				for (let y = Math.floor((m.rows * (r + 0.1)) / 3); y < (m.rows * (r + 0.9)) / 3; y += 4)
					for (let x = Math.floor((m.cols * (c + 0.1)) / 3); x < (m.cols * (c + 0.9)) / 3; x += 4) v.push(m.data[(y * m.cols + x) * 4 + 1]);
				v.sort((a, b) => b - a);
				out.push(v[Math.floor(v.length / 10)]);
			}
		return Math.max(...out) - Math.min(...out);
	}
	const cut = (file: string) => {
		const m = photo(file);
		const flat = flatten(cv, m, truth[file]);
		m.delete();
		return flat;
	};
	test('a shadow across the page goes', () => {
		for (let i = 1; i <= 4; i++)
			for (const filter of ['shadow', 'color', 'gray'] as const) {
				const before = cut(`shadow-${i}.jpg`);
				const was = evenness(before);
				const after = enhance(cv, before, filter);
				expect(was, `shadow-${i}`).toBeGreaterThan(60);
				expect(evenness(after), `shadow-${i} ${filter}`).toBeLessThan(15);
				after.delete();
			}
	});
	test('and leaves no gray streak along its edge', () => {
		for (let i = 1; i <= 4; i++) {
			const m = enhance(cv, cut(`shadow-${i}.jpg`), 'color');
			// The empty bottom margin, where the shadow crosses bare paper.
			let low = 255;
			for (let x = Math.floor(m.cols * 0.05); x < m.cols * 0.95; x++) {
				let s = 0;
				let n = 0;
				for (let y = Math.floor(m.rows * 0.95); y < m.rows * 0.98; y++, n++) s += m.data[(y * m.cols + x) * 4 + 1];
				low = Math.min(low, s / n);
			}
			console.log(`shadow-${i}: darkest column of bare paper ${low.toFixed(0)}`);
			expect(low, `shadow-${i}`).toBeGreaterThan(240);
			m.delete();
		}
	});
	test('a dark photo becomes a white page', () => {
		const m = enhance(cv, cut('lowlight-1.jpg'), 'color');
		const v = [...m.data].filter((_: number, i: number) => i % 4 === 1).sort((a: number, b: number) => a - b);
		expect(v[Math.floor(v.length / 2)]).toBeGreaterThan(235);
		m.delete();
	});
	test('black and white has only black and white, and not a black page', () => {
		const m = enhance(cv, cut('shadow-2.jpg'), 'bw');
		let black = 0;
		for (let i = 0; i < m.data.length; i += 4) {
			if (m.data[i] !== 0 && m.data[i] !== 255) throw new Error(`gray ${m.data[i]}`);
			if (!m.data[i]) black++;
		}
		const share = black / (m.data.length / 4);
		expect(share).toBeGreaterThan(0.01);
		expect(share).toBeLessThan(0.15);
		m.delete();
	});
	test('a blue stamp stays blue', () => {
		const m = enhance(cv, cut('shadow-1.jpg'), 'color');
		let blue = 0;
		for (let i = 0; i < m.data.length; i += 4) if (m.data[i + 2] - m.data[i] > 60) blue++;
		expect(blue).toBeGreaterThan(300);
		m.delete();
	});
	test('turning and tilting', () => {
		let m = new cv.Mat(300, 200, cv.CV_8UC4, new cv.Scalar(255, 255, 255, 255));
		m = turn(cv, m, 1);
		expect([m.cols, m.rows]).toEqual([300, 200]);
		m = tilt(cv, m, 3);
		expect([m.cols, m.rows]).toEqual([300, 200]);
		m.delete();
	});
});

describe('taking the page by itself', () => {
	const q = (d = 0): Quad => [{ x: 50 + d, y: 50 }, { x: 300 + d, y: 50 }, { x: 300 + d, y: 400 }, { x: 50 + d, y: 400 }];
	const mark = (v: number) => new Uint8Array(256).fill(v);
	const f = (at: number, quad: Quad | null = q(), v = 100) => ({ quad, mark: mark(v), at, size: 480 });

	test('only after it was held still for the whole time', () => {
		const s = steady(700);
		expect(s.see(f(0))).toBe(0);
		expect(s.see(f(400))).toBeLessThan(1);
		expect(s.see(f(700))).toBe(1);
	});
	test('a moving page starts the wait again', () => {
		const s = steady(700);
		s.see(f(0));
		s.see(f(600));
		expect(s.see(f(700, q(60)))).toBe(0);
	});
	test('the same page is not taken twice; another one is', () => {
		const s = steady(700);
		s.see(f(0));
		s.see(f(700));
		s.took();
		expect(s.see(f(800))).toBe(0);
		expect(s.see(f(3000))).toBe(0);
		s.see(f(3100, q(), 140));
		expect(s.see(f(3900, q(), 140))).toBe(1);
	});
	test('taking the page away also makes room for the next', () => {
		const s = steady(700);
		s.see(f(0));
		s.see(f(700));
		s.took();
		s.see(f(800, null));
		s.see(f(900));
		expect(s.see(f(1700))).toBe(1);
	});
});

test('the two sides of a card leave as one sheet, where the first side is', () => {
	const p = (id: string, card?: string) => ({ id, card, mode: card ? 'card' : 'document' }) as ScanPage;
	const u = units([p('a'), p('b', 'x'), p('c'), p('d', 'x'), p('e', 'y')]);
	expect(u.map((x) => x.pages.map((q) => q.id))).toEqual([['a'], ['b', 'd'], ['c'], ['e']]);
});

test('a photo says how big it is, turned the way it is seen, without being unpacked', () => {
	expect(jpegSize(readFileSync(dir + 'tilted-1.jpg'))).toEqual({ width: 960, height: 1280 });
	const turned = readFileSync(dir + '../images/photo.jpg');
	const { width, height } = jpeg.decode(turned);
	expect(jpegSize(turned)).toEqual({ width: height, height: width });
	expect(jpegSize(readFileSync(dir + '../images/alpha.png'))).toBeNull();
});

describe('the drawing matrices', () => {
	const go = (m: number[], x: number, y: number) => {
		const w = m[6] * x + m[7] * y + m[8];
		return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w].map((v) => Math.round(v * 1000) / 1000);
	};
	test('the corners of the page land on the corners in the photo', () => {
		const q: Quad = [{ x: 0.2, y: 0.1 }, { x: 0.8, y: 0.15 }, { x: 0.9, y: 0.9 }, { x: 0.1, y: 0.85 }];
		const m = squareTo(q);
		expect([go(m, 0, 0), go(m, 1, 0), go(m, 1, 1), go(m, 0, 1)]).toEqual(q.map((p) => [p.x, p.y]));
	});
	test('a quarter turn clockwise: the top left shows what was at the bottom left', () => {
		expect(go(drawnTo(undefined, 1, 0, 100, 100), 0, 0)).toEqual([0, 1]);
		expect(go(drawnTo(undefined, 2, 0, 100, 100), 0, 0)).toEqual([1, 1]);
		expect(go(drawnTo(undefined, 3, 0, 100, 100), 0, 0)).toEqual([1, 0]);
	});
	test('the right half, and a tilt that keeps the middle', () => {
		expect(go(drawnTo('right', 0, 0, 50, 100), 0, 0)).toEqual([0.5, 0]);
		expect(go(drawnTo(undefined, 0, 5, 200, 300), 0.5, 0.5)).toEqual([0.5, 0.5]);
	});
});
