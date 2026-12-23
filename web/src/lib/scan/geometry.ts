/** Geometry of a photographed page: pure functions, no OpenCV (unit-tested). */
export type Point = { x: number; y: number };
/** Corners in reading order of the page: top-left, top-right, bottom-right, bottom-left. */
export type Quad = [Point, Point, Point, Point];

export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export function area(q: readonly Point[]): number {
	let s = 0;
	for (let i = 0; i < q.length; i++) {
		const a = q[i];
		const b = q[(i + 1) % q.length];
		s += a.x * b.y - b.x * a.y;
	}
	return Math.abs(s) / 2;
}

/** Clockwise on the screen, starting from the corner nearest to the top-left. */
export function ordered(points: readonly Point[]): Quad {
	const cx = points.reduce((n, p) => n + p.x, 0) / points.length;
	const cy = points.reduce((n, p) => n + p.y, 0) / points.length;
	const round = [...points].sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
	let first = 0;
	round.forEach((p, i) => {
		if (p.x + p.y < round[first].x + round[first].y) first = i;
	});
	return [0, 1, 2, 3].map((i) => round[(first + i) % 4]) as Quad;
}

export function isConvex(q: readonly Point[]): boolean {
	let sign = 0;
	for (let i = 0; i < q.length; i++) {
		const a = q[i];
		const b = q[(i + 1) % q.length];
		const c = q[(i + 2) % q.length];
		const z = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
		if (Math.abs(z) < 1e-6) return false;
		if (sign && Math.sign(z) !== sign) return false;
		sign = Math.sign(z);
	}
	return true;
}

/** Inner angle at each corner, in degrees. */
export function angles(q: readonly Point[]): number[] {
	return q.map((p, i) => {
		const a = q[(i + 3) % 4];
		const b = q[(i + 1) % 4];
		const d = Math.atan2(a.y - p.y, a.x - p.x) - Math.atan2(b.y - p.y, b.x - p.x);
		const deg = Math.abs((d * 180) / Math.PI) % 360;
		return deg > 180 ? 360 - deg : deg;
	});
}

export const scaled = (q: Quad, sx: number, sy = sx): Quad => q.map((p) => ({ x: p.x * sx, y: p.y * sy })) as Quad;
export const fullFrame = (w: number, h: number): Quad => [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }];

/** Pages are cut this far inside their edges (share of the long side). */
export const MARGIN = 0.004;
/** The corners are those of the whole picture. */
export const isWhole = (q: Quad, w: number, h: number) => q.every((p) => (p.x <= 1 || p.x >= w - 1) && (p.y <= 1 || p.y >= h - 1));

/** Keeps a corner inside the picture. */
export const clampPoint = (p: Point, w: number, h: number): Point => ({ x: Math.min(w, Math.max(0, p.x)), y: Math.min(h, Math.max(0, p.y)) });

/** Overlap of two convex shapes divided by their union (1 = the same), for measuring the detector. */
export function iou(a: Quad, b: Quad): number {
	const cw = (q: Quad) => {
		let s = 0;
		for (let i = 0; i < 4; i++) s += q[i].x * q[(i + 1) % 4].y - q[(i + 1) % 4].x * q[i].y;
		return s >= 0 ? [...q] : [...q].reverse();
	};
	const clip = cw(b);
	let out: Point[] = cw(a);
	for (let i = 0; i < 4 && out.length; i++) {
		const p = clip[i];
		const q = clip[(i + 1) % 4];
		const side = (r: Point) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
		const next: Point[] = [];
		out.forEach((c, k) => {
			const d = out[(k + 1) % out.length];
			const sc = side(c);
			const sd = side(d);
			if (sc >= 0) next.push(c);
			if (sc >= 0 !== sd >= 0) {
				const t = sc / (sc - sd);
				next.push({ x: c.x + t * (d.x - c.x), y: c.y + t * (d.y - c.y) });
			}
		});
		out = next;
	}
	const both = out.length > 2 ? area(out) : 0;
	return both / (area(a) + area(b) - both);
}

/**
 * The flat page's width : height from its photo. With perspective the far side looks short; this
 * recovers the real ratio from the four corners (Zhang & He, "Whiteboard scanning", assuming square
 * pixels and the lens centred on the picture), and falls back to the mean side lengths.
 */
export function pageRatio(q: Quad, w: number, h: number): number {
	const flat = (dist(q[0], q[1]) + dist(q[3], q[2])) / (dist(q[0], q[3]) + dist(q[1], q[2]));
	const u0 = w / 2;
	const v0 = h / 2;
	const [m1, m2, m4, m3] = q.map((p) => [p.x - u0, p.y - v0, 1]);
	const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
	const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
	const k2 = dot(cross(m1, m4), m3) / dot(cross(m2, m4), m3);
	const k3 = dot(cross(m1, m4), m2) / dot(cross(m3, m4), m2);
	const n2 = m2.map((v, i) => k2 * v - m1[i]);
	const n3 = m3.map((v, i) => k3 * v - m1[i]);
	const f2 = -(n2[0] * n3[0] + n2[1] * n3[1]) / (n2[2] * n3[2]);
	const size = Math.max(w, h);
	// Nearly no perspective: the formula is unstable and the plain ratio is right.
	if (!Number.isFinite(f2) || f2 < (0.4 * size) ** 2 || f2 > (4 * size) ** 2) return flat;
	const len = (n: number[]) => Math.sqrt((n[0] * n[0] + n[1] * n[1]) / f2 + n[2] * n[2]);
	const r = len(n2) / len(n3);
	return Number.isFinite(r) && r > flat / 1.6 && r < flat * 1.6 ? r : flat;
}

const PAPER = [210 / 297, 8.5 / 11, 297 / 210, 11 / 8.5];
/** Output size in pixels for a quad: the photo's own detail, the real ratio, and A4 or Letter when it is that close. */
export function pageSize(q: Quad, w: number, h: number, maxSide = 3508): { width: number; height: number } {
	let ratio = pageRatio(q, w, h);
	const near = PAPER.reduce((a, b) => (Math.abs(Math.log(b / ratio)) < Math.abs(Math.log(a / ratio)) ? b : a));
	if (Math.abs(Math.log(near / ratio)) < 0.06) ratio = near;
	const across = Math.max(dist(q[0], q[1]), dist(q[3], q[2]));
	const down = Math.max(dist(q[0], q[3]), dist(q[1], q[2]));
	let height = Math.max(down, across / ratio);
	let width = height * ratio;
	const s = Math.min(1, maxSide / Math.max(width, height));
	width = Math.max(16, Math.round(width * s));
	height = Math.max(16, Math.round(height * s));
	return { width, height };
}
