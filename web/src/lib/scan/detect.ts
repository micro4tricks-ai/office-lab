import { angles, area, isConvex, ordered, type Point, type Quad } from './geometry';

/** The OpenCV build (its typings are huge and partial; the few calls used here are covered by tests). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type CV = any;

export type Found = { quad: Quad; score: number };
/** Below this the page is not certain: show the whole picture and let the person place the corners. */
export const SURE = 0.5;

/** Pictures are searched at this size: enough for the edges, fast enough for live video. */
export const SEARCH = 480;

type Field = { w: number; h: number; gx: Float32Array; gy: Float32Array; strong: number };
type Line = { a: number; b: number; c: number; weight: number; flat: boolean };

/** Strength of the edge along a side: how much of it has a real brightness step across it, all in one direction. */
function sideSupport(f: Field, p: Point, q: Point): number {
	const len = Math.hypot(q.x - p.x, q.y - p.y);
	const nx = (q.y - p.y) / len;
	const ny = -(q.x - p.x) / len;
	const n = Math.max(12, Math.min(48, Math.round(len / 6)));
	let plus = 0;
	let minus = 0;
	let seen = 0;
	for (let i = 0; i < n; i++) {
		const t = 0.04 + (0.92 * i) / (n - 1);
		const x = p.x + t * (q.x - p.x);
		const y = p.y + t * (q.y - p.y);
		let up = 0;
		let down = 0;
		let inside = false;
		for (let d = -2; d <= 2; d++) {
			const xi = Math.round(x + d * nx);
			const yi = Math.round(y + d * ny);
			if (xi < 1 || yi < 1 || xi >= f.w - 1 || yi >= f.h - 1) continue;
			inside = true;
			const k = yi * f.w + xi;
			const g = f.gx[k] * nx + f.gy[k] * ny;
			if (g > up) up = g;
			if (-g > down) down = -g;
		}
		if (!inside) continue;
		seen++;
		plus += Math.min(1, up / f.strong);
		minus += Math.min(1, down / f.strong);
	}
	// A side running along the picture's border cannot be seen: it counts for little.
	if (seen < n * 0.5) return 0.25;
	return Math.max(plus, minus) / seen;
}

function score(f: Field, q: Quad): number {
	if (!isConvex(q)) return 0;
	const share = area(q) / (f.w * f.h);
	if (share < 0.06) return 0;
	const deg = angles(q);
	if (deg.some((d) => d < 45 || d > 135)) return 0;
	const s = [0, 1, 2, 3].map((i) => sideSupport(f, q[i], q[(i + 1) % 4])).sort((a, b) => a - b);
	// The weakest sides decide: three good sides and an invented one are not a page.
	const edges = 0.35 * s[0] + 0.3 * s[1] + 0.2 * s[2] + 0.15 * s[3];
	const square = 1 - Math.max(...deg.map((d) => Math.abs(d - 90))) / 180;
	return edges * square * (0.72 + 0.28 * Math.min(1, Math.sqrt(share) / 0.75));
}

const meet = (l: Line, m: Line): Point | null => {
	const d = l.a * m.b - m.a * l.b;
	return Math.abs(d) < 0.2 ? null : { x: (l.b * m.c - m.b * l.c) / d, y: (m.a * l.c - l.a * m.c) / d };
};

/**
 * Finds the page in a picture (RGBA Mat). Candidates come from closed outlines and from pairs of
 * long straight lines (an outline is often broken by fingers, shadows or a white table); each is
 * scored by how well its four sides sit on real edges, and the best one wins.
 */
export function findPage(cv: CV, rgba: CV, size = SEARCH): Found | null {
	const trash: { delete(): void }[] = [];
	const keep = <T extends { delete(): void }>(m: T): T => (trash.push(m), m);
	try {
		const k = size / Math.max(rgba.cols, rgba.rows);
		const w = Math.round(rgba.cols * k);
		const h = Math.round(rgba.rows * k);
		const small = keep(new cv.Mat());
		cv.resize(rgba, small, new cv.Size(w, h), 0, 0, cv.INTER_AREA);
		const rgb = keep(new cv.Mat());
		cv.cvtColor(small, rgb, cv.COLOR_RGBA2RGB);
		const lab = keep(new cv.Mat());
		cv.cvtColor(rgb, lab, cv.COLOR_RGB2Lab);
		const planes = keep(new cv.MatVector());
		cv.split(lab, planes);

		// One gradient field from brightness and colour: at each pixel the channel that changes most.
		const gx = new Float32Array(w * h);
		const gy = new Float32Array(w * h);
		const blur = keep(new cv.Mat());
		const dx = keep(new cv.Mat());
		const dy = keep(new cv.Mat());
		const edges = keep(cv.Mat.zeros(h, w, cv.CV_8U));
		const one = keep(new cv.Mat());
		for (let c = 0; c < 3; c++) {
			const plane = keep(planes.get(c));
			// The median takes out print and cloth texture but keeps the page's straight edges.
			cv.medianBlur(plane, blur, c ? 5 : 7);
			cv.Sobel(blur, dx, cv.CV_32F, 1, 0, 3, 1 / 4);
			cv.Sobel(blur, dy, cv.CV_32F, 0, 1, 3, 1 / 4);
			const weight = c ? 1.4 : 1;
			const X = dx.data32F as Float32Array;
			const Y = dy.data32F as Float32Array;
			for (let i = 0; i < gx.length; i++) {
				const x = X[i] * weight;
				const y = Y[i] * weight;
				if (x * x + y * y > gx[i] * gx[i] + gy[i] * gy[i]) {
					gx[i] = x;
					gy[i] = y;
				}
			}
			cv.Canny(blur, one, c ? 14 : 22, c ? 34 : 60);
			cv.bitwise_or(edges, one, edges);
		}
		const sizes = new Float32Array(Math.ceil(gx.length / 7));
		for (let i = 0, j = 0; i < gx.length; i += 7) sizes[j++] = Math.hypot(gx[i], gy[i]);
		sizes.sort();
		// "Strong" adapts to the light: a page on a white table has faint edges, but they stand out there.
		const strong = Math.min(30, Math.max(7, sizes[Math.floor(sizes.length * 0.95)] * 0.9));
		const f: Field = { w, h, gx, gy, strong };

		let best: Found | null = null;
		const tryQuad = (points: readonly Point[]) => {
			const quad = ordered(points);
			const slack = 0.06 * Math.max(w, h);
			if (quad.some((p) => p.x < -slack || p.y < -slack || p.x > w + slack || p.y > h + slack)) return;
			const s = score(f, quad);
			if (s > (best?.score ?? 0)) best = { quad, score: s };
		};

		// 1. Closed outlines.
		const kernel = keep(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3)));
		const thick = keep(new cv.Mat());
		cv.dilate(edges, thick, kernel);
		const outlines = keep(new cv.MatVector());
		const tree = keep(new cv.Mat());
		cv.findContours(thick, outlines, tree, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);
		const poly = keep(new cv.Mat());
		const hull = keep(new cv.Mat());
		for (let i = 0; i < outlines.size(); i++) {
			const o = outlines.get(i);
			const box = cv.boundingRect(o);
			if (box.width * box.height > 0.06 * w * h) {
				cv.convexHull(o, hull);
				const round = cv.arcLength(hull, true);
				for (const eps of [0.02, 0.04, 0.07]) {
					cv.approxPolyDP(hull, poly, eps * round, true);
					if (poly.rows !== 4) continue;
					const d = poly.data32S as Int32Array;
					tryQuad([0, 1, 2, 3].map((j) => ({ x: d[2 * j], y: d[2 * j + 1] })));
				}
			}
			o.delete();
		}

		// 2. Long straight lines, joined when they continue each other, two by two.
		const segments = keep(new cv.Mat());
		cv.HoughLinesP(edges, segments, 1, Math.PI / 180, Math.round(size / 12), size * 0.1, size * 0.03);
		const lines: Line[] = [];
		const seg = segments.data32S as Int32Array;
		const list = Array.from({ length: segments.rows }, (_, i) => [seg[4 * i], seg[4 * i + 1], seg[4 * i + 2], seg[4 * i + 3]])
			.map((s) => ({ s, len: Math.hypot(s[2] - s[0], s[3] - s[1]) }))
			.sort((a, b) => b.len - a.len)
			.slice(0, 160);
		for (const { s, len } of list) {
			const a = (s[3] - s[1]) / len;
			const b = -(s[2] - s[0]) / len;
			const c = -(a * s[0] + b * s[1]);
			const mx = (s[0] + s[2]) / 2;
			const my = (s[1] + s[3]) / 2;
			const same = lines.find((l) => Math.abs(l.a * a + l.b * b) > 0.996 && Math.abs(l.a * mx + l.b * my + l.c) < 5);
			if (same) same.weight += len;
			else lines.push({ a, b, c, weight: len, flat: Math.abs(b) > Math.abs(a) });
		}
		lines.sort((l, m) => m.weight - l.weight);
		const flat = lines.filter((l) => l.flat).slice(0, 9);
		const tall = lines.filter((l) => !l.flat).slice(0, 9);
		for (let i = 0; i < flat.length; i++)
			for (let j = i + 1; j < flat.length; j++)
				for (let m = 0; m < tall.length; m++)
					for (let n = m + 1; n < tall.length; n++) {
						const p = [meet(flat[i], tall[m]), meet(flat[i], tall[n]), meet(flat[j], tall[n]), meet(flat[j], tall[m])];
						if (p.every((x) => x)) tryQuad(p as Point[]);
					}

		const found = best as Found | null;
		return found && { quad: found.quad.map((p) => ({ x: p.x / k, y: p.y / k })) as Quad, score: found.score };
	} finally {
		for (const m of trash) m.delete();
	}
}

/**
 * Moves each side onto the exact edge, looking a little to both sides of it in a larger copy of the
 * picture. Run once on the captured photo; live video is fine without it.
 */
export function refine(cv: CV, rgba: CV, quad: Quad, size = 1280): Quad {
	const trash: { delete(): void }[] = [];
	const keep = <T extends { delete(): void }>(m: T): T => (trash.push(m), m);
	try {
		const k = Math.min(1, size / Math.max(rgba.cols, rgba.rows));
		const w = Math.round(rgba.cols * k);
		const h = Math.round(rgba.rows * k);
		const small = keep(new cv.Mat());
		cv.resize(rgba, small, new cv.Size(w, h), 0, 0, cv.INTER_AREA);
		const gray = keep(new cv.Mat());
		cv.cvtColor(small, gray, cv.COLOR_RGBA2GRAY);
		cv.GaussianBlur(gray, gray, new cv.Size(5, 5), 0);
		const px = gray.data as Uint8Array;
		const at = (x: number, y: number) => {
			const xi = Math.round(x);
			const yi = Math.round(y);
			return xi < 0 || yi < 0 || xi >= w || yi >= h ? -1 : px[yi * w + xi];
		};
		const q = quad.map((p) => ({ x: p.x * k, y: p.y * k })) as Quad;
		const reach = Math.round(Math.max(w, h) * 0.008);
		const step = 2;
		const lines = q.map((p, i): Line | null => {
			const e = q[(i + 1) % 4];
			const len = Math.hypot(e.x - p.x, e.y - p.y);
			const nx = (e.y - p.y) / len;
			const ny = -(e.x - p.x) / len;
			// The quad runs clockwise, so (nx, ny) points out of the page. Which way the light steps decides the sign.
			const n = Math.max(16, Math.min(80, Math.round(len / 8)));
			const picks: [Point[], Point[]] = [[], []];
			let up = 0;
			let down = 0;
			for (let s = 0; s < n; s++) {
				const t = 0.05 + (0.9 * s) / (n - 1);
				const x = p.x + t * (e.x - p.x);
				const y = p.y + t * (e.y - p.y);
				const top = [6, 6];
				const where: (Point | null)[] = [null, null];
				for (let d = -reach; d <= reach; d++) {
					const a = at(x + (d - step) * nx, y + (d - step) * ny);
					const b = at(x + (d + step) * nx, y + (d + step) * ny);
					if (a < 0 || b < 0) continue;
					const g = a - b; // > 0: brighter inside
					const side = g > 0 ? 0 : 1;
					// Nearer to the first guess wins when two edges are alike.
					const v = Math.abs(g) * (1 - (0.5 * Math.abs(d)) / reach);
					if (v > top[side]) {
						top[side] = v;
						where[side] = { x: x + d * nx, y: y + d * ny };
					}
				}
				if (where[0]) (picks[0].push(where[0]), (up += top[0]));
				if (where[1]) (picks[1].push(where[1]), (down += top[1]));
			}
			let pts = up >= down ? picks[0] : picks[1];
			if (pts.length < n * 0.4) return null;
			let line: Line | null = null;
			// Fit, drop the points that are off the line (a finger, print near the edge), fit again.
			for (let round = 0; round < 4; round++) {
				const mx = pts.reduce((v, r) => v + r.x, 0) / pts.length;
				const my = pts.reduce((v, r) => v + r.y, 0) / pts.length;
				let xx = 0;
				let xy = 0;
				let yy = 0;
				for (const r of pts) {
					xx += (r.x - mx) ** 2;
					yy += (r.y - my) ** 2;
					xy += (r.x - mx) * (r.y - my);
				}
				const dir = 0.5 * Math.atan2(2 * xy, xx - yy);
				const a = -Math.sin(dir);
				const b = Math.cos(dir);
				line = { a, b, c: -(a * mx + b * my), weight: 0, flat: false };
				const off = pts.map((r) => Math.abs(a * r.x + b * r.y + line!.c));
				const limit = Math.max(1.2, 2 * [...off].sort((u, v) => u - v)[off.length >> 1]);
				const next = pts.filter((_, j) => off[j] <= limit);
				if (next.length < n * 0.3 || next.length === pts.length) break;
				pts = next;
			}
			return line;
		});
		const own = q.map((p, i): Line => {
			const e = q[(i + 1) % 4];
			const len = Math.hypot(e.x - p.x, e.y - p.y);
			const a = (e.y - p.y) / len;
			const b = -(e.x - p.x) / len;
			return { a, b, c: -(a * p.x + b * p.y), weight: 0, flat: false };
		});
		const side = lines.map((l, i) => l ?? own[i]);
		return q.map((p, i) => {
			const m = meet(side[(i + 3) % 4], side[i]);
			// A corner that jumps away is a wrong fit: keep the first answer for it.
			return m && Math.hypot(m.x - p.x, m.y - p.y) < reach * 2 ? { x: m.x / k, y: m.y / k } : quad[i];
		}) as Quad;
	} finally {
		for (const m of trash) m.delete();
	}
}
